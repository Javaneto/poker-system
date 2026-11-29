-- Rodar uma vez no Supabase: SQL Editor > New query > colar > Run.
--
-- Conta do jogador (auditoria do Bloco 4: Em Aberto e Jogadores).
--
-- 1. lancar_ajuste_jogador: "Registrar Pagamento" e "Lançar Débito" da tela
--    Jogadores. Antes a tela gravava direto na tabela, com a hora do aparelho
--    e sem chave: se a internet caía depois de gravar, o "Tente de novo"
--    duplicava o valor. Agora o banco grava com a hora dele e não repete a
--    mesma operação (chave enviada pela tela).
--
-- 2. buscar_jogadores_por_digitos: busca por CPF ou telefone feita no banco.
--    A tela Jogadores não baixa mais o CPF e o telefone de todos os jogadores
--    só para poder pesquisar: recebe apenas o código e o nome de quem combina.
--
-- Só acrescenta funções. Não altera nenhum dado. Pode ser rodado de novo.
-- Usa a coluna chave_operacao do sql/023 (incluída aqui também, caso falte).

-- 0. Chave de operação (igual ao sql/023 e sql/024) ---------------------------

alter table public.movimentacoes add column if not exists chave_operacao uuid;

create unique index if not exists movimentacoes_chave_operacao_unica
  on public.movimentacoes (chave_operacao)
  where chave_operacao is not null;

-- 1. Pagamento / débito avulso ------------------------------------------------
-- Mesmo formato do "Lançar" do Em Aberto, já finalizado (não abre comanda):
--   pagamento → tipo 'Pagamento', valor positivo, modalidade 'Cash'
--   débito    → tipo 'Pagamento', valor negativo, modalidade 'Cobrança'
-- p_valor: reais, maior que zero, no máximo 2 casas decimais.

create or replace function public.lancar_ajuste_jogador(
  p_jogador_id bigint,
  p_valor      numeric,
  p_debito     boolean,
  p_observacao text,
  p_chave      uuid
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_id  bigint;
  v_obs text := nullif(btrim(coalesce(p_observacao, '')), '');
begin
  if p_chave is null then
    raise exception 'Chave da operação ausente';
  end if;

  if p_valor is null or p_valor <= 0 or p_valor <> round(p_valor, 2) or p_valor > 1000000 then
    raise exception 'VALOR_INVALIDO' using hint = 'Valor maior que zero, até R$ 1.000.000,00, com no máximo 2 casas.';
  end if;

  if coalesce(p_debito, false) and v_obs is null then
    raise exception 'MOTIVO_OBRIGATORIO' using hint = 'Informe o motivo do débito.';
  end if;

  if not exists (select 1 from jogadores where id = p_jogador_id) then
    raise exception 'JOGADOR_NAO_ENCONTRADO' using hint = 'O jogador não existe mais.';
  end if;

  -- Mesma operação de novo (resposta perdida na rede): já foi gravada.
  select id into v_id from movimentacoes where chave_operacao = p_chave;
  if found then
    return jsonb_build_object('movimentacao_id', v_id, 'repetido', true);
  end if;

  begin
    -- O nome (espelho) é preenchido pelo gatilho sincronizar_jogador (sql/015).
    insert into movimentacoes (jogador_id, jogador, tipo, valor, modalidade, pago, data, sessao_finalizada_em, observacao, chave_operacao)
    values (p_jogador_id, '', 'Pagamento',
            case when coalesce(p_debito, false) then -p_valor else p_valor end,
            case when coalesce(p_debito, false) then 'Cobrança' else 'Cash' end,
            false, now(), now(), v_obs, p_chave)
    returning id into v_id;
  exception when unique_violation then
    -- Dois envios da mesma chave ao mesmo tempo: o outro gravou primeiro.
    select id into v_id from movimentacoes where chave_operacao = p_chave;
    if v_id is null then raise; end if;
    return jsonb_build_object('movimentacao_id', v_id, 'repetido', true);
  end;

  return jsonb_build_object('movimentacao_id', v_id);
end;
$$;

-- 2. Busca por CPF ou telefone ------------------------------------------------
-- p_digitos: o que foi digitado (só os números contam; mínimo 3).
-- p_cpf_exato = true: só o CPF com exatamente esses números (conferir
-- cadastro repetido). Devolve só código e nome, nunca o CPF ou o telefone.

create or replace function public.buscar_jogadores_por_digitos(
  p_digitos   text,
  p_cpf_exato boolean default false
)
returns table (id bigint, nome text)
language sql
stable
security invoker
set search_path = public
as $$
  with t as (select regexp_replace(coalesce(p_digitos, ''), '\D', '', 'g') as d)
  select j.id, j.nome
  from jogadores j, t
  where length(t.d) >= 3
    and case
          when coalesce(p_cpf_exato, false)
            then regexp_replace(coalesce(j.cpf, ''), '\D', '', 'g') = t.d
          else strpos(regexp_replace(coalesce(j.cpf, ''), '\D', '', 'g'), t.d) > 0
            or strpos(regexp_replace(coalesce(j.telefone, ''), '\D', '', 'g'), t.d) > 0
        end
  order by j.nome
  limit 200;
$$;

-- 3. Acesso: só usuários logados ----------------------------------------------

do $$
declare f text;
begin
  foreach f in array array[
    'lancar_ajuste_jogador(bigint, numeric, boolean, text, uuid)',
    'buscar_jogadores_por_digitos(text, boolean)'
  ] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

notify pgrst, 'reload schema';
