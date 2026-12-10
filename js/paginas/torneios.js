// Código da página torneios.html (fora do HTML por causa da política de segurança CSP).

  // Diálogos (mostrarAlerta / mostrarConfirm), escapeHtml, mensagens de erro
  // do banco e dinheiro em centavos vêm do js/comum.js. O ESC é tratado pelo
  // js/menu.js (fecha o modal de cima).

  const TIPOS_REGISTRO_FIXOS = [
    { chave: 'buy-in', nome: 'Buy-in' },
    { chave: 'free', nome: 'Buy-in Free' },
    { chave: 'rebuy', nome: 'Rebuy' },
    { chave: 'duplo', nome: 'Duplo' },
    { chave: 'triplo', nome: 'Triplo' },
    { chave: 'addon', nome: 'Add-on' },
    { chave: 'bounty', nome: 'Bounty (K.O.)' }
  ];

  let adminLiberado = false;
  let torneioAtualId = null;
  let todosTorneios = [];
  let filtroStatusAtual = 'aberto'; // 'aberto' | 'encerrado' | '' (todos)

  // Valor de entrada e totais (visão torneios_totais) só dos cards já vistos.
  let valoresPorTorneio = new Map(); // id -> primeiro tipo de entrada
  let totaisTorneios = new Map();    // id -> { premio_entradas, jogadores }
  let detalhesCarregados = new Set();
  let detalhesEmCarga = new Set();
  let erroDetalhes = false;

  // Estruturas e padrões: só buscados ao abrir o "Novo Torneio".
  let estruturasPremiacao = [];
  let estruturasBlinds = [];
  let estruturasCarregadas = false;

  // Padrões de "Estruturas de Torneio" (configuracoes.padrao_torneio).
  let padraoTorneio = {};
  let etapaNovoTorneio = 1;
  const TOTAL_ETAPAS_NOVO_TORNEIO = 4;
  // Sempre ativos: não aparecem na lista de Tipos de Registro e não podem ser desabilitados.
  const TIPOS_REGISTRO_OBRIGATORIOS = ['buy-in', 'rebuy'];

  let tiposRegistroAtivos = [];

  client.auth.onAuthStateChange((event, session) => {

    adminLiberado = !!session;

    if (!adminLiberado) {
      window.location.href = `login.html?redirect=${encodeURIComponent(window.location.href)}`;
    }
  });

  async function exigirSessaoOuRedirecionar() {

    const { data } = await client.auth.getSession();

    if (!data.session) {
      window.location.href = `login.html?redirect=${encodeURIComponent(window.location.href)}`;
      return false;
    }

    adminLiberado = true;

    document.getElementById('btnNovoTorneio').classList.remove('disabled');

    return true;
  }

  async function carregarDados() {

    const lista = document.getElementById('listaTorneios');

    const [resConfig, resTorneios] = await Promise.all([
      client.from('configuracoes').select('torneio_atual_id,tipos_registro_ativos,padrao_torneio').eq('id', 1).maybeSingle(),
      // Economia de tráfego: a lista vem só com as colunas dos cards.
      client.from('torneios').select('id,nome,status,criado_em,ajuste_premiacao').order('criado_em', { ascending: false })
    ]);

    const erro = resConfig.error || resTorneios.error;

    if (erro) {
      // Antes a falha aparecia como "Nenhum torneio cadastrado ainda".
      console.error(erro);
      mostrarErroLista(lista, 'Não foi possível carregar os torneios. Confira a internet.');
      return;
    }

    const configuracaoDB = resConfig.data;

    torneioAtualId = configuracaoDB?.torneio_atual_id || null;
    tiposRegistroAtivos = configuracaoDB?.tipos_registro_ativos || TIPOS_REGISTRO_FIXOS.map(t => t.chave);
    tiposRegistroAtivos = [...new Set([...TIPOS_REGISTRO_OBRIGATORIOS, ...tiposRegistroAtivos])];
    padraoTorneio = configuracaoDB?.padrao_torneio || {};

    todosTorneios = resTorneios.data || [];

    valoresPorTorneio = new Map();
    totaisTorneios = new Map();
    detalhesCarregados = new Set();
    erroDetalhes = false;

    renderizarListaTorneios();
  }

  function torneiosDoFiltro() {
    return filtroStatusAtual
      ? todosTorneios.filter(t => (t.status || 'aberto') === filtroStatusAtual)
      : todosTorneios;
  }

  // Busca valor de entrada e totais só dos cards da página que ainda não
  // vieram (antes buscava de todos os torneios do filtro de uma vez: com
  // muitos torneios passava do limite de 1000 linhas e os cards ficavam com "-").
  async function garantirDetalhes(torneios) {

    const ids = torneios.map(t => t.id).filter(id => !detalhesCarregados.has(id) && !detalhesEmCarga.has(id));

    if (ids.length === 0) return;

    ids.forEach(id => detalhesEmCarga.add(id));

    try {
      const [resValores, resTotais] = await Promise.all([
        client.from('torneio_valores').select('torneio_id,tipo,valor_total,ordem').in('torneio_id', ids).order('ordem', { ascending: true }),
        client.from('torneios_totais').select('torneio_id,premio_entradas,jogadores').in('torneio_id', ids)
      ]);

      if (resValores.error || resTotais.error) throw resValores.error || resTotais.error;

      (resValores.data || []).forEach(v => {
        const chave = String(v.torneio_id);
        if (!valoresPorTorneio.has(chave)) valoresPorTorneio.set(chave, v);
      });

      (resTotais.data || []).forEach(t => totaisTorneios.set(String(t.torneio_id), t));

      ids.forEach(id => detalhesCarregados.add(id));
    } catch (erro) {
      console.error(erro);
      erroDetalhes = true;
    } finally {
      ids.forEach(id => detalhesEmCarga.delete(id));
    }

    renderizarListaTorneios();
  }

  function tentarDetalhesDeNovo() {
    erroDetalhes = false;
    renderizarListaTorneios();
  }

  const ICONE_LIXEIRA = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6M10 11v6M14 11v6"/></svg>';
  const ICONE_RELOGIO_TORNEIO = '<svg class="cg-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>';
  const ICONE_PESSOAS_TORNEIO = '<svg class="cg-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="8" r="3.5"/><path d="M2 20c0-3.5 3-6 7-6s7 2.5 7 6"/><circle cx="17" cy="9" r="2.5"/><path d="M17 14c2.8 0 5 2 5 5"/></svg>';
  const ICONE_TROFEU = '<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3"/></svg>';

  function mostrarListaVazia(lista, mensagem) {

    lista.innerHTML = `
      <div class="lista-vazia">
        <span class="lista-vazia-icone">${ICONE_TROFEU}</span>
        <p>${escapeHtml(mensagem)}</p>
      </div>
    `;
  }

  function mostrarErroLista(lista, mensagem) {

    paginacaoTorneios?.esconder();

    lista.innerHTML = `
      <div class="lista-vazia">
        <span class="lista-vazia-icone">${ICONE_TROFEU}</span>
        <p>${escapeHtml(mensagem)}</p>
        <button type="button" class="btn-gray" data-click="carregarDados()">Tentar de novo</button>
      </div>
    `;
  }

  function filtrarTorneiosPorStatus(valor) {

    filtroStatusAtual = valor;
    paginacaoTorneios?.voltarInicio();

    document.querySelectorAll('#filtroSegmentado button').forEach(botao => {
      const ativo = botao.dataset.valor === valor;
      botao.classList.toggle('ativo', ativo);
      botao.setAttribute('aria-pressed', ativo ? 'true' : 'false');
    });

    renderizarListaTorneios();
  }

  let paginacaoTorneios = null;

  function renderizarListaTorneios() {

    const lista = document.getElementById('listaTorneios');

    if (!paginacaoTorneios) paginacaoTorneios = criarPaginacaoCards({ grid: lista, aoMudar: () => renderizarListaTorneios() });
    paginacaoTorneios.esconder();

    lista.innerHTML = '';

    const torneiosFiltrados = torneiosDoFiltro();

    const contador = document.getElementById('contadorTorneios');

    if (contador) {
      contador.textContent = todosTorneios.length === 1
        ? '1 torneio cadastrado'
        : `${todosTorneios.length} torneios cadastrados`;
    }

    if (todosTorneios.length === 0) {
      mostrarListaVazia(lista, 'Nenhum torneio cadastrado ainda.');
      return;
    }

    if (torneiosFiltrados.length === 0) {
      mostrarListaVazia(lista, 'Nenhum torneio encontrado com esse filtro.');
      return;
    }

    const pagina = paginacaoTorneios.fatiar(torneiosFiltrados);

    pagina.forEach(torneio => lista.appendChild(criarCardTorneio(torneio)));

    if (erroDetalhes) {
      const aviso = document.createElement('div');
      aviso.className = 'lista-vazia';
      aviso.style.gridColumn = '1 / -1';
      aviso.innerHTML = `
        <p>Não foi possível carregar os valores dos torneios.</p>
        <button type="button" class="btn-gray" data-click="tentarDetalhesDeNovo()">Tentar de novo</button>
      `;
      lista.appendChild(aviso);
      return;
    }

    garantirDetalhes(pagina);
  }

  function criarCardTorneio(torneio) {

    const chave = String(torneio.id);
    const carregado = detalhesCarregados.has(torneio.id);
    const primeiroValor = valoresPorTorneio.get(chave);

    const ehAtual = torneioAtualId === torneio.id;
    const estaEncerrado = torneio.status === 'encerrado';

    // Mesmo cálculo do Diretor: soma do prêmio das entradas + ajuste manual,
    // em centavos inteiros.
    const tot = totaisTorneios.get(chave);
    const premiacao = deCentavos(paraCentavos(tot?.premio_entradas) + paraCentavos(torneio.ajuste_premiacao));
    const qtdJogadores = Number(tot?.jogadores || 0);
    const textoCarregando = '…';

    const dataFormatada = formatarDataHora(torneio.criado_em);

    // Card no mesmo formato da lista de mesas do Cash Game.
    const div = document.createElement('div');

    div.className = 'cg-mesa-card torneio-card-cg' + (ehAtual ? ' atual' : '');

    div.innerHTML = `
      <div class="cg-mesa-topo">
        <h3>${escapeHtml(torneio.nome)}</h3>
      </div>
      <div class="cg-mesa-linha">${ICONE_RELOGIO_TORNEIO}<span class="torneio-card-data">${escapeHtml(dataFormatada)}</span>
        ${ehAtual && !estaEncerrado
          ? '<span class="cg-badge torneio-atual" title="Torneio atual (aberto)">Atual</span>'
          : `<span class="cg-badge ${estaEncerrado ? 'encerrado' : 'ativo'}">${estaEncerrado ? 'Encerrado' : 'Aberto'}</span>`}
      </div>
      <div class="cg-mesa-numeros">
        <div><span>${primeiroValor ? escapeHtml(primeiroValor.tipo) : 'Buy-in'}</span><strong>${!carregado ? textoCarregando : (primeiroValor ? formatarMoeda(primeiroValor.valor_total) : '-')}</strong></div>
        <div><span>Premiação</span><strong>${carregado ? formatarMoeda(premiacao) : textoCarregando}</strong></div>
      </div>
      <div class="cg-mesa-linha torneio-card-rodape">${ICONE_PESSOAS_TORNEIO}<span>${carregado ? `${qtdJogadores} ${qtdJogadores === 1 ? 'jogador' : 'jogadores'}` : textoCarregando}</span></div>
    `;

    const rodape = div.querySelector('.torneio-card-rodape');

    // Excluir só aparece em torneio encerrado.
    if (estaEncerrado) {

      const btnExcluir = document.createElement('button');

      btnExcluir.type = 'button';
      btnExcluir.className = 'torneio-card-excluir';
      btnExcluir.innerHTML = ICONE_LIXEIRA;
      btnExcluir.title = 'Excluir torneio';
      btnExcluir.setAttribute('aria-label', btnExcluir.title);
      btnExcluir.onclick = e => { e.stopPropagation(); excluirTorneio(torneio.id, torneio.nome); };
      btnExcluir.onkeydown = e => e.stopPropagation();

      rodape.appendChild(btnExcluir);
    }

    // O card inteiro é o botão (como no Cash Game): abre o torneio no Diretor
    // pelo endereço (diretor.html?id=…). Um torneio aberto que ainda não é o
    // atual vira o atual antes (a TV no automático acompanha); um encerrado
    // só é consultado e não mexe no torneio atual.
    const acao = document.createElement('span');
    acao.className = 'cg-mesa-acao torneio-card-acao';
    acao.textContent = 'Abrir torneio ›';
    rodape.appendChild(acao);

    const abreDireto = ehAtual || estaEncerrado;

    const executar = () => {
      if (abreDireto) window.location.href = urlDiretor(torneio.id);
      else selecionarTorneio(torneio.id);
    };

    div.setAttribute('role', abreDireto ? 'link' : 'button');
    div.setAttribute('aria-label', `${torneio.nome}: abrir torneio`);
    div.tabIndex = 0;
    div.onclick = executar;
    div.onkeydown = e => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); executar(); }
    };

    return div;
  }

  // Trava contra clique duplo / Enter repetido nas ações da lista.
  let acaoListaEmAndamento = false;

  async function selecionarTorneio(torneioId) {

    if (!adminLiberado || acaoListaEmAndamento) return;

    acaoListaEmAndamento = true;

    // Sem confirmação: torna o torneio atual e abre no Diretor.
    const { error } = await client
      .from('configuracoes')
      .update({ torneio_atual_id: torneioId })
      .eq('id', 1);

    if (error) {
      acaoListaEmAndamento = false;
      console.error(error);
      await mostrarAlerta('Erro ao selecionar o torneio. Confira a internet e tente de novo.');
      return;
    }

    window.location.href = urlDiretor(torneioId);
  }

  function urlDiretor(torneioId) {
    return `diretor.html?id=${encodeURIComponent(torneioId)}`;
  }

  async function excluirTorneio(torneioId, nomeTorneio) {

    if (!adminLiberado || acaoListaEmAndamento) return;

    acaoListaEmAndamento = true;

    try {
      await excluirTorneioConfirmado(torneioId, nomeTorneio);
    } finally {
      acaoListaEmAndamento = false;
    }
  }

  async function excluirTorneioConfirmado(torneioId, nomeTorneio) {

    const torneio = todosTorneios.find(t => t.id === torneioId);

    if (!torneio || torneio.status !== 'encerrado') {
      await mostrarAlerta('Só é possível excluir torneios encerrados.');
      return;
    }

    // Torneio com movimentações (entradas, pagamentos, prêmios) fica guardado:
    // o histórico financeiro não pode perder o vínculo (sql/014).
    const { count: qtdMovs, error: erroContagem } = await client
      .from('movimentacoes')
      .select('id', { count: 'exact', head: true })
      .eq('torneio_id', torneioId);

    if (erroContagem) {
      console.error(erroContagem);
      await mostrarAlerta('Erro ao verificar as movimentações do torneio. Tente novamente.');
      return;
    }

    if (qtdMovs > 0) {
      await mostrarAlerta(avisoTorneioComMovimentacoes(nomeTorneio, qtdMovs));
      return;
    }

    if (!await mostrarConfirm(`Excluir permanentemente o torneio "${nomeTorneio}"? Essa ação não pode ser desfeita. A classificação e o vínculo com o ranking dele também são apagados.`)) return;

    const { error } = await client
      .from('torneios')
      .delete()
      .eq('id', torneioId);

    if (error) {
      console.error(error);
      // 23503: entrou alguma movimentação no meio do caminho.
      await mostrarAlerta(error.code === '23503'
        ? avisoTorneioComMovimentacoes(nomeTorneio)
        : 'Erro ao excluir torneio');
      return;
    }

    await carregarDados();
  }

  function avisoTorneioComMovimentacoes(nomeTorneio, qtd) {
    return `O torneio "${nomeTorneio}" tem ${qtd ? qtd + ' movimentação(ões)' : 'movimentações'} (entradas, pagamentos ou prêmios) e por isso não pode ser excluído: o histórico financeiro precisa continuar ligado a ele.\n\nSe era um torneio de teste, desfaça as movimentações dele primeiro (Diretor > Desfazer / Log) e depois exclua.`;
  }

  function criarLinhaTipoFixo(tipoFixo, total, rake, containerId, ativo = false, fichas = 0) {

    const div = document.createElement('div');

    div.className = 'linha-tipo-pagamento';
    div.dataset.tipoChave = tipoFixo.chave;
    div.dataset.tipoNome = tipoFixo.nome;

    if (tipoFixo.chave === 'bounty') {

      div.innerHTML = `
        <span class="tipo-nome-fixo">${escapeHtml(tipoFixo.nome)}</span>
        <input type="number" class="tipo-total" placeholder="Valor do bounty" min="0" step="0.01" inputmode="decimal" value="${escapeHtml(total)}" style="flex:2;">
        <span style="color:var(--apagado);font-size:12px;">Descontado do prêmio a cada Registro/Rebuy</span>
      `;

      document.getElementById(containerId).appendChild(div);
      return;
    }

    if (tipoFixo.chave === 'free') {

      // Buy-in Free pode ter valor zero: a ativação é pela caixa "Ativo",
      // não pelo valor preenchido.
      div.innerHTML = `
        <span class="tipo-nome-fixo">${escapeHtml(tipoFixo.nome)}</span>
        <label style="display:flex;align-items:center;gap:6px;white-space:nowrap;">
          <input type="checkbox" class="tipo-ativo" style="width:auto;margin:0;" ${ativo ? 'checked' : ''}> Ativo
        </label>
        <input type="number" class="tipo-total" placeholder="Valor (pode ser 0)" min="0" step="0.01" inputmode="decimal" value="${escapeHtml(total || '')}">
        <input type="number" class="tipo-rake" placeholder="Rake" min="0" step="0.01" inputmode="decimal" value="${escapeHtml(rake || '')}">
        <input type="number" class="tipo-fichas" placeholder="Fichas" title="Montante de fichas desta entrada" min="0" step="1" inputmode="numeric" value="${escapeHtml(fichas || '')}">
      `;

      document.getElementById(containerId).appendChild(div);
      return;
    }

    div.innerHTML = `
      <span class="tipo-nome-fixo">${escapeHtml(tipoFixo.nome)}</span>
      <input type="number" class="tipo-total" placeholder="Valor total (deixe vazio p/ desativar)" min="0" step="0.01" inputmode="decimal" value="${escapeHtml(total)}">
      <input type="number" class="tipo-rake" placeholder="Rake" min="0" step="0.01" inputmode="decimal" value="${escapeHtml(rake)}">
      <span class="tipo-prize">R$ 0,00</span>
      <input type="number" class="tipo-fichas" placeholder="Fichas" title="Montante de fichas desta entrada" min="0" step="1" inputmode="numeric" value="${escapeHtml(fichas || '')}">
    `;

    const inputTotal = div.querySelector('.tipo-total');
    const inputRake = div.querySelector('.tipo-rake');
    const spanPrize = div.querySelector('.tipo-prize');

    function recalcular() {
      const prizeCent = Math.max(paraCentavos(inputTotal.value) - paraCentavos(inputRake.value), 0);
      spanPrize.textContent = formatarMoeda(deCentavos(prizeCent));
    }

    inputTotal.addEventListener('input', recalcular);
    inputRake.addEventListener('input', recalcular);

    recalcular();

    document.getElementById(containerId).appendChild(div);
  }

  // Lê os tipos marcados. Valores em reais arredondados a centavos; o prêmio
  // (valor − rake) é calculado de novo pelo banco (criar_torneio).
  function lerLinhasTiposPagamento(containerId) {

    const linhas = Array.from(document.querySelectorAll(`#${containerId} .linha-tipo-pagamento`));

    return linhas
      .map((linha, index) => {

        const tipoNome = linha.dataset.tipoNome;
        const totalCent = paraCentavos(linha.querySelector('.tipo-total').value);
        const inputRake = linha.querySelector('.tipo-rake');
        const rakeCent = inputRake ? paraCentavos(inputRake.value) : 0;
        const ehBounty = linha.dataset.tipoChave === 'bounty';
        const checkAtivo = linha.querySelector('.tipo-ativo');
        const inputFichas = linha.querySelector('.tipo-fichas');

        return {
          tipo: tipoNome,
          valor_total: deCentavos(totalCent),
          valor_rake: deCentavos(rakeCent),
          valor_prize: ehBounty ? 0 : deCentavos(Math.max(totalCent - rakeCent, 0)),
          ordem: index,
          fichas: inputFichas ? Math.max(parseInt(inputFichas.value, 10) || 0, 0) : 0,
          _ativo: checkAtivo ? checkAtivo.checked : totalCent > 0
        };
      })
      .filter(t => t.tipo && t._ativo)
      .map(({ _ativo, ...t }) => t);
  }

  // Mesmas regras do banco (criar_torneio): mensagem já na etapa 1.
  function problemaNosTipos(tipos) {

    if (tipos.length === 0) return 'Adicione ao menos um tipo de pagamento com valor';

    const invalido = tipos.find(t => t.valor_total < 0 || t.valor_total > 1000000 || t.valor_rake < 0);
    if (invalido) return `${invalido.tipo}: o valor tem que ser de R$ 0 a R$ 1.000.000,00.`;

    const rakeAlto = tipos.find(t => t.valor_rake > t.valor_total);
    if (rakeAlto) return `${rakeAlto.tipo}: o rake não pode ser maior que o valor.`;

    return null;
  }

  function obterProximoNomeTorneio() {

    const prefixo = 'RPG Poker Club #';

    let maiorNumero = 0;

    todosTorneios.forEach(t => {

      if (t.nome && t.nome.startsWith(prefixo)) {

        const numero = parseInt(t.nome.slice(prefixo.length), 10);

        if (!isNaN(numero) && numero > maiorNumero) {
          maiorNumero = numero;
        }
      }
    });

    return `${prefixo}${maiorNumero + 1}`;
  }

  async function garantirEstruturas() {

    if (estruturasCarregadas) return true;

    const [resPremiacao, resBlinds] = await Promise.all([
      client.from('premiacao_estruturas').select('id,nome').order('id', { ascending: true }),
      client.from('estruturas_blinds').select('id,nome,niveis').order('id', { ascending: true })
    ]);

    if (resPremiacao.error || resBlinds.error) {
      console.error(resPremiacao.error || resBlinds.error);
      await mostrarAlerta('Não foi possível carregar as estruturas de premiação e de blinds. Confira a internet e tente de novo.');
      return false;
    }

    estruturasPremiacao = resPremiacao.data || [];
    estruturasBlinds = resBlinds.data || [];
    estruturasCarregadas = true;

    return true;
  }

  let abrindoNovoTorneio = false;

  async function abrirModalNovoTorneio() {

    if (!adminLiberado || abrindoNovoTorneio) return;

    abrindoNovoTorneio = true;

    try {
      if (!await garantirEstruturas()) return;
    } finally {
      abrindoNovoTorneio = false;
    }

    // Chave nova a cada abertura: o mesmo torneio nunca é criado duas vezes.
    chaveNovoTorneio = gerarChaveOperacao();

    document.getElementById('novoTorneioNome').value = obterProximoNomeTorneio();

    const container = document.getElementById('linhasTiposPagamento');
    container.innerHTML = '';

    const tiposDisponiveis = TIPOS_REGISTRO_FIXOS.filter(t => tiposRegistroAtivos.includes(t.chave));

    if (tiposDisponiveis.length === 0) {
      container.innerHTML = '<p style="color:var(--apagado);">Nenhum tipo ativo globalmente. Ative em "Estruturas de Torneio".</p>';
    } else {
      tiposDisponiveis.forEach(t => criarLinhaTipoFixo(t, 0, 0, 'linhasTiposPagamento'));
    }

    // Etapas 2 a 4 vêm com o padrão de "Estruturas de Torneio" (dá para trocar).
    const padrao5030 = estruturasPremiacao.find(e => e.nome === '50% - 30% - 20%');
    const premiacaoPadrao = 'premiacao_estrutura_id' in padraoTorneio
      ? padraoTorneio.premiacao_estrutura_id
      : (padrao5030 ? padrao5030.id : null);

    preencherSelect('novoTorneioEstruturaPremiacao', estruturasPremiacao, premiacaoPadrao, e => e.nome);
    preencherSelect('novoTorneioEstruturaBlinds', estruturasBlinds, padraoTorneio.estrutura_blinds_id, e => `${e.nome} (${(e.niveis || []).length} níveis)`);

    document.getElementById('novoTorneioArredondamento').value = padraoTorneio.arredondamento_premiacao ?? 1;
    document.getElementById('novoTorneioLimiteRebuy').value = padraoTorneio.limite_rebuy ?? '';
    document.getElementById('novoTorneioLimiteAddon').value = padraoTorneio.limite_addon ?? '';

    const timechipPadrao = tsTimechip(padraoTorneio);
    document.getElementById('novoTorneioTimechipFichas').value = timechipPadrao ? timechipPadrao.fichas : '';
    document.getElementById('novoTorneioTimechipAteNivel').value = timechipPadrao ? timechipPadrao.ateNivel : '';

    mostrarEtapaNovoTorneio(1);

    document.getElementById('modalNovoTorneio').classList.add('aberto');
  }

  function preencherSelect(id, itens, selecionadoId, rotulo) {

    const select = document.getElementById(id);

    select.innerHTML = '<option value="">Nenhuma selecionada</option>' +
      itens.map(e => `<option value="${escapeHtml(e.id)}">${escapeHtml(rotulo(e))}</option>`).join('');

    select.value = itens.some(e => e.id === Number(selecionadoId)) ? String(selecionadoId) : '';
  }

  function mostrarEtapaNovoTorneio(etapa) {

    etapaNovoTorneio = etapa;

    for (let i = 1; i <= TOTAL_ETAPAS_NOVO_TORNEIO; i++) {
      document.getElementById(`novoTorneioEtapa${i}`).classList.toggle('oculto', i !== etapa);
    }

    document.querySelectorAll('#wizardPassos [data-etapa]').forEach(el => {
      const n = Number(el.dataset.etapa);
      el.classList.toggle('ativo', n === etapa);
      el.classList.toggle('feito', n < etapa);
    });

    document.getElementById('btnWizardVoltar').textContent = etapa === 1 ? 'Cancelar' : '← Voltar';
    document.getElementById('btnWizardAvancar').textContent = etapa === TOTAL_ETAPAS_NOVO_TORNEIO ? 'Criar Torneio' : 'Avançar →';
  }

  function fecharModalNovoTorneio() {

    document.getElementById('modalNovoTorneio').classList.remove('aberto');
  }

  function voltarEtapaNovoTorneio() {

    if (criandoTorneio) return;

    if (etapaNovoTorneio === 1) {
      fecharModalNovoTorneio();
      return;
    }

    mostrarEtapaNovoTorneio(etapaNovoTorneio - 1);
  }

  async function avancarEtapaNovoTorneio() {

    if (criandoTorneio) return;

    if (etapaNovoTorneio === 1) {

      if (!document.getElementById('novoTorneioNome').value.trim()) {
        await mostrarAlerta('Informe o nome do torneio');
        return;
      }

      const problema = problemaNosTipos(lerLinhasTiposPagamento('linhasTiposPagamento'));

      if (problema) {
        await mostrarAlerta(problema);
        return;
      }
    }

    if (etapaNovoTorneio === 3) {

      const problema = problemaTimechipNovoTorneio();

      if (problema) {
        await mostrarAlerta(problema);
        return;
      }
    }

    if (etapaNovoTorneio < TOTAL_ETAPAS_NOVO_TORNEIO) {
      mostrarEtapaNovoTorneio(etapaNovoTorneio + 1);
      return;
    }

    await confirmarNovoTorneio();
  }

  function lerNumeroOuNulo(id) {
    const valor = document.getElementById(id).value.trim();
    return valor === '' ? null : Math.max(parseInt(valor, 10) || 0, 0);
  }

  // Timechip (sql/037) como digitado: bônus vazio = 0, nível vazio = null,
  // texto inválido = NaN.
  function lerTimechipNovoTorneio() {
    const ler = id => {
      const campo = document.getElementById(id);
      const texto = campo.value.trim();
      if (campo.validity?.badInput) return NaN;
      if (texto === '') return null;
      const numero = Number(texto);
      return Number.isInteger(numero) ? numero : NaN;
    };
    const fichas = ler('novoTorneioTimechipFichas') ?? 0;
    return { timechip_fichas: fichas, timechip_ate_nivel: fichas === 0 ? null : ler('novoTorneioTimechipAteNivel') };
  }

  function problemaTimechipNovoTorneio() {
    const { timechip_fichas: fichas, timechip_ate_nivel: ateNivel } = lerTimechipNovoTorneio();
    const estruturaId = document.getElementById('novoTorneioEstruturaBlinds').value;
    const estrutura = estruturasBlinds.find(e => String(e.id) === String(estruturaId));
    return tsProblemaTimechip(fichas, ateNivel, estrutura ? (estrutura.niveis || []).length : 0);
  }

  // Trava da criação: o botão fica desabilitado de verdade (a classe
  // .disabled só bloqueava o mouse; Enter no botão criava outro torneio).
  let criandoTorneio = false;
  let chaveNovoTorneio = null;

  function travarCriacao(travar) {
    criandoTorneio = travar;
    ['btnWizardAvancar', 'btnWizardVoltar'].forEach(id => {
      const btn = document.getElementById(id);
      btn.disabled = travar;
      btn.classList.toggle('disabled', travar);
    });
  }

  async function confirmarNovoTorneio() {

    if (criandoTorneio) return;

    const nome = document.getElementById('novoTorneioNome').value.trim();
    const tipos = lerLinhasTiposPagamento('linhasTiposPagamento');

    if (!nome || problemaNosTipos(tipos)) {
      await mostrarAlerta('Volte à primeira etapa e confira o nome e os valores');
      return;
    }

    const estruturaPremiacaoId = document.getElementById('novoTorneioEstruturaPremiacao').value || null;
    const estruturaBlindsId = document.getElementById('novoTorneioEstruturaBlinds').value || null;
    const arredondamentoTexto = document.getElementById('novoTorneioArredondamento').value;
    const arredondamento = arredondamentoTexto === '' ? 1 : Math.max(parseInt(arredondamentoTexto, 10) || 0, 0);
    const limiteRebuy = lerNumeroOuNulo('novoTorneioLimiteRebuy');
    const limiteAddon = lerNumeroOuNulo('novoTorneioLimiteAddon');

    const problemaTimechip = problemaTimechipNovoTorneio();

    if (problemaTimechip) {
      await mostrarAlerta(`${problemaTimechip} Volte à etapa Estrutura de Blinds.`);
      return;
    }

    const timechip = lerTimechipNovoTorneio();

    const torneioAtualExistente = todosTorneios.find(t => t.id === torneioAtualId);

    travarCriacao(true);

    try {

      if (torneioAtualExistente && torneioAtualExistente.status !== 'encerrado') {
        if (!await mostrarConfirm(`Já existe o torneio "${torneioAtualExistente.nome}" em andamento. Iniciar um novo torneio agora?`)) {
          return;
        }
      }

      const dados = {
        nome,
        premiacaoId: estruturaPremiacaoId ? Number(estruturaPremiacaoId) : null,
        blindsId: estruturaBlindsId ? Number(estruturaBlindsId) : null,
        arredondamento,
        limiteRebuy,
        limiteAddon,
        tipos
      };

      const { data, error } = await client.rpc('criar_torneio', {
        p_nome: dados.nome,
        p_premiacao_estrutura_id: dados.premiacaoId,
        p_estrutura_blinds_id: dados.blindsId,
        p_arredondamento: dados.arredondamento,
        p_limite_rebuy: dados.limiteRebuy,
        p_limite_addon: dados.limiteAddon,
        p_valores: dados.tipos.map(({ valor_prize, ...t }) => t),
        p_chave: chaveNovoTorneio
      });

      if (error) {
        console.error(error);
        await mostrarAlerta(erroDeRede(error)
          ? 'A internet falhou ao criar o torneio. Toque em "Criar Torneio" de novo: ele não será criado duas vezes.'
          : mensagemErroBanco(error, 'Erro ao criar torneio'));
        return;
      }

      if (!data?.torneio_id) {
        await mostrarAlerta('Erro ao criar torneio');
        return;
      }

      // Timechip (sql/037): gravado no torneio recém-criado.
      if (timechip.timechip_fichas > 0) {
        const { error: erroTimechip } = await client
          .from('torneios')
          .update(timechip)
          .eq('id', data.torneio_id);

        if (erroTimechip) {
          console.error(erroTimechip);
          await mostrarAlerta('O torneio foi criado, mas o Timechip não foi gravado. Configure de novo no Diretor: Configurar > Estrutura de Blinds.');
        }
      }

      window.location.href = urlDiretor(data.torneio_id);

    } finally {
      travarCriacao(false);
    }
  }

  // Menu "Torneios": com um único torneio ativo, abre direto no Diretor.
  // Com zero ou mais de um, mostra a seleção. O "voltar" do Diretor usa
  // torneios.html?lista para sempre mostrar a seleção.
  async function abrirTorneioAtivoUnico() {

    if (new URLSearchParams(location.search).has('lista')) return false;

    const { data: torneiosDB, error } = await client.from('torneios').select('id,status').neq('status', 'encerrado');

    if (error) return false;

    const ativos = torneiosDB || [];

    if (ativos.length !== 1) return false;

    const { data: configuracaoDB, error: erroConfig } = await client
      .from('configuracoes')
      .select('torneio_atual_id')
      .eq('id', 1)
      .maybeSingle();

    if (erroConfig) return false;

    if (String(configuracaoDB?.torneio_atual_id) !== String(ativos[0].id)) {

      const { error: erroSelecao } = await client
        .from('configuracoes')
        .update({ torneio_atual_id: ativos[0].id })
        .eq('id', 1);

      if (erroSelecao) {
        console.error(erroSelecao);
        return false;
      }
    }

    location.replace(urlDiretor(ativos[0].id));
    return true;
  }

  (async function inicializar() {

    const autenticado = await exigirSessaoOuRedirecionar();

    if (!autenticado) return;

    if (await abrirTorneioAtivoUnico()) return;

    await carregarDados();
  })();

