-- Rodar uma vez no Supabase: SQL Editor > New query > colar > Run.
--
-- Diretor > Ajustar Prêmio > Subtrair com "premiar a próxima posição":
--   o prêmio total não muda; o valor sai da estrutura e vira o prêmio da
--   posição seguinte. Agora esse ajuste fica no Histórico (com observação)
--   e pode ser desfeito: desfazer volta a premiação por posição anterior.

do $mig$
declare
  v_check text;
begin

  alter table public.torneio_premiacao_ajustes
    add column if not exists proxima_posicao     integer,
    add column if not exists valor_proxima       numeric,
    add column if not exists premiacao_anterior  jsonb;

  -- Antes: valor <> 0. Agora o ajuste de próxima posição tem valor 0
  -- (o total não muda) e o valor fica em valor_proxima.
  for v_check in
    select conname from pg_constraint
     where conrelid = 'public.torneio_premiacao_ajustes'::regclass
       and contype = 'c'
       and pg_get_constraintdef(oid) ~ 'valor'
  loop
    execute format('alter table public.torneio_premiacao_ajustes drop constraint %I', v_check);
  end loop;

  alter table public.torneio_premiacao_ajustes
    add constraint torneio_premiacao_ajustes_valor_check
    check (valor <> 0 or (coalesce(valor_proxima, 0) > 0 and coalesce(proxima_posicao, 0) > 0));

end $mig$;

-- Grava a nova premiação por posição e o histórico na mesma transação.
create or replace function public.registrar_subtracao_proxima_posicao(
  p_torneio_id       text,
  p_valor            numeric,
  p_observacao       text,
  p_premiacao_manual jsonb
)
returns bigint
language plpgsql
set search_path = public
as $$
declare
  v_anterior jsonb;
  v_id       bigint;
begin
  if p_valor is null or p_valor <= 0 then
    raise exception 'Valor do ajuste inválido';
  end if;

  if p_premiacao_manual is null or jsonb_typeof(p_premiacao_manual) <> 'array'
     or jsonb_array_length(p_premiacao_manual) < 2 then
    raise exception 'Premiação inválida';
  end if;

  select premiacao_manual into v_anterior
    from torneios
   where id = p_torneio_id::bigint
     and coalesce(status, '') <> 'encerrado'
   for update;

  if not found then
    raise exception 'Torneio não encontrado ou já encerrado';
  end if;

  update torneios
     set premiacao_manual = p_premiacao_manual
   where id = p_torneio_id::bigint;

  insert into torneio_premiacao_ajustes
    (torneio_id, valor, observacao, proxima_posicao, valor_proxima, premiacao_anterior)
  values
    (p_torneio_id::bigint, 0, nullif(trim(p_observacao), ''),
     jsonb_array_length(p_premiacao_manual), p_valor, v_anterior)
  returning id into v_id;

  return v_id;
end;
$$;

-- Desfazer: tira o valor do total (ajuste comum) ou, no ajuste de próxima
-- posição, volta a premiação por posição que havia antes.
create or replace function public.desfazer_ajuste_premiacao(p_ajuste_id bigint)
returns void
language plpgsql
set search_path = public
as $$
declare
  v_ajuste torneio_premiacao_ajustes%rowtype;
begin
  delete from torneio_premiacao_ajustes where id = p_ajuste_id returning * into v_ajuste;

  if not found then
    raise exception 'Ajuste não encontrado';
  end if;

  update torneios
     set ajuste_premiacao = coalesce(ajuste_premiacao, 0) - v_ajuste.valor,
         premiacao_manual = case when v_ajuste.valor_proxima is not null
                                 then v_ajuste.premiacao_anterior
                                 else premiacao_manual end
   where id = v_ajuste.torneio_id
     and coalesce(status, '') <> 'encerrado';

  if not found then
    raise exception 'Torneio não encontrado ou já encerrado';
  end if;
end;
$$;

revoke execute on function public.registrar_subtracao_proxima_posicao(text, numeric, text, jsonb) from public, anon;
grant execute on function public.registrar_subtracao_proxima_posicao(text, numeric, text, jsonb) to authenticated;
revoke execute on function public.desfazer_ajuste_premiacao(bigint) from public, anon;
grant execute on function public.desfazer_ajuste_premiacao(bigint) to authenticated;

notify pgrst, 'reload schema';
