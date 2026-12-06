// Código da página cash-mesa.html (fora do HTML por causa da política de segurança CSP).
  // Só aceita um id no formato do banco (uuid); qualquer outra coisa = sem mesa.
  const mesaId = (id => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id || '') ? id : null)(
    new URLSearchParams(location.search).get('id'));
  const ABAS = ['registros', 'financeiro', 'fechamento', 'historico'];
  const ROTULO_RECOLHIMENTO = { rake: 'Rake', caixinha: 'Caixinha', jackpot: 'Jackpot' };
  const CHAVE_VALORES_OCULTOS = 'cashValoresOcultos';
  const ICONE_OLHO = '<svg class="cg-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
  const ICONE_OLHO_FECHADO = '<svg class="cg-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.6 5.1A10.4 10.4 0 0 1 12 5c6.4 0 10 7 10 7a17.6 17.6 0 0 1-3.2 4.1M6.6 6.6A17.4 17.4 0 0 0 2 12s3.6 7 10 7a9.7 9.7 0 0 0 5.4-1.6"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2M3 3l18 18"/></svg>';
  const ICONE_LIXEIRA = '<svg class="cg-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6M10 11v6M14 11v6"/></svg>';

  const ICONE_PESSOAS = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="8" r="3.5"/><path d="M2 20c0-3.5 3-6 7-6s7 2.5 7 6"/><circle cx="17" cy="9" r="2.5"/><path d="M17 14c2.8 0 5 2 5 5"/></svg>';
  const ICONE_MAIS = '<svg class="cg-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';
  const ICONE_NOVO_JOGADOR = '<svg class="cg-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="10" cy="8" r="3.5"/><path d="M3 20c0-3.5 3-6 7-6 1.5 0 2.9.3 4 1M18 14v6M15 17h6"/></svg>';
  const ICONE_RELOGIO = '<svg class="cg-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>';
  const ICONE_FECHAR = '<svg class="cg-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M15 9l-6 6M9 9l6 6"/></svg>';
  const ICONE_REABRIR = '<svg class="cg-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5"/></svg>';

  let mesa = null;
  let jogadores = [];
  let assentos = [];
  let movs = [];
  let tabelasMudadasMesa = null;
  let recolhimentos = [];
  let dealersConhecidos = [];
  let adminLiberado = false;
  let abaAtual = 'registros';
  let valoresOcultos = false;
  let recolhimentoTipo = null;

  try { valoresOcultos = localStorage.getItem(CHAVE_VALORES_OCULTOS) === '1'; } catch (e) { /* sem armazenamento: começa visível */ }

  // chave: gerada ao abrir o modal. Tentar de novo depois de um erro usa a
  // mesma chave, então o banco não grava duas vezes (sql/024).
  let compraContexto = null;     // { modo: 'sentar' | 'compra' | 'voltar', jogador, chave }
  let compraPago = false;
  let devolucaoContexto = null;  // { jogador, chave }
  let devolucaoLevantar = true;
  let recolhimentoChave = null;
  let sugestoesBusca = [];
  let indiceBusca = 0;

  // Uma gravação de cada vez: Enter repetido, duplo clique ou o teclado num
  // botão travado não gravam de novo enquanto a primeira não termina.
  let gravando = false;

  // ---------------------------------------------------------------------------
  // Utilidades
  // ---------------------------------------------------------------------------

  // disabled de verdade (bloqueia também o teclado) + a aparência de travado.
  function travarBotao(btn, travar) {
    btn.disabled = travar;
    btn.classList.toggle('disabled', travar);
  }

  // Centavos inteiros (js/comum.js: arredonda meio centavo como o banco).
  const centavos = paraCentavos;
  const reais = deCentavos;
  const somar = lista => reais(lista.reduce((s, item) => s + centavos(item.valor), 0));

  // Valor na tela (respeita o "olhinho"); modais e avisos usam formatarMoeda direto.
  const moeda = v => valoresOcultos ? 'R$ ••••' : formatarMoeda(v);

  function renderizarBotaoOlho() {
    const btn = document.getElementById('btnOcultarValores');
    const rotulo = valoresOcultos ? 'Mostrar valores' : 'Ocultar valores';
    btn.innerHTML = valoresOcultos ? ICONE_OLHO_FECHADO : ICONE_OLHO;
    btn.title = rotulo;
    btn.setAttribute('aria-label', rotulo);
    btn.setAttribute('aria-pressed', String(valoresOcultos));
  }

  function alternarValoresOcultos() {
    valoresOcultos = !valoresOcultos;
    try { localStorage.setItem(CHAVE_VALORES_OCULTOS, valoresOcultos ? '1' : '0'); } catch (e) { /* segue sem guardar */ }
    renderizarBotaoOlho();
    if (mesa) renderizarTudo();
  }

  // Valor digitado em reais, arredondado ao centavo como o banco (1,005 → 1,01).
  // Campo vazio = null. Texto que o navegador não entendeu (ex.: "10,5" em
  // alguns navegadores) = NaN: o campo parece preenchido, mas chega vazio.
  function lerValor(id) {
    const campo = document.getElementById(id);
    if (campo.validity?.badInput) return NaN;
    const texto = String(campo.value || '').trim().replace(',', '.');
    if (texto === '') return null;
    const valor = Number(texto);
    return Number.isFinite(valor) ? reais(centavos(valor)) : NaN;
  }

  // Aviso de erro ao gravar: recusa do banco, queda de rede ou a mensagem padrão.
  function mensagemErroGravar(error, padrao) {
    if (erroDeRede(error)) {
      return 'Sem resposta do servidor. Não dá para saber se foi gravado. Quando a internet voltar, toque no botão de novo: não grava duas vezes.';
    }
    return mensagemErroBanco(error, padrao);
  }

  function hora(valor) {
    return new Date(valor).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  }

  function duracao(inicio, fim) {
    const minutos = Math.max(0, Math.floor(((fim ? new Date(fim) : new Date()) - new Date(inicio)) / 60000));
    const h = Math.floor(minutos / 60);
    const m = minutos % 60;
    return h > 0 ? `${h} h ${m} min` : `${m} min`;
  }

  function mesaEncerrada() {
    return mesa?.status === 'encerrado';
  }

  // escapeHtml, mostrarAlerta e mostrarConfirm: js/comum.js.

  function abrirModal(id) {
    document.getElementById(id).classList.add('aberto');
  }

  function abrirCentralDaMesa() {
    abrirCentralHistorico({ mesaId, aoAlterar: carregarDados });
  }

  function fecharModal(id) {
    document.getElementById(id).classList.remove('aberto');
  }

  // ---------------------------------------------------------------------------
  // Cálculos da mesa
  // ---------------------------------------------------------------------------

  function totaisMesa() {

    const compras = somar(movs.filter(m => m.tipo === 'Entrada'));
    const devolucoes = somar(movs.filter(m => m.tipo === 'Saída'));
    const rake = somar(recolhimentos.filter(r => r.tipo === 'rake'));
    const caixinha = somar(recolhimentos.filter(r => r.tipo === 'caixinha'));
    const jackpot = somar(recolhimentos.filter(r => r.tipo === 'jackpot'));
    const retiradas = reais(centavos(rake) + centavos(caixinha) + centavos(jackpot));
    const saidas = reais(centavos(devolucoes) + centavos(retiradas));
    const fichas = reais(centavos(compras) - centavos(saidas));

    return { compras, devolucoes, rake, caixinha, jackpot, retiradas, saidas, fichas };
  }

  function valoresJogador(nome) {

    const dele = movs.filter(m => m.jogador === nome);
    const saidas = dele.filter(m => m.tipo === 'Saída');
    const ultima = saidas.slice().sort((a, b) => new Date(b.data) - new Date(a.data) || b.id - a.id)[0];

    const compras = somar(dele.filter(m => m.tipo === 'Entrada'));
    const devolucoes = somar(saidas);

    return {
      compras,
      devolucoes,
      saldo: reais(centavos(devolucoes) - centavos(compras)),
      ultimaDevolucao: ultima ? Number(ultima.valor) : 0
    };
  }

  function sentados() {
    return assentos.filter(a => !a.levantou_em).sort((a, b) => new Date(a.sentou_em) - new Date(b.sentou_em));
  }

  // ---------------------------------------------------------------------------
  // Abas
  // ---------------------------------------------------------------------------

  function trocarAba(aba) {

    if (!ABAS.includes(aba)) aba = 'registros';
    abaAtual = aba;

    document.querySelectorAll('.cg-abas .cg-aba').forEach(b => {
      b.classList.toggle('ativa', b.dataset.aba === aba);
      b.setAttribute('aria-selected', String(b.dataset.aba === aba));
    });
    ABAS.forEach(nome => document.getElementById('painel-' + nome).classList.toggle('ativo', nome === aba));

    try {
      history.replaceState(null, '', location.pathname + location.search + (aba === 'registros' ? '' : '#' + aba));
    } catch (e) { /* sem permissão para mudar o endereço: segue sem guardar a aba */ }
  }

  // ---------------------------------------------------------------------------
  // Dados
  // ---------------------------------------------------------------------------

  // parcial = veio de um aviso do Realtime (tabelasMudadasMesa diz o que
  // mudou); qualquer outra chamada recarrega tudo.
  function carregarDados(parcial = false) {
    if (!parcial) tabelasMudadasMesa = null;
    // Depois de recarregar, atualiza também o modal Em Aberto do jogador, se
    // estiver aberto (o Fechamento percebe se os lançamentos mudaram).
    return executarSerial('dados-cash-mesa', carregarDadosAgora).then(agendarRecargaHistoricoJogador);
  }

  function mostrarAvisoMesa(html) {
    const aviso = document.getElementById('avisoMesa');
    aviso.innerHTML = html;
    aviso.classList.remove('oculto');
    document.getElementById('conteudoMesa').classList.add('oculto');
  }

  async function carregarDadosAgora() {

    if (!mesaId) {
      mostrarAvisoMesa('<p>Mesa não informada. <a href="index.html?lista">Voltar para as mesas</a></p>');
      return;
    }

    const { data: mesaDB, error: erroMesa } = await client
      .from('cash_mesas')
      .select('*')
      .eq('id', mesaId)
      .maybeSingle();

    if (erroMesa) {
      console.error(erroMesa);
      mostrarAvisoMesa('<p>Não foi possível carregar a mesa. Tente atualizar a página.</p>');
      return;
    }

    if (!mesaDB) {
      mostrarAvisoMesa('<p>Mesa não encontrada. <a href="index.html?lista">Voltar para as mesas</a></p>');
      return;
    }

    mesa = mesaDB;

    // Economia de tráfego: num aviso do Realtime, cadastro de jogadores e
    // lista de dealers só são buscados de novo se mudaram.
    const tabelasDestaCarga = tabelasMudadasMesa;
    const completa = !tabelasDestaCarga;
    const mudou = tabela => completa || tabelasDestaCarga.has(tabela);
    tabelasMudadasMesa = null;

    const [resJogadores, resAssentos, resRecolhimentos, resDealers] = await Promise.all([
      mudou('jogadores') ? client.from('jogadores').select('id,nome,apelido,ativo') : null,
      client.from('cash_mesa_jogadores').select('*').eq('mesa_id', mesaId),
      client.from('cash_mesa_recolhimentos').select('*').eq('mesa_id', mesaId).order('criado_em', { ascending: false }),
      mudou('cash_mesa_recolhimentos') ? client.from('cash_mesa_recolhimentos').select('dealer').not('dealer', 'is', null).order('criado_em', { ascending: false }).limit(300) : null
    ]);

    [resJogadores, resAssentos, resRecolhimentos].forEach(r => { if (r?.error) throw r.error; });

    if (resJogadores) jogadores = (resJogadores.data || []).sort((a, b) => a.nome.localeCompare(b.nome));
    assentos = resAssentos.data || [];
    recolhimentos = resRecolhimentos.data || [];
    // Sugestões de dealer são opcionais: se falhar, fica a lista anterior.
    if (resDealers?.error) console.error(resDealers.error);
    else if (resDealers) dealersConhecidos = Array.from(new Set((resDealers.data || []).map(r => r.dealer).filter(Boolean)));

    movs = await buscarTodas(() => client
      .from('movimentacoes')
      .select(COLUNAS_MOV)
      .eq('mesa_id', mesaId)
      .order('id', { ascending: true }));

    renderizarTudo();
  }

  // ---------------------------------------------------------------------------
  // Renderização
  // ---------------------------------------------------------------------------

  function renderizarTudo() {
    renderizarCabecalho();
    renderizarKpis();
    renderizarRegistros();
    renderizarFinanceiro();
    renderizarFechamento();
    renderizarHistorico();
  }

  function renderizarCabecalho() {

    const encerrada = mesaEncerrada();

    document.title = `${mesa.nome} — Cash Game — RPG Poker Club`;
    document.getElementById('mesaNome').textContent = mesa.nome;

    const status = document.getElementById('mesaStatus');
    status.textContent = encerrada ? 'Encerrada' : 'Ativa';
    status.className = 'cg-badge ' + (encerrada ? 'encerrado' : 'ativo');

    const partes = [`Iniciada: ${formatarDataHora(mesa.iniciado_em)}`];
    if (encerrada) partes.push(`Encerrada: ${formatarDataHora(mesa.encerrado_em)}`);
    if (mesa.observacao) partes.push(escapeHtml(mesa.observacao));
    document.getElementById('mesaSub').innerHTML = partes.join(' · ');

    const podeEditar = adminLiberado && !encerrada;
    ['btnAdicionarTopoLista', 'btnRegistrarRake', 'btnRegistrarCaixinha', 'btnRegistrarJackpot'].forEach(id => {
      document.getElementById(id).classList.toggle('disabled', !podeEditar);
    });
    document.getElementById('btnTopoEncerrar').classList.toggle('disabled', !adminLiberado);
    document.getElementById('btnDesfazer').classList.toggle('disabled', !adminLiberado);
  }

  function renderizarKpis() {

    const t = totaisMesa();

    document.getElementById('kpiJogadores').textContent = sentados().length;
    document.getElementById('kpiCompras').textContent = moeda(t.compras);
    document.getElementById('kpiDevolucoes').textContent = moeda(t.devolucoes);
    document.getElementById('kpiRecolhido').textContent = moeda(t.retiradas);
  }

  function renderizarRegistros() {

    const encerrada = mesaEncerrada();
    const naMesa = sentados();
    const lista = document.getElementById('listaSentados');

    document.getElementById('contagemSentados').textContent =
      naMesa.length === 1 ? '1 jogador na mesa' : `${naMesa.length} jogadores na mesa`;

    if (naMesa.length === 0) {
      lista.innerHTML = `
        <div class="cg-vazio">
          ${ICONE_PESSOAS}
          <span>Nenhum jogador ativo</span>
          ${encerrada ? '' : `<button type="button" class="btn-gray btn-com-icone" data-click="abrirModalAdicionar()">${ICONE_MAIS}<span>Adicionar Jogador</span></button>`}
        </div>
      `;
    } else {
      lista.innerHTML = `<div class="cg-grid-jogadores">${naMesa.map(a => {
        const v = valoresJogador(a.jogador);
        const nome = escapeHtml(a.jogador);
        return `
          <div class="cg-jogador">
            <div class="cg-jogador-topo">
              <strong>${nome}</strong>
              <span class="cg-tempo" title="Sentou às ${hora(a.sentou_em)}">${duracao(a.sentou_em)}</span>
            </div>
            <div class="cg-jogador-valores">
              <span>Compras <strong>${moeda(v.compras)}</strong></span>
              <span>Devoluções <strong>${moeda(v.devolucoes)}</strong></span>
            </div>
            <div class="cg-jogador-acoes">
              <button type="button" class="cg-btn-contorno${encerrada ? ' disabled' : ''}" data-acao="compra" data-jogador="${nome}">Compra</button>
              <button type="button" class="cg-btn-contorno${encerrada ? ' disabled' : ''}" data-acao="devolver" data-jogador="${nome}">Devolver</button>
              <button type="button" class="btn-gray" data-acao="em-aberto" data-jogador="${nome}">Em Aberto</button>
            </div>
          </div>
        `;
      }).join('')}</div>`;
    }

    const encerrados = assentos
      .filter(a => a.levantou_em)
      .sort((a, b) => new Date(b.levantou_em) - new Date(a.levantou_em));

    document.getElementById('blocoEncerrados').classList.toggle('oculto', encerrados.length === 0);

    document.getElementById('tabelaEncerrados').innerHTML = encerrados.map(a => {
      const v = valoresJogador(a.jogador);
      const nome = escapeHtml(a.jogador);
      const classe = v.saldo > 0 ? 'positivo' : (v.saldo < 0 ? 'negativo' : '');
      return `
        <tr>
          <td>${hora(a.sentou_em)} - ${hora(a.levantou_em)}<span class="cg-duracao">${duracao(a.sentou_em, a.levantou_em)}</span></td>
          <td><strong>${nome}</strong></td>
          <td class="num">${moeda(v.compras)}</td>
          <td class="num">${moeda(v.devolucoes)}</td>
          <td class="num ${classe}"><strong>${v.saldo > 0 ? '+ ' : (v.saldo < 0 ? '- ' : '')}${moeda(Math.abs(v.saldo))}</strong></td>
          <td class="acoes">
            <button type="button" class="cg-btn-contorno btn-com-icone${encerrada ? ' disabled' : ''}" data-acao="voltar" data-jogador="${nome}">${ICONE_REABRIR}<span>Voltar à Mesa</span></button>
            <button type="button" class="btn-gray" data-acao="em-aberto" data-jogador="${nome}">Em Aberto</button>
          </td>
        </tr>
      `;
    }).join('');
  }

  function renderizarFinanceiro() {

    const t = totaisMesa();

    document.getElementById('totalRake').textContent = moeda(t.rake);
    document.getElementById('totalCaixinha').textContent = moeda(t.caixinha);
    document.getElementById('totalJackpot').textContent = moeda(t.jackpot);

    document.getElementById('listaDealers').innerHTML =
      dealersConhecidos.map(d => `<option value="${escapeHtml(d)}"></option>`).join('');

    const n = recolhimentos.length;
    document.getElementById('finHistoricoTitulo').textContent = `Histórico (${n} ${n === 1 ? 'lançamento' : 'lançamentos'})`;

    const podeDesfazer = !mesaEncerrada() && adminLiberado;
    document.getElementById('listaRecolhimentos').innerHTML = n === 0
      ? '<p class="cg-dica">Nenhuma retirada registrada.</p>'
      : recolhimentos.map(r => `
        <div class="cg-fin-lanc">
          <span class="cg-badge ${escapeHtml(r.tipo)}">${ROTULO_RECOLHIMENTO[r.tipo] || escapeHtml(r.tipo)}</span>
          <div class="cg-fin-lanc-info">
            <span>${formatarDataHora(r.criado_em)}${r.dealer ? ` · Dealer: ${escapeHtml(r.dealer)}` : ''}</span>
            ${r.observacao ? `<span class="cg-obs">${escapeHtml(r.observacao)}</span>` : ''}
          </div>
          <strong>${moeda(r.valor)}</strong>
          <button type="button" class="cg-fin-desfazer${podeDesfazer ? '' : ' disabled'}" title="Desfazer" aria-label="Desfazer" data-acao="desfazer-recolhimento" data-id="${escapeHtml(r.id)}">${ICONE_LIXEIRA}</button>
        </div>
      `).join('');

    const zerado = centavos(t.fichas) === 0;
    const linha = (rotulo, valor, classe, sinal) =>
      `<div class="cg-fin-mov ${classe}"><span>${rotulo}</span><strong>${sinal} ${moeda(valor)}</strong></div>`;

    document.getElementById('finMovimentacao').innerHTML =
      linha('Total de Compras', t.compras, 'entrada destaque', '+') +
      linha('Devoluções aos Jogadores', t.devolucoes, 'devolucao', '−') +
      linha('Rake (receita do clube)', t.rake, 'rake', '−') +
      linha('Caixinha (gorjetas dealers)', t.caixinha, 'caixinha', '−') +
      linha('Jackpot', t.jackpot, 'jackpot', '−') +
      linha('Total de Saídas', t.saidas, 'saida destaque', '−') +
      `<div class="cg-fin-fichas">
        <div><strong>Fichas na Mesa</strong><span>Compras − Saídas = Fichas em jogo</span></div>
        <strong class="${zerado ? '' : (t.fichas > 0 ? 'positivo' : 'negativo')}">${moeda(t.fichas)}</strong>
      </div>
      <p class="cg-dica" style="text-align:center;">${zerado
        ? 'Fichas zeradas: a mesa pode ser encerrada.'
        : (t.fichas > 0 ? 'Ainda há fichas em jogo. Ao encerrar, este valor deve ser zero.' : 'Saiu mais do que entrou. Confira os lançamentos.')}</p>`;
  }

  function linhaValor(rotulo, valor, classe = '', extra = '') {
    return `<div class="cg-linha-valor ${extra}"><span>${rotulo}</span><strong class="${classe}">${moeda(valor)}</strong></div>`;
  }

  function renderizarFechamento() {

    const t = totaisMesa();
    const encerrada = mesaEncerrada();
    const naMesa = sentados();

    document.getElementById('caixaFichas').innerHTML =
      linhaValor('Total Compras:', t.compras, 'negativo') +
      linhaValor('Total Devoluções:', t.devolucoes, 'positivo') +
      linhaValor('Rake:', t.rake) +
      linhaValor('Caixinha:', t.caixinha) +
      linhaValor('Jackpot:', t.jackpot) +
      linhaValor('Fichas ainda na mesa:', t.fichas, centavos(t.fichas) === 0 ? '' : 'negativo', 'total');

    // Resultado de cada jogador na mesa: devoluções − compras.
    const nomes = Array.from(new Set(movs.map(m => m.jogador)));
    const saldos = nomes.map(nome => ({ nome, ...valoresJogador(nome) }));
    const recebimentos = reais(saldos.filter(s => s.saldo < 0).reduce((s, j) => s - centavos(j.saldo), 0));
    const pagamentos = reais(saldos.filter(s => s.saldo > 0).reduce((s, j) => s + centavos(j.saldo), 0));
    const saldoFinal = reais(centavos(recebimentos) - centavos(pagamentos));
    const esperado = t.retiradas;
    const diferenca = reais(centavos(saldoFinal) - centavos(esperado));

    // Acerto pendente: mesma conta do Em Aberto (considera compras já pagas),
    // só com as movimentações desta mesa ainda não finalizadas.
    const pendentesComSaldo = nomes.filter(nome => {
      const abertas = movs.filter(m => m.jogador === nome && !m.sessao_finalizada_em);
      return abertas.length > 0 && centavos(calcularResultadoMovimentacoes(abertas).resultado) !== 0;
    }).length;

    let conferencia;
    if (naMesa.length > 0) {
      conferencia = `<div class="cg-conferencia alerta">Ainda há ${naMesa.length} jogador(es) sentado(s). Registre as devoluções e levante todos para conferir.</div>`;
    } else if (centavos(diferenca) === 0) {
      conferencia = '<div class="cg-conferencia ok">Conferido: o saldo final bate com o rake + caixinha + jackpot.</div>';
    } else if (diferenca > 0) {
      conferencia = `<div class="cg-conferencia alerta">Faltam ${moeda(diferenca)} em fichas: registre o que falta de devolução, rake, caixinha ou jackpot.</div>`;
    } else {
      conferencia = `<div class="cg-conferencia alerta">Saiu ${moeda(Math.abs(diferenca))} a mais do que entrou. Confira as devoluções, o rake, a caixinha e o jackpot.</div>`;
    }

    document.getElementById('caixaAcerto').innerHTML =
      linhaValor('Recebimentos (perdedores):', recebimentos, 'positivo') +
      linhaValor('Pagamentos (ganhadores):', pagamentos, 'negativo') +
      linhaValor('Saldo Final:', saldoFinal, saldoFinal >= 0 ? 'positivo' : 'negativo', 'total') +
      linhaValor('Esperado (Rake + Caixinha + Jackpot):', esperado, '', 'menor') +
      conferencia +
      `<p class="cg-dica">${pendentesComSaldo === 0
        ? 'Nenhum acerto pendente com os jogadores desta mesa.'
        : `${pendentesComSaldo} jogador(es) com acerto pendente. <a href="em-aberto.html">Acertar no Em Aberto</a>`}</p>`;

    document.getElementById('caixaStatus').innerHTML = encerrada
      ? `
        <div class="cg-status encerrado">${ICONE_RELOGIO}<span>Encerrado em ${formatarDataHora(mesa.encerrado_em)}</span></div>
        <button type="button" class="btn-gray cg-btn-largo${adminLiberado ? '' : ' disabled'}" data-click="reabrirMesa()">${ICONE_REABRIR}<span>Reabrir mesa</span></button>
        <button type="button" class="cg-btn-excluir cg-btn-largo${adminLiberado ? '' : ' disabled'}" data-click="excluirMesa()">${ICONE_LIXEIRA}<span>Excluir mesa</span></button>
      `
      : `
        <div class="cg-status andamento">${ICONE_RELOGIO}<span>Cash Game em andamento</span></div>
        <button type="button" class="btn-red cg-btn-largo${adminLiberado ? '' : ' disabled'}" data-click="encerrarMesa()">${ICONE_FECHAR}<span>Encerrar Cash Game</span></button>
        <p class="cg-dica">Para encerrar, levante todos os jogadores e zere as fichas da mesa com devoluções, rake, caixinha e jackpot.</p>
      `;
  }

  function renderizarHistorico() {

    const linhas = [
      ...movs.map(m => ({
        data: m.data,
        tipo: m.tipo === 'Entrada' ? 'compra' : (m.tipo === 'Saída' ? 'devolucao' : 'outro'),
        rotulo: m.tipo === 'Entrada' ? 'Compra' : (m.tipo === 'Saída' ? 'Devolução' : m.tipo),
        quem: m.jogador,
        valor: m.valor,
        pago: m.tipo === 'Entrada' && m.pago,
        observacao: m.observacao,
        ordem: m.id
      })),
      ...recolhimentos.map(r => ({
        data: r.criado_em,
        tipo: r.tipo,
        rotulo: ROTULO_RECOLHIMENTO[r.tipo] || r.tipo,
        quem: r.dealer ? `Dealer: ${r.dealer}` : '-',
        valor: r.valor,
        pago: false,
        observacao: r.observacao,
        ordem: 0
      }))
    ].sort((a, b) => new Date(b.data) - new Date(a.data) || b.ordem - a.ordem);

    const tabela = document.getElementById('tabelaHistorico');

    if (linhas.length === 0) {
      tabela.innerHTML = '<tr><td colspan="5" style="color:var(--apagado);">Nenhuma operação nesta mesa ainda.</td></tr>';
      return;
    }

    tabela.innerHTML = linhas.map(l => `
      <tr>
        <td>${formatarDataHora(l.data)}</td>
        <td><span class="cg-badge ${escapeHtml(l.tipo)}">${escapeHtml(l.rotulo)}</span>${l.pago ? ' <span class="cg-badge pago">Pago</span>' : ''}</td>
        <td>${escapeHtml(l.quem)}</td>
        <td class="num">${moeda(l.valor)}</td>
        <td class="cg-obs">${escapeHtml(l.observacao || '')}</td>
      </tr>
    `).join('');
  }

  // ---------------------------------------------------------------------------
  // Botões dos jogadores (delegação: nomes ficam em data-jogador)
  // ---------------------------------------------------------------------------

  document.addEventListener('click', e => {

    const botao = e.target.closest('[data-acao]');
    if (!botao || botao.classList.contains('disabled')) return;

    const jogador = botao.dataset.jogador;

    if (botao.dataset.acao === 'compra') abrirModalCompra('compra', jogador);
    if (botao.dataset.acao === 'voltar') abrirModalCompra('voltar', jogador);
    if (botao.dataset.acao === 'devolver') abrirModalDevolucao(jogador);
    if (botao.dataset.acao === 'em-aberto') {
      Promise.resolve(abrirHistoricoJogador(jogador, { aoMudar: () => carregarDados() })).catch(erro => {
        console.error(erro);
        mostrarAlerta('Não foi possível abrir o Em Aberto deste jogador. Tente de novo.');
      });
    }
    if (botao.dataset.acao === 'desfazer-recolhimento') desfazerRecolhimento(botao.dataset.id);
  });

  // ---------------------------------------------------------------------------
  // Adicionar jogador
  // ---------------------------------------------------------------------------

  function abrirModalAdicionar() {

    if (!adminLiberado || mesaEncerrada()) return;

    document.getElementById('buscaJogadorMesa').value = '';
    mostrarBuscaJogador();
    abrirModal('modalAdicionar');
    filtrarBuscaJogador();

    setTimeout(() => document.getElementById('buscaJogadorMesa').focus(), 50);
  }

  function mostrarBuscaJogador() {
    document.getElementById('adicionarBusca').classList.remove('oculto');
    document.getElementById('acoesBusca').classList.remove('oculto');
    document.getElementById('adicionarNovo').classList.add('oculto');
  }

  function mostrarCadastroJogador() {
    document.getElementById('novoJogadorNome').value = document.getElementById('buscaJogadorMesa').value.trim();
    document.getElementById('novoJogadorTelefone').value = '';
    document.getElementById('adicionarBusca').classList.add('oculto');
    document.getElementById('acoesBusca').classList.add('oculto');
    document.getElementById('adicionarNovo').classList.remove('oculto');
    setTimeout(() => document.getElementById('novoJogadorNome').focus(), 50);
  }

  // CPF / telefone: o banco devolve só o código de quem combina.
  const idsBuscaMesa = criarBuscaPorDigitos(() => {
    if (document.getElementById('modalAdicionar').classList.contains('aberto')) filtrarBuscaJogador();
  });

  function filtrarBuscaJogador() {

    const termo = document.getElementById('buscaJogadorMesa').value.trim().toLowerCase();
    const ids = idsBuscaMesa(termo);
    const naMesa = new Set(sentados().map(a => a.jogador));
    const jaJogou = new Set(assentos.filter(a => a.levantou_em).map(a => a.jogador));

    // Limpo até digitar: a lista só aparece depois da busca (nome, apelido, CPF ou telefone).
    sugestoesBusca = !termo ? [] : jogadores
      .filter(j => j.ativo !== false && !naMesa.has(j.nome))
      .filter(j => jogadorCombinaBusca(j, termo) || (!!ids && ids.has(String(j.id))))
      .sort((a, b) => compararBuscaJogador(a, b, termo))
      .slice(0, 50);

    indiceBusca = 0;

    const lista = document.getElementById('listaBuscaJogador');

    if (!termo) {
      lista.innerHTML = '';
      return;
    }

    lista.innerHTML =
      (sugestoesBusca.length === 0
        ? '<div class="cg-busca-vazio">Nenhum jogador encontrado.</div>'
        : sugestoesBusca.map((j, i) => `
            <button type="button" class="cg-busca-item${i === 0 ? ' destacado' : ''}" data-indice="${i}">
              ${escapeHtml(j.nome)}
              ${jaJogou.has(j.nome) ? '<small>Já jogou nesta mesa: volta para a mesa</small>' : (j.apelido ? `<small>${escapeHtml(j.apelido)}</small>` : '')}
            </button>
          `).join('')) +
      `<button type="button" class="cg-busca-novo" data-click="mostrarCadastroJogador()">${ICONE_NOVO_JOGADOR}<span>Cadastrar novo jogador</span></button>`;
  }

  function destacarBusca(novo) {
    indiceBusca = novo;
    document.querySelectorAll('#listaBuscaJogador .cg-busca-item').forEach((el, i) => {
      el.classList.toggle('destacado', i === indiceBusca);
      if (i === indiceBusca) el.scrollIntoView({ block: 'nearest' });
    });
  }

  function escolherJogadorBusca(jogador) {

    fecharModal('modalAdicionar');

    const jaJogou = assentos.some(a => a.jogador === jogador.nome && a.levantou_em);
    abrirModalCompra(jaJogou ? 'voltar' : 'sentar', jogador.nome);
  }

  document.getElementById('buscaJogadorMesa').addEventListener('input', filtrarBuscaJogador);

  document.getElementById('buscaJogadorMesa').addEventListener('keydown', e => {
    if (e.key === 'ArrowDown') { e.preventDefault(); if (sugestoesBusca.length) destacarBusca(Math.min(indiceBusca + 1, sugestoesBusca.length - 1)); }
    if (e.key === 'ArrowUp') { e.preventDefault(); if (sugestoesBusca.length) destacarBusca(Math.max(indiceBusca - 1, 0)); }
    if (e.key === 'Enter') {
      e.preventDefault();
      if (sugestoesBusca[indiceBusca]) escolherJogadorBusca(sugestoesBusca[indiceBusca]);
      else if (e.target.value.trim()) mostrarCadastroJogador();
    }
  });

  document.getElementById('listaBuscaJogador').addEventListener('click', e => {
    const item = e.target.closest('.cg-busca-item');
    if (item) escolherJogadorBusca(sugestoesBusca[Number(item.dataset.indice)]);
  });

  async function cadastrarESentar() {

    const nome = document.getElementById('novoJogadorNome').value.trim().replace(/\s+/g, ' ');
    const telefone = document.getElementById('novoJogadorTelefone').value.trim();

    if (!nome) {
      await mostrarAlerta('Informe o nome do jogador');
      return;
    }

    const existente = jogadores.find(j => j.nome.toLowerCase() === nome.toLowerCase());

    if (existente) {
      if (sentados().some(a => a.jogador === existente.nome)) {
        await mostrarAlerta(`${existente.nome} já está sentado nesta mesa.`);
        return;
      }
      if (!await mostrarConfirm(`Já existe um jogador chamado ${existente.nome}. Sentar esse jogador?`)) return;
      escolherJogadorBusca(existente);
      return;
    }

    if (gravando) return;

    const btn = document.getElementById('btnCadastrarSentar');
    gravando = true;
    travarBotao(btn, true);

    let resposta;
    try {
      resposta = await client
        .from('jogadores')
        .insert([{ nome, telefone, cpf: '' }])
        .select('id,nome,apelido,ativo')
        .single();
    } finally {
      gravando = false;
      travarBotao(btn, false);
    }

    const { data, error } = resposta;

    if (error) {
      console.error(error);
      // Nome único no banco (sql/013): cadastrado agora em outro aparelho.
      await mostrarAlerta(error.code === '23505'
        ? `Já existe um jogador chamado ${nome}. Busque pelo nome para sentar.`
        : 'Erro ao cadastrar jogador. Tente de novo.');
      if (error.code === '23505') await carregarDados();
      return;
    }

    jogadores.push(data);
    jogadores.sort((a, b) => a.nome.localeCompare(b.nome));

    escolherJogadorBusca(data);
  }

  // ---------------------------------------------------------------------------
  // Compra (sentar, comprar mais, voltar à mesa)
  // ---------------------------------------------------------------------------

  function abrirModalCompra(modo, nomeJogador) {

    if (!adminLiberado || mesaEncerrada()) return;

    compraContexto = { modo, jogador: nomeJogador, chave: gerarChaveOperacao() };

    const v = valoresJogador(nomeJogador);
    const titulos = { sentar: 'Sentar', compra: 'Compra', voltar: 'Voltar à mesa' };

    document.getElementById('compraTitulo').textContent = `${titulos[modo]} · ${nomeJogador}`;

    document.getElementById('compraInfo').innerHTML = modo === 'sentar'
      ? 'Valor das fichas que o jogador está comprando para sentar.'
      : modo === 'voltar'
        ? `Última devolução: <strong>${formatarMoeda(v.ultimaDevolucao)}</strong>. Volte com as mesmas fichas ou digite outro valor.`
        : `Já comprou <strong>${formatarMoeda(v.compras)}</strong> · devolveu <strong>${formatarMoeda(v.devolucoes)}</strong>`;

    document.getElementById('compraValor').value = modo === 'voltar' && v.ultimaDevolucao > 0 ? v.ultimaDevolucao : '';
    document.getElementById('compraObs').value = '';
    selecionarPagamentoCompra(false);

    document.getElementById('btnConfirmarCompra').textContent = modo === 'compra' ? 'Confirmar compra' : 'Sentar na mesa';

    abrirModal('modalCompra');

    setTimeout(() => {
      const campo = document.getElementById('compraValor');
      campo.focus();
      campo.select();
    }, 50);
  }

  function selecionarPagamentoCompra(pago) {
    compraPago = pago;
    document.getElementById('btnCompraNaoPago').classList.toggle('ativo', !pago);
    document.getElementById('btnCompraPago').classList.toggle('ativo', pago);
  }

  // Senta (ou volta) e grava a compra numa transação só (sql/024).
  async function gravarCompra({ modo, jogador, valor, pago, observacao, chave }) {

    const { error } = await client.rpc('registrar_compra_cash', {
      p_mesa_id: mesaId,
      p_jogador: jogador,
      p_valor: valor,
      p_pago: pago,
      p_observacao: observacao,
      p_sentar: modo !== 'compra',
      p_chave: chave
    });

    return error;
  }

  // Depois de uma recusa: recarrega e fecha o modal se a mesa foi encerrada
  // em outro aparelho (o modal aberto não deixa lançar nela).
  async function aposErroGravar(error, padrao, idModal) {
    console.error(error);
    await mostrarAlerta(mensagemErroGravar(error, padrao));
    await carregarDados();
    if (mesaEncerrada()) fecharModal(idModal);
  }

  async function confirmarCompra() {

    if (!compraContexto || gravando) return;

    if (mesaEncerrada()) {
      fecharModal('modalCompra');
      await mostrarAlerta(MENSAGENS_ERRO_BANCO.MESA_ENCERRADA);
      return;
    }

    const contexto = compraContexto;
    const valor = lerValor('compraValor');
    const observacao = document.getElementById('compraObs').value.trim();

    if (!(valor > 0)) {
      await mostrarAlerta(Number.isNaN(valor) ? 'Valor inválido. Use só números, com vírgula ou ponto para os centavos.' : 'Informe o valor da compra');
      return;
    }

    const btn = document.getElementById('btnConfirmarCompra');
    gravando = true;
    travarBotao(btn, true);

    let error;
    try {
      error = await gravarCompra({ ...contexto, valor, pago: compraPago, observacao });
    } catch (erro) {
      error = erro;
    } finally {
      gravando = false;
      travarBotao(btn, false);
    }

    if (error) {
      await aposErroGravar(error, 'Erro ao registrar a compra. Tente de novo.', 'modalCompra');
      return;
    }

    compraContexto = null;
    fecharModal('modalCompra');

    await carregarDados();
  }

  document.getElementById('compraValor').addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); confirmarCompra(); }
  });

  // ---------------------------------------------------------------------------
  // Devolução / levantar
  // ---------------------------------------------------------------------------

  function abrirModalDevolucao(nomeJogador) {

    if (!adminLiberado || mesaEncerrada()) return;

    devolucaoContexto = { jogador: nomeJogador, chave: gerarChaveOperacao() };

    const v = valoresJogador(nomeJogador);
    const t = totaisMesa();

    document.getElementById('devolucaoTitulo').textContent = `Devolução · ${nomeJogador}`;
    document.getElementById('devolucaoInfo').innerHTML =
      `Fichas na mesa: <strong>${formatarMoeda(t.fichas)}</strong><br>` +
      `${escapeHtml(nomeJogador)} comprou <strong>${formatarMoeda(v.compras)}</strong> · devolveu <strong>${formatarMoeda(v.devolucoes)}</strong>`;

    document.getElementById('devolucaoValor').value = '';
    document.getElementById('devolucaoObs').value = '';
    selecionarLevantar(true);

    abrirModal('modalDevolucao');

    setTimeout(() => document.getElementById('devolucaoValor').focus(), 50);
  }

  function selecionarLevantar(levantar) {
    devolucaoLevantar = levantar;
    document.getElementById('btnDevolucaoFica').classList.toggle('ativo', !levantar);
    document.getElementById('btnDevolucaoLevanta').classList.toggle('ativo', levantar);
  }

  // Grava a devolução e levanta numa transação só (sql/024).
  async function gravarDevolucao({ jogador, chave, valor, levantar, observacao }) {

    const { error } = await client.rpc('registrar_devolucao_cash', {
      p_mesa_id: mesaId,
      p_jogador: jogador,
      p_valor: valor,
      p_levantar: levantar,
      p_observacao: observacao,
      p_chave: chave
    });

    return error;
  }

  async function confirmarDevolucao() {

    if (!devolucaoContexto || gravando) return;

    if (mesaEncerrada()) {
      fecharModal('modalDevolucao');
      await mostrarAlerta(MENSAGENS_ERRO_BANCO.MESA_ENCERRADA);
      return;
    }

    const contexto = devolucaoContexto;
    const { jogador } = contexto;
    const lido = lerValor('devolucaoValor');
    const valor = lido === null ? 0 : lido;
    const observacao = document.getElementById('devolucaoObs').value.trim();
    const t = totaisMesa();

    if (!Number.isFinite(valor) || valor < 0) {
      await mostrarAlerta('Valor inválido. Use só números, com vírgula ou ponto para os centavos.');
      return;
    }

    if (valor === 0 && !devolucaoLevantar) {
      await mostrarAlerta('Informe as fichas devolvidas');
      return;
    }

    if (centavos(valor) > centavos(t.fichas)) {
      await mostrarAlerta(`A devolução (${formatarMoeda(valor)}) é maior que as fichas na mesa (${formatarMoeda(t.fichas)}).`);
      return;
    }

    if (valor === 0 && !await mostrarConfirm(`${jogador} levanta da mesa sem devolver fichas?`)) return;

    // A pergunta acima espera o operador: outro toque pode ter gravado antes.
    if (gravando || devolucaoContexto !== contexto) return;

    const btn = document.getElementById('btnConfirmarDevolucao');
    gravando = true;
    travarBotao(btn, true);

    let error;
    try {
      error = await gravarDevolucao({ ...contexto, valor, levantar: devolucaoLevantar, observacao });
    } catch (erro) {
      error = erro;
    } finally {
      gravando = false;
      travarBotao(btn, false);
    }

    if (error) {
      await aposErroGravar(error, 'Erro ao registrar a devolução. Tente de novo.', 'modalDevolucao');
      return;
    }

    devolucaoContexto = null;
    fecharModal('modalDevolucao');

    await carregarDados();
  }

  document.getElementById('devolucaoValor').addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); confirmarDevolucao(); }
  });

  // ---------------------------------------------------------------------------
  // Retiradas de fichas: rake, caixinha e jackpot
  // ---------------------------------------------------------------------------

  function abrirRecolhimento(tipo) {

    if (!adminLiberado || mesaEncerrada() || !ROTULO_RECOLHIMENTO[tipo]) return;

    recolhimentoTipo = tipo;
    recolhimentoChave = gerarChaveOperacao();

    document.getElementById('recolhimentoTitulo').textContent = `Inserir ${ROTULO_RECOLHIMENTO[tipo]}`;
    document.getElementById('recolhimentoInfo').innerHTML = `Fichas na mesa agora: <strong>${formatarMoeda(totaisMesa().fichas)}</strong>`;
    document.getElementById('recolhimentoCampoDealer').classList.toggle('oculto', tipo !== 'caixinha');
    document.getElementById('recolhimentoValor').value = '';
    document.getElementById('recolhimentoDealer').value = '';
    document.getElementById('recolhimentoObs').value = '';
    document.getElementById('btnConfirmarRecolhimento').textContent = `Registrar ${ROTULO_RECOLHIMENTO[tipo].toLowerCase()}`;

    abrirModal('modalRecolhimento');
    setTimeout(() => document.getElementById('recolhimentoValor').focus(), 50);
  }

  async function registrarRecolhimento() {

    const tipo = recolhimentoTipo;
    const chave = recolhimentoChave;
    const btn = document.getElementById('btnConfirmarRecolhimento');

    if (!adminLiberado || !ROTULO_RECOLHIMENTO[tipo] || gravando) return;

    if (mesaEncerrada()) {
      fecharModal('modalRecolhimento');
      await mostrarAlerta(MENSAGENS_ERRO_BANCO.MESA_ENCERRADA);
      return;
    }

    const nome = ROTULO_RECOLHIMENTO[tipo].toLowerCase();
    const valor = lerValor('recolhimentoValor');
    const observacao = document.getElementById('recolhimentoObs').value.trim();
    const dealer = tipo === 'caixinha' ? document.getElementById('recolhimentoDealer').value.trim() : '';
    const t = totaisMesa();

    if (!(valor > 0)) {
      await mostrarAlerta(Number.isNaN(valor) ? 'Valor inválido. Use só números, com vírgula ou ponto para os centavos.' : `Informe o valor de ${nome}.`);
      return;
    }

    if (centavos(valor) > centavos(t.fichas)) {
      await mostrarAlerta(`O valor (${formatarMoeda(valor)}) é maior que as fichas na mesa (${formatarMoeda(t.fichas)}).`);
      return;
    }

    gravando = true;
    travarBotao(btn, true);

    let error;
    try {
      ({ error } = await client.rpc('registrar_recolhimento_cash', {
        p_mesa_id: mesaId,
        p_tipo: tipo,
        p_valor: valor,
        p_dealer: dealer,
        p_observacao: observacao,
        p_chave: chave
      }));
    } catch (erro) {
      error = erro;
    } finally {
      gravando = false;
      travarBotao(btn, false);
    }

    if (error) {
      await aposErroGravar(error, `Erro ao registrar ${nome}. Tente de novo.`, 'modalRecolhimento');
      return;
    }

    recolhimentoChave = null;
    fecharModal('modalRecolhimento');
    await carregarDados();
  }

  document.getElementById('recolhimentoValor').addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); registrarRecolhimento(); }
  });

  async function desfazerRecolhimento(id) {

    const item = recolhimentos.find(r => r.id === id);
    if (!item) return;

    const nome = (ROTULO_RECOLHIMENTO[item.tipo] || item.tipo).toLowerCase();

    if (!await mostrarConfirm(`Desfazer a retirada de ${nome} de ${formatarMoeda(item.valor)}? Ela fica registrada no Log.`)) return;
    if (gravando) return;

    gravando = true;
    let error;
    try {
      // Só com a mesa ativa (sql/024).
      ({ error } = await client.rpc('desfazer_recolhimento_cash', { p_id: id }));
    } catch (erro) {
      error = erro;
    } finally {
      gravando = false;
    }

    if (error) {
      console.error(error);
      await mostrarAlerta(mensagemErroGravar(error, 'Erro ao desfazer. Tente de novo.'));
    }

    await carregarDados();
  }

  // ---------------------------------------------------------------------------
  // Encerrar / reabrir
  // ---------------------------------------------------------------------------

  async function encerrarMesa() {

    if (!adminLiberado || mesaEncerrada()) return;

    const naMesa = sentados();
    const t = totaisMesa();

    if (naMesa.length > 0) {
      await mostrarAlerta(`Ainda há ${naMesa.length} jogador(es) sentado(s). Registre as devoluções e levante todos antes de encerrar.`);
      trocarAba('registros');
      return;
    }

    if (centavos(t.fichas) !== 0) {
      await mostrarAlerta(t.fichas > 0
        ? `Ainda há ${formatarMoeda(t.fichas)} em fichas na mesa. Registre o rake, a caixinha e o jackpot (ou devoluções) até zerar antes de encerrar.`
        : `Saiu ${formatarMoeda(Math.abs(t.fichas))} a mais do que entrou. Confira as devoluções, o rake, a caixinha e o jackpot antes de encerrar.`);
      return;
    }

    if (!await mostrarConfirm(`Encerrar ${mesa.nome}? Rake ${formatarMoeda(t.rake)} · Caixinha ${formatarMoeda(t.caixinha)} · Jackpot ${formatarMoeda(t.jackpot)}. Os acertos dos jogadores continuam no Em Aberto.`)) return;
    if (gravando) return;

    gravando = true;
    let error;
    try {
      // O banco confere de novo (sentados e fichas) com a mesa travada (sql/024).
      ({ error } = await client.rpc('encerrar_mesa_cash', { p_mesa_id: mesaId }));
    } catch (erro) {
      error = erro;
    } finally {
      gravando = false;
    }

    if (error) {
      console.error(error);
      await mostrarAlerta(mensagemErroGravar(error, 'Erro ao encerrar a mesa. Tente de novo.'));
    }

    await carregarDados();
  }

  // Mesa sem compras, devoluções, rake, caixinha ou jackpot.
  function mesaSemMovimentacoes() {
    return movs.length === 0 && recolhimentos.length === 0;
  }

  // O botão aparece em toda mesa encerrada, mas excluir só vale para mesa sem
  // nenhuma movimentação (nada some do financeiro). Com movimentação, avisa o
  // porquê (como no Excluir torneio). O banco confere de novo antes de apagar.
  async function excluirMesa() {

    if (!adminLiberado || !mesaEncerrada()) return;

    if (!mesaSemMovimentacoes()) {
      await mostrarAlerta(avisoMesaComMovimentacoes(movs.length + recolhimentos.length));
      return;
    }

    if (!await mostrarConfirm(`Excluir ${mesa.nome}? A mesa não teve movimentações e será apagada da lista. Esta ação não pode ser desfeita.`)) return;
    if (gravando) return;

    gravando = true;
    try {
      await excluirMesaAgora();
    } finally {
      gravando = false;
    }
  }

  function avisoMesaComMovimentacoes(qtd) {
    return `A mesa "${mesa.nome}" tem ${qtd ? qtd + ' movimentação(ões)' : 'movimentações'} (compras, devoluções, rake, caixinha ou jackpot) e por isso não pode ser excluída: o histórico financeiro e o caixa precisam continuar ligados a ela.\n\nSó dá para excluir uma mesa encerrada que não teve nenhuma movimentação (por exemplo, aberta por engano). Esta mesa continua guardada no histórico e nos relatórios.`;
  }

  async function excluirMesaAgora() {

    // O banco confere e apaga numa transação só (sql/024).
    const { error: erroRpc } = await client.rpc('excluir_mesa_cash', { p_mesa_id: mesaId });

    if (erroRpc) {
      console.error(erroRpc);
      // Entrou alguma movimentação no meio do caminho (outra tela).
      await mostrarAlerta(String(erroRpc.message || '').includes('TEM_MOVIMENTACOES')
        ? avisoMesaComMovimentacoes()
        : mensagemErroGravar(erroRpc, 'Erro ao excluir a mesa. Tente de novo.'));
      await carregarDados();
      return;
    }

    location.href = 'index.html?lista';
  }

  async function reabrirMesa() {

    if (!adminLiberado || !mesaEncerrada()) return;

    if (!await mostrarConfirm(`Reabrir ${mesa.nome}? Ela volta para as mesas ativas.`)) return;
    if (gravando) return;

    gravando = true;
    let error;
    try {
      ({ error } = await client
        .from('cash_mesas')
        .update({ status: 'ativo', encerrado_em: null })
        .eq('id', mesaId));
    } catch (erro) {
      error = erro;
    } finally {
      gravando = false;
    }

    if (error) {
      console.error(error);
      await mostrarAlerta('Erro ao reabrir a mesa. Tente de novo.');
      return;
    }

    await carregarDados();
  }

  // ---------------------------------------------------------------------------
  // Início
  // ---------------------------------------------------------------------------

  client.auth.onAuthStateChange((event, session) => {
    if (!session && event === 'SIGNED_OUT') {
      window.location.href = 'login.html?redirect=' + encodeURIComponent(location.pathname.split('/').pop() + location.search);
    }
  });

  renderizarBotaoOlho();
  trocarAba(location.hash.replace('#', '') || 'registros');

  (async function inicializar() {

    const { data } = await client.auth.getSession();

    if (!data.session) {
      window.location.href = 'login.html?redirect=' + encodeURIComponent('cash-mesa.html' + location.search);
      return;
    }

    adminLiberado = true;

    if (!mesaId) {
      await carregarDados();
      return;
    }

    // Uma carga só ao abrir: usa a que o Realtime faz ao conectar (js/comum.js).
    // Só ouve as linhas desta mesa (outras mesas e torneios não recarregam esta).
    await iniciarRealtimeComCarga({
      nome: 'cash-mesa-realtime',
      tabelas: [
        { tabela: 'cash_mesas', filtro: `id=eq.${mesaId}` },
        { tabela: 'cash_mesa_jogadores', filtro: `mesa_id=eq.${mesaId}` },
        { tabela: 'cash_mesa_recolhimentos', filtro: `mesa_id=eq.${mesaId}` },
        { tabela: 'movimentacoes', filtro: `mesa_id=eq.${mesaId}` },
        'jogadores'
      ],
      aoMudar: tabelas => {
        if (tabelas) tabelasMudadasMesa = new Set([...(tabelasMudadasMesa || []), ...tabelas]);
        return carregarDados(!!tabelas);
      },
      cargaInicial: () => carregarDados()
    });

    // Atualiza o tempo de mesa dos jogadores a cada minuto.
    setInterval(() => { if (mesa) renderizarRegistros(); }, 60000);
  })();
