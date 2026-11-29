-- Rodar uma vez no Supabase: SQL Editor > New query > colar > Run.
--
-- Fechamento do jogador e lançamentos sem duplicar (auditoria do Bloco 2).
--
-- Antes, o Fechamento eram dois passos feitos pelo navegador: gravar o
-- pagamento e depois fechar as movimentações. Se a internet caísse entre o
-- banco gravar e a resposta chegar, a tela dizia "nada foi fechado", o
-- operador tentava de novo e o pagamento entrava duas vezes. Dois aparelhos
-- fechando o mesmo jogador também duplicavam.
--
-- Agora:
--   - previa_fechamento: o banco calcula saldo anterior, sessão e total
--     (a tela não baixa mais o histórico inteiro do jogador);
--   - fechar_sessao_jogador: tudo numa transação só, com trava por jogador,
--     recusa se os lançamentos mudaram desde a prévia ('MUDOU') e não repete
--     a mesma operação (chave enviada pela tela);
--   - movimentacoes.chave_operacao: o botão Lançar envia uma chave; repetir
--     o mesmo lançamento depois de uma queda de rede não grava outra vez.
--
-- Só acrescenta (tabela, coluna, índice, funções). Não altera nenhum dado.
-- Pode ser rodado de novo.

-- 1. Chave de operação nos lançamentos -------------------------------------

alter table public.movimentacoes add column if not exists chave_operacao uuid;

create unique index if not exists movimentacoes_chave_operacao_unica
  on public.movimentacoes (chave_operacao)
  where chave_operacao is not null;

-- 2. Fechamentos já feitos (para não repetir) ------------------------------

create table if not exists public.fechamentos_jogador (
  chave       uuid        primary key,
  jogador_id  bigint      not null references public.jogadores(id) on delete cascade,
  resultado   jsonb       not null,
  criado_em   timestamptz not null default now()
);

alter table public.fechamentos_jogador enable row level security;

drop policy if exists "acesso autenticados" on public.fechamentos_jogador;
create policy "acesso autenticados" on public.fechamentos_jogador
  for all to authenticated using (true) with check (true);

revoke all on public.fechamentos_jogador from public, anon;
grant select, insert on public.fechamentos_jogador to authenticated;

-- 3. Prévia do fechamento ----------------------------------------------------
-- Mesma conta da tela Jogadores (visão jogadores_resumo, sql/016):
--   saldo = Saídas − entradas não pagas + Pagamentos

create or replace function public.previa_fechamento(p_jogador_id bigint)
returns jsonb
language sql
stable
security invoker
set search_path = public
as $$
  select jsonb_build_object(
    'ids', (
      select coalesce(jsonb_agg(m.id order by m.id), '[]'::jsonb)
      from movimentacoes m
      where m.jogador_id = p_jogador_id and m.sessao_finalizada_em is null
    ),
    'saldo_anterior', round(r.saldo_geral - r.saldo_aberto, 2),
    'sessao',         round(r.saldo_aberto, 2),
    'total',          round(r.saldo_geral, 2)
  )
  from jogadores_resumo r
  where r.jogador_id = p_jogador_id;
$$;

-- 4. Fechamento numa transação só -------------------------------------------
-- p_ids / p_total: o que a tela mostrou (vindos da prévia).
-- p_valor_agora:   quanto é recebido (jogador devia) ou pago (clube devia) agora.
-- p_chave:         gerada pela tela ao abrir o Fechamento; repetir = mesmo resultado.

create or replace function public.fechar_sessao_jogador(
  p_jogador_id  bigint,
  p_ids         bigint[],
  p_total       numeric,
  p_valor_agora numeric,
  p_chave       uuid
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_ids       bigint[];
  v_esperado  bigint[];
  v_total     numeric;
  v_pagamento bigint;
  v_resultado jsonb;
  v_agora     timestamptz := now();
begin
  if p_chave is null then
    raise exception 'Chave da operação ausente';
  end if;

  if p_valor_agora is null or p_valor_agora < 0 or p_valor_agora <> round(p_valor_agora, 2) then
    raise exception 'Valor inválido';
  end if;

  -- Um fechamento por jogador de cada vez: outro aparelho espera aqui.
  perform pg_advisory_xact_lock(hashtextextended('fechamento_jogador:' || p_jogador_id, 0));

  -- Mesma operação de novo (resposta perdida na rede): devolve o resultado.
  select resultado into v_resultado from fechamentos_jogador where chave = p_chave;
  if found then
    return v_resultado || jsonb_build_object('repetido', true);
  end if;

  select array_agg(id order by id) into v_ids
  from (
    select id from movimentacoes
    where jogador_id = p_jogador_id and sessao_finalizada_em is null
    for update
  ) abertas;

  select array_agg(x order by x) into v_esperado from unnest(p_ids) as x;

  select round(saldo_geral, 2) into v_total
  from jogadores_resumo
  where jogador_id = p_jogador_id;

  if v_ids is null or v_ids is distinct from v_esperado or v_total is distinct from round(p_total, 2) then
    raise exception 'MUDOU'
      using hint = 'Os lançamentos deste jogador mudaram desde que o Fechamento foi aberto.';
  end if;

  if p_valor_agora > 0 and v_total <> 0 then
    -- Jogador devia: pagamento positivo. Clube devia: pagamento negativo.
    -- O nome é preenchido pelo gatilho sincronizar_jogador (sql/015).
    insert into movimentacoes (jogador_id, jogador, tipo, valor, modalidade, pago, observacao)
    values (
      p_jogador_id, '', 'Pagamento',
      case when v_total < 0 then p_valor_agora else -p_valor_agora end,
      'Cash', false,
      case when v_total < 0 then 'Recebido no fechamento' else 'Pago ao jogador no fechamento' end
    )
    returning id into v_pagamento;

    v_ids := v_ids || v_pagamento;
  end if;

  update movimentacoes
     set sessao_finalizada_em = v_agora
   where id = any(v_ids)
     and sessao_finalizada_em is null;

  v_resultado := jsonb_build_object(
    'sessao_finalizada_em', v_agora,
    'pagamento_id', v_pagamento,
    'fechadas', coalesce(array_length(v_ids, 1), 0)
  );

  insert into fechamentos_jogador (chave, jogador_id, resultado)
  values (p_chave, p_jogador_id, v_resultado);

  return v_resultado;
end;
$$;

revoke all on function public.previa_fechamento(bigint) from public, anon;
revoke all on function public.fechar_sessao_jogador(bigint, bigint[], numeric, numeric, uuid) from public, anon;
grant execute on function public.previa_fechamento(bigint) to authenticated;
grant execute on function public.fechar_sessao_jogador(bigint, bigint[], numeric, numeric, uuid) to authenticated;

notify pgrst, 'reload schema';
