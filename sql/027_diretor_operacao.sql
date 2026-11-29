-- Rodar uma vez no Supabase: SQL Editor > New query > colar > Run.
--
-- Diretor: operação do torneio ao vivo (auditoria do Bloco 6a).
--
-- 1. registrar_entrada_torneio: Registro (buy-in), Rebuy e Add-on numa
--    gravação só, conferida pelo banco. Antes a tela gravava direto: Enter
--    repetido ou queda de rede duplicavam a entrada, dois aparelhos podiam
--    inscrever o mesmo jogador, os limites de rebuy/add-on e o "torneio
--    encerrado" só eram conferidos na tela, e o valor vinha da memória da tela.
--    Agora o banco trava o torneio, recusa torneio encerrado, segundo buy-in,
--    rebuy/add-on de quem não se inscreveu e limite atingido, lê valor, rake e
--    bounty da configuração do torneio, usa a hora dele e não repete a mesma
--    chave de operação.
--
-- 2. alternar_relogio_torneio, iniciar_intervalo_torneio e
--    editar_relogio_torneio: Iniciar/Pausar, Intervalo e Editar relógio do
--    Diretor. Antes a tela gravava a hora do aparelho (um celular com a hora
--    errada adiantava ou atrasava o nível para todas as telas) e sem conferir
--    se outra tela tinha mudado o relógio. Agora o banco calcula tudo com a
--    hora dele e recusa ("mudou") quando o relógio mudou desde que a tela leu.
--
-- 3. avancar_nivel_torneio (troca a do sql/026): o nível novo começa na hora
--    em que o anterior acabou, e não na hora em que alguma tela pediu. Antes,
--    com todas as telas desligadas ou em segundo plano, o nível ficava parado
--    em 00:00 e o atraso virava tempo a mais no torneio. Agora o relógio
--    recupera os níveis que passaram (como um relógio de verdade). "Encerrar
--    intervalo" antes da hora continua começando o nível na hora do clique.
--
-- 4. salvar_estrutura_blinds: cria/edita a estrutura conferindo os níveis
--    (duração de pelo menos 1 minuto, blinds sem número negativo, big blind
--    não menor que o small). Ao editar uma estrutura em uso, o nível que está
--    rodando só muda se a duração DELE mudou, e pela diferença (antes voltava
--    ao tempo cheio a cada gravação, mesmo mexendo em outro nível).
--
-- 5. Não deixa excluir uma estrutura de blinds usada por torneio aberto (o
--    relógio sumia de todas as telas).
--
-- Acrescenta funções e um gatilho. Não altera nenhum dado. Pode ser rodado
-- de novo. Precisa do sql/023 (coluna chave_operacao), sql/015 (jogador_id)
-- e sql/026 (torneio_minutos_em_segundos).

-- 0. Garantias (já existem se os arquivos anteriores foram rodados) -----------

alter table public.movimentacoes add column if not exists chave_operacao uuid;

create unique index if not exists movimentacoes_chave_operacao_unica
  on public.movimentacoes (chave_operacao)
  where chave_operacao is not null;

-- 1. Entrada no torneio (Registro, Rebuy, Add-on) -----------------------------
-- p_tipo: o tipo mostrado na tela, gravado em tipo_registro:
--   Registro: Buy-in, Free, Buy-in Free, Buy-in Duplo, Buy-in Triplo
--   Rebuy:    Rebuy, Rebuy Duplo, Rebuy Triplo
--   Add-on:   Add-on
-- O valor vem de torneio_valores (Duplo/Triplo servem para buy-in e rebuy).
-- Prêmio = valor − rake − bounty (o bounty só sai do Registro e do Rebuy).
-- Devolve { movimentacao_id, repetido? }.

create or replace function public.registrar_entrada_torneio(
  p_torneio_id bigint,
  p_jogador_id bigint,
  p_tipo       text,
  p_chave      uuid
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  c_buyin  constant text[] := array['Buy-in', 'Free', 'Buy-in Free', 'Buy-in Duplo', 'Buy-in Triplo'];
  c_rebuy  constant text[] := array['Rebuy', 'Rebuy Duplo', 'Rebuy Triplo'];
  t        public.torneios%rowtype;
  v_tipo   text := btrim(coalesce(p_tipo, ''));
  v_config text;
  v_mov    text;
  v_id     bigint;
  v_total  numeric;
  v_rake   numeric;
  v_bounty numeric := 0;
  v_feitos integer;
begin
  if p_chave is null then
    raise exception 'Chave da operação ausente';
  end if;

  -- Mesma operação de novo (resposta perdida na rede): já foi gravada.
  select id into v_id from movimentacoes where chave_operacao = p_chave;
  if found then
    return jsonb_build_object('movimentacao_id', v_id, 'repetido', true);
  end if;

  if v_tipo = any (c_buyin) then
    v_mov := 'Registro';
  elsif v_tipo = any (c_rebuy) then
    v_mov := 'Rebuy';
  elsif v_tipo = 'Add-on' then
    v_mov := 'Add-on';
  else
    raise exception 'TIPO_ENTRADA_INVALIDO' using hint = 'Tipo de entrada desconhecido.';
  end if;

  v_config := case
    when v_tipo in ('Buy-in Duplo', 'Rebuy Duplo') then 'Duplo'
    when v_tipo in ('Buy-in Triplo', 'Rebuy Triplo') then 'Triplo'
    else v_tipo
  end;

  -- Trava o torneio: entradas do mesmo torneio são gravadas uma de cada vez
  -- (dois aparelhos não inscrevem o mesmo jogador nem passam do limite).
  select * into t from torneios where id = p_torneio_id for update;

  if not found then
    raise exception 'TORNEIO_NAO_ENCONTRADO' using hint = 'O torneio não existe mais.';
  end if;

  if t.status = 'encerrado' then
    raise exception 'TORNEIO_ENCERRADO' using hint = 'O torneio já foi encerrado.';
  end if;

  if not exists (select 1 from jogadores where id = p_jogador_id) then
    raise exception 'JOGADOR_NAO_ENCONTRADO' using hint = 'O jogador não existe mais.';
  end if;

  -- Depois da trava: outra gravação com a mesma chave pode ter terminado
  -- enquanto esta esperava.
  select id into v_id from movimentacoes where chave_operacao = p_chave;
  if found then
    return jsonb_build_object('movimentacao_id', v_id, 'repetido', true);
  end if;

  if v_mov = 'Registro' then
    if exists (
      select 1 from movimentacoes
      where torneio_id = t.id and jogador_id = p_jogador_id and tipo_registro = any (c_buyin)
    ) then
      raise exception 'JA_INSCRITO' using hint = 'O jogador já está inscrito neste torneio.';
    end if;
  else
    if not exists (
      select 1 from movimentacoes
      where torneio_id = t.id and jogador_id = p_jogador_id and tipo_registro = any (c_buyin)
    ) then
      raise exception 'NAO_INSCRITO' using hint = 'O jogador ainda não se inscreveu neste torneio.';
    end if;

    select count(*) into v_feitos
    from movimentacoes
    where torneio_id = t.id
      and jogador_id = p_jogador_id
      and case when v_mov = 'Rebuy' then tipo_registro = any (c_rebuy) else tipo_registro = 'Add-on' end;

    if v_mov = 'Rebuy' and t.limite_rebuy is not null and v_feitos >= t.limite_rebuy then
      raise exception 'LIMITE_REBUY' using hint = 'Limite de rebuy por jogador atingido.';
    end if;

    if v_mov = 'Add-on' and t.limite_addon is not null and v_feitos >= t.limite_addon then
      raise exception 'LIMITE_ADDON' using hint = 'Limite de add-on por jogador atingido.';
    end if;
  end if;

  select coalesce(v.valor_total, 0), coalesce(v.valor_rake, 0)
    into v_total, v_rake
  from torneio_valores v
  where v.torneio_id = t.id and v.tipo = v_config
  order by v.ordem, v.id
  limit 1;

  if not found then
    raise exception 'TIPO_ENTRADA_INVALIDO' using hint = 'Este tipo de entrada não está configurado no torneio.';
  end if;

  if v_mov in ('Registro', 'Rebuy') then
    select coalesce(v.valor_total, 0) into v_bounty
    from torneio_valores v
    where v.torneio_id = t.id and v.tipo = 'Bounty (K.O.)'
    order by v.ordem, v.id
    limit 1;
    v_bounty := coalesce(v_bounty, 0);
  end if;

  begin
    -- O nome (espelho) é conferido pelo gatilho sincronizar_jogador (sql/015).
    insert into movimentacoes (jogador_id, jogador, tipo, tipo_registro, valor, valor_rake, valor_prize,
                               modalidade, torneio_id, pago, data, chave_operacao)
    values (p_jogador_id, '', v_mov, v_tipo, round(v_total, 2), round(v_rake, 2),
            round(greatest(v_total - v_rake - v_bounty, 0), 2),
            'Torneio', t.id, false, now(), p_chave)
    returning id into v_id;
  exception when unique_violation then
    select id into v_id from movimentacoes where chave_operacao = p_chave;
    if v_id is null then raise; end if;
    return jsonb_build_object('movimentacao_id', v_id, 'repetido', true);
  end;

  return jsonb_build_object('movimentacao_id', v_id);
end;
$$;

-- 2. Relógio: Iniciar/Pausar, Intervalo e Editar -----------------------------
-- p_iniciado_em_esperado: o relogio_iniciado_em que a tela tinha (nulo se
-- estava pausado). Se mudou, outra tela mexeu no relógio: não faz nada.
-- Devolve { ok, motivo?, torneio?, agora }.
--   motivo: encerrado | mudou | sem_niveis | em_intervalo

-- Segundos que faltam no nível (ou intervalo) atual e segundos corridos desde
-- o último início, pela hora do banco.
create or replace function public.torneio_relogio_agora(t public.torneios, out restante integer, out decorrido integer, out qtd_niveis integer)
language plpgsql
stable
set search_path = public
as $$
declare
  v_niveis jsonb;
  v_idx    integer;
begin
  select e.niveis into v_niveis from estruturas_blinds e where e.id = t.estrutura_blinds_id;
  qtd_niveis := case when jsonb_typeof(v_niveis) = 'array' then jsonb_array_length(v_niveis) else 0 end;

  decorrido := 0;
  if t.relogio_rodando and t.relogio_iniciado_em is not null then
    decorrido := greatest(floor(extract(epoch from (now() - t.relogio_iniciado_em)))::integer, 0);
  end if;

  if qtd_niveis = 0 then
    restante := greatest(coalesce(t.relogio_segundos_restantes, 0) - decorrido, 0);
    return;
  end if;

  v_idx := least(greatest(coalesce(t.relogio_nivel_atual, 0), 0), qtd_niveis - 1);
  restante := greatest(
    coalesce(t.relogio_segundos_restantes, torneio_minutos_em_segundos(v_niveis -> v_idx ->> 'duracao')) - decorrido,
    0);
end;
$$;

create or replace function public.alternar_relogio_torneio(
  p_torneio_id           bigint,
  p_iniciado_em_esperado timestamptz
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  t public.torneios%rowtype;
  r record;
begin
  select * into t from torneios where id = p_torneio_id for update;

  if not found then
    raise exception 'TORNEIO_NAO_ENCONTRADO' using hint = 'O torneio não existe mais.';
  end if;

  if t.status = 'encerrado' then
    return jsonb_build_object('ok', false, 'motivo', 'encerrado', 'agora', now());
  end if;

  if t.relogio_iniciado_em is distinct from p_iniciado_em_esperado then
    return jsonb_build_object('ok', false, 'motivo', 'mudou', 'agora', now());
  end if;

  select * into r from torneio_relogio_agora(t);

  if r.qtd_niveis = 0 then
    return jsonb_build_object('ok', false, 'motivo', 'sem_niveis', 'agora', now());
  end if;

  if t.relogio_rodando then
    update torneios set
      relogio_rodando            = false,
      relogio_segundos_restantes = r.restante,
      relogio_iniciado_em        = null,
      tempo_decorrido_segundos   = coalesce(tempo_decorrido_segundos, 0) + r.decorrido
    where id = t.id
    returning * into t;
  else
    update torneios set
      relogio_rodando            = true,
      relogio_segundos_restantes = r.restante,
      relogio_iniciado_em        = now()
    where id = t.id
    returning * into t;
  end if;

  return jsonb_build_object('ok', true, 'torneio', to_jsonb(t), 'agora', now());
end;
$$;

-- p_minutos: duração do intervalo manual (1 a 240). O tempo que faltava no
-- nível fica guardado e volta quando o intervalo acaba.
create or replace function public.iniciar_intervalo_torneio(
  p_torneio_id           bigint,
  p_iniciado_em_esperado timestamptz,
  p_minutos              integer
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  t public.torneios%rowtype;
  r record;
begin
  if p_minutos is null or p_minutos < 1 or p_minutos > 240 then
    raise exception 'VALOR_RELOGIO_INVALIDO' using hint = 'Intervalo de 1 a 240 minutos.';
  end if;

  select * into t from torneios where id = p_torneio_id for update;

  if not found then
    raise exception 'TORNEIO_NAO_ENCONTRADO' using hint = 'O torneio não existe mais.';
  end if;

  if t.status = 'encerrado' then
    return jsonb_build_object('ok', false, 'motivo', 'encerrado', 'agora', now());
  end if;

  if t.relogio_iniciado_em is distinct from p_iniciado_em_esperado then
    return jsonb_build_object('ok', false, 'motivo', 'mudou', 'agora', now());
  end if;

  if t.relogio_em_intervalo then
    return jsonb_build_object('ok', false, 'motivo', 'em_intervalo', 'agora', now());
  end if;

  select * into r from torneio_relogio_agora(t);

  if r.qtd_niveis = 0 then
    return jsonb_build_object('ok', false, 'motivo', 'sem_niveis', 'agora', now());
  end if;

  update torneios set
    relogio_em_intervalo           = true,
    relogio_intervalo_avanca_nivel = false,
    relogio_segundos_pre_intervalo = r.restante,
    relogio_segundos_restantes     = p_minutos * 60,
    relogio_iniciado_em            = now(),
    relogio_rodando                = true,
    tempo_decorrido_segundos       = coalesce(tempo_decorrido_segundos, 0) + r.decorrido,
    intervalo_manual_minutos       = p_minutos
  where id = t.id
  returning * into t;

  return jsonb_build_object('ok', true, 'torneio', to_jsonb(t), 'agora', now());
end;
$$;

-- p_nivel: índice do nível (0 = nível 1). p_segundos: tempo que falta (0 a 24 h).
-- Sai de qualquer intervalo. Pausado continua pausado.
create or replace function public.editar_relogio_torneio(
  p_torneio_id           bigint,
  p_iniciado_em_esperado timestamptz,
  p_nivel                integer,
  p_segundos             integer
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  t public.torneios%rowtype;
  r record;
begin
  if p_segundos is null or p_segundos < 0 or p_segundos > 86400 then
    raise exception 'VALOR_RELOGIO_INVALIDO' using hint = 'Tempo de 0 a 24 horas.';
  end if;

  select * into t from torneios where id = p_torneio_id for update;

  if not found then
    raise exception 'TORNEIO_NAO_ENCONTRADO' using hint = 'O torneio não existe mais.';
  end if;

  if t.status = 'encerrado' then
    return jsonb_build_object('ok', false, 'motivo', 'encerrado', 'agora', now());
  end if;

  if t.relogio_iniciado_em is distinct from p_iniciado_em_esperado then
    return jsonb_build_object('ok', false, 'motivo', 'mudou', 'agora', now());
  end if;

  select * into r from torneio_relogio_agora(t);

  if r.qtd_niveis = 0 then
    return jsonb_build_object('ok', false, 'motivo', 'sem_niveis', 'agora', now());
  end if;

  if p_nivel is null or p_nivel < 0 or p_nivel >= r.qtd_niveis then
    raise exception 'VALOR_RELOGIO_INVALIDO' using hint = 'Nível fora da estrutura.';
  end if;

  update torneios set
    relogio_nivel_atual            = p_nivel,
    relogio_em_intervalo           = false,
    relogio_intervalo_avanca_nivel = false,
    relogio_segundos_pre_intervalo = null,
    relogio_segundos_restantes     = p_segundos,
    relogio_iniciado_em            = case when relogio_rodando then now() else null end,
    tempo_decorrido_segundos       = coalesce(tempo_decorrido_segundos, 0) + r.decorrido
  where id = t.id
  returning * into t;

  return jsonb_build_object('ok', true, 'torneio', to_jsonb(t), 'agora', now());
end;
$$;

-- 3. Avanço de nível (mesma regra e mesmo retorno do sql/026) -----------------
-- Diferença: quando o tempo acabou, o nível novo começa na hora em que o
-- anterior acabou (relogio_iniciado_em + tempo que faltava), e não agora.
-- Se mais de um nível já passou, a próxima chamada avança de novo (as telas
-- chamam a cada segundo enquanto o relógio estiver zerado).
-- Com p_forcar ("Encerrar intervalo" antes da hora) o nível começa agora.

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
  v_base      integer;
  v_restante  integer;
  v_segundos  integer;
  v_pausa     integer;
  v_inicio    timestamptz;
  v_somar     integer;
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

  v_base     := greatest(coalesce(t.relogio_segundos_restantes, torneio_minutos_em_segundos(v_nivel ->> 'duracao')), 0);
  v_restante := v_base - v_decorrido;

  -- 1 s de folga: a tela pede no instante em que o relógio dela chega a zero.
  if not v_forcar and v_restante > 1 then
    return jsonb_build_object('avancou', false, 'motivo', 'ainda_nao', 'restante', v_restante, 'agora', now());
  end if;

  -- Início do próximo nível: o fim do atual (pode ter sido há mais tempo, se
  -- nenhuma tela estava aberta) ou agora, quando encerrado antes da hora.
  if not v_forcar and t.relogio_rodando and t.relogio_iniciado_em is not null then
    v_inicio := t.relogio_iniciado_em + make_interval(secs => v_base);
    v_somar  := v_base;
  else
    v_inicio := now();
    v_somar  := v_decorrido;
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
    relogio_iniciado_em            = v_inicio,
    relogio_rodando                = true,
    tempo_decorrido_segundos       = coalesce(t.tempo_decorrido_segundos, 0) + v_somar
  where id = t.id
  returning * into t;

  return jsonb_build_object('avancou', true, 'torneio', to_jsonb(t), 'agora', now());
end;
$$;

-- 4. Salvar estrutura de blinds -----------------------------------------------
-- p_id nulo = nova estrutura. p_niveis: [{ sb, bb, ante, duracao, pausa }]
-- com números (duracao e pausa em minutos). Devolve { id }.

create or replace function public.salvar_estrutura_blinds(
  p_id     bigint,
  p_nome   text,
  p_niveis jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_nome   text := btrim(coalesce(p_nome, ''));
  v_id     bigint;
  v_antes  jsonb;
  v_qtd    integer;
  v_nivel  jsonb;
  v_campo  text;
  t        public.torneios%rowtype;
  v_idx    integer;
  v_velha  integer;
  v_nova   integer;
  v_dif    integer;
begin
  if v_nome = '' then
    raise exception 'NOME_OBRIGATORIO' using hint = 'Informe o nome da estrutura.';
  end if;

  if jsonb_typeof(p_niveis) is distinct from 'array' or jsonb_array_length(p_niveis) = 0 then
    raise exception 'NIVEIS_INVALIDOS' using hint = 'Adicione pelo menos um nível.';
  end if;

  for v_nivel in select value from jsonb_array_elements(p_niveis) loop
    foreach v_campo in array array['sb', 'bb', 'ante', 'duracao', 'pausa'] loop
      if jsonb_typeof(v_nivel -> v_campo) is distinct from 'number' or (v_nivel ->> v_campo)::numeric < 0 then
        raise exception 'NIVEIS_INVALIDOS' using hint = 'Os níveis precisam de números sem sinal negativo.';
      end if;
    end loop;
    if (v_nivel ->> 'duracao')::numeric < 1
       or (v_nivel ->> 'duracao')::numeric > 600
       or (v_nivel ->> 'pausa')::numeric > 600
       or (v_nivel ->> 'bb')::numeric < (v_nivel ->> 'sb')::numeric then
      raise exception 'NIVEIS_INVALIDOS' using hint = 'Duração de 1 a 600 minutos e big blind não menor que o small.';
    end if;
  end loop;

  v_qtd := jsonb_array_length(p_niveis);

  if p_id is null then
    insert into estruturas_blinds (nome, niveis) values (v_nome, p_niveis) returning id into v_id;
    return jsonb_build_object('id', v_id);
  end if;

  select niveis into v_antes from estruturas_blinds where id = p_id for update;

  if not found then
    raise exception 'ESTRUTURA_NAO_ENCONTRADA' using hint = 'A estrutura não existe mais.';
  end if;

  update estruturas_blinds set nome = v_nome, niveis = p_niveis where id = p_id;

  -- Torneios abertos com esta estrutura: o nível atual só muda se a duração
  -- dele mudou, pela diferença.
  for t in
    select * from torneios
    where estrutura_blinds_id = p_id and coalesce(status, '') <> 'encerrado'
    for update
  loop
    v_idx := least(greatest(coalesce(t.relogio_nivel_atual, 0), 0), v_qtd - 1);

    if v_idx <> coalesce(t.relogio_nivel_atual, 0) then
      -- Níveis removidos: fica no último.
      update torneios set relogio_nivel_atual = v_idx where id = t.id;
    end if;

    if jsonb_typeof(v_antes) is distinct from 'array' or v_idx >= jsonb_array_length(v_antes) then
      continue;
    end if;

    v_velha := torneio_minutos_em_segundos(v_antes -> v_idx ->> 'duracao');
    v_nova  := torneio_minutos_em_segundos(p_niveis -> v_idx ->> 'duracao');
    v_dif   := v_nova - v_velha;

    if v_dif = 0 then
      continue;
    end if;

    if not t.relogio_em_intervalo then
      update torneios
         set relogio_segundos_restantes = greatest(coalesce(relogio_segundos_restantes, v_velha) + v_dif, 0)
       where id = t.id;
    elsif not t.relogio_intervalo_avanca_nivel and t.relogio_segundos_pre_intervalo is not null then
      -- Intervalo manual: ajusta o tempo que volta quando ele acabar.
      update torneios
         set relogio_segundos_pre_intervalo = greatest(relogio_segundos_pre_intervalo + v_dif, 0)
       where id = t.id;
    end if;
  end loop;

  return jsonb_build_object('id', p_id);
end;
$$;

-- 5. Estrutura de blinds em uso não pode ser excluída --------------------------

create or replace function public.bloquear_exclusao_estrutura_blinds()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if exists (
    select 1 from torneios
    where estrutura_blinds_id = old.id and coalesce(status, '') <> 'encerrado'
  ) then
    raise exception 'ESTRUTURA_EM_USO' using hint = 'Há torneio aberto usando esta estrutura.';
  end if;
  return old;
end;
$$;

drop trigger if exists bloquear_exclusao_estrutura_blinds on public.estruturas_blinds;

create trigger bloquear_exclusao_estrutura_blinds
  before delete on public.estruturas_blinds
  for each row execute function public.bloquear_exclusao_estrutura_blinds();

-- 6. Acesso: só usuários logados ----------------------------------------------

do $$
declare f text;
begin
  foreach f in array array[
    'registrar_entrada_torneio(bigint, bigint, text, uuid)',
    'torneio_relogio_agora(public.torneios)',
    'alternar_relogio_torneio(bigint, timestamptz)',
    'iniciar_intervalo_torneio(bigint, timestamptz, integer)',
    'editar_relogio_torneio(bigint, timestamptz, integer, integer)',
    'avancar_nivel_torneio(bigint, timestamptz, boolean)',
    'salvar_estrutura_blinds(bigint, text, jsonb)'
  ] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

notify pgrst, 'reload schema';
