-- Rodar uma vez no Supabase: SQL Editor > New query > colar > Run.
--
-- Diretor: encerramento do torneio, eliminações, classificação e ajustes do
-- prêmio (auditoria do Bloco 6b).
--
-- 1. Premiação calculada pelo banco, com a regra nova de arredondamento
--    ("maiores restos"): cada posição recebe o múltiplo inteiro da unidade
--    de arredondamento; as unidades que sobram vão para quem tem a maior
--    fração (no empate, a melhor posição); os centavos finais vão para o 1º.
--    A soma fica sempre igual ao prêmio total, nenhuma posição recebe mais
--    que a anterior e nenhum valor fica negativo. (A tela usa a mesma conta,
--    em js/torneio-stats.js.)
--
-- 2. encerrar_torneio: encerra e lança os prêmios numa gravação só. O banco
--    calcula o prêmio total e os valores de cada posição, confere com o que a
--    confirmação mostrou ao diretor (recusa "mudou" se a classificação, as
--    entradas ou a premiação mudaram enquanto a confirmação estava aberta),
--    usa a hora do servidor, grava quais posições foram pagas e não repete a
--    mesma chave de operação (queda de rede e "tentar de novo").
--
-- 3. Depois de encerrado, as colocações que receberam prêmio ficam travadas;
--    as demais continuam editáveis para completar o ranking. Prêmio total,
--    premiação por posição e estrutura também não mudam mais.
--
-- 4. eliminar_jogador_torneio / desfazer_eliminacao_torneio: a posição é
--    calculada pelo banco com o torneio travado (dois toques rápidos ou dois
--    aparelhos não dão mais a mesma posição a dois jogadores). Desfazer uma
--    eliminação do meio fecha o buraco. Uma inscrição nova (antes de haver
--    campeão) empurra os já eliminados uma posição para baixo. Posição
--    repetida passa a ser recusada pelo banco.
--
-- 5. salvar_classificacao_torneio: classificação e pontos do ranking numa
--    gravação só (antes apagava tudo e gravava de novo em 4 etapas: uma queda
--    no meio perdia a classificação inteira).
--
-- 6. salvar_premiacao_manual, ajustar_premio_torneio,
--    subtrair_premio_proxima_posicao e desfazer_ajuste_premiacao: conferem a
--    soma contra o prêmio total, recusam torneio encerrado e mudança feita em
--    outro aparelho, e os ajustes têm chave de operação (não duplicam).
--
-- 7. Estrutura de premiação: os percentuais precisam somar 100% e a estrutura
--    em uso por torneio aberto não pode ser excluída.
--
-- 8. ranking_publico também devolve o número de inscritos de cada torneio
--    (o ranking passa a contar os inscritos).
--
-- Acrescenta colunas, funções e gatilhos. Não altera nenhum dado existente.
-- Pode ser rodado de novo. Precisa do sql/014 (torneio_id bigint), sql/015
-- (jogador_id) e sql/021 (colunas do ajuste de próxima posição). Pode ser
-- rodado antes ou depois do sql/027.

-- 0. Colunas -------------------------------------------------------------------

alter table public.torneios add column if not exists premios_pagos jsonb;
alter table public.torneios add column if not exists chave_encerramento uuid;

alter table public.torneio_premiacao_ajustes add column if not exists chave_operacao uuid;
alter table public.torneio_premiacao_ajustes add column if not exists premiacao_nova jsonb;
alter table public.torneio_premiacao_ajustes add column if not exists premiacao_anterior jsonb;

create unique index if not exists torneio_premiacao_ajustes_chave_unica
  on public.torneio_premiacao_ajustes (chave_operacao)
  where chave_operacao is not null;

-- Uma posição por torneio. Conferida no fim de cada comando (deferrable), para
-- dar para trocar duas posições numa gravação só. Se o banco já tiver posições
-- repetidas, a regra não é criada e a verificação no fim deste arquivo avisa.
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'torneio_resultados_posicao_unica') then
    if exists (select 1 from public.torneio_resultados group by torneio_id, posicao having count(*) > 1) then
      raise warning 'Há posições repetidas em torneio_resultados: a regra de posição única não foi criada.';
    else
      alter table public.torneio_resultados
        add constraint torneio_resultados_posicao_unica unique (torneio_id, posicao)
        deferrable initially immediate;
    end if;
  end if;
end $$;

-- 1. Premiação calculada pelo banco ---------------------------------------------

-- Prêmio total em centavos: soma do prêmio de cada entrada + ajustes.
create or replace function public.torneio_premio_total_cent(p_torneio_id bigint)
returns bigint
language sql
stable
security invoker
set search_path = public
as $$
  select (
    coalesce((select sum(round(coalesce(m.valor_prize, 0) * 100))
                from movimentacoes m where m.torneio_id = p_torneio_id), 0)
    + coalesce((select round(coalesce(t.ajuste_premiacao, 0) * 100)
                  from torneios t where t.id = p_torneio_id), 0)
  )::bigint;
$$;

-- Número lido de um valor jsonb (número ou texto numérico); senão null.
create or replace function public.jsonb_para_numero(p jsonb)
returns numeric
language sql
immutable
set search_path = public
as $$
  select case
    when jsonb_typeof(p) = 'number' then (p #>> '{}')::numeric
    when jsonb_typeof(p) = 'string' and btrim(p #>> '{}') ~ '^-?[0-9]+(\.[0-9]+)?$' then btrim(p #>> '{}')::numeric
    else null
  end;
$$;

-- Valores da estrutura em centavos, pela regra dos maiores restos.
create or replace function public.premiacao_valores_estrutura(
  p_total_cent     bigint,
  p_percentuais    jsonb,
  p_arredondamento numeric
)
returns bigint[]
language plpgsql
immutable
set search_path = public
as $$
declare
  v_bp      bigint[] := '{}';
  v_unid    bigint[] := '{}';
  v_resto   bigint[] := '{}';
  v_valores bigint[] := '{}';
  v_soma    bigint := 0;
  v_u       bigint;
  v_den     bigint;
  v_faltam  bigint;
  v_pct     numeric;
  v_n       integer;
  v_num     bigint;
  i         integer;
  e         jsonb;
begin
  if jsonb_typeof(p_percentuais) is distinct from 'array' then
    return '{}';
  end if;

  for e in select value from jsonb_array_elements(p_percentuais) loop
    v_pct := jsonb_para_numero(e);
    v_bp := v_bp || (case when v_pct > 0 then round(v_pct * 100) else 0 end)::bigint;
  end loop;

  v_n := coalesce(array_length(v_bp, 1), 0);
  if v_n = 0 then
    return '{}';
  end if;

  select coalesce(sum(b), 0) into v_soma from unnest(v_bp) b;

  if coalesce(p_total_cent, 0) <= 0 or v_soma <= 0 then
    return array_fill(0::bigint, array[v_n]);
  end if;

  v_u := greatest(round(coalesce(p_arredondamento, 0) * 100), 0)::bigint;
  if v_u = 0 then
    v_u := 1;
  end if;
  v_den := v_soma * v_u;

  for i in 1..v_n loop
    v_num := p_total_cent * v_bp[i];
    v_unid := v_unid || (v_num / v_den);
    v_resto := v_resto || (v_num % v_den);
  end loop;

  select (p_total_cent / v_u) - coalesce(sum(x), 0) into v_faltam from unnest(v_unid) x;

  -- Unidades que sobraram: maior resto primeiro; no empate, a melhor posição.
  for i in
    select k from generate_subscripts(v_resto, 1) k
    order by v_resto[k] desc, k
    limit greatest(v_faltam, 0)
  loop
    v_unid[i] := v_unid[i] + 1;
  end loop;

  for i in 1..v_n loop
    v_valores := v_valores || (v_unid[i] * v_u);
  end loop;

  v_valores[1] := v_valores[1] + (p_total_cent % v_u);

  return v_valores;
end;
$$;

-- Premiação de cada posição: [{ posicao, valor_cent, texto }]. A premiação
-- manual do torneio quando houver; senão a estrutura arredondada.
create or replace function public.torneio_premios_calculados(p_torneio_id bigint)
returns jsonb
language plpgsql
stable
security invoker
set search_path = public
as $$
declare
  t         torneios%rowtype;
  v_pct     jsonb;
  v_valores bigint[];
  v_lista   jsonb := '[]'::jsonb;
  e         jsonb;
  i         integer := 0;
begin
  select * into t from torneios where id = p_torneio_id;

  if not found then
    return '[]'::jsonb;
  end if;

  if jsonb_typeof(t.premiacao_manual) = 'array' and jsonb_array_length(t.premiacao_manual) > 0 then
    for e in select value from jsonb_array_elements(t.premiacao_manual) loop
      i := i + 1;
      v_lista := v_lista || jsonb_build_array(jsonb_build_object(
        'posicao', i,
        'valor_cent', greatest(coalesce(round(jsonb_para_numero(e -> 'valor') * 100), 0), 0)::bigint,
        'texto', regexp_replace(coalesce(e ->> 'texto', ''), '^\s+|\s+$', '', 'g')
      ));
    end loop;
    return v_lista;
  end if;

  select percentuais into v_pct from premiacao_estruturas where id = t.premiacao_estrutura_id;

  if v_pct is null then
    return '[]'::jsonb;
  end if;

  v_valores := premiacao_valores_estrutura(torneio_premio_total_cent(t.id), v_pct, t.arredondamento_premiacao);

  for i in 1..coalesce(array_length(v_valores, 1), 0) loop
    v_lista := v_lista || jsonb_build_array(jsonb_build_object('posicao', i, 'valor_cent', v_valores[i], 'texto', ''));
  end loop;

  return v_lista;
end;
$$;

-- Soma em centavos de uma premiação manual ([{ valor, texto }]).
create or replace function public.premiacao_manual_soma_cent(p jsonb)
returns bigint
language sql
immutable
set search_path = public
as $$
  select case when jsonb_typeof(p) = 'array'
    then coalesce((select sum(greatest(coalesce(round(jsonb_para_numero(e -> 'valor') * 100), 0), 0))
                     from jsonb_array_elements(p) e), 0)::bigint
    else 0::bigint
  end;
$$;

-- 2. Jogadores do torneio --------------------------------------------------------

create or replace function public.torneio_inscritos(p_torneio_id bigint)
returns setof bigint
language sql
stable
security invoker
set search_path = public
as $$
  select distinct m.jogador_id
    from movimentacoes m
   where m.torneio_id = p_torneio_id
     and m.jogador_id is not null
     and m.tipo_registro in ('Buy-in', 'Free', 'Buy-in Free', 'Buy-in Duplo', 'Buy-in Triplo');
$$;

-- Inscritos que ainda não foram eliminados (sem colocação maior que 1).
create or replace function public.torneio_restantes(p_torneio_id bigint)
returns integer
language sql
stable
security invoker
set search_path = public
as $$
  select count(*)::integer
    from torneio_inscritos(p_torneio_id) i(jogador_id)
   where not exists (
     select 1 from torneio_resultados r
      where r.torneio_id = p_torneio_id and r.jogador_id = i.jogador_id and r.posicao > 1
   );
$$;

-- 3. Colocações premiadas travadas depois do encerramento ---------------------------
-- As posições pagas ficam em torneios.premios_pagos. Torneio encerrado antes
-- deste arquivo: trava a colocação de quem recebeu lançamento de Prêmio.

create or replace function public.torneio_colocacoes_travadas(p_torneio_id bigint)
returns table (posicao integer, jogador_id bigint)
language sql
stable
security invoker
set search_path = public
as $$
  select (e ->> 'posicao')::integer, (e ->> 'jogador_id')::bigint
    from torneios t, jsonb_array_elements(t.premios_pagos) e
   where t.id = p_torneio_id
     and t.status = 'encerrado'
     and jsonb_typeof(t.premios_pagos) = 'array'
  union
  select r.posicao, r.jogador_id
    from torneios t
    join torneio_resultados r on r.torneio_id = t.id
   where t.id = p_torneio_id
     and t.status = 'encerrado'
     and t.premios_pagos is null
     and exists (
       select 1 from movimentacoes m
        where m.torneio_id = t.id and m.tipo_registro = 'Prêmio' and m.jogador_id = r.jogador_id
     );
$$;

create or replace function public.proteger_colocacoes_premiadas()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op in ('UPDATE', 'DELETE') and exists (
    select 1 from torneio_colocacoes_travadas(old.torneio_id) c
     where c.posicao = old.posicao and c.jogador_id is not distinct from old.jogador_id
  ) then
    if tg_op = 'DELETE'
       or new.torneio_id is distinct from old.torneio_id
       or new.posicao is distinct from old.posicao
       or new.jogador_id is distinct from old.jogador_id then
      raise exception 'COLOCACAO_PREMIADA' using hint = 'Esta colocação recebeu prêmio e o torneio já foi encerrado.';
    end if;
  end if;

  if tg_op in ('INSERT', 'UPDATE') and exists (
    select 1 from torneio_colocacoes_travadas(new.torneio_id) c where c.posicao = new.posicao
  ) and not (
    tg_op = 'UPDATE'
    and new.torneio_id is not distinct from old.torneio_id
    and new.posicao is not distinct from old.posicao
    and new.jogador_id is not distinct from old.jogador_id
  ) then
    raise exception 'COLOCACAO_PREMIADA' using hint = 'Esta colocação recebeu prêmio e o torneio já foi encerrado.';
  end if;

  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

drop trigger if exists proteger_colocacoes_premiadas on public.torneio_resultados;

create trigger proteger_colocacoes_premiadas
  before insert or update or delete on public.torneio_resultados
  for each row execute function public.proteger_colocacoes_premiadas();

-- Torneio encerrado: prêmio total, premiação e estrutura não mudam mais.
create or replace function public.proteger_premiacao_encerrada()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if old.status = 'encerrado' and (
       new.ajuste_premiacao is distinct from old.ajuste_premiacao
    or new.premiacao_manual is distinct from old.premiacao_manual
    or new.premiacao_estrutura_id is distinct from old.premiacao_estrutura_id
    or new.arredondamento_premiacao is distinct from old.arredondamento_premiacao
    or new.premios_pagos is distinct from old.premios_pagos
    or new.premios_pagos_em is distinct from old.premios_pagos_em
  ) then
    raise exception 'TORNEIO_ENCERRADO' using hint = 'O torneio já foi encerrado.';
  end if;
  return new;
end;
$$;

drop trigger if exists proteger_premiacao_encerrada on public.torneios;

create trigger proteger_premiacao_encerrada
  before update on public.torneios
  for each row execute function public.proteger_premiacao_encerrada();

-- 4. Encerrar o torneio ------------------------------------------------------------
-- p_premios_esperados: o que a confirmação mostrou, na ordem das posições,
--   só as posições com prêmio (valor ou texto):
--   [{ posicao, jogador_id (null = sem jogador), valor_cent, texto }]
-- p_nao_distribuido_cent: prêmio total − soma paga, mostrado ao diretor.
-- Devolve { ok, pagos, nao_distribuido_cent, repetido? }.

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

  update torneios
     set status = 'encerrado',
         premios_pagos_em = now(),
         premios_pagos = v_pagos,
         chave_encerramento = p_chave
   where id = t.id;

  for p in select value from jsonb_array_elements(v_pagos) loop
    v_valor := round((p ->> 'valor')::numeric * 100)::bigint;
    if v_valor <= 0 then
      continue;
    end if;

    v_jog := (p ->> 'jogador_id')::bigint;
    v_nome := (select nome from jogadores where id = v_jog);

    if v_nome is null then
      raise exception 'JOGADOR_NAO_ENCONTRADO' using hint = 'Um premiado não existe mais no cadastro.';
    end if;

    insert into movimentacoes
      (jogador_id, jogador, tipo, tipo_registro, valor, modalidade, torneio_id, pago, data, observacao)
    values
      (v_jog, v_nome, 'Saída', 'Prêmio', round(v_valor / 100.0, 2), 'Torneio', t.id, false, now(),
       format('Prêmio %sº lugar - %s', p ->> 'posicao', t.nome)
         || coalesce(' (' || (p ->> 'texto') || ')', ''));

    v_qtd := v_qtd + 1;
  end loop;

  return jsonb_build_object('ok', true, 'pagos', v_qtd, 'nao_distribuido_cent', v_total - v_pago);
end;
$$;

-- 5. Eliminação ------------------------------------------------------------------

-- Tira a colocação do jogador. Com o torneio aberto, os eliminados depois
-- dele sobem uma posição para fechar o buraco, e o campeão automático deixa
-- de valer quando volta a haver mais de um jogador. Devolve a posição tirada.
create or replace function public.torneio_remover_colocacao(p_torneio_id bigint, p_jogador_id bigint)
returns integer
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_pos    integer;
  v_status text;
begin
  select status into v_status from torneios where id = p_torneio_id;

  delete from torneio_resultados
   where torneio_id = p_torneio_id and jogador_id = p_jogador_id
  returning posicao into v_pos;

  if v_pos is null or v_status = 'encerrado' then
    return v_pos;
  end if;

  if v_pos > 1 then
    update torneio_resultados
       set posicao = posicao + 1
     where torneio_id = p_torneio_id and posicao > 1 and posicao < v_pos;
  end if;

  if torneio_restantes(p_torneio_id) > 1 then
    delete from torneio_resultados where torneio_id = p_torneio_id and posicao = 1;
  end if;

  return v_pos;
end;
$$;

-- Pior colocação ainda livre (de N até 2). Sobrou um jogador: ele é o campeão.
-- Devolve { posicao, campeao_id, repetido? }.
create or replace function public.eliminar_jogador_torneio(p_torneio_id bigint, p_jogador_id bigint)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  t         torneios%rowtype;
  v_pos     integer;
  v_n       integer;
  v_campeao bigint;
begin
  select * into t from torneios where id = p_torneio_id for update;

  if not found then
    raise exception 'TORNEIO_NAO_ENCONTRADO' using hint = 'O torneio não existe mais.';
  end if;

  if not exists (select 1 from torneio_inscritos(t.id) i(jogador_id) where i.jogador_id = p_jogador_id) then
    raise exception 'NAO_INSCRITO' using hint = 'O jogador não fez o registro (buy-in) neste torneio.';
  end if;

  -- Já tem colocação (outro aparelho, ou resposta perdida na rede).
  select posicao into v_pos from torneio_resultados where torneio_id = t.id and jogador_id = p_jogador_id;
  if found then
    return jsonb_build_object('posicao', v_pos, 'repetido', true);
  end if;

  select count(*) into v_n from torneio_inscritos(t.id);

  select max(k) into v_pos
    from generate_series(2, v_n) k
   where not exists (select 1 from torneio_resultados r where r.torneio_id = t.id and r.posicao = k);

  if v_pos is null then
    raise exception 'SEM_COLOCACAO_LIVRE' using hint = 'Todas as colocações já foram preenchidas.';
  end if;

  insert into torneio_resultados (torneio_id, jogador_id, jogador, posicao)
  values (t.id, p_jogador_id, (select nome from jogadores where id = p_jogador_id), v_pos);

  if not exists (select 1 from torneio_resultados where torneio_id = t.id and posicao = 1)
     and torneio_restantes(t.id) = 1 then
    select i.jogador_id into v_campeao
      from torneio_inscritos(t.id) i(jogador_id)
     where not exists (
       select 1 from torneio_resultados r
        where r.torneio_id = t.id and r.jogador_id = i.jogador_id and r.posicao > 1
     );

    insert into torneio_resultados (torneio_id, jogador_id, jogador, posicao)
    values (t.id, v_campeao, (select nome from jogadores where id = v_campeao), 1)
    on conflict (torneio_id, jogador_id) do update set posicao = 1;
  end if;

  return jsonb_build_object('posicao', v_pos, 'campeao_id', v_campeao);
end;
$$;

-- Devolve { posicao (a que foi tirada), repetido? }.
create or replace function public.desfazer_eliminacao_torneio(p_torneio_id bigint, p_jogador_id bigint)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_pos integer;
begin
  perform 1 from torneios where id = p_torneio_id for update;

  if not found then
    raise exception 'TORNEIO_NAO_ENCONTRADO' using hint = 'O torneio não existe mais.';
  end if;

  v_pos := torneio_remover_colocacao(p_torneio_id, p_jogador_id);

  return jsonb_build_object('posicao', v_pos, 'repetido', v_pos is null);
end;
$$;

-- Inscrição tardia: quem já foi eliminado termina atrás do jogador novo, então
-- desce uma posição. Inscrição apagada (sem colocação): sobem de volta. Só com
-- o torneio aberto e ainda sem campeão (depois disso a inscrição é correção e
-- a classificação é ajustada à mão).
create or replace function public.ajustar_colocacoes_por_inscricao()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  c_buyin constant text[] := array['Buy-in', 'Free', 'Buy-in Free', 'Buy-in Duplo', 'Buy-in Triplo'];
  v_mov   movimentacoes%rowtype := case when tg_op = 'DELETE' then old else new end;
begin
  if v_mov.torneio_id is null or v_mov.jogador_id is null or not (v_mov.tipo_registro = any (c_buyin)) then
    return null;
  end if;

  if not exists (select 1 from torneios where id = v_mov.torneio_id and status = 'aberto')
     or exists (select 1 from torneio_resultados where torneio_id = v_mov.torneio_id and posicao = 1) then
    return null;
  end if;

  -- Ainda tem outro buy-in do mesmo jogador: a quantidade de inscritos não mudou.
  if exists (
    select 1 from movimentacoes
     where torneio_id = v_mov.torneio_id and jogador_id = v_mov.jogador_id
       and tipo_registro = any (c_buyin) and id <> v_mov.id
  ) then
    return null;
  end if;

  if exists (select 1 from torneio_resultados where torneio_id = v_mov.torneio_id and jogador_id = v_mov.jogador_id) then
    return null;
  end if;

  if tg_op = 'INSERT' then
    update torneio_resultados set posicao = posicao + 1
     where torneio_id = v_mov.torneio_id and posicao > 1;
  elsif not exists (select 1 from torneio_resultados where torneio_id = v_mov.torneio_id and posicao = 2) then
    update torneio_resultados set posicao = posicao - 1
     where torneio_id = v_mov.torneio_id and posicao > 1;
  end if;

  return null;
end;
$$;

drop trigger if exists ajustar_colocacoes_por_inscricao on public.movimentacoes;

create trigger ajustar_colocacoes_por_inscricao
  after insert or delete on public.movimentacoes
  for each row execute function public.ajustar_colocacoes_por_inscricao();

-- 6. Classificação + pontos do ranking ------------------------------------------
-- p_resultados: a classificação completa desejada
--   [{ jogador_id, posicao, eliminado_por_id }]
-- p_esperado: a classificação que a tela leu ao abrir, [{ jogador_id, posicao }]
--   (recusa "mudou" se outro aparelho mexeu nesse meio tempo).
-- p_rankings: [{ ranking_id, conta, ajuste }].

create or replace function public.salvar_classificacao_torneio(
  p_torneio_id bigint,
  p_resultados jsonb,
  p_esperado   jsonb,
  p_rankings   jsonb default '[]'::jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_atual jsonb;
  v_esper jsonb;
  e       jsonb;
  v_jog   bigint;
  v_elim  bigint;
  v_pos   numeric;
  v_ids   bigint[] := '{}';
  v_posis integer[] := '{}';
  v_rank  bigint;
begin
  if jsonb_typeof(p_resultados) is distinct from 'array' then
    raise exception 'POSICAO_INVALIDA' using hint = 'Classificação inválida.';
  end if;

  perform 1 from torneios where id = p_torneio_id for update;

  if not found then
    raise exception 'TORNEIO_NAO_ENCONTRADO' using hint = 'O torneio não existe mais.';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object('jogador_id', jogador_id, 'posicao', posicao) order by jogador_id), '[]'::jsonb)
    into v_atual
    from torneio_resultados where torneio_id = p_torneio_id;

  select coalesce(jsonb_agg(jsonb_build_object('jogador_id', (x ->> 'jogador_id')::bigint, 'posicao', (x ->> 'posicao')::integer)
                            order by (x ->> 'jogador_id')::bigint), '[]'::jsonb)
    into v_esper
    from jsonb_array_elements(coalesce(p_esperado, '[]'::jsonb)) x;

  -- Recusa se outro aparelho mudou desde que a tela abriu, a não ser que já
  -- esteja igual ao pedido (mesma gravação de novo depois de uma queda de rede).
  if v_atual is distinct from v_esper and v_atual is distinct from (
    select coalesce(jsonb_agg(jsonb_build_object('jogador_id', (jsonb_para_numero(x -> 'jogador_id'))::bigint,
                                                 'posicao', jsonb_para_numero(x -> 'posicao'))
                              order by (jsonb_para_numero(x -> 'jogador_id'))::bigint), '[]'::jsonb)
      from jsonb_array_elements(p_resultados) x
  ) then
    raise exception 'CLASSIFICACAO_MUDOU' using hint = 'A classificação mudou em outro aparelho.';
  end if;

  for e in select value from jsonb_array_elements(p_resultados) loop
    v_jog := (jsonb_para_numero(e -> 'jogador_id'))::bigint;
    v_pos := jsonb_para_numero(e -> 'posicao');
    v_elim := (jsonb_para_numero(e -> 'eliminado_por_id'))::bigint;

    if v_pos is null or v_pos <> trunc(v_pos) or v_pos < 1 or v_pos > 100000 then
      raise exception 'POSICAO_INVALIDA' using hint = 'A colocação tem que ser um número inteiro a partir de 1.';
    end if;

    if v_jog is null or not exists (select 1 from jogadores where id = v_jog) then
      raise exception 'JOGADOR_NAO_ENCONTRADO' using hint = 'Um jogador da classificação não existe mais.';
    end if;

    if v_jog = any (v_ids) or v_pos::integer = any (v_posis) then
      raise exception 'POSICAO_REPETIDA' using hint = 'Cada posição deve ter um jogador só.';
    end if;

    if v_elim is not null and (v_elim = v_jog or not exists (select 1 from jogadores where id = v_elim)) then
      v_elim := null;
    end if;

    v_ids := v_ids || v_jog;
    v_posis := v_posis || v_pos::integer;
  end loop;

  -- Troca de posições numa gravação só: a regra de posição única é conferida no fim.
  set constraints all deferred;

  delete from torneio_resultados
   where torneio_id = p_torneio_id and not (jogador_id = any (v_ids));

  for e in select value from jsonb_array_elements(p_resultados) loop
    v_jog := (jsonb_para_numero(e -> 'jogador_id'))::bigint;
    v_pos := jsonb_para_numero(e -> 'posicao');
    v_elim := (jsonb_para_numero(e -> 'eliminado_por_id'))::bigint;
    if v_elim = v_jog or not exists (select 1 from jogadores where id = v_elim) then
      v_elim := null;
    end if;

    -- Nome e código de quem eliminou vão juntos (gatilho sincronizar_eliminado_por, sql/015).
    update torneio_resultados
       set posicao = v_pos::integer,
           eliminado_por_id = v_elim,
           eliminado_por = (select nome from jogadores where id = v_elim)
     where torneio_id = p_torneio_id and jogador_id = v_jog
       and (posicao is distinct from v_pos::integer or eliminado_por_id is distinct from v_elim);

    if not exists (select 1 from torneio_resultados where torneio_id = p_torneio_id and jogador_id = v_jog) then
      insert into torneio_resultados (torneio_id, jogador_id, jogador, posicao, eliminado_por_id, eliminado_por)
      values (p_torneio_id, v_jog, (select nome from jogadores where id = v_jog), v_pos::integer, v_elim,
              (select nome from jogadores where id = v_elim));
    end if;
  end loop;

  set constraints all immediate;

  for e in select value from jsonb_array_elements(coalesce(p_rankings, '[]'::jsonb)) loop
    v_rank := (jsonb_para_numero(e -> 'ranking_id'))::bigint;
    if v_rank is null or not exists (select 1 from rankings where id = v_rank) then
      continue;
    end if;

    if coalesce((e ->> 'conta')::boolean, false) then
      insert into ranking_torneios (ranking_id, torneio_id, ajuste_pontos)
      values (v_rank, p_torneio_id, coalesce(jsonb_para_numero(e -> 'ajuste'), 0))
      on conflict (ranking_id, torneio_id) do update set ajuste_pontos = excluded.ajuste_pontos;
    else
      delete from ranking_torneios where ranking_id = v_rank and torneio_id = p_torneio_id;
    end if;
  end loop;

  return jsonb_build_object('ok', true, 'total', coalesce(array_length(v_ids, 1), 0));
end;
$$;

-- 7. Premiação por posição e ajustes do prêmio -------------------------------------

-- Confere e normaliza uma premiação manual: [{ valor, texto }].
create or replace function public.premiacao_manual_normalizada(p jsonb)
returns jsonb
language plpgsql
immutable
set search_path = public
as $$
declare
  e       jsonb;
  v_valor numeric;
  v_texto text;
  v_lista jsonb := '[]'::jsonb;
begin
  if p is null or jsonb_typeof(p) = 'null' then
    return null;
  end if;

  if jsonb_typeof(p) <> 'array' then
    raise exception 'VALOR_AJUSTE_INVALIDO' using hint = 'Premiação inválida.';
  end if;

  for e in select value from jsonb_array_elements(p) loop
    v_valor := coalesce(jsonb_para_numero(e -> 'valor'), 0);
    v_texto := nullif(btrim(coalesce(e ->> 'texto', '')), '');

    if v_valor < 0 or v_valor > 1000000 or v_valor <> round(v_valor, 2) or length(coalesce(v_texto, '')) > 60 then
      raise exception 'VALOR_AJUSTE_INVALIDO' using hint = 'Valor de posição inválido.';
    end if;

    v_lista := v_lista || jsonb_build_array(jsonb_build_object('valor', v_valor, 'texto', v_texto));
  end loop;

  return case when jsonb_array_length(v_lista) = 0 then null else v_lista end;
end;
$$;

-- p_esperada: a premiação manual que a tela leu (null = seguia a estrutura).
create or replace function public.salvar_premiacao_manual(
  p_torneio_id bigint,
  p_premiacao  jsonb,
  p_esperada   jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  t      torneios%rowtype;
  v_nova jsonb;
begin
  select * into t from torneios where id = p_torneio_id for update;

  if not found then
    raise exception 'TORNEIO_NAO_ENCONTRADO' using hint = 'O torneio não existe mais.';
  end if;

  if t.status = 'encerrado' then
    raise exception 'TORNEIO_ENCERRADO' using hint = 'O torneio já foi encerrado.';
  end if;

  v_nova := premiacao_manual_normalizada(p_premiacao);

  -- Mesma gravação de novo (resposta perdida na rede): já está salva.
  if t.premiacao_manual is not distinct from v_nova then
    return jsonb_build_object('ok', true, 'premiacao_manual', v_nova, 'repetido', true);
  end if;

  if t.premiacao_manual is distinct from p_esperada
     and not (t.premiacao_manual is null and jsonb_typeof(p_esperada) = 'null') then
    raise exception 'PREMIACAO_MUDOU' using hint = 'A premiação mudou em outro aparelho.';
  end if;

  if premiacao_manual_soma_cent(v_nova) > torneio_premio_total_cent(t.id) then
    raise exception 'PREMIACAO_MAIOR_QUE_TOTAL' using hint = 'A soma das posições passa do prêmio total.';
  end if;

  update torneios set premiacao_manual = v_nova where id = t.id;

  return jsonb_build_object('ok', true, 'premiacao_manual', v_nova);
end;
$$;

-- Soma (valor > 0) ou subtrai (valor < 0) do prêmio total.
-- p_proxima_posicao (só ao somar): a premiação atual vira manual e ganha uma
-- posição a mais com o valor. Devolve { id, repetido? }.
create or replace function public.ajustar_premio_torneio(
  p_torneio_id      bigint,
  p_valor           numeric,
  p_observacao      text,
  p_proxima_posicao boolean,
  p_chave           uuid
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  t          torneios%rowtype;
  v_id       bigint;
  v_obs      text := nullif(btrim(coalesce(p_observacao, '')), '');
  v_total    bigint;
  v_novo     bigint;
  v_manual   jsonb;
  v_proxima  boolean := coalesce(p_proxima_posicao, false);
  e          jsonb;
begin
  if p_chave is null then
    raise exception 'Chave da operação ausente';
  end if;

  select id into v_id from torneio_premiacao_ajustes where chave_operacao = p_chave;
  if found then
    return jsonb_build_object('id', v_id, 'repetido', true);
  end if;

  if p_valor is null or p_valor = 0 or abs(p_valor) > 1000000 or p_valor <> round(p_valor, 2)
     or (v_proxima and p_valor < 0) then
    raise exception 'VALOR_AJUSTE_INVALIDO' using hint = 'Valor do ajuste inválido.';
  end if;

  if v_obs is null then
    raise exception 'OBSERVACAO_OBRIGATORIA' using hint = 'Informe a observação.';
  end if;

  select * into t from torneios where id = p_torneio_id for update;

  if not found then
    raise exception 'TORNEIO_NAO_ENCONTRADO' using hint = 'O torneio não existe mais.';
  end if;

  if t.status = 'encerrado' then
    raise exception 'TORNEIO_ENCERRADO' using hint = 'O torneio já foi encerrado.';
  end if;

  select id into v_id from torneio_premiacao_ajustes where chave_operacao = p_chave;
  if found then
    return jsonb_build_object('id', v_id, 'repetido', true);
  end if;

  v_total := torneio_premio_total_cent(t.id);
  v_novo := v_total + round(p_valor * 100)::bigint;

  if v_novo < 0 then
    raise exception 'PREMIO_NEGATIVO' using hint = 'O prêmio total ficaria negativo.';
  end if;

  if v_proxima then
    v_manual := '[]'::jsonb;
    for e in select value from jsonb_array_elements(torneio_premios_calculados(t.id)) loop
      v_manual := v_manual || jsonb_build_array(jsonb_build_object(
        'valor', round((e ->> 'valor_cent')::bigint / 100.0, 2), 'texto', nullif(e ->> 'texto', '')));
    end loop;
    v_manual := v_manual || jsonb_build_array(jsonb_build_object('valor', p_valor, 'texto', null));
  else
    v_manual := t.premiacao_manual;
  end if;

  if premiacao_manual_soma_cent(v_manual) > v_novo then
    raise exception 'PREMIACAO_MAIOR_QUE_TOTAL' using hint = 'A premiação por posição passaria do prêmio total.';
  end if;

  update torneios
     set ajuste_premiacao = coalesce(ajuste_premiacao, 0) + p_valor,
         premiacao_manual = v_manual
   where id = t.id;

  insert into torneio_premiacao_ajustes
    (torneio_id, valor, observacao, chave_operacao, premiacao_anterior, premiacao_nova)
  values
    (t.id, p_valor, v_obs, p_chave,
     case when v_proxima then t.premiacao_manual end,
     case when v_proxima then v_manual end)
  returning id into v_id;

  return jsonb_build_object('id', v_id);
end;
$$;

-- Subtrair "premiando a próxima posição": o prêmio total não muda; o valor sai
-- da estrutura (recalculada sobre o restante) e vira o prêmio da posição
-- seguinte. Devolve { id, premiacao_manual, repetido? }.
create or replace function public.subtrair_premio_proxima_posicao(
  p_torneio_id bigint,
  p_valor      numeric,
  p_observacao text,
  p_chave      uuid
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  t         torneios%rowtype;
  v_id      bigint;
  v_obs     text := nullif(btrim(coalesce(p_observacao, '')), '');
  v_pct     jsonb;
  v_n       integer;
  v_total   bigint;
  v_cent    bigint;
  v_valores bigint[];
  v_manual  jsonb := '[]'::jsonb;
  i         integer;
begin
  if p_chave is null then
    raise exception 'Chave da operação ausente';
  end if;

  select id into v_id from torneio_premiacao_ajustes where chave_operacao = p_chave;
  if found then
    return jsonb_build_object('id', v_id, 'repetido', true);
  end if;

  if p_valor is null or p_valor <= 0 or p_valor > 1000000 or p_valor <> round(p_valor, 2) then
    raise exception 'VALOR_AJUSTE_INVALIDO' using hint = 'Valor do ajuste inválido.';
  end if;

  if v_obs is null then
    raise exception 'OBSERVACAO_OBRIGATORIA' using hint = 'Informe a observação.';
  end if;

  select * into t from torneios where id = p_torneio_id for update;

  if not found then
    raise exception 'TORNEIO_NAO_ENCONTRADO' using hint = 'O torneio não existe mais.';
  end if;

  if t.status = 'encerrado' then
    raise exception 'TORNEIO_ENCERRADO' using hint = 'O torneio já foi encerrado.';
  end if;

  select id into v_id from torneio_premiacao_ajustes where chave_operacao = p_chave;
  if found then
    return jsonb_build_object('id', v_id, 'repetido', true);
  end if;

  select percentuais into v_pct from premiacao_estruturas where id = t.premiacao_estrutura_id;
  v_n := case when jsonb_typeof(v_pct) = 'array' then jsonb_array_length(v_pct) else 0 end;

  if v_n = 0 then
    raise exception 'SEM_ESTRUTURA_PREMIACAO' using hint = 'O torneio não tem estrutura de premiação.';
  end if;

  if exists (
    select 1 from torneio_premiacao_ajustes
     where torneio_id = t.id and valor_proxima is not null and proxima_posicao = v_n + 1
  ) then
    raise exception 'SUBTRACAO_JA_EXISTE' using hint = 'Já existe uma subtração para a próxima posição.';
  end if;

  v_total := torneio_premio_total_cent(t.id);
  v_cent := round(p_valor * 100)::bigint;

  if v_cent >= v_total then
    raise exception 'VALOR_MAIOR_QUE_PREMIO' using hint = 'O valor tem que ser menor que o prêmio total.';
  end if;

  v_valores := premiacao_valores_estrutura(v_total - v_cent, v_pct, t.arredondamento_premiacao) || v_cent;

  for i in 1..array_length(v_valores, 1) loop
    v_manual := v_manual || jsonb_build_array(jsonb_build_object('valor', round(v_valores[i] / 100.0, 2), 'texto', null));
  end loop;

  update torneios set premiacao_manual = v_manual where id = t.id;

  insert into torneio_premiacao_ajustes
    (torneio_id, valor, observacao, proxima_posicao, valor_proxima, premiacao_anterior, premiacao_nova, chave_operacao)
  values
    (t.id, 0, v_obs, v_n + 1, p_valor, t.premiacao_manual, v_manual, p_chave)
  returning id into v_id;

  return jsonb_build_object('id', v_id, 'premiacao_manual', v_manual);
end;
$$;

-- Desfaz um ajuste (troca a do sql/021). Ajuste que mudou a premiação por
-- posição volta a premiação de antes dele, mas só se ninguém mexeu nela depois
-- (senão recusa "mudou", em vez de apagar as alterações feitas depois).
create or replace function public.desfazer_ajuste_premiacao(p_ajuste_id bigint)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  a        torneio_premiacao_ajustes%rowtype;
  t        torneios%rowtype;
  v_novo   bigint;
  v_manual jsonb;
begin
  select * into a from torneio_premiacao_ajustes where id = p_ajuste_id;

  if not found then
    raise exception 'AJUSTE_NAO_ENCONTRADO' using hint = 'O ajuste não existe mais (já foi desfeito).';
  end if;

  select * into t from torneios where id = a.torneio_id for update;

  if not found then
    raise exception 'TORNEIO_NAO_ENCONTRADO' using hint = 'O torneio não existe mais.';
  end if;

  if t.status = 'encerrado' then
    raise exception 'TORNEIO_ENCERRADO' using hint = 'O torneio já foi encerrado.';
  end if;

  -- Outro aparelho desfez enquanto este esperava a trava.
  select * into a from torneio_premiacao_ajustes where id = p_ajuste_id;

  if not found then
    raise exception 'AJUSTE_NAO_ENCONTRADO' using hint = 'O ajuste não existe mais (já foi desfeito).';
  end if;

  if a.premiacao_nova is not null and t.premiacao_manual is distinct from a.premiacao_nova then
    raise exception 'PREMIACAO_MUDOU' using hint = 'A premiação por posição mudou depois deste ajuste.';
  end if;

  v_novo := torneio_premio_total_cent(t.id) - round(coalesce(a.valor, 0) * 100)::bigint;

  if v_novo < 0 then
    raise exception 'PREMIO_NEGATIVO' using hint = 'O prêmio total ficaria negativo.';
  end if;

  v_manual := case
    when a.premiacao_nova is not null or a.valor_proxima is not null then a.premiacao_anterior
    else t.premiacao_manual
  end;

  if premiacao_manual_soma_cent(v_manual) > v_novo then
    raise exception 'PREMIACAO_MAIOR_QUE_TOTAL' using hint = 'Sem este ajuste a premiação por posição passaria do prêmio total.';
  end if;

  delete from torneio_premiacao_ajustes where id = a.id;

  update torneios
     set ajuste_premiacao = coalesce(ajuste_premiacao, 0) - coalesce(a.valor, 0),
         premiacao_manual = v_manual
   where id = t.id;
end;
$$;

-- 8. Estrutura de premiação ------------------------------------------------------

create or replace function public.validar_estrutura_premiacao()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  e      jsonb;
  v_pct  numeric;
  v_soma numeric := 0;
begin
  if jsonb_typeof(new.percentuais) is distinct from 'array' or jsonb_array_length(new.percentuais) = 0 then
    raise exception 'PERCENTUAIS_INVALIDOS' using hint = 'Informe os percentuais.';
  end if;

  for e in select value from jsonb_array_elements(new.percentuais) loop
    v_pct := jsonb_para_numero(e);
    if v_pct is null or v_pct <= 0 or v_pct > 100 then
      raise exception 'PERCENTUAIS_INVALIDOS' using hint = 'Cada percentual tem que ser maior que zero.';
    end if;
    v_soma := v_soma + v_pct;
  end loop;

  if abs(v_soma - 100) > 0.01 then
    raise exception 'PERCENTUAIS_INVALIDOS' using hint = 'A soma dos percentuais tem que ser 100%.';
  end if;

  return new;
end;
$$;

drop trigger if exists validar_estrutura_premiacao on public.premiacao_estruturas;

create trigger validar_estrutura_premiacao
  before insert or update of percentuais on public.premiacao_estruturas
  for each row execute function public.validar_estrutura_premiacao();

create or replace function public.bloquear_exclusao_estrutura_premiacao()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if exists (
    select 1 from torneios
     where premiacao_estrutura_id = old.id and coalesce(status, '') <> 'encerrado'
  ) then
    raise exception 'ESTRUTURA_PREMIACAO_EM_USO' using hint = 'Há torneio aberto usando esta estrutura.';
  end if;
  return old;
end;
$$;

drop trigger if exists bloquear_exclusao_estrutura_premiacao on public.premiacao_estruturas;

create trigger bloquear_exclusao_estrutura_premiacao
  before delete on public.premiacao_estruturas
  for each row execute function public.bloquear_exclusao_estrutura_premiacao();

-- 9. Ranking público: devolve também o número de inscritos de cada torneio ----------

create or replace function public.ranking_publico(p_token uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'ranking', jsonb_build_object(
      'nome', r.nome,
      'data_inicio', r.data_inicio,
      'data_fim', r.data_fim,
      'ativo', r.ativo,
      'pontos_base', r.pontos_base,
      'pontos_por_jogador', r.pontos_por_jogador,
      'pontos_participacao', r.pontos_participacao,
      'participacao_tipo', r.participacao_tipo,
      'percentuais', r.percentuais
    ),
    'vinculos', coalesce((
      select jsonb_agg(jsonb_build_object('torneio_id', v.torneio_id::text, 'ajuste_pontos', v.ajuste_pontos))
      from ranking_torneios v
      where v.ranking_id = r.id
    ), '[]'::jsonb),
    'resultados', coalesce((
      select jsonb_agg(jsonb_build_object('torneio_id', tr.torneio_id::text, 'jogador', tr.jogador, 'posicao', tr.posicao))
      from torneio_resultados tr
      where tr.torneio_id in (select v.torneio_id from ranking_torneios v where v.ranking_id = r.id)
    ), '[]'::jsonb),
    'ajustes', coalesce((
      select jsonb_agg(jsonb_build_object('jogador', a.jogador, 'pontos', a.pontos))
      from ranking_ajustes a
      where a.ranking_id = r.id
    ), '[]'::jsonb),
    'torneios', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', t.id::text, 'nome', t.nome, 'criado_em', t.criado_em,
        'jogadores', (select count(*) from torneio_inscritos(t.id))
      ))
      from torneios t
      where t.id in (select v.torneio_id from ranking_torneios v where v.ranking_id = r.id)
    ), '[]'::jsonb)
  )
  from rankings r
  where p_token is not null and r.token_publico = p_token;
$$;

-- 10. Acesso: só usuários logados (o ranking público continua liberado) -------------

do $$
declare f text;
begin
  foreach f in array array[
    'torneio_premio_total_cent(bigint)',
    'jsonb_para_numero(jsonb)',
    'premiacao_valores_estrutura(bigint, jsonb, numeric)',
    'torneio_premios_calculados(bigint)',
    'premiacao_manual_soma_cent(jsonb)',
    'torneio_inscritos(bigint)',
    'torneio_restantes(bigint)',
    'torneio_colocacoes_travadas(bigint)',
    'encerrar_torneio(bigint, jsonb, bigint, uuid)',
    'torneio_remover_colocacao(bigint, bigint)',
    'eliminar_jogador_torneio(bigint, bigint)',
    'desfazer_eliminacao_torneio(bigint, bigint)',
    'salvar_classificacao_torneio(bigint, jsonb, jsonb, jsonb)',
    'premiacao_manual_normalizada(jsonb)',
    'salvar_premiacao_manual(bigint, jsonb, jsonb)',
    'ajustar_premio_torneio(bigint, numeric, text, boolean, uuid)',
    'subtrair_premio_proxima_posicao(bigint, numeric, text, uuid)',
    'desfazer_ajuste_premiacao(bigint)'
  ] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

revoke all on function public.ranking_publico(uuid) from public;
grant execute on function public.ranking_publico(uuid) to anon, authenticated;

notify pgrst, 'reload schema';

-- 11. Verificação: a tabela abaixo deve mostrar "sim" nas 3 linhas ----------------

select 'Funções do encerramento' as item,
       case when count(*) = 8 then 'sim' else 'não' end as ok
  from pg_proc
 where pronamespace = 'public'::regnamespace
   and proname in ('encerrar_torneio', 'eliminar_jogador_torneio', 'desfazer_eliminacao_torneio',
                   'salvar_classificacao_torneio', 'salvar_premiacao_manual', 'ajustar_premio_torneio',
                   'subtrair_premio_proxima_posicao', 'torneio_premios_calculados')
union all
select 'Travas (colocações premiadas, premiação encerrada, estrutura)',
       case when count(*) = 5 then 'sim' else 'não' end
  from pg_trigger
 where not tgisinternal
   and tgname in ('proteger_colocacoes_premiadas', 'proteger_premiacao_encerrada', 'ajustar_colocacoes_por_inscricao',
                  'validar_estrutura_premiacao', 'bloquear_exclusao_estrutura_premiacao')
union all
select 'Posição única por torneio (se "não": há posições repetidas para corrigir)',
       case when exists (select 1 from pg_constraint where conname = 'torneio_resultados_posicao_unica') then 'sim' else 'não' end;
