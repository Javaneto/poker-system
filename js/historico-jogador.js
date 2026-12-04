/*
 * Modal "Em Aberto" do jogador: histórico das movimentações em aberto
 * (cash e torneio, de todas as sessões ainda não fechadas), botão Lançar
 * (Pagamento ou Cobrança) e Fechamento.
 *
 * Usado na página Em Aberto, no Cash Game (mesa) e no Diretor.
 *
 * Usa as globais de js/supabase.js, js/comum.js e da página:
 *   client, escapeHtml, mostrarAlerta, mostrarConfirm, formatarMoeda,
 *   formatarDataHora, buscarTodasPorId, calcularResultadoMovimentacoes,
 *   paraCentavos, deCentavos, textoSaldo, htmlValorSaldo, gerarChaveOperacao,
 *   erroDeRede, executarSerial, COLUNAS_MOV, FUSO_CLUBE
 *
 * Lançamentos gravados em movimentacoes com tipo 'Pagamento' (assim o
 * cálculo de saldo de todas as telas continua o mesmo):
 *   Pagamento → valor positivo, modalidade 'Cash' (jogador pagou: saldo +)
 *   Cobrança  → valor negativo, modalidade 'Cobrança' (jogador deve: saldo -)
 *   (lançamentos antigos com modalidade 'Dívida' também contam como Cobrança)
 *
 * Proteção contra duplicar (sql/023):
 *   - Lançar envia uma chave (chave_operacao) gerada ao abrir o modal;
 *     repetir depois de uma queda de rede não grava de novo.
 *   - O Fechamento é feito pelo banco numa transação só
 *     (fechar_sessao_jogador), que recusa se algo mudou desde a prévia.
 *   Enquanto o sql/023 não rodar, cai no jeito antigo (sem essa proteção).
 */

const HJ_MODALIDADES_COBRANCA = ['Cobrança', 'Dívida'];

// Acima disto, Lançar e Fechamento pedem uma confirmação a mais
// (erro de digitação: R$ 10.000 no lugar de R$ 100).
const HJ_LIMITE_CONFIRMACAO_CENTAVOS = 500000; // R$ 5.000,00

function hjEhCobranca(mov) {
  return HJ_MODALIDADES_COBRANCA.includes(mov.modalidade);
}

const historicoJogador = {
  nome: null,
  jogadorId: null,
  abertura: 0,        // muda a cada vez que o modal abre (descarta cargas antigas)
  movs: [],
  torneios: [],
  opcoes: {},
  tipoLancamento: 'Pagamento',
  chaveLancamento: null,
  carregando: 0,
  // { jogadorId, nome, ids, saldoAnterior, sessao, total, chave, viaBanco, desatualizado }
  fechamento: null
};

function hjGarantirModais() {

  if (document.getElementById('modalHistJogador')) return;

  const html = `
    <div id="modalHistJogador" class="modal-overlay">
      <div class="modal-box hj-modal-largo">
        <h2 id="hjTitulo">Em Aberto</h2>

        <div class="topbar hj-topo">
          <div class="hj-resultado-topo">
            <span>Resultado</span>
            <strong id="hjResultado">R$ 0,00</strong>
          </div>

          <button type="button" id="hjBtnLancar" class="btn-green btn-com-icone" onclick="abrirLancamentoJogador()">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>
            <span>Lançar</span>
          </button>
        </div>

        <div id="hjCarregando" class="hj-vazio oculto">Carregando...</div>

        <div id="hjConteudo" class="hj-conteudo">
          <div class="hj-colunas">
            <div class="hj-coluna">
              <div class="hj-coluna-topo">
                <h3>Cash</h3>
                <div class="hj-coluna-sub" id="hjColCashSub"></div>
                <strong id="hjColCashTotal"></strong>
              </div>
              <div id="hjColCash"></div>
            </div>

            <div class="hj-coluna">
              <div class="hj-coluna-topo">
                <h3>Torneio</h3>
                <div class="hj-coluna-sub" id="hjColTorneioSub"></div>
                <strong id="hjColTorneioTotal"></strong>
              </div>
              <div id="hjColTorneio"></div>
            </div>
          </div>

          <div id="hjBlocoLancamentos" class="hj-lancamentos oculto">
            <h3>Pagamentos e cobranças</h3>
            <div id="hjListaLancamentos"></div>
          </div>
        </div>

        <div class="modal-acoes hj-acoes-rodape">
          <button type="button" class="btn-gray" data-fechar-modal onclick="fecharHistoricoJogador()">Fechar</button>
          <button type="button" id="hjBtnFechamento" class="btn-red" onclick="hjAbrirFechamento()">Fechamento</button>
        </div>
      </div>
    </div>

    <div id="modalLancarJogador" class="modal-overlay">
      <div class="modal-box hj-modal-lancar">
        <h2 id="hjLancarTitulo">Registrar Pagamento</h2>

        <p id="hjLancarResumo" class="modal-resumo"></p>

        <div class="hj-tipos-lancamento" role="group" aria-label="Tipo de lançamento">
          <button type="button" id="hjBtnTipoPagamento" class="hj-tipo-lanc pagamento ativo" aria-pressed="true" onclick="selecionarTipoLancamento('Pagamento')">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2v20M17 5.5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>
            <span>Registrar Pagamento</span>
          </button>
          <button type="button" id="hjBtnTipoCobranca" class="hj-tipo-lanc debito" aria-pressed="false" onclick="selecionarTipoLancamento('Cobrança')">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true"><path d="M5 12h14"/></svg>
            <span>Lançar Débito</span>
          </button>
        </div>

        <label class="rotulo-campo" for="hjLancarValor">Valor (R$)</label>
        <input type="number" id="hjLancarValor" placeholder="0,00" min="0" step="0.01" inputmode="decimal">

        <label class="rotulo-campo" for="hjLancarObs" id="hjLancarObsRotulo">Observações *</label>
        <textarea id="hjLancarObs" class="hj-obs" placeholder="Observações" rows="2" maxlength="300"></textarea>

        <p id="hjLancarDica" class="hj-dica"></p>

        <div class="modal-acoes">
          <button type="button" class="btn-gray" data-fechar-modal onclick="hjFecharModal('modalLancarJogador')">Cancelar</button>
          <button type="button" id="hjBtnConfirmarLancar" class="btn-green hj-btn-principal" onclick="confirmarLancamentoJogador()">Registrar Pagamento</button>
        </div>
      </div>
    </div>

    <div id="modalFechamento" class="modal-overlay">
      <div class="modal-box hj-modal-fechamento">
        <div class="hj-titulo-fechamento">
          <h2 id="fechamentoTitulo">Fechamento</h2>
          <button type="button" id="btnCopiarExtrato" class="btn-gray btn-com-icone hj-btn-copiar disabled" title="Copiar o extrato completo para enviar no WhatsApp" onclick="hjCopiarExtratoFechamento()">
            ${HJ_ICONE_COPIAR}
            <span id="btnCopiarExtratoTexto">Copiar extrato</span>
          </button>
        </div>

        <div id="fechamentoCarregando" class="hj-dica">Carregando saldo do jogador...</div>

        <div id="fechamentoConteudo" class="oculto">
          <div id="fechAvisoMudou" class="hj-caixa hj-aviso-mudou oculto" role="alert">
            Os lançamentos deste jogador mudaram (outro aparelho lançou ou fechou).
            Cancele e abra o Fechamento de novo para ver os valores certos.
          </div>

          <div class="hj-resumo">
            <div class="hj-resumo-linha">
              <span>Saldo anterior do jogador</span>
              <strong id="fechSaldoAnterior"></strong>
            </div>
            <div class="hj-resumo-linha">
              <span>Resultado desta sessão</span>
              <strong id="fechSessao"></strong>
            </div>
            <div class="hj-resumo-linha total">
              <span>Saldo total</span>
              <strong id="fechTotal"></strong>
            </div>
          </div>

          <div id="fechamentoZerado" class="hj-caixa oculto">Saldo zerado: nada a receber nem a pagar.</div>

          <div id="fechamentoAcerto">
            <label class="hj-rotulo" for="fechValor" id="fechRotulo">Receber agora (R$)</label>

            <div class="hj-campo-valor">
              <input type="number" id="fechValor" min="0" step="0.01" inputmode="decimal" placeholder="0,00" oninput="hjAtualizarFechamento()">
              <button type="button" class="btn-gray" id="btnFechTudo" onclick="hjPreencherTudoFechamento()">Tudo</button>
            </div>

            <p class="hj-dica" id="fechDica"></p>

            <div class="hj-caixa" id="fechPrevia"></div>
          </div>

          <label class="hj-caixa hj-check">
            <input type="checkbox" id="fechConferi" onchange="hjAtualizarFechamento()">
            <span id="fechTextoConferi"></span>
          </label>
        </div>

        <div class="modal-acoes hj-acoes-fechamento">
          <button type="button" class="btn-gray" data-fechar-modal onclick="hjFecharModal('modalFechamento')">Cancelar</button>
          <button type="button" id="btnConfirmarFechamento" class="btn-green disabled" onclick="hjConfirmarFechamento()">Confirmar fechamento</button>
        </div>
      </div>
    </div>
  `;

  // Antes dos modais da página: assim Aviso/Confirmar/Fechamento abrem por cima.
  const modelo = document.createElement('div');
  modelo.innerHTML = html;
  const primeiroModal = document.querySelector('body > .modal-overlay');

  [...modelo.children].forEach(el => {
    if (primeiroModal) document.body.insertBefore(el, primeiroModal);
    else document.body.appendChild(el);
  });
}

function hjFecharModal(id) {
  document.getElementById(id)?.classList.remove('aberto');
}

function hjDataCurta(valor) {
  return new Date(valor).toLocaleString('pt-BR', { timeZone: FUSO_CLUBE, day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
}

function hjEhLancamento(mov) {
  return mov.tipo === 'Pagamento';
}

// Nome mostrado para um lançamento do tipo Pagamento.
function rotuloLancamento(mov) {
  if (hjEhCobranca(mov)) return 'Cobrança';
  return Number(mov.valor) < 0 ? 'Pago ao jogador' : 'Pagamento do jogador';
}

function hjNomeTorneio(id) {
  return historicoJogador.torneios.find(t => String(t.id) === String(id))?.nome || 'Torneio';
}

// O banco ainda não tem o sql/023 (função ou coluna nova não encontrada).
function hjFaltaSql023(error) {
  return ['PGRST202', 'PGRST204', '42883', '42703'].includes(error?.code);
}

function hjMesmosIds(a, b) {
  if (a.length !== b.length) return false;
  const x = [...a].map(Number).sort((p, q) => p - q);
  const y = [...b].map(Number).sort((p, q) => p - q);
  return x.every((v, i) => v === y[i]);
}

// ---------- abrir / carregar ----------

// opcoes: { aoMudar: () => void, jogadorId }  (aoMudar: depois de lançar ou fechar)
async function abrirHistoricoJogador(nome, opcoes = {}) {

  hjGarantirModais();

  historicoJogador.abertura += 1;
  historicoJogador.nome = nome;
  historicoJogador.jogadorId = opcoes.jogadorId ?? null;
  historicoJogador.movs = [];
  historicoJogador.fechamento = null;
  historicoJogador.opcoes = opcoes;

  document.getElementById('hjTitulo').textContent = `Em Aberto — ${nome}`;
  document.getElementById('modalHistJogador').classList.add('aberto');

  await recarregarHistoricoJogador({ mostrarCarregando: true });
}

function historicoJogadorAberto() {
  return !!historicoJogador.nome && !!document.getElementById('modalHistJogador')?.classList.contains('aberto');
}

// Código do jogador (as consultas usam o id: não quebram se o nome mudar).
async function hjResolverJogador() {

  if (historicoJogador.jogadorId != null) return historicoJogador.jogadorId;

  const { data, error } = await client
    .from('jogadores')
    .select('id,nome')
    .eq('nome', historicoJogador.nome)
    .maybeSingle();

  if (error) throw error;

  if (!data) {
    const erro = new Error('Jogador não encontrado');
    erro.hjMensagem = 'Jogador não encontrado no cadastro (o nome pode ter sido alterado). Feche e abra de novo.';
    throw erro;
  }

  historicoJogador.jogadorId = data.id;
  historicoJogador.nome = data.nome;
  document.getElementById('hjTitulo').textContent = `Em Aberto — ${data.nome}`;
  return data.id;
}

async function recarregarHistoricoJogador({ mostrarCarregando = false } = {}) {

  if (!historicoJogadorAberto()) return;

  const abertura = historicoJogador.abertura;
  const chamada = ++historicoJogador.carregando;

  if (mostrarCarregando) {
    document.getElementById('hjCarregando').classList.remove('oculto');
    document.getElementById('hjConteudo').classList.add('oculto');
    document.getElementById('hjResultado').textContent = '-';
    document.getElementById('hjResultado').className = '';
    document.getElementById('hjBtnLancar').classList.add('disabled');
    document.getElementById('hjBtnFechamento').classList.add('disabled');
  }

  let movs;
  let torneios;
  let mensagemErro = 'Erro ao carregar o histórico. Feche e tente de novo.';

  try {
    const jogadorId = await hjResolverJogador();

    movs = await buscarTodasPorId(() => client
      .from('movimentacoes')
      .select(COLUNAS_MOV)
      .eq('jogador_id', jogadorId)
      .is('sessao_finalizada_em', null));

    const ids = [...new Set(movs.filter(m => m.torneio_id).map(m => m.torneio_id))];

    torneios = [];

    if (ids.length) {
      const { data, error } = await client.from('torneios').select('id,nome').in('id', ids);
      if (error) throw error;
      torneios = data || [];
    }
  } catch (erro) {
    console.error(erro);
    if (erro.hjMensagem) mensagemErro = erro.hjMensagem;
    movs = null;
  }

  // Outra carga começou (ou o modal foi fechado/aberto para outro jogador).
  if (chamada !== historicoJogador.carregando || abertura !== historicoJogador.abertura) return;
  if (!historicoJogadorAberto()) return;

  if (!movs) {
    document.getElementById('hjCarregando').textContent = mensagemErro;
    document.getElementById('hjCarregando').classList.remove('oculto');
    document.getElementById('hjConteudo').classList.add('oculto');
    return;
  }

  historicoJogador.movs = movs.sort((a, b) => new Date(b.data) - new Date(a.data));
  historicoJogador.torneios = torneios;

  document.getElementById('hjCarregando').textContent = 'Carregando...';
  document.getElementById('hjCarregando').classList.add('oculto');
  document.getElementById('hjConteudo').classList.remove('oculto');

  renderizarHistoricoJogador();
  hjConferirFechamentoAtual();
}

// Para as páginas chamarem depois de recarregar os dados (ex.: aviso do
// Realtime): atualiza o modal se estiver aberto. Pedidos seguidos viram uma
// carga só.
function agendarRecargaHistoricoJogador() {
  if (!historicoJogadorAberto()) return Promise.resolve();
  return executarSerial('historico-jogador', () => recarregarHistoricoJogador());
}

function fecharHistoricoJogador() {
  historicoJogador.abertura += 1;
  historicoJogador.nome = null;
  historicoJogador.jogadorId = null;
  historicoJogador.movs = [];
  historicoJogador.fechamento = null;
  hjFecharModal('modalFechamento');
  hjFecharModal('modalLancarJogador');
  hjFecharModal('modalHistJogador');
}

// ---------- render ----------

const HJ_ICONE_ENTROU = `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v14M6 12l6 6 6-6"/></svg>`;
const HJ_ICONE_SAIU = `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20V6M6 12l6-6 6 6"/></svg>`;
const HJ_ICONE_COPIAR = `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4.5A1.5 1.5 0 0 1 3 13.5v-9A1.5 1.5 0 0 1 4.5 3h9A1.5 1.5 0 0 1 15 4.5V5"/></svg>`;
const HJ_ICONE_IMPRIMIR =`<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 9V3.8c0-.4.4-.8.8-.8h8.4c.4 0 .8.4.8.8V9"/><rect x="3" y="9" width="18" height="8" rx="2.2"/><path d="M7 14h10v6.2c0 .4-.4.8-.8.8H7.8c-.4 0-.8-.4-.8-.8V14Z"/><path d="M10 17.5h4"/><circle cx="17.5" cy="11.8" r=".9" fill="currentColor" stroke="none"/></svg>`;

function hjHtmlLinhaMov(mov, { comTorneio = false } = {}) {

  let titulo = escapeHtml(mov.tipo);
  if (hjEhLancamento(mov)) titulo = escapeHtml(rotuloLancamento(mov));
  else if (mov.pago && TIPOS_ENTRADA.includes(mov.tipo)) titulo += ' · pago';

  const valor = hjEhLancamento(mov) ? Math.abs(Number(mov.valor)) : Number(mov.valor);
  const classeValor = hjEhCobranca(mov) ? ' class="negativo"' : '';

  // Se a observação já cita o torneio (ex.: "Prêmio 1º lugar - Torneio X"),
  // o nome não se repete: fica só a linha menor.
  const nomeTorneio = comTorneio ? hjNomeTorneio(mov.torneio_id) : '';
  const mostrarTorneio = comTorneio && !(mov.observacao && String(mov.observacao).includes(nomeTorneio));

  return `
    <div class="hj-mov">
      <div class="hj-mov-info">
        <strong>${titulo}</strong>
        ${mostrarTorneio ? `<span>${escapeHtml(nomeTorneio)}</span>` : ''}
      </div>
      <span class="hj-mov-data">${hjDataCurta(mov.data)}</span>
      <div class="hj-mov-valor">
        <strong${classeValor}>${formatarMoeda(valor)}</strong>
        <button type="button" class="hj-btn-imprimir" title="Imprimir" aria-label="Imprimir" onclick="imprimirMovimentacaoJogador(${Number(mov.id)})">${HJ_ICONE_IMPRIMIR}</button>
      </div>
      ${mov.observacao ? `<span class="hj-mov-obs">${escapeHtml(mov.observacao)}</span>` : ''}
    </div>
  `;
}

function hjRenderizarColuna(movs, prefixo, comTorneio) {

  const calc = calcularResultadoMovimentacoes(movs);

  document.getElementById(`hjCol${prefixo}Total`).innerHTML = movs.length ? htmlValorSaldo(calc.resultado) : '';
  document.getElementById(`hjCol${prefixo}Sub`).innerHTML = movs.length
    ? `<span class="hj-fluxo entrou" title="Entrou" aria-label="Entrou ${formatarMoeda(calc.entrada)}">${HJ_ICONE_ENTROU}${formatarMoeda(calc.entrada)}</span>`
      + `<span class="hj-fluxo saiu" title="Saiu" aria-label="Saiu ${formatarMoeda(calc.saida)}">${HJ_ICONE_SAIU}${formatarMoeda(calc.saida)}</span>`
    : '';
  document.getElementById(`hjCol${prefixo}`).innerHTML = movs.length
    ? movs.map(m => hjHtmlLinhaMov(m, { comTorneio })).join('')
    : '<p class="hj-vazio">Nada em aberto.</p>';
}

function renderizarHistoricoJogador() {

  if (!historicoJogadorAberto()) return;

  const movs = historicoJogador.movs;

  const total = calcularResultadoMovimentacoes(movs).resultado;
  const totalCentavos = paraCentavos(total);
  const el = document.getElementById('hjResultado');
  el.textContent = textoSaldo(total);
  el.className = totalCentavos >= 0 ? 'positivo' : 'negativo';

  const cash = movs.filter(m => !hjEhLancamento(m) && !m.torneio_id);
  const torneio = movs.filter(m => !hjEhLancamento(m) && m.torneio_id);
  const lancamentos = movs.filter(hjEhLancamento);

  hjRenderizarColuna(cash, 'Cash', false);
  hjRenderizarColuna(torneio, 'Torneio', true);

  document.getElementById('hjBlocoLancamentos').classList.toggle('oculto', lancamentos.length === 0);
  document.getElementById('hjListaLancamentos').innerHTML = lancamentos.map(m => hjHtmlLinhaMov(m)).join('');

  document.getElementById('hjBtnLancar').classList.remove('disabled');
  document.getElementById('hjBtnFechamento').classList.toggle('disabled', movs.length === 0);
}


// ---------- lançar (pagamento / cobrança) ----------

function abrirLancamentoJogador() {

  if (!historicoJogador.nome) return;
  if (document.getElementById('hjBtnLancar').classList.contains('disabled')) return;

  // Uma chave por lançamento: tentar de novo após erro reaproveita a mesma.
  historicoJogador.chaveLancamento = gerarChaveOperacao();

  document.getElementById('hjLancarResumo').textContent = `Jogador: ${historicoJogador.nome}`;
  document.getElementById('hjLancarValor').value = '';
  document.getElementById('hjLancarObs').value = '';
  selecionarTipoLancamento('Pagamento');
  document.getElementById('modalLancarJogador').classList.add('aberto');
  setTimeout(() => document.getElementById('hjLancarValor').focus(), 50);
}

function selecionarTipoLancamento(tipo) {

  historicoJogador.tipoLancamento = tipo;

  // Mesmos textos de Jogadores (Registrar Pagamento / Lançar Débito).
  const pagamento = tipo === 'Pagamento';
  const btnPag = document.getElementById('hjBtnTipoPagamento');
  const btnDeb = document.getElementById('hjBtnTipoCobranca');
  btnPag.classList.toggle('ativo', pagamento);
  btnDeb.classList.toggle('ativo', !pagamento);
  btnPag.setAttribute('aria-pressed', pagamento ? 'true' : 'false');
  btnDeb.setAttribute('aria-pressed', pagamento ? 'false' : 'true');

  document.getElementById('hjLancarTitulo').textContent = pagamento ? 'Registrar Pagamento' : 'Lançar Débito Manual';
  document.getElementById('hjLancarObsRotulo').textContent = pagamento ? 'Observações *' : 'Descrição / Motivo *';
  document.getElementById('hjLancarObs').placeholder = pagamento ? 'Observações' : 'Ex: Mensalidade, multa, ajuste...';
  document.getElementById('hjLancarDica').textContent = pagamento
    ? 'O jogador pagou ao clube: o valor soma (+) no saldo dele.'
    : 'O valor desconta (−) do saldo do jogador: ele passa a dever ao clube.';

  const confirmar = document.getElementById('hjBtnConfirmarLancar');
  confirmar.textContent = pagamento ? 'Registrar Pagamento' : 'Confirmar Débito';
  confirmar.classList.toggle('btn-green', pagamento);
  confirmar.classList.toggle('btn-red', !pagamento);
}

async function confirmarLancamentoJogador() {

  const nome = historicoJogador.nome;
  const jogadorId = historicoJogador.jogadorId;
  const btn = document.getElementById('hjBtnConfirmarLancar');

  if (!nome || jogadorId == null || btn.classList.contains('disabled')) return;

  // Bloqueia já (antes de qualquer espera): um segundo clique não passa.
  btn.classList.add('disabled');

  try {
    const valorCentavos = paraCentavos(parseFloat(document.getElementById('hjLancarValor').value));
    const observacao = document.getElementById('hjLancarObs').value.trim();
    const cobranca = historicoJogador.tipoLancamento === 'Cobrança';
    const nomeTipo = cobranca ? 'cobrança' : 'pagamento';

    if (!(valorCentavos > 0)) {
      await mostrarAlerta('Informe um valor válido.');
      return;
    }

    if (!observacao) {
      await mostrarAlerta(cobranca ? 'Informe a descrição / motivo do débito.' : 'A observação é obrigatória.');
      document.getElementById('hjLancarObs').focus();
      return;
    }

    if (valorCentavos > HJ_LIMITE_CONFIRMACAO_CENTAVOS
        && !await mostrarConfirm(`Confirmar ${nomeTipo} de ${formatarMoeda(deCentavos(valorCentavos))} para ${nome}? O valor é alto: confira se não houve erro de digitação.`)) {
      return;
    }

    // Sem "data": o banco grava a hora dele (o relógio do aparelho pode estar errado).
    const registro = {
      jogador_id: jogadorId,
      jogador: nome,
      tipo: 'Pagamento',
      valor: deCentavos(cobranca ? -valorCentavos : valorCentavos),
      modalidade: cobranca ? 'Cobrança' : 'Cash',
      pago: false,
      observacao,
      chave_operacao: historicoJogador.chaveLancamento
    };

    let { error } = await client.from('movimentacoes').insert([registro]);

    // Banco sem o sql/023: grava sem a chave (jeito antigo).
    if (error && hjFaltaSql023(error)) {
      delete registro.chave_operacao;
      ({ error } = await client.from('movimentacoes').insert([registro]));
    }

    // Mesma chave já gravada: foi a tentativa anterior que chegou ao banco.
    if (error && error.code === '23505') error = null;

    if (error) {
      console.error(error);
      await mostrarAlerta(erroDeRede(error)
        ? `Sem conexão com o servidor. Não dá para saber se o ${nomeTipo} foi gravado. Quando a internet voltar, toque em "${btn.textContent}" de novo: ele não duplica.`
        : `Erro ao lançar o ${nomeTipo}.`);
      return;
    }

    hjFecharModal('modalLancarJogador');
    await recarregarHistoricoJogador();
    if (historicoJogador.opcoes.aoMudar) historicoJogador.opcoes.aoMudar();
  } finally {
    btn.classList.remove('disabled');
  }
}

// ---------- fechamento ----------

// Prévia pelo banco (sql/023). null = erro. 'sem-sql' = banco sem o sql/023.
async function hjPreviaDoBanco(jogadorId) {

  const { data, error } = await client.rpc('previa_fechamento', { p_jogador_id: jogadorId });

  if (error) {
    if (hjFaltaSql023(error)) return 'sem-sql';
    console.error(error);
    return null;
  }

  if (!data) return null;

  return {
    ids: (data.ids || []).map(Number),
    saldoAnterior: Number(data.saldo_anterior),
    sessao: Number(data.sessao),
    total: Number(data.total)
  };
}

// Jeito antigo (banco sem o sql/023): saldo anterior somado no navegador.
async function hjPreviaNoNavegador(jogadorId, movs) {

  let anteriores;

  try {
    anteriores = await buscarTodasPorId(() => client
      .from('movimentacoes')
      .select('id,tipo,valor,pago')
      .eq('jogador_id', jogadorId)
      .not('sessao_finalizada_em', 'is', null));
  } catch (e) {
    console.error(e);
    return null;
  }

  const anteriorC = paraCentavos(calcularResultadoMovimentacoes(anteriores).resultado);
  const sessaoC = paraCentavos(calcularResultadoMovimentacoes(movs).resultado);

  return {
    ids: movs.map(m => Number(m.id)),
    saldoAnterior: deCentavos(anteriorC),
    sessao: deCentavos(sessaoC),
    total: deCentavos(anteriorC + sessaoC)
  };
}

async function hjAbrirFechamento() {

  const nome = historicoJogador.nome;
  const jogadorId = historicoJogador.jogadorId;
  const movs = historicoJogador.movs;
  const abertura = historicoJogador.abertura;

  if (!nome || jogadorId == null || !movs.length) return;
  if (document.getElementById('hjBtnFechamento').classList.contains('disabled')) return;

  historicoJogador.fechamento = null;

  document.getElementById('fechamentoTitulo').textContent = `Fechamento — ${nome}`;
  document.getElementById('fechamentoCarregando').classList.remove('oculto');
  document.getElementById('fechamentoConteudo').classList.add('oculto');
  document.getElementById('fechAvisoMudou').classList.add('oculto');
  document.getElementById('btnConfirmarFechamento').classList.add('disabled');
  document.getElementById('btnCopiarExtrato').classList.add('disabled');
  document.getElementById('btnCopiarExtratoTexto').textContent = 'Copiar extrato';
  document.getElementById('modalFechamento').classList.add('aberto');

  let viaBanco = true;
  let previa = await hjPreviaDoBanco(jogadorId);

  if (previa === 'sem-sql') {
    viaBanco = false;
    previa = await hjPreviaNoNavegador(jogadorId, movs);
  }

  // O modal foi fechado ou trocou de jogador enquanto carregava.
  if (abertura !== historicoJogador.abertura || !historicoJogadorAberto()) return;

  if (!previa) {
    hjFecharModal('modalFechamento');
    await mostrarAlerta('Não foi possível carregar o saldo do jogador. Tente novamente.');
    return;
  }

  if (previa.ids.length === 0) {
    hjFecharModal('modalFechamento');
    await mostrarAlerta('Este jogador não tem mais nada em aberto (pode ter sido fechado em outro aparelho).');
    await recarregarHistoricoJogador();
    return;
  }

  const f = historicoJogador.fechamento = {
    jogadorId,
    nome,
    ids: previa.ids,
    saldoAnterior: previa.saldoAnterior,
    sessao: previa.sessao,
    total: previa.total,
    chave: gerarChaveOperacao(),
    viaBanco,
    desatualizado: false
  };

  // A lista na tela estava velha: recarrega para bater com a prévia do banco.
  if (!hjMesmosIds(f.ids, movs.map(m => m.id))) agendarRecargaHistoricoJogador();

  document.getElementById('fechSaldoAnterior').innerHTML = htmlValorSaldo(f.saldoAnterior);
  document.getElementById('fechSessao').innerHTML = htmlValorSaldo(f.sessao);
  document.getElementById('fechTotal').innerHTML = htmlValorSaldo(f.total);

  const totalC = paraCentavos(f.total);
  const zerado = totalC === 0;
  const jogadorDeve = totalC < 0;

  document.getElementById('fechamentoZerado').classList.toggle('oculto', !zerado);
  document.getElementById('fechamentoAcerto').classList.toggle('oculto', zerado);

  document.getElementById('fechRotulo').textContent = jogadorDeve ? 'Receber do jogador agora (R$)' : 'Pagar ao jogador agora (R$)';
  document.getElementById('btnFechTudo').textContent = `Tudo (${formatarMoeda(Math.abs(deCentavos(totalC)))})`;
  document.getElementById('fechDica').textContent = jogadorDeve
    ? 'O jogador está devendo. Digite quanto ele paga agora. Vazio = tudo fica no saldo do jogador; valor parcial deixa o restante no saldo; valor maior vira crédito do jogador.'
    : 'O clube deve ao jogador. Digite quanto o clube paga agora. Vazio = tudo fica no saldo do jogador; valor parcial deixa o restante no saldo; valor maior fica como dívida do jogador.';

  document.getElementById('fechValor').value = '';
  document.getElementById('fechConferi').checked = false;

  document.getElementById('fechamentoCarregando').classList.add('oculto');
  document.getElementById('fechamentoConteudo').classList.remove('oculto');
  document.getElementById('btnCopiarExtrato').classList.remove('disabled');

  hjAtualizarFechamento();
}

// A lista do jogador foi recarregada (Realtime, outra tela) com o Fechamento
// aberto: se os lançamentos mudaram, os valores do Fechamento estão velhos.
function hjConferirFechamentoAtual() {

  const f = historicoJogador.fechamento;

  if (!f || f.desatualizado) return;
  if (!document.getElementById('modalFechamento')?.classList.contains('aberto')) return;

  if (!hjMesmosIds(historicoJogador.movs.map(m => m.id), f.ids)) {
    f.desatualizado = true;
    document.getElementById('fechAvisoMudou').classList.remove('oculto');
    hjAtualizarFechamento();
  }
}

function hjPreencherTudoFechamento() {
  const f = historicoJogador.fechamento;
  if (!f) return;
  document.getElementById('fechValor').value = Math.abs(deCentavos(paraCentavos(f.total))).toFixed(2);
  hjAtualizarFechamento();
}

// Valor digitado em "Receber/Pagar agora", em centavos (inválido ou negativo = 0).
function hjCentavosAgoraFechamento() {
  const c = paraCentavos(parseFloat(document.getElementById('fechValor').value));
  return c > 0 ? c : 0;
}

function hjAtualizarFechamento() {

  const f = historicoJogador.fechamento;
  if (!f) return;

  const totalC = paraCentavos(f.total);
  const zerado = totalC === 0;
  const jogadorDeve = totalC < 0;
  const maximoC = Math.abs(totalC);
  const agoraC = hjCentavosAgoraFechamento();
  const excedeu = agoraC > maximoC;

  // Saldo que fica para o jogador depois do fechamento.
  const restanteC = zerado ? 0 : (jogadorDeve ? totalC + agoraC : totalC - agoraC);
  const restante = deCentavos(restanteC);
  const agora = deCentavos(agoraC);

  const verbo = jogadorDeve ? 'Receber agora' : 'Pagar agora';
  const previa = document.getElementById('fechPrevia');

  previa.innerHTML = `${verbo}: <strong>${formatarMoeda(agora)}</strong>. Fica no saldo do jogador: <strong>${htmlValorSaldo(restante)}</strong>.`;

  // Valor acima do saldo é permitido: a diferença vira crédito (ou dívida) do jogador.
  if (excedeu) {
    previa.innerHTML += `<br><span class="hj-aviso-excedeu">O valor passa do saldo (${formatarMoeda(deCentavos(maximoC))}): ${jogadorDeve ? 'o jogador fica com crédito' : 'o jogador fica devendo'} de ${formatarMoeda(Math.abs(restante))}.</span>`;
  }

  let texto;

  if (zerado) {
    texto = 'Conferi todos os lançamentos. Confirmo este fechamento.';
  } else if (agoraC > 0) {
    texto = `Conferi todos os lançamentos e o ${jogadorDeve ? 'recebimento' : 'pagamento ao jogador'} de ${formatarMoeda(agora)}, ficando ${textoSaldo(restante)} no saldo do jogador. Confirmo este fechamento.`;
  } else {
    texto = `Conferi todos os lançamentos. Nada ${jogadorDeve ? 'recebido' : 'pago'} agora: ${textoSaldo(restante)} fica no saldo do jogador. Confirmo este fechamento.`;
  }

  document.getElementById('fechTextoConferi').textContent = texto;
  document.getElementById('btnConfirmarFechamento').classList.toggle(
    'disabled',
    !document.getElementById('fechConferi').checked || f.desatualizado
  );
}

// Fechamento pelo banco (sql/023): uma transação só. Em queda de rede tenta
// de novo com a MESMA chave: o banco não repete o que já gravou.
async function hjFecharViaBanco(f, agoraC) {

  const parametros = {
    p_jogador_id: f.jogadorId,
    p_ids: f.ids,
    p_total: f.total,
    p_valor_agora: deCentavos(agoraC),
    p_chave: f.chave
  };

  let resposta;

  for (let tentativa = 1; tentativa <= 3; tentativa++) {
    resposta = await client.rpc('fechar_sessao_jogador', parametros);
    if (!erroDeRede(resposta.error)) break;
    if (tentativa < 3) await new Promise(r => setTimeout(r, 1500 * tentativa));
  }

  const { error } = resposta;

  if (!error) return true;

  console.error(error);

  if (error.message === 'MUDOU') {
    f.desatualizado = true;
    hjFecharModal('modalFechamento');
    await mostrarAlerta('Os lançamentos deste jogador mudaram desde que o Fechamento foi aberto (outro aparelho lançou ou fechou). Nada foi gravado. Confira a lista e abra o Fechamento de novo.');
    await recarregarHistoricoJogador();
    return false;
  }

  if (erroDeRede(error)) {
    await mostrarAlerta('Sem conexão com o servidor. Não dá para saber se o fechamento foi gravado. Quando a internet voltar, toque em "Confirmar fechamento" de novo: ele não duplica.');
    return false;
  }

  await mostrarAlerta('Erro ao fechar a sessão. Nada foi gravado; tente de novo.');
  return false;
}

// Jeito antigo (banco sem o sql/023): dois passos pelo navegador.
async function hjFecharNoNavegador(f, agoraC) {

  const ids = [...f.ids];
  const jogadorDeve = paraCentavos(f.total) < 0;

  if (agoraC > 0) {

    // Jogador devendo: pagamento positivo (abate a dívida).
    // Clube devendo: pagamento negativo (abate o crédito do jogador).
    const { data, error } = await client
      .from('movimentacoes')
      .insert([{
        jogador_id: f.jogadorId,
        jogador: f.nome,
        tipo: 'Pagamento',
        valor: deCentavos(jogadorDeve ? agoraC : -agoraC),
        modalidade: 'Cash',
        pago: false,
        observacao: jogadorDeve ? 'Recebido no fechamento' : 'Pago ao jogador no fechamento'
      }])
      .select('id')
      .single();

    if (error || !data) {
      console.error(error);
      await mostrarAlerta(erroDeRede(error)
        ? 'Sem conexão com o servidor. Confira a lista do jogador antes de tentar de novo: o valor pode ter sido lançado.'
        : 'Erro ao registrar o ' + (jogadorDeve ? 'recebimento' : 'pagamento') + '. Nada foi fechado; tente novamente.');
      await recarregarHistoricoJogador();
      return false;
    }

    ids.push(data.id);
  }

  // Hora do fechamento: a do aparelho só neste jeito antigo (o sql/023 usa a do banco).
  const { error } = await client
    .from('movimentacoes')
    .update({ sessao_finalizada_em: new Date().toISOString() })
    .in('id', ids)
    .is('sessao_finalizada_em', null);

  if (error) {
    console.error(error);
    await mostrarAlerta('Erro ao fechar a sessão. ' + (agoraC > 0 ? 'O valor recebido/pago já foi lançado e aparece na lista; ' : '') + 'tente o fechamento de novo.');
    hjFecharModal('modalFechamento');
    await recarregarHistoricoJogador();
    if (historicoJogador.opcoes.aoMudar) historicoJogador.opcoes.aoMudar();
    return false;
  }

  return true;
}

async function hjConfirmarFechamento() {

  const f = historicoJogador.fechamento;
  const btn = document.getElementById('btnConfirmarFechamento');

  if (!f || btn.classList.contains('disabled')) return;
  if (!document.getElementById('fechConferi').checked) return;

  if (f.desatualizado) {
    await mostrarAlerta('Os lançamentos deste jogador mudaram. Cancele e abra o Fechamento de novo.');
    return;
  }

  // Bloqueia já (antes de qualquer espera): um segundo clique não passa.
  btn.classList.add('disabled');

  try {
    const totalC = paraCentavos(f.total);
    const agoraC = totalC === 0 ? 0 : hjCentavosAgoraFechamento();

    if (agoraC > HJ_LIMITE_CONFIRMACAO_CENTAVOS
        && !await mostrarConfirm(`Confirmar ${totalC < 0 ? 'recebimento' : 'pagamento'} de ${formatarMoeda(deCentavos(agoraC))} no fechamento de ${f.nome}? O valor é alto: confira se não houve erro de digitação.`)) {
      return;
    }

    const ok = f.viaBanco ? await hjFecharViaBanco(f, agoraC) : await hjFecharNoNavegador(f, agoraC);

    if (!ok) return;

    const aoMudar = historicoJogador.opcoes.aoMudar;
    fecharHistoricoJogador();
    if (aoMudar) aoMudar();
  } finally {
    // Volta o botão ao estado certo (depende do "Conferi" e de "mudou").
    if (historicoJogador.fechamento === f) hjAtualizarFechamento();
    else btn.classList.remove('disabled');
  }
}

// ---------- extrato para WhatsApp ----------

// Quanto a movimentação mexe no saldo do jogador, em centavos (mesma regra de
// calcularResultadoMovimentacoes). null = não entra na conta (mostra sem sinal).
function hjEfeitoNoSaldoCentavos(mov) {
  const c = paraCentavos(mov.valor);
  if (TIPOS_ENTRADA.includes(mov.tipo)) return mov.pago ? null : -c;
  if (mov.tipo === 'Saída' || mov.tipo === 'Pagamento') return c;
  return null;
}

function hjLinhaExtrato(mov) {

  const efeito = hjEfeitoNoSaldoCentavos(mov);
  let titulo = hjEhLancamento(mov) ? rotuloLancamento(mov) : mov.tipo;
  if (mov.pago && TIPOS_ENTRADA.includes(mov.tipo)) titulo += ' (já pago)';

  const valor = efeito === null
    ? formatarMoeda(Math.abs(Number(mov.valor)))
    : textoSaldo(deCentavos(efeito));

  let linha = `• ${hjDataCurta(mov.data)} · ${titulo}: ${valor}`;
  if (mov.observacao) linha += `\n   _${String(mov.observacao).trim()}_`;
  return linha;
}

function hjTotalExtrato(movs) {
  return textoSaldo(calcularResultadoMovimentacoes(movs).resultado);
}

// Texto do extrato do fechamento, no formato do WhatsApp (*negrito*, _itálico_).
// Sinal: + soma no saldo do jogador (crédito), - desconta (ele deve).
function hjTextoExtratoFechamento() {

  const f = historicoJogador.fechamento;
  if (!f) return '';

  const ids = new Set(f.ids.map(Number));
  const movs = historicoJogador.movs
    .filter(m => ids.has(Number(m.id)))
    .sort((a, b) => new Date(a.data) - new Date(b.data));

  const cash = movs.filter(m => !hjEhLancamento(m) && !m.torneio_id);
  const torneio = movs.filter(m => !hjEhLancamento(m) && m.torneio_id);
  const lancamentos = movs.filter(hjEhLancamento);

  const linhas = [
    '*RPG Poker Club*',
    '*EXTRATO DE FECHAMENTO*',
    '',
    `Jogador: *${f.nome}*`,
    `Data: ${formatarDataHora(new Date())}`
  ];

  if (cash.length) {
    linhas.push('', '*CASH GAME*');
    cash.forEach(m => linhas.push(hjLinhaExtrato(m)));
    linhas.push(`Resultado do cash: *${hjTotalExtrato(cash)}*`);
  }

  if (torneio.length) {
    linhas.push('', '*TORNEIOS*');
    const porTorneio = new Map();
    torneio.forEach(m => {
      const chave = String(m.torneio_id);
      if (!porTorneio.has(chave)) porTorneio.set(chave, []);
      porTorneio.get(chave).push(m);
    });
    [...porTorneio.entries()].forEach(([id, lista], i) => {
      if (i > 0) linhas.push('');
      linhas.push(`🏆 *${hjNomeTorneio(id)}*`);
      lista.forEach(m => linhas.push(hjLinhaExtrato(m)));
      linhas.push(`Resultado: *${hjTotalExtrato(lista)}*`);
    });
    if (porTorneio.size > 1) linhas.push('', `Resultado dos torneios: *${hjTotalExtrato(torneio)}*`);
  }

  if (lancamentos.length) {
    linhas.push('', '*PAGAMENTOS E COBRANÇAS*');
    lancamentos.forEach(m => linhas.push(hjLinhaExtrato(m)));
    linhas.push(`Total: *${hjTotalExtrato(lancamentos)}*`);
  }

  const totalC = paraCentavos(f.total);
  const jogadorDeve = totalC < 0;
  const situacao = totalC === 0 ? 'zerado' : (jogadorDeve ? 'jogador deve ao clube' : 'crédito do jogador');

  linhas.push(
    '',
    '━━━━━━━━━━━━━━━',
    '*RESUMO*',
    `Saldo anterior: ${textoSaldo(f.saldoAnterior)}`,
    `Resultado desta sessão: ${textoSaldo(f.sessao)}`,
    `*Saldo total: ${textoSaldo(f.total)}* (${situacao})`
  );

  const agoraC = totalC === 0 ? 0 : hjCentavosAgoraFechamento();

  if (agoraC > 0) {
    const restanteC = jogadorDeve ? totalC + agoraC : totalC - agoraC;
    linhas.push(
      `${jogadorDeve ? 'Pago pelo jogador agora' : 'Pago ao jogador agora'}: ${formatarMoeda(deCentavos(agoraC))}`,
      `*Fica no saldo: ${textoSaldo(deCentavos(restanteC))}*`
    );
  }

  linhas.push('', '_+ = crédito do jogador · - = valor que o jogador deve_');

  return linhas.join('\n');
}

async function hjCopiarParaAreaDeTransferencia(texto) {

  try {
    await navigator.clipboard.writeText(texto);
    return true;
  } catch (e) {
    // Navegador sem permissão para a área de transferência: jeito antigo.
    const campo = document.createElement('textarea');
    campo.value = texto;
    campo.setAttribute('readonly', '');
    campo.style.position = 'fixed';
    campo.style.opacity = '0';
    document.body.appendChild(campo);
    campo.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (e2) { ok = false; }
    campo.remove();
    return ok;
  }
}

async function hjCopiarExtratoFechamento() {

  const btn = document.getElementById('btnCopiarExtrato');
  const f = historicoJogador.fechamento;

  if (!f || btn.classList.contains('disabled')) return;

  if (f.desatualizado) {
    await mostrarAlerta('Os lançamentos deste jogador mudaram. Cancele e abra o Fechamento de novo antes de copiar o extrato.');
    return;
  }

  const ok = await hjCopiarParaAreaDeTransferencia(hjTextoExtratoFechamento());

  if (!ok) {
    await mostrarAlerta('Não foi possível copiar o extrato neste aparelho.');
    return;
  }

  const rotulo = document.getElementById('btnCopiarExtratoTexto');
  rotulo.textContent = 'Copiado ✓';
  clearTimeout(btn.hjTimer);
  btn.hjTimer = setTimeout(() => { rotulo.textContent = 'Copiar extrato'; }, 2500);
}

// ---------- impressão ----------

async function imprimirMovimentacaoJogador(id) {

  const mov = historicoJogador.movs.find(m => Number(m.id) === Number(id));

  if (!mov) return;

  // Abre a janela já no clique (depois de esperar o banco o navegador bloquearia).
  const janela = window.open('', '', 'width=420,height=700');

  if (!janela) {
    mostrarAlerta('O navegador bloqueou a janela de impressão.');
    return;
  }

  const tipo = hjEhLancamento(mov) ? rotuloLancamento(mov) : mov.tipo;

  // CPF/telefone vêm do cadastro do jogador.
  let consulta = client.from('jogadores').select('cpf,telefone');
  consulta = mov.jogador_id != null ? consulta.eq('id', mov.jogador_id) : consulta.eq('nome', mov.jogador);

  const { data: cadastro, error } = await consulta.maybeSingle();

  let cpf = cadastro?.cpf || '-';
  let telefone = cadastro?.telefone || '-';

  if (error) {
    console.error(error);
    cpf = telefone = '(não carregado — sem conexão)';
  }

  janela.document.write(`
    <html>
    <head>
      <style>
        @page { size: 79mm auto; margin: 2mm; }
        html, body { width: 75mm; margin: 0; padding: 0; font-family: monospace; font-size: 15px; font-weight: 600; line-height: 1.2; overflow: hidden; }
        h2, p { margin: 0; padding: 0; }
        .titulo { text-align: center; margin: 0 0 4px 0; font-size: 22px; }
        .subtitulo { text-align: center; margin: 0 0 10px 0; font-size: 14px; }
        .valor { text-align: center; }
      </style>
    </head>
    <body>
      <h2 class="titulo">RPG Poker Club</h2>
      <p class="subtitulo">Termo de Movimentação</p>
      <br>
      <p>Eu, ${escapeHtml(mov.jogador)}, declaro movimentação no valor de:</p>
      <h2 class="valor">${formatarMoeda(Math.abs(Number(mov.valor)))}</h2>
      <br>
      <p>Tipo: ${escapeHtml(tipo)}</p>
      <p>Modalidade: ${escapeHtml(mov.torneio_id ? 'Torneio' : (mov.modalidade || '-'))}</p>
      ${mov.observacao ? `<p>Obs: ${escapeHtml(mov.observacao)}</p>` : ''}
      <p>CPF: ${escapeHtml(cpf)}</p>
      <p>Telefone: ${escapeHtml(telefone)}</p>
      <br><br><br>
      ____________________________
      <br>
      Assinatura
      <br><br>
      ${escapeHtml(formatarDataHora(mov.data))}
    </body>
    </html>
  `);

  janela.document.close();
  janela.print();
}

// O Esc destes modais é tratado pelo js/menu.js (fecha só o de cima, pelo
// botão marcado com data-fechar-modal).
