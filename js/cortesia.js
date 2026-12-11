// Cortesia: botão do cabeçalho fixo (js/menu.js), em todas as páginas.
// Jogador com algo em aberto: entra na comanda do Em Aberto e fecha junto no
// Fechamento. Sem nada em aberto: direto no saldo, já finalizada (sql/039).
// A casa dá um valor ao jogador: soma (+) no saldo dele, mas não é dinheiro
// que entrou no caixa. Gravada por lancar_cortesia_jogador (sql/038) como
// tipo 'Pagamento', valor positivo, modalidade 'Cortesia'. Aparece no
// Relatório > Resumo.
//
// Baixado só no primeiro toque no botão (js/menu.js). Usa client, mostrarAlerta,
// mostrarConfirm, buscarTodas, criarBuscaPorDigitos e os demais utilitários de
// js/comum.js. Avisa a página com o evento 'rpg:cortesia' depois de gravar.
(function () {

  if (window.abrirCortesiaGlobal) return;

  // Mesmos limites do Registrar Pagamento (jogadores.js) e do banco (sql/038).
  const LIMITE_CONFIRMACAO_CENTAVOS = 500000;    // R$ 5.000,00
  const VALOR_MAXIMO_CENTAVOS = 100000000;       // R$ 1.000.000,00

  let jogadores = [];
  let selecionado = null;
  let sugestoes = [];
  let indice = 0;
  let chave = null;
  let gravando = false;
  let carregando = null;

  const HTML = `
<div id="modalCortesia" class="modal-overlay">
  <div class="modal-box largura-480">
    <h2>Cortesia</h2>
    <div class="form-grid">
      <div class="largura-total">
        <label for="cortJogador">Jogador</label>
        <input type="text" id="cortJogador" placeholder="Nome, apelido, CPF ou telefone..." autocomplete="off" autocapitalize="words" spellcheck="false" enterkeyhint="done">
        <div class="cg-busca-lista" id="cortListaJogadores"></div>
      </div>
      <div class="largura-total">
        <label for="cortValor">Valor (R$)</label>
        <input type="number" id="cortValor" placeholder="0,00" min="0.01" max="1000000" step="0.01" inputmode="decimal">
      </div>
      <div class="largura-total">
        <label for="cortObs">Motivo *</label>
        <input type="text" id="cortObs" maxlength="300" autocomplete="off" placeholder="Ex: aniversário, promoção, fidelidade...">
      </div>
    </div>
    <p style="color:var(--apagado);font-size:13px;margin:-2px 0 12px;">A casa dá este valor ao jogador: soma (+) no saldo dele, mas não entra no caixa. Se ele tiver algo em aberto, entra na comanda do Em Aberto; se não, vai direto para o saldo. Aparece no Relatório &gt; Resumo.</p>
    <div class="modal-acoes">
      <button type="button" class="btn-gray" id="cortCancelar" data-fechar-modal>Cancelar</button>
      <button type="button" class="btn-cortesia" id="cortConfirmar" style="flex:1;">Confirmar Cortesia</button>
    </div>
  </div>
</div>`;

  // Algumas páginas não têm a janela de confirmação (comum.js usa #modalConfirm).
  const HTML_CONFIRM = `
<div id="modalConfirm" class="modal-overlay">
  <div class="modal-box">
    <h2>Confirmar</h2>
    <p id="confirmMensagem" class="modal-resumo"></p>
    <div class="modal-acoes">
      <button class="btn-gray" data-fechar-modal data-click="responderConfirm(false)">Cancelar</button>
      <button class="btn-blue" data-click="responderConfirm(true)">Confirmar</button>
    </div>
  </div>
</div>`;

  const CSS = `
  .btn-cortesia { background: var(--tint-ambar); color: var(--tx-ambar); border: 1px solid currentColor; }
  `;

  const el = id => document.getElementById(id);

  function montar() {
    const estilo = document.createElement('style');
    estilo.textContent = CSS;
    document.head.appendChild(estilo);

    // Antes do #modalAlerta, para os avisos abrirem por cima da Cortesia.
    const alerta = el('modalAlerta');
    if (alerta) alerta.insertAdjacentHTML('beforebegin', HTML);
    else document.body.insertAdjacentHTML('beforeend', HTML);
    if (!el('modalConfirm')) document.body.insertAdjacentHTML('beforeend', HTML_CONFIRM);

    el('cortCancelar').addEventListener('click', fechar);
    el('cortConfirmar').addEventListener('click', confirmar);

    el('cortJogador').addEventListener('input', () => {
      const texto = el('cortJogador').value.trim();
      if (selecionado && texto !== selecionado.nome) selecionado = null;
      filtrar();
    });

    el('cortJogador').addEventListener('keydown', e => {
      if (e.key === 'ArrowDown' && sugestoes.length) { e.preventDefault(); destacar(Math.min(indice + 1, sugestoes.length - 1)); }
      if (e.key === 'ArrowUp' && sugestoes.length) { e.preventDefault(); destacar(Math.max(indice - 1, 0)); }
      if (e.key === 'Enter') {
        e.preventDefault();
        if (sugestoes[indice]) escolher(sugestoes[indice]);
      }
    });

    el('cortListaJogadores').addEventListener('click', e => {
      const item = e.target.closest('.cg-busca-item');
      if (item) escolher(sugestoes[Number(item.dataset.indice)]);
    });

    // Outro valor é outra operação: chave nova.
    el('cortValor').addEventListener('input', () => { chave = gerarChaveOperacao(); });
    el('cortObs').addEventListener('keydown', e => {
      if (e.key === 'Enter') { e.preventDefault(); confirmar(); }
    });
  }

  // Só nome e apelido (CPF/telefone ficam no banco: criarBuscaPorDigitos).
  function carregarJogadores() {
    if (!carregando) {
      carregando = buscarTodas(() => client.from('jogadores').select('id,nome,apelido,ativo').order('id', { ascending: true }))
        .then(lista => {
          jogadores = (lista || []).filter(j => j.ativo !== false).sort((a, b) => String(a.nome).localeCompare(String(b.nome)));
        })
        .catch(erro => {
          carregando = null; // tenta de novo na próxima vez
          throw erro;
        });
    }
    return carregando;
  }

  const idsPorDigitos = criarBuscaPorDigitos(() => filtrar());

  function filtrar() {
    const termo = el('cortJogador').value.trim();
    const lista = el('cortListaJogadores');

    if (!termo || (selecionado && termo === selecionado.nome)) {
      sugestoes = [];
      lista.innerHTML = '';
      return;
    }

    const ids = idsPorDigitos(termo);
    sugestoes = jogadores
      .filter(j => jogadorCombinaBusca(j, termo) || (!!ids && ids.has(String(j.id))))
      .sort((a, b) => compararBuscaJogador(a, b, termo))
      .slice(0, 50);
    indice = 0;

    lista.innerHTML = sugestoes.length
      ? sugestoes.map((j, i) => `
          <button type="button" class="cg-busca-item${i === 0 ? ' destacado' : ''}" data-indice="${i}">
            ${escapeHtml(j.nome)}
            ${j.apelido ? `<small>${escapeHtml(j.apelido)}</small>` : ''}
          </button>
        `).join('')
      : '<div class="cg-busca-vazio">Nenhum jogador encontrado.</div>';
  }

  function destacar(novo) {
    indice = novo;
    document.querySelectorAll('#cortListaJogadores .cg-busca-item').forEach((item, i) => {
      item.classList.toggle('destacado', i === indice);
      if (i === indice) item.scrollIntoView({ block: 'nearest' });
    });
  }

  // Outro jogador é outra operação: chave nova.
  function escolher(jogador) {
    if (selecionado?.id !== jogador.id) chave = gerarChaveOperacao();
    selecionado = jogador;
    el('cortJogador').value = jogador.nome;
    filtrar();
    el('cortValor').focus();
  }

  // Valor digitado → centavos, ou null se inválido (texto, mais de 2 casas).
  function lerValor() {
    const campo = el('cortValor');
    if (campo.validity.badInput) return null;
    const n = Number(campo.value);
    if (!campo.value.trim() || !Number.isFinite(n)) return null;
    const c = paraCentavos(n);
    if (Math.abs(n * 100 - c) > 1e-6) return null;
    return c;
  }

  async function abrir() {
    const papel = window.usuarioAtual && window.usuarioAtual.papel;
    if (papel && papel !== 'administrador' && papel !== 'colaborador') return;

    if (!el('modalCortesia')) montar();

    selecionado = null;
    el('cortJogador').value = '';
    el('cortValor').value = '';
    el('cortObs').value = '';
    filtrar();

    // Uma chave por operação: tocar de novo depois de uma queda de rede não duplica.
    chave = gerarChaveOperacao();

    el('modalCortesia').classList.add('aberto');
    setTimeout(() => el('cortJogador').focus(), 50);

    try {
      await carregarJogadores();
      filtrar(); // já digitou enquanto carregava
    } catch (erro) {
      console.error(erro);
      fechar();
      await mostrarAlerta('Não foi possível carregar os jogadores. Confira a internet e tente de novo.');
    }
  }

  function fechar() {
    el('modalCortesia')?.classList.remove('aberto');
  }

  async function confirmar() {
    if (gravando) return;

    const btn = el('cortConfirmar');
    const jogador = selecionado;
    const centavos = lerValor();
    const motivo = el('cortObs').value.trim();

    if (!jogador) {
      await mostrarAlerta('Selecione um jogador.');
      return;
    }

    if (centavos === null || centavos <= 0) {
      await mostrarAlerta('Informe um valor válido, maior que zero e com no máximo 2 casas decimais.');
      el('cortValor').focus();
      return;
    }

    if (centavos > VALOR_MAXIMO_CENTAVOS) {
      await mostrarAlerta(`O valor máximo é ${formatarMoeda(deCentavos(VALOR_MAXIMO_CENTAVOS))}.`);
      return;
    }

    if (!motivo) {
      await mostrarAlerta('Informe o motivo da cortesia.');
      el('cortObs').focus();
      return;
    }

    gravando = true;
    btn.disabled = true;

    try {
      if (centavos > LIMITE_CONFIRMACAO_CENTAVOS
          && !await mostrarConfirm(`Confirmar cortesia de ${formatarMoeda(deCentavos(centavos))} para ${jogador.nome}? O valor é alto: confira se não houve erro de digitação.`)) {
        return;
      }

      const { data, error } = await client.rpc('lancar_cortesia_jogador', {
        p_jogador_id: jogador.id,
        p_valor: deCentavos(centavos),
        p_observacao: motivo,
        p_chave: chave
      });

      if (error) {
        console.error(error);
        await mostrarAlerta(erroDeRede(error)
          ? 'Sem conexão com o servidor. Não dá para saber se a cortesia foi gravada. Quando a internet voltar, toque em "Confirmar Cortesia" de novo, sem mudar nada: ela não duplica.'
          : mensagemErroBanco(error, 'Erro ao gravar a cortesia. Tente de novo.'));
        return;
      }

      chave = null;
      fechar();
      document.dispatchEvent(new CustomEvent('rpg:cortesia', { detail: { jogadorId: jogador.id } }));
      const valorTexto = formatarMoeda(deCentavos(centavos));
      await mostrarAlerta(data?.na_comanda === true
        ? `Cortesia de ${valorTexto} lançada na comanda aberta de ${jogador.nome} (Em Aberto). Ela entra no Fechamento.`
        : data?.na_comanda === false
          ? `Cortesia de ${valorTexto} lançada direto no saldo de ${jogador.nome}.`
          : `Cortesia de ${valorTexto} lançada para ${jogador.nome}.`);

    } finally {
      gravando = false;
      btn.disabled = false;
    }
  }

  window.abrirCortesiaGlobal = abrir;
})();
