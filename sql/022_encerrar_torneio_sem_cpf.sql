-- Rodar uma vez no Supabase: SQL Editor > New query > colar > Run.
--
-- Corrige o "Erro ao encerrar torneio ... column "cpf" of relation
-- "movimentacoes" does not exist": o sql/020 removeu cpf e telefone de
-- movimentacoes, mas a função de encerrar (sql/012) ainda copiava essas
-- colunas ao lançar os prêmios. Agora ela grava só as colunas que existem.
-- O jogador_id é completado pelo nome (gatilho sincronizar_jogador, sql/015)
-- quando a tela não enviar.

create or replace function public.encerrar_torneio_com_premios(
  p_torneio_id text,
  p_pagamentos jsonb default '[]'::jsonb
)
returns integer
language plpgsql
set search_path = public
as $$
declare
  v_qtd integer := 0;
begin
  update torneios
     set status = 'encerrado',
         premios_pagos_em = now()
   where id::text = p_torneio_id
     and coalesce(status, '') <> 'encerrado'
     and premios_pagos_em is null;

  if not found then
    raise exception 'Torneio não encontrado ou já encerrado';
  end if;

  if jsonb_typeof(p_pagamentos) = 'array' and jsonb_array_length(p_pagamentos) > 0 then

    insert into movimentacoes
      (jogador, jogador_id, tipo, valor, modalidade, tipo_registro, torneio_id, pago, data, observacao)
    select m.jogador, m.jogador_id, m.tipo, m.valor, m.modalidade, m.tipo_registro, m.torneio_id,
           m.pago, m.data, m.observacao
      from jsonb_populate_recordset(null::movimentacoes, p_pagamentos) m
     where m.valor > 0;

    get diagnostics v_qtd = row_count;
  end if;

  return v_qtd;
end;
$$;

grant execute on function public.encerrar_torneio_com_premios(text, jsonb) to authenticated;

notify pgrst, 'reload schema';
