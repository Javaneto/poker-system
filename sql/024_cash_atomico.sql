-- Rodar uma vez no Supabase: SQL Editor > New query > colar > Run.
--
-- Cash Game sem lançamentos duplicados (auditoria do Bloco 3).
--
-- Antes, cada operação da mesa eram passos soltos feitos pelo navegador:
--   - Devolver e levantar: gravava a Saída e depois marcava o "levantou".
--     Se o segundo passo falhava, o "Tente de novo" gravava a Saída de novo.
--   - Queda de rede depois de gravar: tentar de novo duplicava a compra,
--     a devolução ou o rake.
--   - Encerrar a mesa era conferido só com os números da tela: outro
--     aparelho podia lançar uma compra ao mesmo tempo, e a mesa ficava
--     encerrada com fichas. O banco aceitava lançamentos em mesa encerrada.
--   - Excluir a mesa conferia e depois apagava, em dois passos.
--
-- Agora cada operação é uma função do banco, numa transação só:
--   registrar_compra_cash, registrar_devolucao_cash,
--   registrar_recolhimento_cash, desfazer_recolhimento_cash,
--   encerrar_mesa_cash e excluir_mesa_cash.
-- Todas travam a mesa (um aparelho de cada vez), recalculam as fichas no
-- banco e não repetem a mesma operação (chave enviada pela tela).
-- Gatilhos recusam qualquer alteração de valores em mesa encerrada.
-- A visão cash_mesas_totais soma compras e devoluções de cada mesa no banco
-- (a lista de mesas não baixa mais todas as movimentações).
--
-- Só acrescenta (colunas, índices, funções, gatilhos, visão). Não altera
-- nenhum dado. Pode ser rodado de novo. Inclui a coluna chave_operacao do
-- sql/023 (se o 023 já rodou, nada muda).

-- 1. Chave de operação -------------------------------------------------------

alter table public.movimentacoes add column if not exists chave_operacao uuid;

create unique index if not exists movimentacoes_chave_operacao_unica
  on public.movimentacoes (chave_operacao)
  where chave_operacao is not null;

alter table public.cash_mesa_recolhimentos add column if not exists chave_operacao uuid;

create unique index if not exists cash_mesa_recolhimentos_chave_operacao_unica
  on public.cash_mesa_recolhimentos (chave_operacao)
  where chave_operacao is not null;

-- 2. Fichas na mesa: compras − devoluções − rake − caixinha − jackpot ---------

create or replace function public.fichas_mesa_cash(p_mesa_id uuid)
returns numeric
language sql
stable
security invoker
set search_path = public
as $$
  select round(
    coalesce((select sum(case when tipo = 'Entrada' then valor
                              when tipo = 'Saída'   then -valor
                              else 0 end)
                from movimentacoes where mesa_id = p_mesa_id), 0)
  - coalesce((select sum(valor) from cash_mesa_recolhimentos where mesa_id = p_mesa_id), 0)
  , 2);
$$;

-- Trava a mesa para esta transação e devolve o status.
create or replace function public.travar_mesa_cash(p_mesa_id uuid)
returns text
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_status text;
begin
  select status into v_status from cash_mesas where id = p_mesa_id for update;
  if not found then
    raise exception 'MESA_NAO_ENCONTRADA' using hint = 'A mesa não existe mais.';
  end if;
  return v_status;
end;
$$;

-- Valor em reais com no máximo 2 casas decimais.
create or replace function public.validar_valor_cash(p_valor numeric, p_aceita_zero boolean)
returns void
language plpgsql
immutable
set search_path = public
as $$
begin
  if p_valor is null or p_valor < 0 or (p_valor = 0 and not p_aceita_zero)
     or p_valor <> round(p_valor, 2) then
    raise exception 'Valor inválido';
  end if;
end;
$$;

-- 3. Compra (sentar, comprar mais, voltar à mesa) ----------------------------
-- p_sentar = true: senta o jogador (ou volta para a mesa) antes da compra.
-- p_sentar = false: compra de quem já está sentado.

create or replace function public.registrar_compra_cash(
  p_mesa_id    uuid,
  p_jogador    text,
  p_valor      numeric,
  p_pago       boolean,
  p_observacao text,
  p_sentar     boolean,
  p_chave      uuid
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_id bigint;
begin
  if p_chave is null then
    raise exception 'Chave da operação ausente';
  end if;
  perform validar_valor_cash(p_valor, false);

  if travar_mesa_cash(p_mesa_id) <> 'ativo' then
    raise exception 'MESA_ENCERRADA' using hint = 'A mesa foi encerrada.';
  end if;

  -- Mesma operação de novo (resposta perdida na rede): já foi gravada.
  select id into v_id from movimentacoes where chave_operacao = p_chave;
  if found then
    return jsonb_build_object('movimentacao_id', v_id, 'repetido', true);
  end if;

  if p_sentar then
    -- Voltar à mesa: o tempo de mesa recomeça.
    insert into cash_mesa_jogadores (mesa_id, jogador)
    values (p_mesa_id, p_jogador)
    on conflict (mesa_id, jogador) do update
      set sentou_em   = case when cash_mesa_jogadores.levantou_em is null
                             then cash_mesa_jogadores.sentou_em else now() end,
          levantou_em = null;
  elsif not exists (
    select 1 from cash_mesa_jogadores
    where mesa_id = p_mesa_id and jogador = p_jogador and levantou_em is null
  ) then
    raise exception 'NAO_SENTADO' using hint = 'O jogador não está sentado nesta mesa.';
  end if;

  -- O código do jogador é preenchido pelo gatilho sincronizar_jogador (sql/015).
  insert into movimentacoes (jogador, tipo, valor, modalidade, pago, observacao, data, mesa_id, chave_operacao)
  values (p_jogador, 'Entrada', p_valor, 'Cash', coalesce(p_pago, false),
          nullif(btrim(coalesce(p_observacao, '')), ''), now(), p_mesa_id, p_chave)
  returning id into v_id;

  return jsonb_build_object('movimentacao_id', v_id);
end;
$$;

-- 4. Devolução (e levantar) ---------------------------------------------------
-- p_valor = 0 só vale para levantar sem devolver fichas.

create or replace function public.registrar_devolucao_cash(
  p_mesa_id    uuid,
  p_jogador    text,
  p_valor      numeric,
  p_levantar   boolean,
  p_observacao text,
  p_chave      uuid
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_id     bigint;
  v_fichas numeric;
begin
  if p_chave is null then
    raise exception 'Chave da operação ausente';
  end if;
  perform validar_valor_cash(p_valor, coalesce(p_levantar, false));

  if travar_mesa_cash(p_mesa_id) <> 'ativo' then
    raise exception 'MESA_ENCERRADA' using hint = 'A mesa foi encerrada.';
  end if;

  select id into v_id from movimentacoes where chave_operacao = p_chave;
  if found then
    return jsonb_build_object('movimentacao_id', v_id, 'repetido', true);
  end if;

  if not exists (
    select 1 from cash_mesa_jogadores
    where mesa_id = p_mesa_id and jogador = p_jogador and levantou_em is null
  ) then
    -- Levantar sem fichas repetido (a primeira vez já levantou): nada a fazer.
    if p_valor = 0 and exists (
      select 1 from cash_mesa_jogadores where mesa_id = p_mesa_id and jogador = p_jogador
    ) then
      return jsonb_build_object('movimentacao_id', null, 'repetido', true);
    end if;
    raise exception 'NAO_SENTADO' using hint = 'O jogador não está sentado nesta mesa.';
  end if;

  v_fichas := fichas_mesa_cash(p_mesa_id);
  if p_valor > 0 and p_valor > v_fichas then
    raise exception 'FICHAS_INSUFICIENTES'
      using detail = v_fichas::text, hint = 'A devolução é maior que as fichas na mesa.';
  end if;

  if p_valor > 0 then
    insert into movimentacoes (jogador, tipo, valor, modalidade, observacao, data, mesa_id, chave_operacao)
    values (p_jogador, 'Saída', p_valor, 'Cash',
            nullif(btrim(coalesce(p_observacao, '')), ''), now(), p_mesa_id, p_chave)
    returning id into v_id;
  end if;

  if p_levantar then
    update cash_mesa_jogadores
       set levantou_em = now()
     where mesa_id = p_mesa_id and jogador = p_jogador and levantou_em is null;
  end if;

  return jsonb_build_object('movimentacao_id', v_id);
end;
$$;

-- 5. Retirada de fichas: rake, caixinha, jackpot -----------------------------

create or replace function public.registrar_recolhimento_cash(
  p_mesa_id    uuid,
  p_tipo       text,
  p_valor      numeric,
  p_dealer     text,
  p_observacao text,
  p_chave      uuid
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_id     uuid;
  v_fichas numeric;
begin
  if p_chave is null then
    raise exception 'Chave da operação ausente';
  end if;
  perform validar_valor_cash(p_valor, false);

  if travar_mesa_cash(p_mesa_id) <> 'ativo' then
    raise exception 'MESA_ENCERRADA' using hint = 'A mesa foi encerrada.';
  end if;

  select id into v_id from cash_mesa_recolhimentos where chave_operacao = p_chave;
  if found then
    return jsonb_build_object('recolhimento_id', v_id, 'repetido', true);
  end if;

  v_fichas := fichas_mesa_cash(p_mesa_id);
  if p_valor > v_fichas then
    raise exception 'FICHAS_INSUFICIENTES'
      using detail = v_fichas::text, hint = 'O valor é maior que as fichas na mesa.';
  end if;

  insert into cash_mesa_recolhimentos (mesa_id, tipo, valor, dealer, observacao, chave_operacao)
  values (p_mesa_id, p_tipo, p_valor,
          case when p_tipo = 'caixinha' then nullif(btrim(coalesce(p_dealer, '')), '') end,
          nullif(btrim(coalesce(p_observacao, '')), ''), p_chave)
  returning id into v_id;

  return jsonb_build_object('recolhimento_id', v_id);
end;
$$;

-- Desfazer uma retirada: só com a mesa ativa. Fica registrado no Log (sql/008).
create or replace function public.desfazer_recolhimento_cash(p_id uuid)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_mesa uuid;
begin
  select mesa_id into v_mesa from cash_mesa_recolhimentos where id = p_id;
  if not found then
    return jsonb_build_object('repetido', true);
  end if;

  if travar_mesa_cash(v_mesa) <> 'ativo' then
    raise exception 'MESA_ENCERRADA' using hint = 'A mesa foi encerrada.';
  end if;

  delete from cash_mesa_recolhimentos where id = p_id;

  return jsonb_build_object('repetido', not found);
end;
$$;

-- 6. Encerrar e excluir ------------------------------------------------------

create or replace function public.encerrar_mesa_cash(p_mesa_id uuid)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_sentados int;
  v_fichas   numeric;
  v_agora    timestamptz := now();
begin
  if travar_mesa_cash(p_mesa_id) <> 'ativo' then
    return jsonb_build_object('repetido', true);
  end if;

  select count(*) into v_sentados
  from cash_mesa_jogadores
  where mesa_id = p_mesa_id and levantou_em is null;

  if v_sentados > 0 then
    raise exception 'JOGADORES_SENTADOS'
      using detail = v_sentados::text, hint = 'Ainda há jogadores sentados.';
  end if;

  v_fichas := fichas_mesa_cash(p_mesa_id);
  if v_fichas <> 0 then
    raise exception 'FICHAS_NA_MESA'
      using detail = v_fichas::text, hint = 'As fichas da mesa não estão zeradas.';
  end if;

  update cash_mesas set status = 'encerrado', encerrado_em = v_agora where id = p_mesa_id;

  return jsonb_build_object('encerrado_em', v_agora);
end;
$$;

-- Só mesa encerrada e sem nenhuma movimentação (nada some do financeiro).
create or replace function public.excluir_mesa_cash(p_mesa_id uuid)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
begin
  if not exists (select 1 from cash_mesas where id = p_mesa_id) then
    return jsonb_build_object('repetido', true);
  end if;

  if travar_mesa_cash(p_mesa_id) <> 'encerrado' then
    raise exception 'MESA_ATIVA' using hint = 'Encerre a mesa antes de excluir.';
  end if;

  if exists (select 1 from movimentacoes where mesa_id = p_mesa_id)
     or exists (select 1 from cash_mesa_recolhimentos where mesa_id = p_mesa_id) then
    raise exception 'TEM_MOVIMENTACOES' using hint = 'A mesa tem movimentações.';
  end if;

  delete from cash_mesas where id = p_mesa_id;

  return jsonb_build_object('repetido', false);
end;
$$;

-- 7. Mesa encerrada: valores só leitura -------------------------------------
-- Vale para qualquer tela (inclusive Desfazer / Log). Para corrigir,
-- reabra a mesa. Pagamentos e o fechamento do jogador continuam livres:
-- eles não mudam valor, tipo nem mesa de uma movimentação da mesa.

create or replace function public.bloquear_mesa_cash_encerrada()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_mesas uuid[];
begin
  if tg_op in ('UPDATE', 'DELETE') then v_mesas := array[old.mesa_id]; end if;
  if tg_op in ('UPDATE', 'INSERT') then v_mesas := coalesce(v_mesas, '{}') || new.mesa_id; end if;

  -- Sem mesa (torneio, Em Aberto): id = any('{NULL}') não acha nada.
  -- for share: espera um encerramento em andamento terminar e lê o status novo.
  if exists (
    select 1 from (
      select status from cash_mesas where id = any(v_mesas) for share
    ) m where m.status = 'encerrado'
  ) then
    raise exception 'MESA_ENCERRADA'
      using hint = 'Esta mesa de cash já foi encerrada. Reabra a mesa para alterar.';
  end if;

  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

drop trigger if exists bloquear_mesa_encerrada on public.movimentacoes;
create trigger bloquear_mesa_encerrada
  before insert or delete or update of valor, tipo, mesa_id on public.movimentacoes
  for each row execute function public.bloquear_mesa_cash_encerrada();

drop trigger if exists bloquear_mesa_encerrada on public.cash_mesa_recolhimentos;
create trigger bloquear_mesa_encerrada
  before insert or delete or update of valor, tipo, mesa_id on public.cash_mesa_recolhimentos
  for each row execute function public.bloquear_mesa_cash_encerrada();

drop trigger if exists bloquear_mesa_encerrada on public.cash_mesa_jogadores;
create trigger bloquear_mesa_encerrada
  before insert or update of mesa_id, sentou_em, levantou_em on public.cash_mesa_jogadores
  for each row execute function public.bloquear_mesa_cash_encerrada();

-- 8. Totais por mesa (lista de mesas) ----------------------------------------

create or replace view public.cash_mesas_totais
with (security_invoker = true) as
  select mesa_id,
         round(coalesce(sum(valor) filter (where tipo = 'Entrada'), 0), 2) as compras,
         round(coalesce(sum(valor) filter (where tipo = 'Saída'), 0), 2)   as devolucoes
  from public.movimentacoes
  where mesa_id is not null
  group by mesa_id;

-- 9. Permissões ---------------------------------------------------------------

revoke all on public.cash_mesas_totais from public, anon;
grant select on public.cash_mesas_totais to authenticated;

do $$
declare f text;
begin
  foreach f in array array[
    'fichas_mesa_cash(uuid)',
    'travar_mesa_cash(uuid)',
    'validar_valor_cash(numeric, boolean)',
    'registrar_compra_cash(uuid, text, numeric, boolean, text, boolean, uuid)',
    'registrar_devolucao_cash(uuid, text, numeric, boolean, text, uuid)',
    'registrar_recolhimento_cash(uuid, text, numeric, text, text, uuid)',
    'desfazer_recolhimento_cash(uuid)',
    'encerrar_mesa_cash(uuid)',
    'excluir_mesa_cash(uuid)'
  ] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

notify pgrst, 'reload schema';
