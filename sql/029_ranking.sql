-- Rodar uma vez no Supabase: SQL Editor > New query > colar > Run.
--
-- Ranking (auditoria do Bloco 7: Rankings e Ranking público).
--
-- 1. Ranking público sem nome completo: mostra o apelido do jogador ou, sem
--    apelido, o primeiro nome com a inicial do sobrenome ("João S."). Se dois
--    jogadores ficarem com o mesmo nome curto, acrescenta mais iniciais
--    ("João S. P.") e, em último caso, um número ("João S. (2)"). O nome
--    completo nunca sai do banco pelo link público. Também deixa de mandar a
--    data e hora de cada torneio (a página não usava) e manda os ajustes
--    manuais já somados por jogador.
--
-- 2. ranking_publico_versao: o link público confere a cada minuto só uma
--    "impressão digital" do placar (32 letras) e baixa o placar inteiro
--    apenas quando algo mudou. Antes baixava tudo a cada minuto.
--
-- 3. salvar_torneios_ranking: "Torneios" do ranking numa gravação só. Antes a
--    tela apagava todos os vínculos e gravava de novo: uma queda de rede no
--    meio deixava o ranking sem nenhum torneio, e o que o Diretor tinha
--    vinculado enquanto a janela estava aberta era apagado. Agora grava só o
--    que mudou e recusa ("mudou") se outro aparelho alterou os vínculos.
--
-- 4. lancar_ajuste_ranking: ajuste manual de pontos com chave de operação
--    (duplo clique ou queda de rede não lança duas vezes), pontos inteiros
--    de -100.000 a 100.000 e ligado ao jogador pelo código.
--
-- 5. Regras dos rankings no banco: distribuição por posição só com números
--    maiores que zero e até 100; pontos sem valor negativo; participação em %
--    até 100; fim do período não antes do início. Rankings antigos que já
--    estejam fora da regra continuam funcionando (a verificação no fim avisa).
--
-- Acrescenta uma coluna, funções e regras. Não altera nenhum dado existente.
-- Pode ser rodado de novo. Precisa do sql/015 (jogador_id) e do sql/028
-- (torneio_inscritos, jsonb_para_numero).

-- 0. Chave do ajuste manual ----------------------------------------------------

alter table public.ranking_ajustes add column if not exists chave_operacao uuid;

create unique index if not exists ranking_ajustes_chave_operacao_unica
  on public.ranking_ajustes (chave_operacao)
  where chave_operacao is not null;

-- 1. Nome público do jogador ---------------------------------------------------
-- p_nivel 1: apelido; sem apelido, "Primeiro S." (inicial do último sobrenome,
--            sem contar "Filho", "Neto", "Júnior"... quando há outro antes).
-- p_nivel 2: mais detalhe para desempatar dois nomes iguais: "Apelido S." ou
--            "Primeiro M. S." (iniciais de todos os sobrenomes).
-- "da", "de", "do", "das", "dos" e "e" não contam como sobrenome.
-- Apelido igual ao nome completo conta como sem apelido.

create or replace function public.nome_publico_jogador(p_nome text, p_apelido text, p_nivel integer default 1)
returns text
language plpgsql
immutable
set search_path = public
as $$
declare
  v_nome       text := btrim(regexp_replace(coalesce(p_nome, ''), '\s+', ' ', 'g'));
  v_apelido    text := nullif(btrim(regexp_replace(coalesce(p_apelido, ''), '\s+', ' ', 'g')), '');
  v_partes     text[];
  v_sobrenomes text[] := '{}';
  v_ultimo     text;
  v_iniciais   text := '';
  i            integer;
begin
  if v_apelido is not null and lower(v_apelido) = lower(v_nome) then
    v_apelido := null;
  end if;

  if v_nome = '' then
    return coalesce(v_apelido, 'Jogador');
  end if;

  v_partes := regexp_split_to_array(v_nome, ' ');

  for i in 2 .. coalesce(array_length(v_partes, 1), 1) loop
    if lower(v_partes[i]) not in ('da', 'das', 'de', 'do', 'dos', 'e') then
      v_sobrenomes := v_sobrenomes || v_partes[i];
      v_iniciais := v_iniciais || ' ' || upper(left(v_partes[i], 1)) || '.';
    end if;
  end loop;

  for i in reverse coalesce(array_length(v_sobrenomes, 1), 0) .. 1 loop
    if lower(v_sobrenomes[i]) not in ('filho', 'filha', 'neto', 'neta', 'junior', 'júnior', 'jr', 'jr.', 'sobrinho', 'sobrinha') then
      v_ultimo := v_sobrenomes[i];
      exit;
    end if;
  end loop;

  v_ultimo := coalesce(v_ultimo, v_sobrenomes[array_length(v_sobrenomes, 1)]);

  if coalesce(p_nivel, 1) <= 1 then
    if v_apelido is not null then
      return v_apelido;
    end if;
    return v_partes[1] || coalesce(' ' || upper(left(v_ultimo, 1)) || '.', '');
  end if;

  if v_apelido is not null then
    return v_apelido || coalesce(' ' || upper(left(v_ultimo, 1)) || '.', '');
  end if;

  return v_partes[1] || v_iniciais;
end;
$$;

-- 2. Placar do link público --------------------------------------------------
-- ranking_publico_dados: o placar (só para as duas funções abaixo).
-- Agrupa pelo código do jogador; o nome que sai é o nome público, único
-- dentro do ranking. Listas em ordem fixa (a impressão digital não muda se
-- os dados não mudaram).

create or replace function public.ranking_publico_dados(p_token uuid)
returns jsonb
language sql
stable
security invoker
set search_path = public, pg_temp
as $$
  with r as (
    select * from rankings where p_token is not null and token_publico = p_token
  ),
  vinc as (
    select v.torneio_id, v.ajuste_pontos
      from ranking_torneios v join r on r.id = v.ranking_id
  ),
  res as (
    select tr.torneio_id, tr.jogador_id, tr.posicao
      from torneio_resultados tr
     where tr.torneio_id in (select torneio_id from vinc)
  ),
  aj as (
    select a.jogador_id, sum(a.pontos) as pontos
      from ranking_ajustes a join r on r.id = a.ranking_id
     group by a.jogador_id
  ),
  jog as (
    select j.id,
           nome_publico_jogador(j.nome, j.apelido, 1) as n1,
           nome_publico_jogador(j.nome, j.apelido, 2) as n2
      from jogadores j
     where j.id in (select jogador_id from res union select jogador_id from aj)
  ),
  nivel as (
    select id, case when count(*) over (partition by lower(n1)) = 1 then n1 else n2 end as base
      from jog
  ),
  numerado as (
    select id, base, row_number() over (partition by lower(base) order by id) as k
      from nivel
  ),
  nomes as (
    select id, case when k = 1 then base else base || ' (' || k || ')' end as nome
      from numerado
  )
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
      select jsonb_agg(jsonb_build_object('torneio_id', v.torneio_id::text, 'ajuste_pontos', v.ajuste_pontos) order by v.torneio_id)
        from vinc v
    ), '[]'::jsonb),
    'resultados', coalesce((
      select jsonb_agg(jsonb_build_object('torneio_id', x.torneio_id::text, 'jogador', n.nome, 'posicao', x.posicao)
                       order by x.torneio_id, x.posicao, x.jogador_id)
        from res x join nomes n on n.id = x.jogador_id
    ), '[]'::jsonb),
    'ajustes', coalesce((
      select jsonb_agg(jsonb_build_object('jogador', n.nome, 'pontos', a.pontos) order by a.jogador_id)
        from aj a join nomes n on n.id = a.jogador_id
    ), '[]'::jsonb),
    'torneios', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', t.id::text, 'nome', t.nome,
               'jogadores', (select count(*) from torneio_inscritos(t.id))
             ) order by t.id)
        from torneios t
       where t.id in (select torneio_id from vinc)
    ), '[]'::jsonb)
  )
  from r;
$$;

-- O placar com a sua impressão digital (campo "versao").
create or replace function public.ranking_publico(p_token uuid)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select d || jsonb_build_object('versao', md5(d::text))
    from (select ranking_publico_dados(p_token) as d) x
   where d is not null;
$$;

-- Só a impressão digital (null: o link não existe ou foi desativado).
create or replace function public.ranking_publico_versao(p_token uuid)
returns text
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select md5(d::text)
    from (select ranking_publico_dados(p_token) as d) x
   where d is not null;
$$;

-- 3. Torneios do ranking -----------------------------------------------------
-- p_vinculos: os torneios que devem contar, [{ torneio_id, ajuste }]
-- p_esperado: os vínculos que a tela leu ao abrir a janela (mesmo formato).
-- Recusa "mudou" se outro aparelho mexeu nesse meio tempo, a não ser que já
-- esteja igual ao pedido (mesma gravação de novo depois de uma queda de rede).

create or replace function public.salvar_torneios_ranking(
  p_ranking_id bigint,
  p_vinculos   jsonb,
  p_esperado   jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  e          jsonb;
  v_tor      numeric;
  v_aj       numeric;
  v_desejado jsonb;
  v_atual    jsonb;
  v_esper    jsonb;
begin
  if jsonb_typeof(p_vinculos) is distinct from 'array' then
    raise exception 'VINCULOS_INVALIDOS' using hint = 'Lista de torneios inválida.';
  end if;

  perform 1 from rankings where id = p_ranking_id for update;

  if not found then
    raise exception 'RANKING_NAO_ENCONTRADO' using hint = 'O ranking não existe mais.';
  end if;

  for e in select value from jsonb_array_elements(p_vinculos) loop
    v_tor := jsonb_para_numero(e -> 'torneio_id');
    v_aj := coalesce(jsonb_para_numero(e -> 'ajuste'), 0);

    if v_tor is null or v_tor <> trunc(v_tor) or not exists (select 1 from torneios where id = v_tor::bigint) then
      raise exception 'TORNEIO_NAO_ENCONTRADO' using hint = 'Um dos torneios não existe mais.';
    end if;

    if v_aj <> trunc(v_aj) or abs(v_aj) > 1000000 then
      raise exception 'AJUSTE_PONTOS_INVALIDO' using hint = 'Ajuste do torneio: número inteiro de -1.000.000 a 1.000.000.';
    end if;
  end loop;

  -- Torneio repetido na lista: vale o último.
  select coalesce(jsonb_agg(jsonb_build_object('torneio_id', t, 'ajuste', a) order by t), '[]'::jsonb)
    into v_desejado
    from (
      select distinct on (t) t, a
        from (
          select (jsonb_para_numero(x.value -> 'torneio_id'))::bigint as t,
                 coalesce(jsonb_para_numero(x.value -> 'ajuste'), 0) as a,
                 x.ordinality as o
            from jsonb_array_elements(p_vinculos) with ordinality x
        ) s
       order by t, o desc
    ) d;

  select coalesce(jsonb_agg(jsonb_build_object('torneio_id', torneio_id, 'ajuste', ajuste_pontos) order by torneio_id), '[]'::jsonb)
    into v_atual
    from ranking_torneios
   where ranking_id = p_ranking_id;

  select coalesce(jsonb_agg(jsonb_build_object('torneio_id', t, 'ajuste', a) order by t), '[]'::jsonb)
    into v_esper
    from (
      select (jsonb_para_numero(x -> 'torneio_id'))::bigint as t, coalesce(jsonb_para_numero(x -> 'ajuste'), 0) as a
        from jsonb_array_elements(coalesce(p_esperado, '[]'::jsonb)) x
    ) s;

  if v_atual is distinct from v_esper and v_atual is distinct from v_desejado then
    raise exception 'VINCULOS_MUDOU' using hint = 'Os torneios deste ranking mudaram em outro aparelho.';
  end if;

  -- Remove só o que a tela desmarcou (um vínculo criado agora por outro
  -- aparelho, que esta gravação não viu, fica).
  delete from ranking_torneios
   where ranking_id = p_ranking_id
     and torneio_id in (select (x ->> 'torneio_id')::bigint from jsonb_array_elements(v_atual) x)
     and torneio_id not in (select (x ->> 'torneio_id')::bigint from jsonb_array_elements(v_desejado) x);

  insert into ranking_torneios (ranking_id, torneio_id, ajuste_pontos)
  select p_ranking_id, (x ->> 'torneio_id')::bigint, (x ->> 'ajuste')::numeric
    from jsonb_array_elements(v_desejado) x
  on conflict (ranking_id, torneio_id) do update
    set ajuste_pontos = excluded.ajuste_pontos
  where ranking_torneios.ajuste_pontos is distinct from excluded.ajuste_pontos;

  return jsonb_build_object('ok', true, 'total', jsonb_array_length(v_desejado));
end;
$$;

-- 4. Ajuste manual de pontos ----------------------------------------------------
-- p_pontos: inteiro diferente de zero, de -100.000 a 100.000.
-- p_motivo: opcional (até 120 letras).

create or replace function public.lancar_ajuste_ranking(
  p_ranking_id bigint,
  p_jogador_id bigint,
  p_pontos     numeric,
  p_motivo     text,
  p_chave      uuid
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_id     bigint;
  v_motivo text := left(nullif(btrim(coalesce(p_motivo, '')), ''), 120);
begin
  if p_chave is null then
    raise exception 'Chave da operação ausente';
  end if;

  if p_pontos is null or p_pontos = 0 or p_pontos <> trunc(p_pontos) or abs(p_pontos) > 100000 then
    raise exception 'PONTOS_AJUSTE_INVALIDOS' using hint = 'Pontos: número inteiro diferente de zero, de -100.000 a 100.000.';
  end if;

  if not exists (select 1 from rankings where id = p_ranking_id) then
    raise exception 'RANKING_NAO_ENCONTRADO' using hint = 'O ranking não existe mais.';
  end if;

  if not exists (select 1 from jogadores where id = p_jogador_id) then
    raise exception 'JOGADOR_NAO_ENCONTRADO' using hint = 'O jogador não existe mais.';
  end if;

  -- Mesma operação de novo (resposta perdida na rede): já foi gravada.
  select id into v_id from ranking_ajustes where chave_operacao = p_chave;
  if found then
    return jsonb_build_object('ajuste_id', v_id, 'repetido', true);
  end if;

  begin
    -- O nome (espelho) é preenchido pelo gatilho sincronizar_jogador (sql/015).
    insert into ranking_ajustes (ranking_id, jogador_id, jogador, pontos, motivo, chave_operacao)
    values (p_ranking_id, p_jogador_id, '', p_pontos, v_motivo, p_chave)
    returning id into v_id;
  exception when unique_violation then
    -- Dois envios da mesma chave ao mesmo tempo: o outro gravou primeiro.
    select id into v_id from ranking_ajustes where chave_operacao = p_chave;
    if v_id is null then raise; end if;
    return jsonb_build_object('ajuste_id', v_id, 'repetido', true);
  end;

  return jsonb_build_object('ajuste_id', v_id);
end;
$$;

-- 5. Regras dos rankings -----------------------------------------------------

create or replace function public.ranking_percentuais_validos(p jsonb)
returns boolean
language sql
immutable
set search_path = public
as $$
  select case
    when p is null or jsonb_typeof(p) <> 'array' then false
    when jsonb_array_length(p) not between 1 and 200 then false
    else not exists (
      select 1
        from (
          select case when jsonb_typeof(x) = 'number' then (x #>> '{}')::numeric end as v
            from jsonb_array_elements(p) x
        ) s
       where v is null or v <= 0 or v > 100
    )
  end;
$$;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'rankings_percentuais_validos') then
    alter table public.rankings
      add constraint rankings_percentuais_validos
      check (public.ranking_percentuais_validos(percentuais)) not valid;
  end if;

  if not exists (select 1 from pg_constraint where conname = 'rankings_valores_validos') then
    alter table public.rankings
      add constraint rankings_valores_validos
      check (
        pontos_base >= 0 and pontos_por_jogador >= 0 and pontos_participacao >= 0
        and (participacao_tipo is distinct from 'percentual' or pontos_participacao <= 100)
        and (data_inicio is null or data_fim is null or data_fim >= data_inicio)
      ) not valid;
  end if;

  -- Confere os rankings que já existem. Se algum estiver fora da regra, a
  -- regra continua valendo para o que for gravado daqui em diante.
  begin
    alter table public.rankings validate constraint rankings_percentuais_validos;
  exception when check_violation then null;
  end;

  begin
    alter table public.rankings validate constraint rankings_valores_validos;
  exception when check_violation then null;
  end;
end $$;

-- 6. Acesso -------------------------------------------------------------------
-- Visitante (link público): só ranking_publico e ranking_publico_versao.

do $$
declare f text;
begin
  foreach f in array array[
    'nome_publico_jogador(text, text, integer)',
    'ranking_publico_dados(uuid)'
  ] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
  end loop;

  foreach f in array array[
    'salvar_torneios_ranking(bigint, jsonb, jsonb)',
    'lancar_ajuste_ranking(bigint, bigint, numeric, text, uuid)',
    'ranking_percentuais_validos(jsonb)'
  ] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

revoke all on function public.ranking_publico(uuid) from public;
revoke all on function public.ranking_publico_versao(uuid) from public;
grant execute on function public.ranking_publico(uuid) to anon, authenticated;
grant execute on function public.ranking_publico_versao(uuid) to anon, authenticated;

notify pgrst, 'reload schema';

-- 7. Verificação: a tabela abaixo deve mostrar "sim" nas 4 linhas ----------------
-- (a 4ª pode mostrar "não": quer dizer que um ranking antigo tem algum valor fora
-- da regra; ele continua funcionando, mas ao configurar será preciso corrigir.)

select 'Funções do ranking' as item,
       case when count(*) = 7 then 'sim' else 'não' end as ok
  from pg_proc
 where pronamespace = 'public'::regnamespace
   and proname in ('nome_publico_jogador', 'ranking_publico_dados', 'ranking_publico', 'ranking_publico_versao',
                   'salvar_torneios_ranking', 'lancar_ajuste_ranking', 'ranking_percentuais_validos')
union all
select 'Visitante só vê o placar do link público',
       case when has_function_privilege('anon', 'public.ranking_publico(uuid)', 'execute')
             and has_function_privilege('anon', 'public.ranking_publico_versao(uuid)', 'execute')
             and not has_function_privilege('anon', 'public.ranking_publico_dados(uuid)', 'execute')
             and not has_function_privilege('anon', 'public.nome_publico_jogador(text, text, integer)', 'execute')
             and not has_function_privilege('anon', 'public.salvar_torneios_ranking(bigint, jsonb, jsonb)', 'execute')
             and not has_function_privilege('anon', 'public.lancar_ajuste_ranking(bigint, bigint, numeric, text, uuid)', 'execute')
            then 'sim' else 'não' end
union all
select 'Chave do ajuste manual',
       case when exists (select 1 from pg_indexes where schemaname = 'public' and indexname = 'ranking_ajustes_chave_operacao_unica')
            then 'sim' else 'não' end
union all
select 'Regras conferidas em todos os rankings',
       case when (select count(*) filter (where convalidated) from pg_constraint
                   where conname in ('rankings_percentuais_validos', 'rankings_valores_validos')) = 2
            then 'sim' else 'não' end;
