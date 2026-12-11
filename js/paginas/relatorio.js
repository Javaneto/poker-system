// Código da página relatorio.html (fora do HTML por causa da política de segurança CSP).
  const ABAS = ['resumo', 'historico', 'cash', 'torneios'];

  // Economia de tráfego: cada aba busca só o que mostra, quando é aberta.
  // O banco devolve os totais prontos (sql/032: relatorio_caixa,
  // cash_mesas_relatorio; sql/019 + 032: relatorio_sessoes).
  let jogadores = [];
  let jogadoresSujo = true;
  let adminLiberado = false;
  let abaAtual = 'resumo';
  let periodoResumo = 'hoje';         // hoje | ontem | 7 | 30 | tudo | dia:AAAA-MM-DD (Resumo e Cash)
  const abaSuja = { resumo: true, historico: true, cash: true, torneios: true };

  const MSG_SEM_032 = 'Esta parte do relatório precisa do <strong>sql/032_relatorio_caixa.sql</strong>. Rode o arquivo no Supabase (SQL Editor) e recarregue a página.';
  const MSG_SEM_040 = 'Esta aba precisa do <strong>sql/040_torneios_relatorio.sql</strong>. Rode o arquivo no Supabase (SQL Editor) e recarregue a página.';

  // A função ou visão do sql/032 ainda não existe no banco.
  function faltaSql032(error) {
    return funcaoAusente(error) || error?.code === 'PGRST205' || error?.code === '42P01';
  }

  function htmlAvisoRelatorio(texto, acao) {
    return `<div class="rel-aviso">
      <p>${texto}</p>
      ${acao ? `<button type="button" class="btn-dark" data-click="${acao}">Tentar de novo</button>` : ''}
    </div>`;
  }

  function htmlErroCarga(error, acao, msgFalta = MSG_SEM_032) {
    if (faltaSql032(error)) return htmlAvisoRelatorio(msgFalta, '');
    return htmlAvisoRelatorio('<span class="negativo">Não foi possível carregar. Confira a internet e tente de novo.</span>', acao);
  }

  // Resultado com sinal (centavos): "+ R$ 10,00" verde / "- R$ 5,00" vermelho / "R$ 0,00".
  function htmlResultado(centavos) {
    return htmlValorSaldo(deCentavos(centavos));
  }

  // ---------------------------------------------------------------------------
  // Abas
  // ---------------------------------------------------------------------------

  function trocarAba(aba) {

    if (!ABAS.includes(aba)) aba = 'resumo';

    document.querySelectorAll('.rel-abas .aba').forEach(botao => {
      const ativa = botao.dataset.aba === aba;
      botao.classList.toggle('ativa', ativa);
      botao.setAttribute('aria-selected', ativa ? 'true' : 'false');
    });

    ABAS.forEach(nome => {
      document.getElementById('painel-' + nome).classList.toggle('ativo', nome === aba);
    });

    document.getElementById('barraPeriodo').classList.toggle('oculto', aba === 'historico');

    // Guarda a aba no endereço (#historico) para voltar nela ao recarregar.
    try {
      history.replaceState(null, '', aba === 'resumo' ? location.pathname : '#' + aba);
    } catch (e) { /* navegador não deixou mudar o endereço: segue sem guardar */ }

    abaAtual = aba;
    if (adminLiberado) carregarAbaAtual();
  }

  // ---------------------------------------------------------------------------
  // Período (dia do clube: vira às 06:00, js/relatorio-calculo.js)
  // ---------------------------------------------------------------------------

  function textoIntervalo({ inicio, fim }) {
    if (!inicio) return 'Todo o período.';
    const de = formatarDataHora(inicio);
    return fim ? `De ${de} a ${formatarDataHora(fim)}.` : `De ${de} até agora.`;
  }

  function mostrarPeriodoResumo() {

    document.querySelectorAll('#periodosResumo .aba').forEach(botao => {
      botao.classList.toggle('ativa', botao.dataset.periodo === periodoResumo);
    });

    const campoDia = document.getElementById('diaResumo');
    campoDia.max = diaDoClube();
    campoDia.value = periodoResumo.startsWith('dia:') ? periodoResumo.slice(4) : '';

    document.getElementById('intervaloResumo').textContent =
      textoIntervalo(intervaloPeriodoClube(periodoResumo)) + ' O dia do clube vira às 06:00.';
  }

  function trocarPeriodo(periodo) {
    periodoResumo = periodo;
    mostrarPeriodoResumo();
    abaSuja.resumo = abaSuja.cash = abaSuja.torneios = true;
    limiteMesas = limiteTorneios = 20;
    carregarAbaAtual();
  }

  function escolherDiaResumo(dia) {
    trocarPeriodo(dia && diaClubeValido(dia) ? 'dia:' + dia : 'hoje');
  }

  // ---------------------------------------------------------------------------
  // Resumo
  // ---------------------------------------------------------------------------

  async function carregarResumo() {

    const periodoPedido = periodoResumo;
    const { inicio, fim } = intervaloPeriodoClube(periodoPedido);
    const conteudo = document.getElementById('conteudoResumo');

    const { data, error } = await client.rpc('relatorio_caixa', {
      p_inicio: inicio ? inicio.toISOString() : null,
      p_fim: fim ? fim.toISOString() : null
    });

    // Trocou de período durante a busca: a carga seguinte mostra o certo.
    if (periodoPedido !== periodoResumo) return;

    if (error) {
      // Nunca deixa na tela os números de outro período.
      conteudo.innerHTML = `<div class="card">${htmlErroCarga(error, 'recarregarAba(\'resumo\')')}</div>`;
      throw error;
    }

    conteudo.innerHTML = htmlResumo(data);
  }

  function htmlResumo(n) {

    const qtd = (q, singular, plural) => {
      const v = Number(q || 0);
      return `${v} ${v === 1 ? singular : plural}`;
    };
    const kpi = (rotulo, valor, detalhe = '', classeValor = '') => `
      <div class="rel-kpi">
        <div class="rel-kpi-rotulo">${rotulo}</div>
        <div class="rel-kpi-valor ${classeValor}">${valor}</div>
        ${detalhe ? `<div class="rel-kpi-detalhe">${detalhe}</div>` : ''}
      </div>`;
    const linha = (rotulo, valor, detalhe = '', classe = '') => `
      <div class="rel-caixa-linha ${classe}">
        <span>${rotulo}${detalhe ? `<small>${detalhe}</small>` : ''}</span>
        <strong>${valor}</strong>
      </div>`;

    const saldoC = paraCentavos(n.caixa_saldo);

    return `
      <div class="card rel-caixa">
        <h2>Conferência do caixa</h2>
        ${linha('Compras pagas na hora', formatarMoeda(n.compras_pagas), qtd(n.compras_pagas_qtd, 'compra', 'compras'))}
        ${linha('Pagamentos recebidos dos jogadores', formatarMoeda(n.recebido), qtd(n.recebido_qtd, 'pagamento', 'pagamentos'))}
        ${linha('Entrou no caixa', formatarMoeda(n.caixa_entrou), '', 'total')}
        ${linha('Pago aos jogadores', formatarMoeda(n.pago_jogadores), qtd(n.pago_jogadores_qtd, 'pagamento', 'pagamentos'))}
        ${linha('Saiu do caixa', formatarMoeda(n.caixa_saiu), '', 'total')}
        ${linha('Saldo do caixa no período', htmlResultado(saldoC), '', 'saldo')}
        <p class="rel-nota">Rake, caixinha e jackpot não entram nesta conta: esse dinheiro já entrou nas compras. Compras fiadas, cobranças e cortesias não são dinheiro e aparecem abaixo.</p>
      </div>

      <h2 class="rel-secao">Contas dos jogadores</h2>
      <div class="rel-kpis">
        ${kpi('Fiado no período', formatarMoeda(n.fiado), qtd(n.fiado_qtd, 'compra não paga', 'compras não pagas'))}
        ${kpi('Cobranças lançadas', formatarMoeda(n.cobrancas), qtd(n.cobrancas_qtd, 'cobrança', 'cobranças'))}
        ${kpi('Cortesias da casa', formatarMoeda(n.cortesias || 0), qtd(n.cortesias_qtd, 'cortesia', 'cortesias'))}
        ${kpi('A receber agora', formatarMoeda(n.a_receber), qtd(n.a_receber_jogadores, 'jogador deve', 'jogadores devem'), paraCentavos(n.a_receber) > 0 ? 'negativo' : '')}
        ${kpi('A pagar agora', formatarMoeda(n.a_pagar), qtd(n.a_pagar_jogadores, 'jogador a receber', 'jogadores a receber'), paraCentavos(n.a_pagar) > 0 ? 'positivo' : '')}
      </div>

      <h2 class="rel-secao">Movimento</h2>
      <div class="rel-kpis">
        ${kpi('Arrecadado', formatarMoeda(deCentavos(paraCentavos(n.rake) + paraCentavos(n.torneio_rake))),
          `Rake Cash: ${formatarMoeda(n.rake)} · Rake Torneio: ${formatarMoeda(n.torneio_rake)}`)}
        ${kpi('Prêmios de torneio', formatarMoeda(n.torneio_premios), qtd(n.torneio_premios_qtd, 'prêmio', 'prêmios'))}
        ${kpi('Sessões finalizadas', Number(n.sessoes || 0))}
        ${kpi('Jogadores', Number(n.jogadores || 0), 'com movimentação no período')}
      </div>
    `;
  }

  // ---------------------------------------------------------------------------
  // Cash Game: rake e valores por mesa (visão cash_mesas_relatorio, sql/032)
  // ---------------------------------------------------------------------------

  let mesasCash = [];
  let limiteMesas = 20;

  async function carregarCash() {

    const periodoPedido = periodoResumo;
    const { inicio, fim } = intervaloPeriodoClube(periodoPedido);

    let mesas;
    try {
      mesas = await buscarTodas(() => {
        let consulta = client
          .from('cash_mesas_relatorio')
          .select('id,nome,status,iniciado_em,compras,devolucoes,rake,caixinha,jackpot,fichas');
        if (inicio) consulta = consulta.gte('iniciado_em', inicio.toISOString());
        if (fim) consulta = consulta.lt('iniciado_em', fim.toISOString());
        return consulta.order('iniciado_em', { ascending: false }).order('id', { ascending: true });
      });
    } catch (error) {
      if (periodoPedido !== periodoResumo) return;
      document.getElementById('rodapeCashMesas').innerHTML = '';
      document.getElementById('btnVerMaisMesas').style.display = 'none';
      document.getElementById('tabelaCashMesas').innerHTML =
        `<tr><td colspan="8" style="white-space:normal;">${htmlErroCarga(error, 'recarregarAba(\'cash\')')}</td></tr>`;
      throw error;
    }

    if (periodoPedido !== periodoResumo) return;

    mesasCash = mesas;
    renderizarCashMesas();
  }

  function verMaisMesas() {
    limiteMesas += 20;
    renderizarCashMesas();
  }

  function renderizarCashMesas() {

    const tabela = document.getElementById('tabelaCashMesas');
    const rodape = document.getElementById('rodapeCashMesas');
    const verMais = document.getElementById('btnVerMaisMesas');

    rodape.innerHTML = '';
    verMais.style.display = mesasCash.length > limiteMesas ? '' : 'none';

    if (mesasCash.length === 0) {
      tabela.innerHTML = '<tr><td colspan="8" style="color:var(--apagado);">Nenhuma mesa de Cash Game neste período.</td></tr>';
      return;
    }

    // Total de todas as mesas do período (não só das que aparecem na página).
    const campos = ['compras', 'devolucoes', 'rake', 'caixinha', 'jackpot', 'fichas'];
    const total = Object.fromEntries(campos.map(c => [c, 0]));
    mesasCash.forEach(mesa => campos.forEach(c => { total[c] += paraCentavos(mesa[c]); }));

    const moeda = c => formatarMoeda(deCentavos(c));

    tabela.innerHTML = mesasCash.slice(0, limiteMesas).map(mesa => {

      const encerrada = mesa.status === 'encerrado';
      const fichas = paraCentavos(mesa.fichas);
      // Mesa encerrada com fichas: diferença (o banco hoje não deixa encerrar assim).
      const diferenca = encerrada && fichas !== 0;

      return `
        <tr>
          <td><a href="cash-mesa.html?id=${encodeURIComponent(mesa.id)}">${escapeHtml(mesa.nome)}</a><small>${formatarDataHora(mesa.iniciado_em)}</small></td>
          <td>${encerrada ? 'Encerrada' : '<span class="positivo">Ativa</span>'}</td>
          <td class="num">${formatarMoeda(mesa.compras)}</td>
          <td class="num">${formatarMoeda(mesa.devolucoes)}</td>
          <td class="num"><strong>${formatarMoeda(mesa.rake)}</strong></td>
          <td class="num">${formatarMoeda(mesa.caixinha)}</td>
          <td class="num">${formatarMoeda(mesa.jackpot)}</td>
          <td class="num${diferenca ? ' negativo' : ''}"${diferenca ? ' title="Diferença: a mesa foi encerrada com fichas sobrando ou faltando"' : ''}>${diferenca ? '<strong>' : ''}${moeda(fichas)}${diferenca ? '</strong>' : ''}</td>
        </tr>
      `;
    }).join('');

    rodape.innerHTML = `
      <tr>
        <td colspan="2">Total (${mesasCash.length} ${mesasCash.length === 1 ? 'mesa' : 'mesas'})</td>
        <td class="num">${moeda(total.compras)}</td>
        <td class="num">${moeda(total.devolucoes)}</td>
        <td class="num">${moeda(total.rake)}</td>
        <td class="num">${moeda(total.caixinha)}</td>
        <td class="num">${moeda(total.jackpot)}</td>
        <td class="num">${moeda(total.fichas)}</td>
      </tr>
    `;
  }

  // ---------------------------------------------------------------------------
  // Torneios: entradas, rake e prêmios por torneio (visão torneios_relatorio, sql/040)
  // ---------------------------------------------------------------------------

  let torneiosRel = [];
  let limiteTorneios = 20;

  async function carregarTorneios() {

    const periodoPedido = periodoResumo;
    const { inicio, fim } = intervaloPeriodoClube(periodoPedido);

    let lista;
    try {
      lista = await buscarTodas(() => {
        let consulta = client
          .from('torneios_relatorio')
          .select('id,nome,status,criado_em,jogadores,registros,rebuys,addons,entradas,rake,rake_premio,premios');
        if (inicio) consulta = consulta.gte('criado_em', inicio.toISOString());
        if (fim) consulta = consulta.lt('criado_em', fim.toISOString());
        return consulta.order('criado_em', { ascending: false }).order('id', { ascending: true });
      });
    } catch (error) {
      if (periodoPedido !== periodoResumo) return;
      document.getElementById('rodapeTorneios').innerHTML = '';
      document.getElementById('btnVerMaisTorneios').style.display = 'none';
      document.getElementById('tabelaTorneios').innerHTML =
        `<tr><td colspan="6" style="white-space:normal;">${htmlErroCarga(error, 'recarregarAba(\'torneios\')', MSG_SEM_040)}</td></tr>`;
      throw error;
    }

    if (periodoPedido !== periodoResumo) return;

    torneiosRel = lista;
    renderizarTorneios();
  }

  function verMaisTorneios() {
    limiteTorneios += 20;
    renderizarTorneios();
  }

  function renderizarTorneios() {

    const tabela = document.getElementById('tabelaTorneios');
    const rodape = document.getElementById('rodapeTorneios');
    const verMais = document.getElementById('btnVerMaisTorneios');

    rodape.innerHTML = '';
    verMais.style.display = torneiosRel.length > limiteTorneios ? '' : 'none';

    if (torneiosRel.length === 0) {
      tabela.innerHTML = '<tr><td colspan="6" style="color:var(--apagado);">Nenhum torneio neste período.</td></tr>';
      return;
    }

    const plural = (q, s, p) => `${q} ${q === 1 ? s : p}`;
    const moeda = c => formatarMoeda(deCentavos(c));

    // Total de todos os torneios do período (não só dos que aparecem na página).
    const campos = ['entradas', 'rake', 'rake_premio', 'premios'];
    const total = Object.fromEntries(campos.map(c => [c, 0]));
    let totalJogadores = 0;
    torneiosRel.forEach(t => {
      campos.forEach(c => { total[c] += paraCentavos(t[c]); });
      totalJogadores += Number(t.jogadores || 0);
    });

    tabela.innerHTML = torneiosRel.slice(0, limiteTorneios).map(t => {

      const encerrado = t.status === 'encerrado';
      const detalheEntradas = [
        plural(Number(t.registros || 0), 'registro', 'registros'),
        Number(t.rebuys || 0) ? plural(Number(t.rebuys), 'rebuy', 'rebuys') : '',
        Number(t.addons || 0) ? plural(Number(t.addons), 'add-on', 'add-ons') : ''
      ].filter(Boolean).join(' · ');
      const rakePremio = paraCentavos(t.rake_premio);

      return `
        <tr>
          <td><a href="diretor.html?id=${encodeURIComponent(t.id)}">${escapeHtml(t.nome)}</a><small>${formatarDataHora(t.criado_em)}</small></td>
          <td>${encerrado ? 'Encerrado' : '<span class="positivo">Em andamento</span>'}</td>
          <td class="num">${Number(t.jogadores || 0)}</td>
          <td class="num">${formatarMoeda(t.entradas)}<small>${detalheEntradas}</small></td>
          <td class="num"><strong>${formatarMoeda(t.rake)}</strong>${rakePremio > 0 ? `<small>${moeda(rakePremio)} foi para prêmios</small>` : ''}</td>
          <td class="num">${formatarMoeda(t.premios)}</td>
        </tr>
      `;
    }).join('');

    rodape.innerHTML = `
      <tr>
        <td colspan="2">Total (${plural(torneiosRel.length, 'torneio', 'torneios')})</td>
        <td class="num">${totalJogadores}</td>
        <td class="num">${moeda(total.entradas)}</td>
        <td class="num">${moeda(total.rake)}${total.rake_premio > 0 ? `<small>${moeda(total.rake_premio)} foi para prêmios</small>` : ''}</td>
        <td class="num">${moeda(total.premios)}</td>
      </tr>
    `;
  }

  // ---------------------------------------------------------------------------
  // Histórico de Movimentações (sessões finalizadas)
  // ---------------------------------------------------------------------------

  // Itens da sessão: buscados só quando o detalhe é aberto.
  async function abrirModalDetalheSessao(jogadorId, nome, sessaoFinalizadaEm) {

    const { data, error } = await client
      .from('movimentacoes')
      .select('id,tipo,modalidade,valor,pago,data')
      .eq('jogador_id', jogadorId)
      .eq('sessao_finalizada_em', sessaoFinalizadaEm)
      .order('data', { ascending: true })
      .order('id', { ascending: true });

    if (error) {
      console.error(error);
      await mostrarAlerta('Não foi possível abrir a sessão. Tente de novo.');
      return;
    }

    const movs = data || [];

    if (movs.length === 0) {
      await mostrarAlerta('Esta sessão não tem mais itens (foi reaberta ou desfeita em outro aparelho).');
      return;
    }

    const r = resumoItensSessao(movs);
    const moeda = c => formatarMoeda(deCentavos(c));
    const linha = (rotulo, valor) => `<div class="rd-linha"><span>${rotulo}</span><strong>${valor}</strong></div>`;

    document.getElementById('detalheHistoricoTitulo').textContent = nome;

    const listaHtml = movs.map(m => `
      <div class="linha-desfazer">
        <div class="linha-desfazer-info">
          <strong>${escapeHtml(m.tipo)} · ${escapeHtml(m.modalidade || '-')}${TIPOS_ENTRADA.includes(m.tipo) && m.pago ? ' · pago na hora' : ''}</strong>
          <span style="color:var(--apagado-2);">${formatarDataHora(m.data)}</span>
        </div>
        <div class="linha-desfazer-valor">
          <strong>${formatarMoeda(m.valor)}</strong>
        </div>
      </div>
    `).join('');

    document.getElementById('detalheHistoricoConteudo').innerHTML = `
      <p style="color:var(--apagado);margin-bottom:4px;">Sessão finalizada em</p>
      <p style="margin-top:0;">${formatarDataHora(sessaoFinalizadaEm)}</p>

      <p style="color:var(--apagado);margin-bottom:4px;">Resultado no jogo</p>
      <p style="margin-top:0;font-size:22px;">${htmlResultado(r.jogo)}</p>

      ${linha('Entrou', moeda(r.entrada) + (r.pagoNaHora ? ` <small style="color:var(--apagado);font-weight:400;">(${moeda(r.pagoNaHora)} pago na hora)</small>` : ''))}
      ${linha('Saiu', moeda(r.saida))}
      ${r.recebido ? linha('Recebido do jogador', moeda(r.recebido)) : ''}
      ${r.pagoJogador ? linha('Pago ao jogador', moeda(r.pagoJogador)) : ''}
      ${r.cobranca ? linha('Cobranças lançadas', moeda(r.cobranca)) : ''}
      ${r.cortesia ? linha('Cortesia da casa', moeda(r.cortesia)) : ''}
      ${linha('Ficou no saldo do jogador', htmlResultado(r.ficouNoSaldo))}

      <div style="max-height:260px;overflow-y:auto;margin-top:10px;">${listaHtml}</div>
    `;

    document.getElementById('modalDetalheHistorico').classList.add('aberto');
  }

  function fecharModalDetalheHistorico() {
    document.getElementById('modalDetalheHistorico').classList.remove('aberto');
  }

  // Sessões já mostradas + se há mais.
  const TAMANHO_PAGINA_HISTORICO = 10;
  let itensHistorico = [];
  let historicoTemMais = false;
  let filtrosCarregados = null;       // filtros da lista atual ("Ver mais" só busca a página seguinte)
  let pedirMaisHistorico = false;

  // Filtros do Histórico.
  let filtroRelatorioJogador = '';
  let periodoHistorico = 'tudo';      // hoje | ontem | 7 | 30 | tudo
  let modalidadeHistorico = '';       // '' | cash | torneio

  // Saldo AGORA dos jogadores da página (código → centavos), igual ao
  // Fechamento (saldo_geral): negativo = jogador deve; positivo = clube paga.
  let saldoHistorico = new Map();

  function trocarPeriodoHistorico(periodo) {
    periodoHistorico = periodo;
    marcarChipsHistorico();
    recarregarHistorico();
  }

  function trocarModalidadeHistorico(modalidade) {
    modalidadeHistorico = modalidade;
    marcarChipsHistorico();
    recarregarHistorico();
  }

  function marcarChipsHistorico() {
    document.querySelectorAll('#periodosHistorico .ch-chip').forEach(b => {
      const ativo = b.dataset.periodo === periodoHistorico;
      b.classList.toggle('ativa', ativo);
      b.setAttribute('aria-pressed', ativo ? 'true' : 'false');
    });
    document.querySelectorAll('#modalidadeHistorico .ch-chip').forEach(b => {
      const ativo = b.dataset.modalidade === modalidadeHistorico;
      b.classList.toggle('ativa', ativo);
      b.setAttribute('aria-pressed', ativo ? 'true' : 'false');
    });
  }

  function mostrarCarregandoHistorico() {
    document.getElementById('btnVerMais').style.display = 'none';
    document.getElementById('relatorio').innerHTML = htmlCarregandoCentral(3);
    document.getElementById('relatorioTabela').innerHTML = Array.from({ length: 3 }, () =>
      '<tr class="rh-esqueleto">' + '<td><span></span></td>'.repeat(5) + '</tr>').join('');
  }

  function mostrarErroHistorico(error) {
    const html = htmlErroCarga(error, 'recarregarAba(\'historico\')');
    document.getElementById('btnVerMais').style.display = 'none';
    document.getElementById('relatorio').innerHTML = html;
    document.getElementById('relatorioTabela').innerHTML = `<tr><td colspan="5" style="white-space:normal;">${html}</td></tr>`;
  }

  async function carregarJogadores() {
    if (!jogadoresSujo && jogadores.length > 0) return;
    const lista = await buscarTodas(() => client.from('jogadores').select('id,nome').order('id', { ascending: true }));
    jogadores = lista.sort((a, b) => a.nome.localeCompare(b.nome));
    jogadoresSujo = false;
  }

  // tudo = true: busca a lista de novo do começo (aviso do Realtime, aba aberta).
  // Senão, com os mesmos filtros e "Ver mais", busca só a página seguinte.
  async function carregarHistorico(tudo = false) {

    const filtros = JSON.stringify([normalizarBusca(filtroRelatorioJogador), periodoHistorico, modalidadeHistorico]);
    const continuar = !tudo && pedirMaisHistorico && filtros === filtrosCarregados && itensHistorico.length > 0;
    pedirMaisHistorico = false;

    if (!continuar && filtros !== filtrosCarregados) mostrarCarregandoHistorico();

    try {
      await carregarJogadores();

      const termo = normalizarBusca(filtroRelatorioJogador);
      const { inicio, fim } = intervaloPeriodoClube(periodoHistorico);

      let ids = null;
      if (termo) {
        ids = jogadores.filter(j => normalizarBusca(j.nome).includes(termo)).map(j => j.id);
        if (ids.length === 0) {
          itensHistorico = [];
          historicoTemMais = false;
          saldoHistorico = new Map();
          filtrosCarregados = filtros;
          renderizarHistorico();
          return;
        }
      }

      const desde = continuar ? itensHistorico.length : 0;
      // Recarga com os mesmos filtros mantém quantas sessões já apareciam.
      const mesmaLista = filtros === filtrosCarregados;
      const ate = continuar
        ? desde + TAMANHO_PAGINA_HISTORICO
        : Math.max(mesmaLista ? itensHistorico.length : 0, TAMANHO_PAGINA_HISTORICO);

      let consulta = client
        .from('relatorio_sessoes')
        .select('jogador,jogador_id,sessao_finalizada_em,entrada,saida,resultado');
      if (inicio) consulta = consulta.gte('sessao_finalizada_em', inicio.toISOString());
      if (fim) consulta = consulta.lt('sessao_finalizada_em', fim.toISOString());
      if (modalidadeHistorico === 'cash') consulta = consulta.eq('tem_cash', true);
      if (modalidadeHistorico === 'torneio') consulta = consulta.eq('tem_torneio', true);
      if (ids) consulta = consulta.in('jogador_id', ids);

      // Uma linha a mais só para saber se existe "Ver mais".
      const { data, error } = await consulta.order('ultimo_id', { ascending: false }).range(desde, ate);

      if (error) throw error;

      const linhas = data || [];
      const tamanho = ate - desde;
      const novos = linhas.slice(0, tamanho).map(s => ({
        jogador: s.jogador,
        jogadorId: s.jogador_id,
        sessaoFinalizadaEm: s.sessao_finalizada_em,
        ...resumoLinhaSessao(s)
      }));

      if (continuar) {
        // Sessão nova no topo durante o "Ver mais" empurra a lista: não repete.
        const vistas = new Set(itensHistorico.map(i => i.jogadorId + '|' + i.sessaoFinalizadaEm));
        itensHistorico = itensHistorico.concat(novos.filter(i => !vistas.has(i.jogadorId + '|' + i.sessaoFinalizadaEm)));
      } else {
        itensHistorico = novos;
      }
      historicoTemMais = linhas.length > tamanho;
      filtrosCarregados = filtros;

      await carregarSaldoHistorico();
      renderizarHistorico();
    } catch (error) {
      filtrosCarregados = null;
      itensHistorico = [];
      mostrarErroHistorico(error);
      throw error;
    }
  }

  // Uma consulta pequena: o saldo pronto (jogadores_resumo, sql/016) de quem
  // aparece na página. Se falhar, o selo simplesmente não aparece.
  async function carregarSaldoHistorico() {

    saldoHistorico = new Map();

    const ids = Array.from(new Set(itensHistorico.map(i => i.jogadorId)));

    if (ids.length === 0) return;

    const { data, error } = await client
      .from('jogadores_resumo')
      .select('jogador_id,saldo_geral')
      .in('jogador_id', ids);

    if (error) {
      console.error(error);
      return;
    }

    (data || []).forEach(r => {
      const c = paraCentavos(r.saldo_geral);
      if (c !== 0) saldoHistorico.set(String(r.jogador_id), c);
    });
  }

  function recarregarHistorico() {
    return executarSerial('relatorio-historico', () => carregarHistorico(false));
  }

  function tratarCliqueHistorico(e) {

    const el = e.target.closest('.jogador-clicavel');

    if (el && el.dataset.jogadorId && el.dataset.sessao) {
      abrirModalDetalheSessao(el.dataset.jogadorId, el.dataset.nome, el.dataset.sessao);
    }
  }

  document.getElementById('relatorio').addEventListener('click', tratarCliqueHistorico);
  document.getElementById('relatorioTabela').addEventListener('click', tratarCliqueHistorico);

  // Selo com o saldo do jogador e link para o Em Aberto já filtrado nele.
  function htmlSeloSaldo(item) {
    const saldo = saldoHistorico.get(String(item.jogadorId));
    if (saldo === undefined) return '';
    const deve = saldo < 0;
    return `<a class="rh-selo ${deve ? 'deve' : 'recebe'}" href="em-aberto.html?busca=${encodeURIComponent(item.jogador)}" title="Saldo de agora (o mesmo que o Fechamento cobra)">Saldo: ${deve ? 'deve' : 'a receber'} ${formatarMoeda(deCentavos(Math.abs(saldo)))}</a>`;
  }

  // Resultado no jogo; sessão só de acerto mostra o acerto (sem cor).
  function htmlResultadoSessao(item) {
    if (item.soAcerto) return `<span class="rh-acerto">Acerto ${textoSaldo(deCentavos(item.acerto))}</span>`;
    return htmlResultado(item.jogo);
  }

  function renderizarHistorico() {

    const relatorio = document.getElementById('relatorio');
    const relatorioTabela = document.getElementById('relatorioTabela');

    document.getElementById('btnVerMais').style.display = historicoTemMais ? '' : 'none';

    if (itensHistorico.length === 0) {
      const filtrando = filtroRelatorioJogador || periodoHistorico !== 'tudo' || modalidadeHistorico;
      const msg = filtrando ? 'Nenhuma sessão finalizada com esses filtros.' : 'Nenhuma sessão finalizada ainda.';
      relatorio.innerHTML = htmlVazioCentral(msg);
      relatorioTabela.innerHTML = `<tr><td colspan="5">${htmlVazioCentral(msg)}</td></tr>`;
      return;
    }

    const atributos = item => `data-jogador-id="${escapeHtml(item.jogadorId)}" data-nome="${escapeHtml(item.jogador)}" data-sessao="${escapeHtml(item.sessaoFinalizadaEm)}"`;
    const moeda = c => formatarMoeda(deCentavos(c));

    relatorio.innerHTML = `<div class="ch-lista">${itensHistorico.map(item => {
      const selo = htmlSeloSaldo(item);
      return htmlItemCentral({
        titulo: `<span class="jogador-clicavel" role="button" tabindex="0" ${atributos(item)}>${escapeHtml(item.jogador)}</span>`,
        detalhe: `Entrou ${moeda(item.entrada)} · Saiu ${moeda(item.saida)}${selo ? `<br>${selo}` : ''}`,
        data: formatarDataHora(item.sessaoFinalizadaEm),
        valor: htmlResultadoSessao(item)
      });
    }).join('')}</div>`;

    relatorioTabela.innerHTML = itensHistorico.map(item => `
        <tr>
          <td class="rh-data">${formatarDataHora(item.sessaoFinalizadaEm)}</td>
          <td><span class="jogador-clicavel" role="button" tabindex="0" ${atributos(item)}>${escapeHtml(item.jogador)}</span>${htmlSeloSaldo(item)}</td>
          <td class="col-num">${moeda(item.entrada)}</td>
          <td class="col-num">${moeda(item.saida)}</td>
          <td class="col-num">${htmlResultadoSessao(item)}</td>
        </tr>
      `).join('');
  }

  // Enter/espaço no nome abre a sessão (acessível pelo teclado).
  ['relatorio', 'relatorioTabela'].forEach(id => document.getElementById(id).addEventListener('keydown', e => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.classList.contains('jogador-clicavel')) {
      e.preventDefault();
      tratarCliqueHistorico(e);
    }
  }));

  function verMaisRelatorio() {
    pedirMaisHistorico = true;
    recarregarHistorico();
  }

  let sugestoesRelatorioAtuais = [];
  let indiceDestacadoRelatorio = 0;

  function destacarSugestaoRelatorio(novoIndice) {

    indiceDestacadoRelatorio = novoIndice;

    const itens = document.querySelectorAll('#sugestoesJogadoresRelatorio .sugestao-item');

    itens.forEach((item, i) => {
      item.classList.toggle('sugestao-selecionada', i === indiceDestacadoRelatorio);
    });

    if (itens[indiceDestacadoRelatorio]) {
      itens[indiceDestacadoRelatorio].scrollIntoView({ block: 'nearest' });
    }
  }

  function selecionarJogadorRelatorio(jogador) {

    document.getElementById('pesquisaJogadorRelatorio').value = jogador.nome;
    filtroRelatorioJogador = jogador.nome;
    document.getElementById('sugestoesJogadoresRelatorio').style.display = 'none';

    recarregarHistorico();
  }

  function filtrarJogadoresRelatorio() {

    const pesquisa = document.getElementById('pesquisaJogadorRelatorio').value;

    filtroRelatorioJogador = pesquisa.trim();

    const sugestoes = document.getElementById('sugestoesJogadoresRelatorio');
    const termo = normalizarBusca(pesquisa);

    sugestoes.innerHTML = '';
    sugestoesRelatorioAtuais = [];

    if (!termo) {
      sugestoes.style.display = 'none';
      buscarHistoricoComAtraso();
      return;
    }

    const filtrados = jogadores
      .filter(j => normalizarBusca(j.nome).includes(termo))
      .sort((a, b) => {
        const aNome = normalizarBusca(a.nome);
        const bNome = normalizarBusca(b.nome);
        const aStarts = aNome.startsWith(termo);
        const bStarts = bNome.startsWith(termo);
        if (aStarts && !bStarts) return -1;
        if (!aStarts && bStarts) return 1;
        return aNome.localeCompare(bNome);
      });

    sugestoesRelatorioAtuais = filtrados;

    if (filtrados.length === 0) {
      sugestoes.style.display = 'none';
      buscarHistoricoComAtraso();
      return;
    }

    sugestoes.style.display = 'block';

    filtrados.forEach((jogador) => {
      const div = document.createElement('div');
      div.className = 'sugestao-item';
      div.innerHTML = `<strong>${escapeHtml(jogador.nome)}</strong>`;
      div.onclick = () => selecionarJogadorRelatorio(jogador);
      sugestoes.appendChild(div);
    });

    destacarSugestaoRelatorio(0);
    buscarHistoricoComAtraso();
  }

  document.getElementById('pesquisaJogadorRelatorio')
    .addEventListener('keydown', function(e) {

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (sugestoesRelatorioAtuais.length === 0) return;
        destacarSugestaoRelatorio(Math.min(indiceDestacadoRelatorio + 1, sugestoesRelatorioAtuais.length - 1));
        return;
      }

      if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (sugestoesRelatorioAtuais.length === 0) return;
        destacarSugestaoRelatorio(Math.max(indiceDestacadoRelatorio - 1, 0));
        return;
      }

      if (e.key === 'Enter') {
        e.preventDefault();
        if (sugestoesRelatorioAtuais[indiceDestacadoRelatorio]) {
          selecionarJogadorRelatorio(sugestoesRelatorioAtuais[indiceDestacadoRelatorio]);
        }
      }
  });

  let atrasoBuscaHistorico = null;

  function buscarHistoricoComAtraso() {
    clearTimeout(atrasoBuscaHistorico);
    atrasoBuscaHistorico = setTimeout(recarregarHistorico, 250);
  }

  // ---------------------------------------------------------------------------
  // Dados
  // ---------------------------------------------------------------------------

  const CARGAS_ABA = { resumo: carregarResumo, historico: () => carregarHistorico(true), cash: carregarCash, torneios: carregarTorneios };

  // Busca a aba aberta se algo mudou desde a última vez. Uma carga por vez
  // por aba; se pedirem outra durante a carga, roda de novo no fim.
  function carregarAbaAtual() {

    const aba = abaAtual;
    const carga = CARGAS_ABA[aba];

    if (!carga || !abaSuja[aba]) return Promise.resolve();

    return executarSerial('relatorio-' + aba, async () => {
      abaSuja[aba] = false;
      try {
        await carga();
      } catch (erro) {
        abaSuja[aba] = true;
        throw erro;
      }
    });
  }

  // Botão "Tentar de novo" dos avisos de erro.
  function recarregarAba(aba) {
    abaSuja[aba] = true;
    if (aba === 'historico') jogadoresSujo = true;
    if (aba === abaAtual) carregarAbaAtual();
  }

  // tabelas: o que mudou (aviso do Realtime); sem argumento = tudo.
  function marcarMudanca(tabelas) {

    const mudou = t => !tabelas || tabelas.has(t);

    if (mudou('movimentacoes')) abaSuja.resumo = abaSuja.historico = abaSuja.cash = abaSuja.torneios = true;
    if (mudou('cash_mesas') || mudou('cash_mesa_recolhimentos')) abaSuja.resumo = abaSuja.cash = true;
    if (mudou('jogadores')) { jogadoresSujo = true; abaSuja.historico = true; }
  }

  // Depois de desfazer/reabrir no "Desfazer / Log" e nos avisos do Realtime.
  function carregarDados(tabelas) {
    marcarMudanca(tabelas);
    return carregarAbaAtual();
  }

  client.auth.onAuthStateChange((event, session) => {
    if (!session && event === 'SIGNED_OUT') {
      window.location.href = 'login.html?redirect=' + encodeURIComponent('relatorio.html');
    }
  });

  mostrarPeriodoResumo();
  trocarAba(location.hash.replace('#', '') || 'resumo');

  (async function inicializar() {

    const { data } = await client.auth.getSession();

    if (!data.session) {
      window.location.href = 'login.html?redirect=' + encodeURIComponent('relatorio.html');
      return;
    }

    adminLiberado = true;
    document.getElementById('btnDesfazer').classList.remove('disabled');

    await carregarAbaAtual();

    // O Realtime pede uma recarga completa ao conectar; logo depois da
    // primeira carga ela só repetiria o download.
    const inicioPagina = Date.now();

    iniciarRealtimeRobusto({
      nome: 'relatorio-realtime',
      tabelas: ['movimentacoes', 'jogadores', 'cash_mesas', 'cash_mesa_recolhimentos'],
      aoMudar: tabelas => {
        if (!tabelas && Date.now() - inicioPagina < 5000) return;
        // "Hoje" muda sozinho às 06:00: a próxima carga já usa o dia novo.
        mostrarPeriodoResumo();
        carregarDados(tabelas);
      }
    });
  })();
