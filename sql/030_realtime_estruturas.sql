-- Rodar uma vez no Supabase: SQL Editor > New query > colar > Run.
--
-- "Ao vivo" das estruturas de blinds e de premiação.
--
-- A Tela da TV e o Diretor pedem ao Supabase avisos de várias tabelas num
-- pedido só. Duas delas, estruturas_blinds e premiacao_estruturas, nunca
-- foram ligadas ao "ao vivo" (publicação supabase_realtime). Quando uma
-- tabela do pedido falta, o Supabase recusa o pedido INTEIRO sem avisar a
-- tela: a TV não via pausar/iniciar o relógio nem as entradas feitas em outro
-- aparelho ou aba, e o Diretor aberto em outro aparelho também não.
--
-- As telas já foram corrigidas para seguir sem a tabela recusada (js/comum.js).
-- Este arquivo liga as duas tabelas, para que mudar a estrutura de blinds ou
-- de premiação de um torneio em andamento também apareça na TV na hora (sem
-- ele, aparece em até 5 minutos).
--
-- Não altera nenhum dado. Pode rodar mais de uma vez.

do $mig$
declare
  t text;
begin
  foreach t in array array['estruturas_blinds', 'premiacao_estruturas'] loop
    if not exists (
      select 1 from pg_publication_tables
       where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $mig$;

-- Conferência: as duas linhas devem dizer "sim".
select t.tabela,
       case when exists (
         select 1 from pg_publication_tables p
          where p.pubname = 'supabase_realtime' and p.schemaname = 'public' and p.tablename = t.tabela
       ) then 'sim' else 'NÃO' end as ao_vivo
  from (values ('estruturas_blinds'), ('premiacao_estruturas')) as t(tabela);
