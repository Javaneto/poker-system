// Código da página em-aberto.html (fora do HTML por causa da política de segurança CSP).
  // escapeHtml, mostrarAlerta, mostrarConfirm, paraCentavos, textoSaldo e o
  // fechar com ESC (js/menu.js) vêm dos arquivos compartilhados.

  let movimentacoes = [];   // só as em aberto (sessão não finalizada)
  let carregou = false;
  let erroCarga = false;

  // Só as colunas que a lista usa (o modal do jogador busca as dele).
  const COLUNAS_EM_ABERTO = 'id,jogador,jogador_id,tipo,valor,pago,torneio_id';

  // ---------- valores (centavos inteiros) ----------

  function htmlValor(c, { zeroComTraco = false } = {}) {
    if (c === 0) return `<span class="ea-zero">${zeroComTraco ? '-' : formatarMoeda(0)}</span>`;
    return `<span class="${c > 0 ? 'positivo' : 'negativo'}">${textoSaldo(deCentavos(c))}</span>`;
  }

  function textoValor(c) {
    return textoSaldo(deCentavos(c));
  }

  // ---------- cálculo (mesma regra das outras páginas) ----------

  // Pagamento positivo = jogador pagou (saldo +). Negativo = clube pagou o
  // jogador ou dívida lançada (modalidade 'Cobrança'): saldo -.
  function ehPagamento(mov) { return mov.tipo === 'Pagamento'; }

  // calcularResultadoMovimentacoes (js/comum.js) soma em centavos inteiros.
  function resultadoCentavos(movs) {
    return paraCentavos(calcularResultadoMovimentacoes(movs).resultado);
  }

  // Uma linha por jogador, agrupada pelo código (o nome pode mudar).
  function linhasPorJogador() {

    const porId = new Map();

    movimentacoes.forEach(m => {
      const chave = String(m.jogador_id);
      if (!porId.has(chave)) porId.set(chave, { jogadorId: m.jogador_id, nome: m.jogador, movs: [] });
      const grupo = porId.get(chave);
      grupo.nome = m.jogador; // em ordem de id: fica o nome mais recente
      grupo.movs.push(m);
    });

    return [...porId.values()]
      .map(g => {
        const cash = g.movs.filter(m => !ehPagamento(m) && !m.torneio_id);
        const torneio = g.movs.filter(m => !ehPagamento(m) && m.torneio_id);
        return {
          ...g,
          temCash: cash.length > 0,
          temTorneio: torneio.length > 0,
          cash: resultadoCentavos(cash),
          torneio: resultadoCentavos(torneio),
          pago: g.movs.filter(ehPagamento).reduce((s, m) => s + paraCentavos(m.valor), 0),
          resultado: resultadoCentavos(g.movs)
        };
      })
      .sort((a, b) => a.nome.localeCompare(b.nome));
  }

  // ---------- dados ----------

  function carregarDados() {
    return executarSerial('dados-em-aberto', carregarDadosAgora);
  }

  async function carregarDadosAgora() {

    try {
      movimentacoes = await buscarTodas(() => client
        .from('movimentacoes')
        .select(COLUNAS_EM_ABERTO)
        .is('sessao_finalizada_em', null)
        .order('id', { ascending: true }));
      carregou = true;
      erroCarga = false;
    } catch (erro) {
      erroCarga = true;
      renderizar();
      throw erro;   // executarSerial registra e mostra "Erro ao atualizar"
    }

    renderizar();
  }

  // ---------- lista ----------

  function mostrarMensagemLista(html) {
    document.getElementById('tabelaAbertas').innerHTML = `<tr><td colspan="5" style="color:var(--apagado);">${html}</td></tr>`;
    document.getElementById('tabelaAbertasMobile').innerHTML = `<p style="color:var(--apagado);padding:8px 0;">${html}</p>`;
  }

  function renderizar() {

    // Falhou antes de carregar qualquer coisa: avisa em vez de ficar em "-".
    if (!carregou) {
      if (erroCarga) {
        mostrarMensagemLista('Não foi possível carregar as movimentações. <button type="button" class="btn-gray" data-tentar-de-novo>Tentar de novo</button>');
      }
      return;
    }

    const termo = normalizarBusca(document.getElementById('pesquisaAberto').value).trim();
    const todas = linhasPorJogador();
    const linhas = termo ? todas.filter(l => normalizarBusca(l.nome).includes(termo)) : todas;

    const receber = todas.filter(l => l.resultado < 0).reduce((s, l) => s - l.resultado, 0);
    const pagar = todas.filter(l => l.resultado > 0).reduce((s, l) => s + l.resultado, 0);

    document.getElementById('kpiJogadores').textContent = todas.length;
    document.getElementById('kpiReceber').textContent = formatarMoeda(deCentavos(receber));
    document.getElementById('kpiPagar').textContent = formatarMoeda(deCentavos(pagar));

    if (linhas.length === 0) {
      mostrarMensagemLista(termo ? 'Nenhum jogador encontrado.' : 'Nenhuma movimentação em aberto.');
    } else {

      document.getElementById('tabelaAbertas').innerHTML = linhas.map(l => `
        <tr>
          <td class="jogador-clicavel" data-id="${escapeHtml(l.jogadorId)}" data-nome="${escapeHtml(l.nome)}">${escapeHtml(l.nome)}</td>
          <td class="col-num">${htmlValor(l.cash, { zeroComTraco: true })}</td>
          <td class="col-num">${htmlValor(l.torneio, { zeroComTraco: true })}</td>
          <td class="col-num">${htmlValor(l.pago, { zeroComTraco: true })}</td>
          <td class="col-num"><strong>${htmlValor(l.resultado)}</strong></td>
        </tr>
      `).join('');

      document.getElementById('tabelaAbertasMobile').innerHTML = linhas.map(l => {
        const partes = [];
        if (l.temCash) partes.push(`Cash ${textoValor(l.cash)}`);
        if (l.temTorneio) partes.push(`Torneio ${textoValor(l.torneio)}`);
        if (l.pago !== 0) partes.push(`Lançado ${textoValor(l.pago)}`);
        return `
          <div class="linha-desfazer">
            <div class="linha-desfazer-info">
              <strong class="jogador-clicavel" data-id="${escapeHtml(l.jogadorId)}" data-nome="${escapeHtml(l.nome)}">${escapeHtml(l.nome)}</strong>
              ${partes.join(' · ')}
            </div>
            <div class="linha-desfazer-valor">
              <strong>${htmlValor(l.resultado)}</strong>
            </div>
          </div>
        `;
      }).join('');
    }

    agendarRecargaHistoricoJogador();
  }

  // Clique no nome abre o modal do jogador (js/historico-jogador.js) pelo
  // código: não precisa procurar pelo nome e não quebra se ele mudar.
  function tratarCliqueLista(e) {
    if (e.target.closest('[data-tentar-de-novo]')) {
      carregarDados();
      return;
    }
    const el = e.target.closest('.jogador-clicavel');
    if (!el) return;
    abrirHistoricoJogador(el.dataset.nome, {
      jogadorId: Number(el.dataset.id),
      aoMudar: () => carregarDados()
    });
  }

  document.getElementById('tabelaAbertas').addEventListener('click', tratarCliqueLista);
  document.getElementById('tabelaAbertasMobile').addEventListener('click', tratarCliqueLista);

  // ---------- início ----------

  client.auth.onAuthStateChange((event, session) => {
    if (!session && event === 'SIGNED_OUT') {
      window.location.href = 'login.html?redirect=' + encodeURIComponent('em-aberto.html');
    }
  });

  (async function inicializar() {

    try {

      const { data, error } = await client.auth.getSession();

      if (error) throw error;

      if (!data.session) {
        window.location.href = 'login.html?redirect=' + encodeURIComponent('em-aberto.html');
        return;
      }

      document.getElementById('btnDesfazer').classList.remove('disabled');

      // Vindo do selo 'Em aberto' do Relatório: já abre filtrado no jogador.
      const buscaInicial = new URLSearchParams(location.search).get('busca');
      if (buscaInicial) document.getElementById('pesquisaAberto').value = buscaInicial;

      // Uma carga só ao abrir: usa a que o Realtime faz ao conectar (js/comum.js).
      // Só ouve movimentacoes: os nomes vêm nelas (o relógio do torneio, que
      // grava em torneios, não recarrega mais esta tela).
      await iniciarRealtimeComCarga({
        nome: 'em-aberto-realtime',
        tabelas: ['movimentacoes'],
        aoMudar: () => carregarDados(),
        cargaInicial: () => carregarDados()
      });

    } catch (erro) {
      console.error(erro);
      erroCarga = true;
      renderizar();
      await mostrarAlerta('Não foi possível abrir o Em Aberto. Confira a internet e atualize a página.');
    }
  })();
