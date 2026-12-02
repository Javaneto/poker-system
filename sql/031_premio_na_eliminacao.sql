-- Rodar uma vez no Supabase: SQL Editor > New query > colar > Run.
--
-- Diretor: prêmio pago na hora da eliminação.
--
-- 1. Quem é eliminado numa posição premiada recebe o prêmio na conta (Em
--    Aberto) na mesma gravação da eliminação. Quando sai o 2º, o campeão
--    recebe junto. Colocar alguém numa posição premiada pela Classificação
--    também paga na hora. O Encerrar paga só o que ainda faltar.
--    A tela mostra antes quem vai receber e quanto; o banco confere e recusa
--    ("mudou") se outro aparelho mexeu nesse meio tempo.
--
-- 2. Desfazer a eliminação (Diretor) ou desfazer o prêmio (Histórico) faz as
--    duas coisas juntas: cancela o prêmio e tira o jogador da colocação (ele
--    volta ao torneio). Desfazer o 2º também desfaz o campeão e o prêmio dele.
--
-- 3. Regras de proteção, enquanto o torneio estiver aberto:
--    a) a partir do primeiro prêmio pago o prêmio total fica fixo: o torneio
--       não aceita mais registro, rebuy nem add-on, e o Ajustar Prêmio não
--       muda mais o total;
--    b) a divisão das posições que ainda não receberam pode mudar (acordo na
--       mesa final), sem mudar o valor de quem já recebeu;
--    c) desfazer só de trás para frente: não dá para desfazer um prêmio se
--       alguém que saiu depois também já recebeu;
--    d) prêmio de quem já fez o fechamento: reabrir a sessão do jogador antes;
--    e) colocação já paga não muda na Classificação (desfazer antes).
--
-- Acrescenta uma coluna (movimentacoes.premio_posicao), funções e gatilhos.
-- Não altera nenhum dado existente. Pode ser rodado de novo. Precisa do
-- sql/028. Se o sql/028 for rodado de novo, rode este de novo depois.

-- 0. Coluna: posição do prêmio pago pelo torneio ------------------------------------

alter table public.movimentacoes add column if not exists premio_posicao integer;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'movimentacoes_premio_posicao_valida') then
    alter table public.movimentacoes
      add constraint movimentacoes_premio_posicao_valida
      check (premio_posicao is null or (premio_posicao > 0 and torneio_id is not null and tipo_registro = 'Prêmio'));
  end if;
end $$;

-- Um prêmio por posição em cada torneio.
create unique index if not exists movimentacoes_premio_posicao_unica
  on public.movimentacoes (torneio_id, premio_posicao)
  where premio_posicao is not null;

-- 1. Funções de apoio -------------------------------------------------------------

-- Liga/desliga a marca "gravação feita pelas funções do torneio" (dura só até
-- o fim da transação). Os gatilhos abaixo só deixam lançar ou apagar prêmio de
-- torneio aberto com ela ligada.
create or replace function public.premio_pelo_torneio()
returns boolean
language sql
stable
set search_path = public
as $$
  select coalesce(current_setting('poker.premio_pelo_torneio', true), '') = 'sim';
$$;

-- Prêmios pagos pelo torneio (movimentações com premio_posicao).
create or replace function public.torneio_premios_lancados(p_torneio_id bigint)
returns table (movimentacao_id bigint, posicao integer, jogador_id bigint, valor_cent bigint, fechado boolean)
language sql
stable
security invoker
set search_path = public
as $$
  select m.id, m.premio_posicao, m.jogador_id, round(m.valor * 100)::bigint, m.sessao_finalizada_em is not null
    from movimentacoes m
   where m.torneio_id = p_torneio_id
     and m.premio_posicao is not null
     and m.tipo_registro = 'Prêmio';
$$;

-- O torneio está aberto e já pagou algum prêmio.
create or replace function public.torneio_premiacao_iniciada(p_torneio_id bigint)
returns boolean
language sql
stable
security invoker
set search_path = public
as $$
  select exists (
    select 1
      from movimentacoes m
      join torneios t on t.id = m.torneio_id
     where m.torneio_id = p_torneio_id
       and m.premio_posicao is not null
       and t.status = 'aberto'
  );
$$;

-- Posições com dinheiro, com jogador na classificação e ainda sem prêmio pago.
-- [{ posicao, jogador_id, valor_cent }], da pior para a melhor posição.
create or replace function public.torneio_premios_pendentes(p_torneio_id bigint)
returns jsonb
language sql
stable
security invoker
set search_path = public
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'posicao', r.posicao, 'jogador_id', r.jogador_id, 'valor_cent', (e ->> 'valor_cent')::bigint)
           order by r.posicao desc), '[]'::jsonb)
    from jsonb_array_elements(torneio_premios_calculados(p_torneio_id)) e
    join torneio_resultados r
      on r.torneio_id = p_torneio_id and r.posicao = (e ->> 'posicao')::integer
   where (e ->> 'valor_cent')::bigint > 0
     and not exists (
       select 1 from movimentacoes m where m.torneio_id = p_torneio_id and m.premio_posicao = r.posicao
     );
$$;

-- Recusa se algum prêmio já pago não bate mais com a premiação ou com a
-- classificação (torneio aberto).
create or replace function public.torneio_conferir_premios_pagos(p_torneio_id bigint)
returns void
language plpgsql
stable
security invoker
set search_path = public
as $$
declare
  v_pos  integer;
  v_nome text;
begin
  if not torneio_premiacao_iniciada(p_torneio_id) then
    return;
  end if;

  select l.posicao, j.nome into v_pos, v_nome
    from torneio_premios_lancados(p_torneio_id) l
    join jogadores j on j.id = l.jogador_id
   where l.valor_cent is distinct from coalesce((
           select (e ->> 'valor_cent')::bigint
             from jsonb_array_elements(torneio_premios_calculados(p_torneio_id)) e
            where (e ->> 'posicao')::integer = l.posicao), 0)
      or not exists (
           select 1 from torneio_resultados r
            where r.torneio_id = p_torneio_id and r.posicao = l.posicao and r.jogador_id = l.jogador_id)
   order by l.posicao
   limit 1;

  if found then
    raise exception 'PREMIO_JA_PAGO'
      using hint = format('Essa mudança altera o prêmio de %s (%sº), que já recebeu. Mude só as posições que ainda não receberam, ou desfaça a eliminação dele antes.', v_nome, v_pos);
  end if;
end;
$$;

-- Confere o que a confirmação mostrou ao diretor (p_esperados) com o que vai
-- ser pago (p_pagar), os dois [{ posicao, jogador_id, valor_cent }]: cada um a
-- pagar tem que estar na confirmação, e cada um da confirmação tem que estar a
-- pagar ou já pago igual (a mesma gravação de novo depois de uma queda de rede).
create or replace function public.torneio_conferir_premios_esperados(
  p_torneio_id bigint,
  p_pagar      jsonb,
  p_esperados  jsonb
)
returns void
language plpgsql
stable
security invoker
set search_path = public
as $$
declare
  e jsonb;
begin
  if jsonb_typeof(p_esperados) is distinct from 'array' then
    raise exception 'PAGAMENTO_MUDOU' using hint = 'Lista de prêmios inválida.';
  end if;

  for e in select value from jsonb_array_elements(p_pagar) loop
    if not exists (
      select 1 from jsonb_array_elements(p_esperados) x
       where jsonb_para_numero(x -> 'posicao') = (e ->> 'posicao')::numeric
         and jsonb_para_numero(x -> 'jogador_id') = (e ->> 'jogador_id')::numeric
         and jsonb_para_numero(x -> 'valor_cent') = (e ->> 'valor_cent')::numeric
    ) then
      raise exception 'PAGAMENTO_MUDOU' using hint = 'Os prêmios a pagar mudaram.';
    end if;
  end loop;

  for e in select value from jsonb_array_elements(p_esperados) loop
    if not exists (
      select 1 from jsonb_array_elements(p_pagar) x
       where (x ->> 'posicao')::numeric = jsonb_para_numero(e -> 'posicao')
         and (x ->> 'jogador_id')::numeric = jsonb_para_numero(e -> 'jogador_id')
         and (x ->> 'valor_cent')::numeric = jsonb_para_numero(e -> 'valor_cent')
    ) and not exists (
      select 1 from torneio_premios_lancados(p_torneio_id) l
       where l.posicao = jsonb_para_numero(e -> 'posicao')
         and l.jogador_id = jsonb_para_numero(e -> 'jogador_id')
         and l.valor_cent = jsonb_para_numero(e -> 'valor_cent')
    ) then
      raise exception 'PAGAMENTO_MUDOU' using hint = 'Os prêmios a pagar mudaram.';
    end if;
  end loop;
end;
$$;

-- Lança na conta o prêmio de uma posição (torneio aberto, já travado por quem
-- chama). Devolve { posicao, jogador_id, valor_cent } ou null se não há o que
-- lançar (sem jogador, sem valor em dinheiro ou já pago).
create or replace function public.torneio_lancar_premio(p_torneio_id bigint, p_posicao integer)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  t       torneios%rowtype;
  v_jog   bigint;
  v_nome  text;
  v_valor bigint;
  v_texto text;
  v_lista jsonb;
  p       jsonb;
begin
  select * into t from torneios where id = p_torneio_id;

  if not found or t.status <> 'aberto' then
    return null;
  end if;

  select jogador_id into v_jog from torneio_resultados where torneio_id = t.id and posicao = p_posicao;

  if v_jog is null or exists (select 1 from movimentacoes where torneio_id = t.id and premio_posicao = p_posicao) then
    return null;
  end if;

  v_lista := torneio_premios_calculados(t.id);
  select e into p from jsonb_array_elements(v_lista) e where (e ->> 'posicao')::integer = p_posicao;
  v_valor := coalesce((p ->> 'valor_cent')::bigint, 0);
  v_texto := nullif(p ->> 'texto', '');

  if v_valor <= 0 then
    return null;
  end if;

  if (select coalesce(sum((e ->> 'valor_cent')::bigint), 0) from jsonb_array_elements(v_lista) e)
     > torneio_premio_total_cent(t.id) then
    raise exception 'PREMIACAO_MAIOR_QUE_TOTAL' using hint = 'A premiação por posição soma mais que o prêmio total.';
  end if;

  if exists (select 1 from movimentacoes where torneio_id = t.id and jogador_id = v_jog and premio_posicao is not null) then
    raise exception 'PREMIO_JA_PAGO' using hint = 'Este jogador já recebeu prêmio neste torneio.';
  end if;

  v_nome := (select nome from jogadores where id = v_jog);

  if v_nome is null then
    raise exception 'JOGADOR_NAO_ENCONTRADO' using hint = 'Um premiado não existe mais no cadastro.';
  end if;

  perform set_config('poker.premio_pelo_torneio', 'sim', true);

  insert into movimentacoes
    (jogador_id, jogador, tipo, tipo_registro, valor, modalidade, torneio_id, pago, data, observacao, premio_posicao)
  values
    (v_jog, v_nome, 'Saída', 'Prêmio', round(v_valor / 100.0, 2), 'Torneio', t.id, false, now(),
     format('Prêmio %sº lugar - %s', p_posicao, t.nome) || coalesce(' (' || v_texto || ')', ''),
     p_posicao);

  perform set_config('poker.premio_pelo_torneio', '', true);

  return jsonb_build_object('posicao', p_posicao, 'jogador_id', v_jog, 'valor_cent', v_valor);
end;
$$;

-- 2. Gatilhos de proteção -------------------------------------------------------------

-- a) Prêmio já pago: o prêmio total fica fixo. Registro, rebuy, add-on (ou
--    desfazer um deles) mudariam o prêmio total ou a numeração das posições.
create or replace function public.bloquear_entrada_premiacao_iniciada()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  c_buyin constant text[] := array['Buy-in', 'Free', 'Buy-in Free', 'Buy-in Duplo', 'Buy-in Triplo'];
begin
  if tg_op = 'UPDATE'
     and new.torneio_id is not distinct from old.torneio_id
     and new.valor_prize is not distinct from old.valor_prize
     and new.tipo_registro is not distinct from old.tipo_registro then
    return new;
  end if;

  if tg_op in ('UPDATE', 'DELETE')
     and old.torneio_id is not null
     and old.tipo_registro is distinct from 'Prêmio'
     and (coalesce(old.valor_prize, 0) <> 0 or old.tipo_registro = any (c_buyin))
     and torneio_premiacao_iniciada(old.torneio_id) then
    raise exception 'PREMIACAO_INICIADA'
      using hint = 'O torneio já começou a pagar prêmios: as entradas não mudam mais.';
  end if;

  if tg_op in ('INSERT', 'UPDATE')
     and new.torneio_id is not null
     and new.tipo_registro is distinct from 'Prêmio'
     and (coalesce(new.valor_prize, 0) <> 0 or new.tipo_registro = any (c_buyin))
     and torneio_premiacao_iniciada(new.torneio_id) then
    raise exception 'PREMIACAO_INICIADA'
      using hint = 'O torneio já começou a pagar prêmios: não aceita mais registro, rebuy nem add-on.';
  end if;

  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

drop trigger if exists bloquear_entrada_premiacao_iniciada on public.movimentacoes;

create trigger bloquear_entrada_premiacao_iniciada
  before insert or update or delete on public.movimentacoes
  for each row execute function public.bloquear_entrada_premiacao_iniciada();

-- Prêmio pago com o torneio aberto só é lançado, mudado ou apagado pelas
-- funções do torneio (eliminar, classificação, desfazer). Assim nunca fica
-- prêmio sem colocação nem colocação paga sem prêmio. Depois de encerrado,
-- volta a valer o de sempre (desfazer pelo Histórico só apaga o lançamento).
create or replace function public.proteger_premio_pago_na_eliminacao()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if premio_pelo_torneio() then
    return case when tg_op = 'DELETE' then old else new end;
  end if;

  if tg_op in ('UPDATE', 'DELETE')
     and old.premio_posicao is not null
     and exists (select 1 from torneios where id = old.torneio_id and status = 'aberto')
     and (tg_op = 'DELETE'
          or new.valor is distinct from old.valor
          or new.jogador_id is distinct from old.jogador_id
          or new.premio_posicao is distinct from old.premio_posicao
          or new.torneio_id is distinct from old.torneio_id
          or new.tipo is distinct from old.tipo
          or new.tipo_registro is distinct from old.tipo_registro) then
    raise exception 'PREMIO_PAGO_NA_ELIMINACAO'
      using hint = 'Este prêmio foi pago na eliminação. Para desfazer, use Desfazer eliminação no Diretor ou Desfazer no Histórico (atualize a página antes).';
  end if;

  if tg_op in ('INSERT', 'UPDATE')
     and new.premio_posicao is not null
     and (tg_op = 'INSERT'
          or new.premio_posicao is distinct from old.premio_posicao
          or new.torneio_id is distinct from old.torneio_id)
     and exists (select 1 from torneios where id = new.torneio_id and status = 'aberto') then
    raise exception 'PREMIO_PAGO_NA_ELIMINACAO'
      using hint = 'Prêmio de torneio em andamento só é lançado pela eliminação ou pela Classificação do Diretor.';
  end if;

  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

drop trigger if exists proteger_premio_pago_na_eliminacao on public.movimentacoes;

create trigger proteger_premio_pago_na_eliminacao
  before insert or update or delete on public.movimentacoes
  for each row execute function public.proteger_premio_pago_na_eliminacao();

-- e) Colocação já paga (torneio aberto) não muda nem sai; outra pessoa não
--    entra na posição dela. Para mudar: desfazer a eliminação antes.
create or replace function public.proteger_colocacoes_pagas()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op in ('UPDATE', 'DELETE') and exists (
    select 1
      from movimentacoes m
      join torneios t on t.id = m.torneio_id and t.status = 'aberto'
     where m.torneio_id = old.torneio_id
       and m.premio_posicao = old.posicao
       and m.jogador_id = old.jogador_id
  ) and (tg_op = 'DELETE'
         or new.torneio_id is distinct from old.torneio_id
         or new.posicao is distinct from old.posicao
         or new.jogador_id is distinct from old.jogador_id) then
    raise exception 'COLOCACAO_PAGA'
      using hint = format('%s (%sº) já recebeu o prêmio desta colocação. Para mudar, desfaça a eliminação dele antes.', old.jogador, old.posicao);
  end if;

  if tg_op in ('INSERT', 'UPDATE') and exists (
    select 1
      from movimentacoes m
      join torneios t on t.id = m.torneio_id and t.status = 'aberto'
     where m.torneio_id = new.torneio_id
       and m.premio_posicao = new.posicao
       and m.jogador_id is distinct from new.jogador_id
  ) then
    raise exception 'COLOCACAO_PAGA'
      using hint = format('O prêmio do %sº lugar já foi pago a outro jogador. Para mudar, desfaça a eliminação dele antes.', new.posicao);
  end if;

  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

drop trigger if exists proteger_colocacoes_pagas on public.torneio_resultados;

create trigger proteger_colocacoes_pagas
  before insert or update or delete on public.torneio_resultados
  for each row execute function public.proteger_colocacoes_pagas();

-- a/b) Mudança na premiação do torneio depois do primeiro prêmio pago: o
--      total não muda e o valor de quem já recebeu também não.
create or replace function public.proteger_premios_pagos_torneio()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.status <> 'aberto' or old.status <> 'aberto' then
    return null;
  end if;

  if new.ajuste_premiacao is not distinct from old.ajuste_premiacao
     and new.premiacao_manual is not distinct from old.premiacao_manual
     and new.premiacao_estrutura_id is not distinct from old.premiacao_estrutura_id
     and new.arredondamento_premiacao is not distinct from old.arredondamento_premiacao then
    return null;
  end if;

  if not torneio_premiacao_iniciada(new.id) then
    return null;
  end if;

  if new.ajuste_premiacao is distinct from old.ajuste_premiacao then
    raise exception 'PREMIO_TOTAL_FIXO'
      using hint = 'O torneio já começou a pagar prêmios: o prêmio total não muda mais.';
  end if;

  perform torneio_conferir_premios_pagos(new.id);

  return null;
end;
$$;

drop trigger if exists proteger_premios_pagos_torneio on public.torneios;

create trigger proteger_premios_pagos_torneio
  after update on public.torneios
  for each row execute function public.proteger_premios_pagos_torneio();

-- Mesma regra ao mudar os percentuais de uma estrutura em uso.
create or replace function public.proteger_premios_pagos_estrutura()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_id bigint;
begin
  if new.percentuais is not distinct from old.percentuais then
    return null;
  end if;

  for v_id in
    select id from torneios
     where premiacao_estrutura_id = new.id
       and status = 'aberto'
       and case when jsonb_typeof(premiacao_manual) = 'array' then jsonb_array_length(premiacao_manual) = 0 else true end
  loop
    perform torneio_conferir_premios_pagos(v_id);
  end loop;

  return null;
end;
$$;

drop trigger if exists proteger_premios_pagos_estrutura on public.premiacao_estruturas;

create trigger proteger_premios_pagos_estrutura
  after update on public.premiacao_estruturas
  for each row execute function public.proteger_premios_pagos_estrutura();

-- 3. Eliminar pagando ------------------------------------------------------------
-- p_premios_esperados: o que a confirmação mostrou, [{ posicao, jogador_id,
--   valor_cent }]: o prêmio da posição do eliminado e o do campeão (quando ele
--   é definido agora). [] = a tela não esperava pagar nada.
-- Devolve { posicao, campeao_id, repetido?, pagos: [{ posicao, jogador_id, valor_cent }] }.

create or replace function public.eliminar_jogador_pagando(
  p_torneio_id        bigint,
  p_jogador_id        bigint,
  p_premios_esperados jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  t       torneios%rowtype;
  v_res   jsonb;
  v_pos   integer;
  v_pagar jsonb;
  v_pagos jsonb := '[]'::jsonb;
  v_lanc  jsonb;
  e       jsonb;
begin
  select * into t from torneios where id = p_torneio_id for update;

  if not found then
    raise exception 'TORNEIO_NAO_ENCONTRADO' using hint = 'O torneio não existe mais.';
  end if;

  v_res := eliminar_jogador_torneio(t.id, p_jogador_id);

  if t.status = 'aberto' then
    v_pos := (v_res ->> 'posicao')::integer;

    select coalesce(jsonb_agg(x order by (x ->> 'posicao')::integer desc), '[]'::jsonb) into v_pagar
      from jsonb_array_elements(torneio_premios_pendentes(t.id)) x
     where (x ->> 'posicao')::integer in (v_pos, 1);

    perform torneio_conferir_premios_esperados(t.id, v_pagar, coalesce(p_premios_esperados, '[]'::jsonb));

    for e in select value from jsonb_array_elements(v_pagar) loop
      v_lanc := torneio_lancar_premio(t.id, (e ->> 'posicao')::integer);
      if v_lanc is not null then
        v_pagos := v_pagos || jsonb_build_array(v_lanc);
      end if;
    end loop;
  end if;

  return v_res || jsonb_build_object('pagos', v_pagos);
end;
$$;

-- 4. Desfazer a eliminação (substitui a do sql/028) ---------------------------------
-- Torneio aberto: cancela junto o prêmio pago ao jogador e, se ele não era o
-- campeão, o do campeão (que também volta ao torneio). Recusa se alguém que
-- saiu depois dele já recebeu (desfazer de trás para frente) ou se um desses
-- prêmios já entrou num fechamento.
-- Devolve { posicao (a que foi tirada), repetido?, premios_cancelados }.

create or replace function public.desfazer_eliminacao_torneio(p_torneio_id bigint, p_jogador_id bigint)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  t           torneios%rowtype;
  v_pos       integer;
  v_bloq_pos  integer;
  v_bloq_nome text;
  v_cancelar  bigint[] := '{}';
  v_cancel    jsonb := '[]'::jsonb;
begin
  select * into t from torneios where id = p_torneio_id for update;

  if not found then
    raise exception 'TORNEIO_NAO_ENCONTRADO' using hint = 'O torneio não existe mais.';
  end if;

  if t.status = 'aberto' then
    select posicao into v_pos from torneio_resultados where torneio_id = t.id and jogador_id = p_jogador_id;

    if v_pos is not null then
      -- c) De trás para frente: quem saiu por último e já recebeu vem antes.
      if v_pos > 1 then
        select l.posicao, j.nome into v_bloq_pos, v_bloq_nome
          from torneio_premios_lancados(t.id) l
          join jogadores j on j.id = l.jogador_id
         where l.posicao > 1 and l.posicao < v_pos
         order by l.posicao
         limit 1;

        if found then
          raise exception 'DESFAZER_FORA_DE_ORDEM'
            using hint = format('%s (%sº) saiu depois e já recebeu o prêmio. Desfaça antes a eliminação de quem saiu por último (de trás para frente).', v_bloq_nome, v_bloq_pos);
        end if;
      end if;

      -- O prêmio dele e, se ele não era o campeão, o do campeão (que perde o 1º).
      select coalesce(array_agg(l.movimentacao_id), '{}'),
             coalesce(jsonb_agg(jsonb_build_object('posicao', l.posicao, 'jogador_id', l.jogador_id, 'valor_cent', l.valor_cent)), '[]'::jsonb)
        into v_cancelar, v_cancel
        from torneio_premios_lancados(t.id) l
       where (l.posicao = v_pos and l.jogador_id = p_jogador_id)
          or (v_pos > 1 and l.posicao = 1);

      -- d) Prêmio que já entrou num fechamento: reabrir a sessão antes.
      select j.nome into v_bloq_nome
        from movimentacoes m
        join jogadores j on j.id = m.jogador_id
       where m.id = any (v_cancelar) and m.sessao_finalizada_em is not null
       limit 1;

      if found then
        raise exception 'PREMIO_JA_FECHADO'
          using hint = format('%s já fez o fechamento com este prêmio. Reabra a sessão dele no Histórico (Sessões finalizadas) antes de desfazer.', v_bloq_nome);
      end if;

      if array_length(v_cancelar, 1) > 0 then
        perform set_config('poker.premio_pelo_torneio', 'sim', true);
        delete from movimentacoes where id = any (v_cancelar);
        perform set_config('poker.premio_pelo_torneio', '', true);
      end if;
    end if;
  end if;

  v_pos := torneio_remover_colocacao(t.id, p_jogador_id);

  return jsonb_build_object('posicao', v_pos, 'repetido', v_pos is null, 'premios_cancelados', v_cancel);
end;
$$;

-- 5. Desfazer um prêmio pelo Histórico -------------------------------------------
-- Prêmio pago na eliminação com o torneio aberto: desfaz a eliminação junto
-- (o jogador volta ao torneio). Senão: só apaga o lançamento, como antes (só
-- lançamento em aberto).
-- Devolve { ok, desfez_eliminacao, posicao?, jogador_id?, premios_cancelados?, repetido? }.

create or replace function public.desfazer_premio_torneio(p_movimentacao_id bigint)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  m   movimentacoes%rowtype;
  v_r jsonb;
begin
  select * into m from movimentacoes where id = p_movimentacao_id;

  if not found then
    return jsonb_build_object('ok', true, 'repetido', true, 'desfez_eliminacao', false);
  end if;

  if m.torneio_id is not null then
    perform 1 from torneios where id = m.torneio_id for update;
    -- Lido de novo com o torneio travado (outro aparelho pode ter mexido).
    select * into m from movimentacoes where id = p_movimentacao_id;
    if not found then
      return jsonb_build_object('ok', true, 'repetido', true, 'desfez_eliminacao', false);
    end if;
  end if;

  if m.tipo_registro is distinct from 'Prêmio' then
    raise exception 'NAO_E_PREMIO' using hint = 'Esta movimentação não é um prêmio de torneio.';
  end if;

  if m.premio_posicao is not null
     and exists (select 1 from torneios where id = m.torneio_id and status = 'aberto') then
    if not exists (
      select 1 from torneio_resultados
       where torneio_id = m.torneio_id and jogador_id = m.jogador_id and posicao = m.premio_posicao
    ) then
      raise exception 'PREMIO_PAGO_DIFERENTE'
        using hint = 'Este prêmio não confere com a classificação do torneio. Confira em Classificação.';
    end if;

    v_r := desfazer_eliminacao_torneio(m.torneio_id, m.jogador_id);

    return v_r || jsonb_build_object('ok', true, 'desfez_eliminacao', true, 'jogador_id', m.jogador_id);
  end if;

  if m.sessao_finalizada_em is not null then
    raise exception 'PREMIO_JA_FECHADO'
      using hint = 'Este prêmio já entrou num fechamento. Reabra a sessão do jogador no Histórico antes de desfazer.';
  end if;

  delete from movimentacoes where id = m.id;

  return jsonb_build_object('ok', true, 'desfez_eliminacao', false);
end;
$$;

-- 6. Classificação pagando --------------------------------------------------------
-- Igual a salvar_classificacao_torneio (sql/028) e, com o torneio aberto, paga
-- na hora as posições premiadas que ficaram com jogador e ainda não receberam.
-- p_premios_esperados: o que a confirmação mostrou ([] = nada a pagar).
-- Devolve { ok, total, pagos }.

create or replace function public.salvar_classificacao_pagando(
  p_torneio_id        bigint,
  p_resultados        jsonb,
  p_esperado          jsonb,
  p_rankings          jsonb,
  p_premios_esperados jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  t       torneios%rowtype;
  v_res   jsonb;
  v_pagar jsonb;
  v_pagos jsonb := '[]'::jsonb;
  v_lanc  jsonb;
  e       jsonb;
begin
  select * into t from torneios where id = p_torneio_id for update;

  if not found then
    raise exception 'TORNEIO_NAO_ENCONTRADO' using hint = 'O torneio não existe mais.';
  end if;

  v_res := salvar_classificacao_torneio(p_torneio_id, p_resultados, p_esperado, coalesce(p_rankings, '[]'::jsonb));

  if t.status = 'aberto' then
    v_pagar := torneio_premios_pendentes(t.id);

    perform torneio_conferir_premios_esperados(t.id, v_pagar, coalesce(p_premios_esperados, '[]'::jsonb));

    for e in select value from jsonb_array_elements(v_pagar) loop
      v_lanc := torneio_lancar_premio(t.id, (e ->> 'posicao')::integer);
      if v_lanc is not null then
        v_pagos := v_pagos || jsonb_build_array(v_lanc);
      end if;
    end loop;
  end if;

  return v_res || jsonb_build_object('pagos', v_pagos);
end;
$$;

-- 7. Encerrar (substitui a do sql/028): paga só o que ainda falta ------------------
-- Mesmos parâmetros e conferências. As posições já pagas na eliminação entram
-- na lista (p_premios_esperados) e em premios_pagos, mas não são lançadas de
-- novo. Devolve { ok, pagos (lançados agora), ja_pagos, nao_distribuido_cent, repetido? }.

create or replace function public.encerrar_torneio(
  p_torneio_id           bigint,
  p_premios_esperados    jsonb,
  p_nao_distribuido_cent bigint,
  p_chave                uuid
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  t         torneios%rowtype;
  v_total   bigint;
  v_lista   jsonb := '[]'::jsonb;
  v_pagos   jsonb := '[]'::jsonb;
  v_soma    bigint := 0;
  v_pago    bigint := 0;
  v_qtd     integer := 0;
  v_ja      integer := 0;
  v_pos     integer;
  v_valor   bigint;
  v_texto   text;
  v_jog     bigint;
  v_nome    text;
  p         jsonb;
begin
  if p_chave is null then
    raise exception 'Chave da operação ausente';
  end if;

  select * into t from torneios where id = p_torneio_id for update;

  if not found then
    raise exception 'TORNEIO_NAO_ENCONTRADO' using hint = 'O torneio não existe mais.';
  end if;

  if t.status = 'encerrado' or t.premios_pagos_em is not null then
    -- Mesma operação de novo (resposta perdida na rede): já foi encerrado.
    if t.chave_encerramento is not distinct from p_chave then
      return jsonb_build_object('ok', true, 'repetido', true);
    end if;
    raise exception 'TORNEIO_ENCERRADO' using hint = 'O torneio já foi encerrado.';
  end if;

  v_total := torneio_premio_total_cent(t.id);

  for p in select value from jsonb_array_elements(torneio_premios_calculados(t.id)) loop
    v_pos := (p ->> 'posicao')::integer;
    v_valor := (p ->> 'valor_cent')::bigint;
    v_texto := p ->> 'texto';

    if v_valor <= 0 and v_texto = '' then
      continue;
    end if;

    if (select count(*) from torneio_resultados where torneio_id = t.id and posicao = v_pos) > 1 then
      raise exception 'POSICAO_REPETIDA' using hint = format('Há mais de um jogador na %sª posição.', v_pos);
    end if;

    v_jog := (select jogador_id from torneio_resultados where torneio_id = t.id and posicao = v_pos);
    v_soma := v_soma + v_valor;

    v_lista := v_lista || jsonb_build_array(jsonb_build_object(
      'posicao', v_pos, 'jogador_id', v_jog, 'valor_cent', v_valor, 'texto', v_texto));

    if v_jog is not null then
      v_pago := v_pago + v_valor;
      v_pagos := v_pagos || jsonb_build_array(jsonb_build_object(
        'posicao', v_pos, 'jogador_id', v_jog, 'valor', round(v_valor / 100.0, 2), 'texto', nullif(v_texto, '')));
    end if;
  end loop;

  if v_soma > v_total then
    raise exception 'PREMIACAO_MAIOR_QUE_TOTAL' using hint = 'A premiação por posição soma mais que o prêmio total.';
  end if;

  if v_lista is distinct from coalesce(p_premios_esperados, '[]'::jsonb)
     or (v_total - v_pago) is distinct from p_nao_distribuido_cent then
    raise exception 'ENCERRAMENTO_MUDOU' using hint = 'A classificação, as entradas ou a premiação mudaram.';
  end if;

  -- Os prêmios pagos na eliminação têm que bater com o que vai ser gravado.
  if exists (
    select 1 from torneio_premios_lancados(t.id) l
     where not exists (
       select 1 from jsonb_array_elements(v_pagos) x
        where (x ->> 'posicao')::integer = l.posicao
          and (x ->> 'jogador_id')::bigint = l.jogador_id
          and round((x ->> 'valor')::numeric * 100)::bigint = l.valor_cent)
  ) then
    raise exception 'PREMIO_PAGO_DIFERENTE'
      using hint = 'Um prêmio pago na eliminação não confere com a classificação ou a premiação. Confira em Classificação.';
  end if;

  update torneios
     set status = 'encerrado',
         premios_pagos_em = now(),
         premios_pagos = v_pagos,
         chave_encerramento = p_chave
   where id = t.id;

  for p in select value from jsonb_array_elements(v_pagos) loop
    v_valor := round((p ->> 'valor')::numeric * 100)::bigint;
    v_pos := (p ->> 'posicao')::integer;

    if v_valor <= 0 then
      continue;
    end if;

    -- Já pago na eliminação.
    if exists (select 1 from movimentacoes where torneio_id = t.id and premio_posicao = v_pos) then
      v_ja := v_ja + 1;
      continue;
    end if;

    v_jog := (p ->> 'jogador_id')::bigint;
    v_nome := (select nome from jogadores where id = v_jog);

    if v_nome is null then
      raise exception 'JOGADOR_NAO_ENCONTRADO' using hint = 'Um premiado não existe mais no cadastro.';
    end if;

    insert into movimentacoes
      (jogador_id, jogador, tipo, tipo_registro, valor, modalidade, torneio_id, pago, data, observacao, premio_posicao)
    values
      (v_jog, v_nome, 'Saída', 'Prêmio', round(v_valor / 100.0, 2), 'Torneio', t.id, false, now(),
       format('Prêmio %sº lugar - %s', v_pos, t.nome)
         || coalesce(' (' || (p ->> 'texto') || ')', ''),
       v_pos);

    v_qtd := v_qtd + 1;
  end loop;

  return jsonb_build_object('ok', true, 'pagos', v_qtd, 'ja_pagos', v_ja, 'nao_distribuido_cent', v_total - v_pago);
end;
$$;

-- 8. Acesso: só usuários logados -----------------------------------------------------

do $$
declare f text;
begin
  foreach f in array array[
    'premio_pelo_torneio()',
    'torneio_premios_lancados(bigint)',
    'torneio_premiacao_iniciada(bigint)',
    'torneio_premios_pendentes(bigint)',
    'torneio_conferir_premios_pagos(bigint)',
    'torneio_conferir_premios_esperados(bigint, jsonb, jsonb)',
    'torneio_lancar_premio(bigint, integer)',
    'eliminar_jogador_pagando(bigint, bigint, jsonb)',
    'desfazer_eliminacao_torneio(bigint, bigint)',
    'desfazer_premio_torneio(bigint)',
    'salvar_classificacao_pagando(bigint, jsonb, jsonb, jsonb, jsonb)',
    'encerrar_torneio(bigint, jsonb, bigint, uuid)'
  ] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

notify pgrst, 'reload schema';

-- 9. Verificação: a tabela abaixo deve mostrar "sim" nas 3 linhas ----------------

select 'Coluna e índice do prêmio por posição' as item,
       case when exists (select 1 from information_schema.columns
                          where table_schema = 'public' and table_name = 'movimentacoes' and column_name = 'premio_posicao')
             and exists (select 1 from pg_indexes where schemaname = 'public' and indexname = 'movimentacoes_premio_posicao_unica')
            then 'sim' else 'não' end as ok
union all
select 'Funções do prêmio na eliminação',
       case when count(*) = 5 then 'sim' else 'não' end
  from pg_proc
 where pronamespace = 'public'::regnamespace
   and proname in ('eliminar_jogador_pagando', 'salvar_classificacao_pagando', 'desfazer_premio_torneio',
                   'torneio_lancar_premio', 'torneio_premios_pendentes')
union all
select 'Travas (entradas, prêmio pago, colocação paga, premiação)',
       case when count(*) = 5 then 'sim' else 'não' end
  from pg_trigger
 where not tgisinternal
   and tgname in ('bloquear_entrada_premiacao_iniciada', 'proteger_premio_pago_na_eliminacao', 'proteger_colocacoes_pagas',
                  'proteger_premios_pagos_torneio', 'proteger_premios_pagos_estrutura');
