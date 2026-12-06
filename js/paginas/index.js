// Código da página index.html (fora do HTML por causa da política de segurança CSP).
  const ICONE_RELOGIO = '<svg class="cg-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>';
  const ICONE_PESSOAS = '<svg class="cg-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="8" r="3.5"/><path d="M2 20c0-3.5 3-6 7-6s7 2.5 7 6"/><circle cx="17" cy="9" r="2.5"/><path d="M17 14c2.8 0 5 2 5 5"/></svg>';
  const ICONE_MESA = '<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7h18v10H3z"/><circle cx="12" cy="12" r="2.5"/><path d="M6 10v4M18 10v4"/></svg>';

  let mesas = [];
  let sentadosPorMesa = new Map();   // mesa_id → nº de jogadores sentados
  let totaisPorMesa = new Map();     // mesa_id → { compras, devolucoes }
  let filtroStatus = 'ativo';
  let adminLiberado = false;
  let erroCarga = false;
  let criandoMesa = false;

  // escapeHtml e mostrarAlerta: js/comum.js.

  // ---------- dados ----------

  function carregarDados() {
    return executarSerial('dados-mesas', carregarDadosAgora);
  }

  async function carregarDadosAgora() {

    try {
      const [mesasDB, sentadosDB, totais] = await Promise.all([
        buscarTodas(() => client
          .from('cash_mesas')
          .select('*')
          .order('iniciado_em', { ascending: false })
          .order('id', { ascending: true })),
        // Só quem está sentado agora (a tabela guarda todo mundo que já sentou).
        buscarTodas(() => client
          .from('cash_mesa_jogadores')
          .select('id,mesa_id')
          .is('levantou_em', null)
          .order('id', { ascending: true })),
        buscarTotaisMesas()
      ]);

      mesas = mesasDB;
      sentadosPorMesa = new Map();
      sentadosDB.forEach(a => sentadosPorMesa.set(a.mesa_id, (sentadosPorMesa.get(a.mesa_id) || 0) + 1));
      totaisPorMesa = totais;
      erroCarga = false;
    } catch (erro) {
      console.error(erro);
      erroCarga = true;
      renderizar();
      throw erro;   // executarSerial mostra "Erro ao atualizar"
    }

    renderizar();
  }

  // Compras e devoluções de cada mesa, somadas pelo banco (visão
  // cash_mesas_totais, sql/024).
  async function buscarTotaisMesas() {

    const totais = new Map();
    const linhas = await buscarTodas(() => client
      .from('cash_mesas_totais')
      .select('mesa_id,compras,devolucoes')
      .order('mesa_id', { ascending: true }));
    linhas.forEach(l => totais.set(l.mesa_id, { compras: Number(l.compras), devolucoes: Number(l.devolucoes) }));
    return totais;
  }

  // ---------- lista ----------

  function filtrarMesas(valor) {

    filtroStatus = valor;
    paginacaoMesas?.voltarInicio();

    document.querySelectorAll('#filtroSegmentado button').forEach(b => {
      const ativo = b.dataset.valor === valor;
      b.classList.toggle('ativo', ativo);
      b.setAttribute('aria-pressed', ativo ? 'true' : 'false');
    });

    renderizar();
  }

  function mostrarListaVazia(lista, mensagem) {
    lista.innerHTML = `
      <div class="lista-vazia">
        <span class="lista-vazia-icone">${ICONE_MESA}</span>
        <p>${mensagem}</p>
      </div>
    `;
  }

  let paginacaoMesas = null;

  function renderizar() {

    const lista = document.getElementById('listaMesas');

    if (!paginacaoMesas) paginacaoMesas = criarPaginacaoCards({ grid: lista, aoMudar: () => renderizar() });
    paginacaoMesas.esconder();

    if (erroCarga) {
      mostrarListaVazia(lista, 'Não foi possível carregar as mesas. Tente atualizar a página.');
      return;
    }

    const filtradas = filtroStatus ? mesas.filter(m => m.status === filtroStatus) : mesas;

    if (mesas.length === 0) {
      mostrarListaVazia(lista, 'Nenhuma mesa aberta ainda. Toque em <strong>Nova Mesa</strong> para começar.');
      return;
    }

    if (filtradas.length === 0) {
      mostrarListaVazia(lista, filtroStatus === 'ativo' ? 'Nenhuma mesa ativa agora.' : 'Nenhuma mesa encontrada com esse filtro.');
      return;
    }

    lista.innerHTML = paginacaoMesas.fatiar(filtradas).map(mesa => {

      const encerrada = mesa.status === 'encerrado';
      const sentados = sentadosPorMesa.get(mesa.id) || 0;
      const { compras, devolucoes } = totaisPorMesa.get(mesa.id) || { compras: 0, devolucoes: 0 };

      return `
        <a class="cg-mesa-card" href="cash-mesa.html?id=${encodeURIComponent(mesa.id)}">
          <div class="cg-mesa-topo">
            <h3>${escapeHtml(mesa.nome)}</h3>
            <span class="cg-badge ${encerrada ? 'encerrado' : 'ativo'}">${encerrada ? 'Encerrada' : 'Ativa'}</span>
          </div>
          <div class="cg-mesa-linha">${ICONE_RELOGIO}<span>${encerrada ? 'Encerrada' : 'Iniciada'}: ${formatarDataHora(encerrada ? mesa.encerrado_em : mesa.iniciado_em)}</span></div>
          ${mesa.observacao ? `<div class="cg-mesa-linha">${escapeHtml(mesa.observacao)}</div>` : ''}
          <div class="cg-mesa-numeros">
            <div><span>Compras</span><strong>${formatarMoeda(compras)}</strong></div>
            <div><span>Devoluções</span><strong>${formatarMoeda(devolucoes)}</strong></div>
          </div>
          <div class="cg-mesa-linha">${ICONE_PESSOAS}<span>${sentados} ${sentados === 1 ? 'sentado' : 'sentados'}</span><span class="cg-mesa-acao">${encerrada ? 'Ver fechamento' : 'Abrir mesa'} ›</span></div>
        </a>
      `;
    }).join('');
  }

  // ---------- nova mesa ----------

  function abrirModalNovaMesa() {

    if (!adminLiberado) return;

    const usados = new Set(mesas.map(m => m.nome.toLowerCase()));
    let n = 1;
    while (usados.has(`mesa ${n}`)) n++;

    document.getElementById('novaMesaNome').value = `Mesa ${n}`;
    document.getElementById('novaMesaObs').value = '';
    document.getElementById('modalNovaMesa').classList.add('aberto');

    setTimeout(() => document.getElementById('novaMesaNome').select(), 50);
  }

  function fecharModalNovaMesa() {
    document.getElementById('modalNovaMesa').classList.remove('aberto');
  }

  async function criarMesa() {

    // Enter repetido ou duplo clique: uma mesa só.
    if (criandoMesa) return;

    const nome = document.getElementById('novaMesaNome').value.trim().replace(/\s+/g, ' ');
    const observacao = document.getElementById('novaMesaObs').value.trim();

    if (!nome) {
      await mostrarAlerta('Informe o nome da mesa');
      return;
    }

    const btn = document.getElementById('btnCriarMesa');
    criandoMesa = true;
    btn.disabled = true;
    btn.classList.add('disabled');

    let resposta;
    try {
      resposta = await client
        .from('cash_mesas')
        .insert([{ nome, observacao: observacao || null }])
        .select()
        .single();
    } catch (erro) {
      resposta = { error: erro };
    }

    const { data, error } = resposta;

    if (error) {
      criandoMesa = false;
      btn.disabled = false;
      btn.classList.remove('disabled');
      console.error(error);
      await mostrarAlerta('Erro ao abrir a mesa. Tente de novo.');
      return;
    }

    // Continua travado até a página da mesa abrir.

    location.href = `cash-mesa.html?id=${encodeURIComponent(data.id)}`;
  }

  document.getElementById('novaMesaNome').addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); criarMesa(); }
  });

  // ---------- início ----------

  client.auth.onAuthStateChange((event, session) => {
    if (!session && event === 'SIGNED_OUT') {
      window.location.href = 'login.html?redirect=' + encodeURIComponent('index.html');
    }
  });

  // Menu "Cash Game": com uma única mesa ativa, abre direto a mesa.
  // Com zero ou mais de uma, mostra a seleção. O "voltar" da mesa usa
  // index.html?lista para sempre mostrar a seleção.
  async function abrirMesaAtivaUnica() {

    if (new URLSearchParams(location.search).has('lista')) return false;

    const { data, error } = await client.from('cash_mesas').select('id').eq('status', 'ativo');

    if (error || !data || data.length !== 1) return false;

    location.replace(`cash-mesa.html?id=${encodeURIComponent(data[0].id)}`);
    return true;
  }

  (async function inicializar() {

    const { data } = await client.auth.getSession();

    if (!data.session) {
      window.location.href = 'login.html?redirect=' + encodeURIComponent('index.html');
      return;
    }

    adminLiberado = true;
    document.getElementById('btnNovaMesa').classList.remove('disabled');

    if (await abrirMesaAtivaUnica()) return;

    // Uma carga só ao abrir: usa a que o Realtime faz ao conectar (js/comum.js).
    await iniciarRealtimeComCarga({
      nome: 'cash-mesas-realtime',
      tabelas: ['cash_mesas', 'cash_mesa_jogadores', 'movimentacoes'],
      aoMudar: () => carregarDados(),
      cargaInicial: () => carregarDados()
    });
  })();
