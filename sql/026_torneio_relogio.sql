-- Rodar uma vez no Supabase: SQL Editor > New query > colar > Run.
--
-- Torneios e Tela da TV (auditoria do Bloco 5).
--
-- 1. agora_servidor: a hora do banco. A TV e o Diretor calculam o relógio do
--    torneio com ela, e não com a hora do aparelho (TVs costumam estar com a
--    hora errada; antes uma TV adiantada passava o nível antes da hora para
--    todo mundo).
--
-- 2. avancar_nivel_torneio: passa o nível (ou entra/sai do intervalo) quando
--    o tempo acaba. Antes cada tela gravava direto na tabela com a hora dela.
--    Agora o banco confere, com a hora dele, que o tempo acabou mesmo, que a
--    estrutura de blinds tem níveis e que o próximo nível tem duração. Duas
--    telas ao mesmo tempo: só a primeira avança (a outra recebe "ja_avancado").
--    Nunca grava nível -1 nem fica avançando sem parar.
--
-- 3. criar_torneio: o "Novo Torneio" vira uma gravação só (torneio + valores
--    + torneio atual). Antes eram 3 gravações separadas: se a segunda falhava,
--    ficava um torneio aberto sem valores, e o "tentar de novo" criava outro.
--    A chave da operação impede criar o mesmo torneio duas vezes (Enter
--    repetido ou queda de rede).
--
-- 4. torneios_totais: a quantidade de jogadores da lista de torneios passa a
--    contar só quem fez buy-in (a mesma conta da TV e do Diretor). Antes
--    contava qualquer jogador com movimentação no torneio.
--
-- Acrescenta funções, a coluna torneios.chave_operacao e troca a visão.
-- Não altera nenhum dado. Pode ser rodado de novo.

-- 0. Chave de operação do Novo Torneio ----------------------------------------

alter table public.torneios add column if not exists chave_operacao uuid;

create unique index if not exists torneios_chave_operacao_unica
  on public.torneios (chave_operacao)
  where chave_operacao is not null;

-- 1. Hora do servidor ---------------------------------------------------------

create or replace function public.agora_servidor()
returns timestamptz
language sql
stable
security invoker
set search_path = public
as $$
  select now();
$$;

-- Minutos de um nível (texto do JSON, ex.: "13" ou "0.5") em segundos.
-- Vazio, inválido ou negativo = 0.
create or replace function public.torneio_minutos_em_segundos(p_minutos text)
returns integer
language sql
immutable
set search_path = public
as $$
  select case
    when btrim(coalesce(p_minutos, '')) ~ '^[0-9]+([.][0-9]+)?$'
      then round(btrim(p_minutos)::numeric * 60)::integer
    else 0
  end;
$$;

-- 2. Avanço de nível do relógio -----------------------------------------------
-- p_iniciado_em_esperado: o relogio_iniciado_em que a tela tinha. Se mudou,
-- outra tela já avançou (ou o diretor pausou/editou): não faz nada.
-- p_forcar: avança mesmo antes do fim do tempo ou pausado (botão "Encerrar
-- intervalo" do Diretor).
-- Devolve { avancou, motivo?, restante?, torneio?, agora }.
--   motivo: encerrado | ja_avancado | pausado | sem_niveis | ainda_nao |
--           nivel_sem_duracao
-- Último nível: recomeça o mesmo nível (como antes).

create or replace function public.avancar_nivel_torneio(
  p_torneio_id           bigint,
  p_iniciado_em_esperado timestamptz,
  p_forcar               boolean default false
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  t           public.torneios%rowtype;
  v_forcar    boolean := coalesce(p_forcar, false);
  v_niveis    jsonb;
  v_qtd       integer;
  v_idx       integer;
  v_prox      integer;
  v_nivel     jsonb;
  v_decorrido integer := 0;
  v_restante  integer;
  v_segundos  integer;
  v_pausa     integer;
begin
  select * into t from torneios where id = p_torneio_id for update;

  if not found then
    raise exception 'TORNEIO_NAO_ENCONTRADO' using hint = 'O torneio não existe mais.';
  end if;

  if t.status = 'encerrado' then
    return jsonb_build_object('avancou', false, 'motivo', 'encerrado', 'agora', now());
  end if;

  if t.relogio_iniciado_em is distinct from p_iniciado_em_esperado then
    return jsonb_build_object('avancou', false, 'motivo', 'ja_avancado', 'agora', now());
  end if;

  if not t.relogio_rodando and not v_forcar then
    return jsonb_build_object('avancou', false, 'motivo', 'pausado', 'agora', now());
  end if;

  select e.niveis into v_niveis from estruturas_blinds e where e.id = t.estrutura_blinds_id;
  v_qtd := case when jsonb_typeof(v_niveis) = 'array' then jsonb_array_length(v_niveis) else 0 end;

  if v_qtd = 0 then
    return jsonb_build_object('avancou', false, 'motivo', 'sem_niveis', 'agora', now());
  end if;

  v_idx   := least(greatest(coalesce(t.relogio_nivel_atual, 0), 0), v_qtd - 1);
  v_nivel := v_niveis -> v_idx;

  if t.relogio_rodando and t.relogio_iniciado_em is not null then
    v_decorrido := greatest(floor(extract(epoch from (now() - t.relogio_iniciado_em)))::integer, 0);
  end if;

  v_restante := coalesce(t.relogio_segundos_restantes, torneio_minutos_em_segundos(v_nivel ->> 'duracao')) - v_decorrido;

  -- 1 s de folga: a tela pede no instante em que o relógio dela chega a zero.
  if not v_forcar and v_restante > 1 then
    return jsonb_build_object('avancou', false, 'motivo', 'ainda_nao', 'restante', v_restante, 'agora', now());
  end if;

  v_pausa := torneio_minutos_em_segundos(v_nivel ->> 'pausa');

  if t.relogio_em_intervalo and not t.relogio_intervalo_avanca_nivel then
    -- Intervalo manual termina: volta ao nível de onde parou.
    v_segundos := coalesce(t.relogio_segundos_pre_intervalo, torneio_minutos_em_segundos(v_nivel ->> 'duracao'));
    t.relogio_em_intervalo := false;
    t.relogio_intervalo_avanca_nivel := false;
    t.relogio_segundos_pre_intervalo := null;

  elsif t.relogio_em_intervalo or v_pausa <= 0 then
    -- Intervalo da estrutura termina, ou nível sem pausa termina: próximo nível.
    v_prox := least(v_idx + 1, v_qtd - 1);
    v_segundos := torneio_minutos_em_segundos(v_niveis -> v_prox ->> 'duracao');
    if v_segundos <= 0 then
      return jsonb_build_object('avancou', false, 'motivo', 'nivel_sem_duracao', 'agora', now());
    end if;
    t.relogio_nivel_atual := v_prox;
    t.relogio_em_intervalo := false;
    t.relogio_intervalo_avanca_nivel := false;
    t.relogio_segundos_pre_intervalo := null;

  else
    -- Nível com pausa termina: entra no intervalo da estrutura.
    v_segundos := v_pausa;
    t.relogio_nivel_atual := v_idx;
    t.relogio_em_intervalo := true;
    t.relogio_intervalo_avanca_nivel := true;
  end if;

  update torneios set
    relogio_nivel_atual            = t.relogio_nivel_atual,
    relogio_em_intervalo           = t.relogio_em_intervalo,
    relogio_intervalo_avanca_nivel = t.relogio_intervalo_avanca_nivel,
    relogio_segundos_pre_intervalo = t.relogio_segundos_pre_intervalo,
    relogio_segundos_restantes     = greatest(v_segundos, 0),
    relogio_iniciado_em            = now(),
    relogio_rodando                = true,
    tempo_decorrido_segundos       = coalesce(t.tempo_decorrido_segundos, 0) + v_decorrido
  where id = t.id
  returning * into t;

  return jsonb_build_object('avancou', true, 'torneio', to_jsonb(t), 'agora', now());
end;
$$;

-- 3. Novo Torneio -------------------------------------------------------------
-- p_valores: [{ tipo, valor_total, valor_rake, fichas, ordem }]. O prêmio de
-- cada entrada é calculado aqui: valor − rake (o Bounty não vai para o prêmio).
-- Valores em reais, de 0 a R$ 1.000.000,00, com no máximo 2 casas; o rake
-- não pode passar do valor. Também marca o torneio novo como torneio atual.

create or replace function public.criar_torneio(
  p_nome                   text,
  p_premiacao_estrutura_id bigint,
  p_estrutura_blinds_id    bigint,
  p_arredondamento         integer,
  p_limite_rebuy           integer,
  p_limite_addon           integer,
  p_valores                jsonb,
  p_chave                  uuid
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_id   bigint;
  v_nome text := btrim(coalesce(p_nome, ''));
  v      record;
begin
  if p_chave is null then
    raise exception 'Chave da operação ausente';
  end if;

  if v_nome = '' then
    raise exception 'NOME_OBRIGATORIO' using hint = 'Informe o nome do torneio.';
  end if;

  if jsonb_typeof(p_valores) is distinct from 'array' or jsonb_array_length(p_valores) = 0 then
    raise exception 'VALORES_OBRIGATORIOS' using hint = 'Informe ao menos um tipo de entrada.';
  end if;

  if coalesce(p_limite_rebuy, 0) < 0 or coalesce(p_limite_addon, 0) < 0 or coalesce(p_arredondamento, 0) < 0 then
    raise exception 'VALOR_TORNEIO_INVALIDO' using hint = 'Limites e arredondamento não podem ser negativos.';
  end if;

  -- Mesma operação de novo (Enter repetido, resposta perdida na rede).
  select id into v_id from torneios where chave_operacao = p_chave;
  if found then
    return jsonb_build_object('torneio_id', v_id, 'repetido', true);
  end if;

  for v in
    select btrim(coalesce(x.tipo, '')) as tipo,
           coalesce(x.valor_total, 0) as total,
           coalesce(x.valor_rake, 0) as rake,
           coalesce(x.fichas, 0) as fichas
    from jsonb_to_recordset(p_valores) as x(tipo text, valor_total numeric, valor_rake numeric, fichas integer)
  loop
    if v.tipo = ''
       or v.total < 0 or v.total > 1000000 or v.total <> round(v.total, 2)
       or v.rake < 0 or v.rake > v.total or v.rake <> round(v.rake, 2)
       or v.fichas < 0 then
      raise exception 'VALOR_TORNEIO_INVALIDO' using hint = 'Confira os valores, o rake e as fichas de cada tipo.';
    end if;
  end loop;

  begin
    insert into torneios (nome, status, premiacao_estrutura_id, estrutura_blinds_id, arredondamento_premiacao,
                          limite_rebuy, limite_addon, chave_operacao)
    values (v_nome, 'aberto', p_premiacao_estrutura_id, p_estrutura_blinds_id, coalesce(p_arredondamento, 1),
            p_limite_rebuy, p_limite_addon, p_chave)
    returning id into v_id;
  exception when unique_violation then
    -- Dois envios da mesma chave ao mesmo tempo: o outro gravou primeiro.
    select id into v_id from torneios where chave_operacao = p_chave;
    if v_id is null then raise; end if;
    return jsonb_build_object('torneio_id', v_id, 'repetido', true);
  end;

  insert into torneio_valores (torneio_id, tipo, valor_total, valor_rake, valor_prize, fichas, ordem)
  select v_id,
         btrim(x.tipo),
         coalesce(x.valor_total, 0),
         coalesce(x.valor_rake, 0),
         case when btrim(x.tipo) = 'Bounty (K.O.)' then 0
              else greatest(coalesce(x.valor_total, 0) - coalesce(x.valor_rake, 0), 0) end,
         coalesce(x.fichas, 0),
         coalesce(x.ordem, 0)
  from jsonb_to_recordset(p_valores) as x(tipo text, valor_total numeric, valor_rake numeric, fichas integer, ordem integer);

  update configuracoes set torneio_atual_id = v_id where id = 1;

  return jsonb_build_object('torneio_id', v_id);
end;
$$;

-- 4. Totais da lista de torneios ----------------------------------------------
-- Mesmas colunas do sql/016. Jogadores: quem fez buy-in (mesmos tipos da TV e
-- do Diretor: Buy-in, Free, Buy-in Free, Buy-in Duplo, Buy-in Triplo).

create or replace view public.torneios_totais
with (security_invoker = true) as
select
  m.torneio_id,
  coalesce(sum(m.valor_prize), 0) as premio_entradas,
  count(distinct m.jogador_id) filter (
    where m.tipo_registro in ('Buy-in', 'Free', 'Buy-in Free', 'Buy-in Duplo', 'Buy-in Triplo')
  ) as jogadores
from public.movimentacoes m
where m.torneio_id is not null
group by m.torneio_id;

revoke all on public.torneios_totais from public, anon;
grant select on public.torneios_totais to authenticated;

-- 5. Acesso: só usuários logados ----------------------------------------------

do $$
declare f text;
begin
  foreach f in array array[
    'agora_servidor()',
    'torneio_minutos_em_segundos(text)',
    'avancar_nivel_torneio(bigint, timestamptz, boolean)',
    'criar_torneio(text, bigint, bigint, integer, integer, integer, jsonb, uuid)'
  ] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

notify pgrst, 'reload schema';
