-- Rodar uma vez no Supabase: SQL Editor > New query > colar > Run.
--
-- Relatório: conferência do caixa (Bloco 8 da auditoria).
--
-- 1. relatorio_caixa(p_inicio, p_fim): números do Resumo num período
--    [p_inicio, p_fim) (null = sem limite). Substitui o relatorio_resumo, que
--    somava todos os "Pagamento" juntos: o que o jogador pagou MENOS o que o
--    clube pagou aos jogadores MENOS as cobranças lançadas. Agora vem separado:
--      recebido        = Pagamento positivo (jogador pagou)
--      pago_jogadores  = Pagamento negativo (clube pagou o jogador)
--      cobrancas       = Pagamento com modalidade Cobrança/Dívida (não é dinheiro)
--    e a conferência:
--      caixa_entrou = compras pagas na hora + recebido
--      caixa_saiu   = pago_jogadores
--      caixa_saldo  = caixa_entrou − caixa_saiu
--    Rake, caixinha e jackpot não entram no caixa: esse dinheiro já entrou nas
--    compras. Em aberto (a receber / a pagar) é o saldo de AGORA, igual ao
--    Fechamento (saldo_geral).
--    Cada lançamento é arredondado a centavos antes de somar (como o sql/018).
--
-- 2. cash_mesas_relatorio: uma linha por mesa com compras, devoluções, rake,
--    caixinha, jackpot e fichas na mesa, somados no banco. A aba Cash Game
--    deixa de baixar todas as movimentações de todas as mesas.
--
-- 3. relatorio_sessoes: mesmas colunas, agora arredondando cada lançamento a
--    centavos (antes os lançamentos de R$ 0,001 deixavam a lista diferente do
--    detalhe). Inclui as colunas tem_cash / tem_torneio do sql/019.
--
-- Não altera nenhum dado. Pode ser rodado de novo.

-- 1. Resumo do período ----------------------------------------------------------

create or replace function public.relatorio_caixa(p_inicio timestamptz default null, p_fim timestamptz default null)
returns jsonb
language sql
stable
security invoker
set search_path = public
as $fn$
  with mov as (
    select m.tipo,
           coalesce(m.modalidade, '') as modalidade,
           m.pago,
           round(m.valor, 2) as v,
           round(coalesce(m.valor_rake, 0), 2) as rake,
           m.torneio_id,
           m.jogador_id,
           m.tipo in ('Entrada', 'Registro', 'Rebuy', 'Add-on') as entrada,
           m.tipo = 'Pagamento' and coalesce(m.modalidade, '') in ('Cobrança', 'Dívida') as cobranca
    from public.movimentacoes m
    where (p_inicio is null or m.data >= p_inicio)
      and (p_fim is null or m.data < p_fim)
  ),
  rec as (
    select r.tipo, round(r.valor, 2) as v
    from public.cash_mesa_recolhimentos r
    where (p_inicio is null or r.criado_em >= p_inicio)
      and (p_fim is null or r.criado_em < p_fim)
  ),
  saldos as (
    select round(saldo_geral, 2) as saldo from public.jogadores_resumo
  ),
  n as (
    select
      coalesce(sum(v) filter (where entrada and pago), 0)                          as compras_pagas,
      count(*)        filter (where entrada and pago)                              as compras_pagas_qtd,
      coalesce(sum(v) filter (where entrada and not pago), 0)                      as fiado,
      count(*)        filter (where entrada and not pago)                          as fiado_qtd,
      coalesce(sum(v) filter (where tipo = 'Pagamento' and not cobranca and v > 0), 0)  as recebido,
      count(*)        filter (where tipo = 'Pagamento' and not cobranca and v > 0)      as recebido_qtd,
      coalesce(-sum(v) filter (where tipo = 'Pagamento' and not cobranca and v < 0), 0) as pago_jogadores,
      count(*)        filter (where tipo = 'Pagamento' and not cobranca and v < 0)      as pago_jogadores_qtd,
      coalesce(-sum(v) filter (where cobranca), 0)                                 as cobrancas,
      count(*)        filter (where cobranca)                                      as cobrancas_qtd,
      coalesce(sum(v) filter (where torneio_id is null and entrada), 0)            as cash_entradas,
      count(*)        filter (where torneio_id is null and entrada)                as cash_entradas_qtd,
      coalesce(sum(v) filter (where torneio_id is null and tipo = 'Saída'), 0)     as cash_saidas,
      count(*)        filter (where torneio_id is null and tipo = 'Saída')         as cash_saidas_qtd,
      coalesce(sum(v) filter (where torneio_id is not null and entrada), 0)        as torneio_entradas,
      count(*)        filter (where torneio_id is not null and entrada)            as torneio_entradas_qtd,
      coalesce(sum(rake) filter (where torneio_id is not null and entrada), 0)     as torneio_rake,
      coalesce(sum(v) filter (where torneio_id is not null and tipo = 'Saída'), 0) as torneio_premios,
      count(*)        filter (where torneio_id is not null and tipo = 'Saída')     as torneio_premios_qtd,
      count(distinct jogador_id)                                                   as jogadores
    from mov
  )
  select jsonb_build_object(
    'compras_pagas',        n.compras_pagas,
    'compras_pagas_qtd',    n.compras_pagas_qtd,
    'recebido',             n.recebido,
    'recebido_qtd',         n.recebido_qtd,
    'pago_jogadores',       n.pago_jogadores,
    'pago_jogadores_qtd',   n.pago_jogadores_qtd,
    'caixa_entrou',         n.compras_pagas + n.recebido,
    'caixa_saiu',           n.pago_jogadores,
    'caixa_saldo',          n.compras_pagas + n.recebido - n.pago_jogadores,
    'fiado',                n.fiado,
    'fiado_qtd',            n.fiado_qtd,
    'cobrancas',            n.cobrancas,
    'cobrancas_qtd',        n.cobrancas_qtd,
    'cash_entradas',        n.cash_entradas,
    'cash_entradas_qtd',    n.cash_entradas_qtd,
    'cash_saidas',          n.cash_saidas,
    'cash_saidas_qtd',      n.cash_saidas_qtd,
    'torneio_entradas',     n.torneio_entradas,
    'torneio_entradas_qtd', n.torneio_entradas_qtd,
    'torneio_rake',         n.torneio_rake,
    'torneio_premios',      n.torneio_premios,
    'torneio_premios_qtd',  n.torneio_premios_qtd,
    'jogadores',            n.jogadores,
    'sessoes', (
      select count(*) from (
        select distinct m.jogador_id, m.sessao_finalizada_em
        from public.movimentacoes m
        where m.sessao_finalizada_em is not null
          and (p_inicio is null or m.sessao_finalizada_em >= p_inicio)
          and (p_fim is null or m.sessao_finalizada_em < p_fim)
      ) s
    ),
    'rake',      (select coalesce(sum(v), 0) from rec where tipo = 'rake'),
    'caixinha',  (select coalesce(sum(v), 0) from rec where tipo = 'caixinha'),
    'jackpot',   (select coalesce(sum(v), 0) from rec where tipo = 'jackpot'),
    'recolhido', (select coalesce(sum(v), 0) from rec),
    'a_receber',            (select coalesce(-sum(saldo) filter (where saldo < 0), 0) from saldos),
    'a_receber_jogadores',  (select count(*) filter (where saldo < 0) from saldos),
    'a_pagar',              (select coalesce(sum(saldo) filter (where saldo > 0), 0) from saldos),
    'a_pagar_jogadores',    (select count(*) filter (where saldo > 0) from saldos)
  )
  from n;
$fn$;

-- 2. Mesas de Cash Game com os totais -------------------------------------------
-- lateral: cada mesa soma só os próprios lançamentos (índices por mesa_id).

create or replace view public.cash_mesas_relatorio
with (security_invoker = true) as
select
  m.id,
  m.nome,
  m.status,
  m.iniciado_em,
  m.encerrado_em,
  mv.compras,
  mv.devolucoes,
  r.rake,
  r.caixinha,
  r.jackpot,
  mv.compras - mv.devolucoes - r.rake - r.caixinha - r.jackpot as fichas
from public.cash_mesas m
cross join lateral (
  select coalesce(sum(round(x.valor, 2)) filter (where x.tipo = 'Entrada'), 0) as compras,
         coalesce(sum(round(x.valor, 2)) filter (where x.tipo = 'Saída'), 0)   as devolucoes
  from public.movimentacoes x
  where x.mesa_id = m.id
) mv
cross join lateral (
  select coalesce(sum(round(y.valor, 2)) filter (where y.tipo = 'rake'), 0)     as rake,
         coalesce(sum(round(y.valor, 2)) filter (where y.tipo = 'caixinha'), 0) as caixinha,
         coalesce(sum(round(y.valor, 2)) filter (where y.tipo = 'jackpot'), 0)  as jackpot
  from public.cash_mesa_recolhimentos y
  where y.mesa_id = m.id
) r;

-- 3. Sessões finalizadas (mesmas colunas do sql/019, centavos por lançamento) ---

create or replace view public.relatorio_sessoes
with (security_invoker = true) as
select
  m.jogador,
  m.jogador_id,
  m.sessao_finalizada_em,
  max(m.id) as ultimo_id,
  count(*) as itens,
  coalesce(sum(round(m.valor, 2)) filter (where m.tipo in ('Entrada', 'Registro', 'Rebuy', 'Add-on')), 0) as entrada,
  coalesce(sum(round(m.valor, 2)) filter (where m.tipo = 'Saída'), 0) as saida,
  coalesce(sum(round(m.valor, 2)) filter (where m.tipo = 'Saída'), 0)
    - coalesce(sum(round(m.valor, 2)) filter (where m.tipo in ('Entrada', 'Registro', 'Rebuy', 'Add-on') and not m.pago), 0)
    + coalesce(sum(round(m.valor, 2)) filter (where m.tipo = 'Pagamento'), 0) as resultado,
  coalesce(bool_or(m.tipo <> 'Pagamento' and m.torneio_id is null), false) as tem_cash,
  coalesce(bool_or(m.torneio_id is not null), false) as tem_torneio
from public.movimentacoes m
where m.sessao_finalizada_em is not null
group by m.jogador, m.jogador_id, m.sessao_finalizada_em;

-- 4. Índices dos filtros por período e por jogador ------------------------------

create index if not exists cash_mesa_recolhimentos_criado_idx on public.cash_mesa_recolhimentos (criado_em);
create index if not exists cash_mesas_iniciado_idx on public.cash_mesas (iniciado_em desc);
create index if not exists movimentacoes_jogador_sessao_idx on public.movimentacoes (jogador_id, sessao_finalizada_em)
  where sessao_finalizada_em is not null;

-- 5. Permissões: só usuários logados (as regras de acesso das tabelas valem) ----

revoke all on function public.relatorio_caixa(timestamptz, timestamptz) from public, anon;
grant execute on function public.relatorio_caixa(timestamptz, timestamptz) to authenticated;
revoke all on public.cash_mesas_relatorio, public.relatorio_sessoes from public, anon;
grant select on public.cash_mesas_relatorio, public.relatorio_sessoes to authenticated;

notify pgrst, 'reload schema';

-- 6. Verificação: a tabela abaixo deve mostrar "sim" nas 3 linhas ----------------

select 'Função relatorio_caixa' as item,
       case when exists (select 1 from pg_proc
                          where pronamespace = 'public'::regnamespace and proname = 'relatorio_caixa'
                            and pg_get_function_identity_arguments(oid) = 'p_inicio timestamp with time zone, p_fim timestamp with time zone')
            then 'sim' else 'não' end as ok
union all
select 'Visão cash_mesas_relatorio',
       case when exists (select 1 from information_schema.columns
                          where table_schema = 'public' and table_name = 'cash_mesas_relatorio' and column_name = 'fichas')
            then 'sim' else 'não' end
union all
select 'Visão relatorio_sessoes com tem_cash / tem_torneio',
       case when (select count(*) from information_schema.columns
                   where table_schema = 'public' and table_name = 'relatorio_sessoes'
                     and column_name in ('tem_cash', 'tem_torneio')) = 2
            then 'sim' else 'não' end;
