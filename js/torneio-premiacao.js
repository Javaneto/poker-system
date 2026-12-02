/*
 * Diretor > Ajustar Prêmio e prêmios do encerramento.
 *
 *   - Ajustar: soma ou subtrai do prêmio total, com observação. Cada ajuste
 *     fica no histórico (torneio_premiacao_ajustes) e pode ser desfeito.
 *     Ao somar, dá para premiar a próxima posição com o valor.
 *   - Premiação por posição: valor de cada posição editável e um texto
 *     opcional (ex.: "Bilhete" → "Bilhete + R$ 100"). A soma nunca passa do
 *     prêmio total. Salva em torneios.premiacao_manual; vazia = estrutura.
 *   - Encerrar: montarEncerramento() monta o que a confirmação mostra e o que
 *     o banco confere (sql/028) antes de lançar os prêmios no Em Aberto.
 *     Os já pagos na eliminação (sql/031) aparecem à parte e não são
 *     lançados de novo.
 *   - Depois do primeiro prêmio pago na eliminação, o total não muda mais e
 *     as posições pagas ficam travadas (o banco confere).
 *
 * As gravações passam por funções do banco (sql/028): elas conferem a soma
 * contra o prêmio total, recusam torneio encerrado e mudança feita em outro
 * aparelho, e os ajustes têm chave de operação (Enter repetido ou queda de
 * rede não duplicam). Enquanto o sql/028 não foi rodado, usa o caminho antigo.
 *
 * Usa as variáveis e funções da página do Diretor (torneioAtual, client,
 * carregarDados, premiosTorneioAtual, travarBotao, mensagemErroGravar...).
 */

let ajustesPremiacaoTorneio = [];

// Rascunho da premiação por posição enquanto o modal está aberto.
let apRascunho = [];
let apEditado = false;
let apTipoAjuste = 1;
// Premiação manual de quando o rascunho foi lido: o banco recusa salvar se
// outro aparelho mudou a premiação nesse meio tempo.
let apManualBase = null;
let apGravando = false;
// Chave do ajuste aberto: a mesma enquanto o modal estiver aberto (tocar de
// novo depois de uma queda de rede não soma duas vezes).
let apChaveAjuste = null;

const AP_ICONE_TEXTO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7V5h16v2M9 19h6M12 5v14"/></svg>';
const AP_ICONE_REMOVER = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
const AP_ICONE_LIXEIRA = '<svg class="cg-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6M10 11v6M14 11v6"/></svg>';

// Banco sem o sql/028 e sem a função antiga correspondente.
const AP_ERRO_SEM_FUNCAO = {
  code: 'SEM_FUNCAO',
  message: 'O banco ainda não foi atualizado para esta função. Rode o arquivo sql/028_encerramento_torneio.sql no Supabase (SQL Editor) e tente de novo.'
};

function apMensagemErro(error, padrao) {
  return error?.code === 'SEM_FUNCAO' ? error.message : mensagemErroGravar(error, padrao);
}

// ---------- dados ----------

// Erro na leitura interrompe a carga do Diretor (a tela mantém o histórico
// que tinha e mostra "Erro ao atualizar"), em vez de sumir com ele.
async function carregarAjustesPremiacao() {

  if (!torneioAtual) { ajustesPremiacaoTorneio = []; return; }

  const { data, error } = await client
    .from('torneio_premiacao_ajustes')
    .select('*')
    .eq('torneio_id', torneioAtual.id)
    .order('criado_em', { ascending: false });

  if (error) throw error;

  ajustesPremiacaoTorneio = data || [];
}

function apPremioTotal() {
  return tsPremioTotal(movimentacoesTorneio, torneioAtual);
}

function apPremiosSalvos() {
  return premiosTorneioAtual();
}

function apRascunhoDosSalvos() {
  return apPremiosSalvos().map(p => ({ valor: p.valor, texto: p.texto, textoAtivo: !!p.texto }));
}

function apLerRascunhoDosSalvos() {
  apRascunho = apRascunhoDosSalvos();
  apManualBase = torneioAtual?.premiacao_manual ?? null;
}

function apPremiosDoRascunho() {
  return apRascunho.map((p, i) => ({ posicao: i + 1, valor: Number(p.valor) || 0, texto: p.textoAtivo ? String(p.texto || '').trim() : '' }));
}

// ---------- modal principal ----------

function abrirModalAjustarPremiacao() {

  if (!adminLiberado || !torneioAtual) return;

  if (torneioAtual.status === 'encerrado') return;

  apLerRascunhoDosSalvos();
  apEditado = false;

  renderizarAjustarPremiacao();

  document.getElementById('modalAjustarPremiacao').classList.add('aberto');
}

function fecharModalAjustarPremiacao() {

  document.getElementById('modalAjustarPremiacao').classList.remove('aberto');
  apEditado = false;
}

// Chamado a cada carga de dados: mantém o modal aberto em dia.
function atualizarModalAjustarPremiacaoSeAberto() {

  if (!document.getElementById('modalAjustarPremiacao').classList.contains('aberto')) return;

  if (!torneioAtual || torneioAtual.status === 'encerrado') {
    fecharModalAjustarPremiacao();
    return;
  }

  if (!apEditado) apLerRascunhoDosSalvos();

  renderizarAjustarPremiacao();
}

function renderizarAjustarPremiacao() {

  const total = apPremioTotal();
  const ajuste = Number(torneioAtual.ajuste_premiacao || 0);
  const arrecadado = total - ajuste;

  document.getElementById('apPremioTotal').textContent = formatarMoeda(total);
  document.getElementById('apPremioComposicao').textContent = tsCentavos(ajuste) === 0
    ? 'Sem ajustes'
    : `Entradas ${formatarMoeda(arrecadado)} ${ajuste > 0 ? '+' : '−'} ajustes ${formatarMoeda(Math.abs(ajuste))}`;

  const manual = tsTemPremiacaoManual(torneioAtual);
  const estrutura = estruturasPremiacao.find(e => e.id === torneioAtual.premiacao_estrutura_id);
  const modo = document.getElementById('apModo');

  if (apEditado) {
    modo.className = 'cg-badge compra';
    modo.textContent = 'Não salvo';
  } else if (manual) {
    modo.className = 'cg-badge rake';
    modo.textContent = 'Manual';
  } else {
    modo.className = 'cg-badge encerrado';
    modo.textContent = estrutura ? `Estrutura ${estrutura.nome}` : 'Sem estrutura';
  }

  document.getElementById('apBtnRestaurar').classList.toggle('oculto', !manual);

  // Prêmio já pago na eliminação (sql/031): total fixo, posições pagas travadas.
  const iniciada = premiacaoIniciada();
  document.getElementById('apAvisoPagos').classList.toggle('oculto', !iniciada);
  document.getElementById('apBtnAjustar').classList.toggle('disabled', iniciada);

  renderizarLinhasPremiacao();
  renderizarResumoPremiacao();
  renderizarHistoricoAjustes();
}

function renderizarLinhasPremiacao() {

  const linhas = document.getElementById('apLinhas');

  if (apRascunho.length === 0) {
    linhas.innerHTML = '<p class="ap-dica">Nenhuma posição premiada. Escolha uma estrutura de premiação ou adicione uma posição.</p>';
    return;
  }

  // Posições já pagas na eliminação ficam travadas. Remover uma posição acima
  // de uma paga também não dá: as de baixo subiriam e o valor pago mudaria.
  const pagas = new Map(premiosLancadosTorneio().map(l => [l.posicao, l]));
  const maiorPaga = Math.max(0, ...pagas.keys());

  linhas.innerHTML = apRascunho.map((p, i) => {
    const paga = pagas.get(i + 1);
    const naoRemove = paga || i + 1 <= maiorPaga;
    return `
    <div class="ap-linha">
      <span class="ap-linha-pos">${i + 1}º</span>
      <input type="number" inputmode="decimal" min="0" step="0.01" aria-label="Valor da ${i + 1}ª posição"
        value="${p.valor == null ? '' : tsCentavos(p.valor) / 100}" placeholder="Restante"
        ${paga ? 'disabled title="Prêmio já pago: valor travado"' : ''}
        oninput="alterarValorPosicaoPremio(${i}, this.value)">
      <button type="button" class="ap-btn-icone${p.textoAtivo ? ' ativo' : ''}" title="Texto antes do valor (ex.: Bilhete)"
        aria-label="Texto da ${i + 1}ª posição" aria-pressed="${p.textoAtivo ? 'true' : 'false'}" ${paga ? 'disabled' : ''}
        onclick="alternarTextoPosicaoPremio(${i})">${AP_ICONE_TEXTO}</button>
      <button type="button" class="ap-btn-icone remover" title="${naoRemove ? 'Não dá para remover: há prêmio pago nesta posição ou abaixo dela' : 'Remover posição'}"
        aria-label="Remover ${i + 1}ª posição" ${naoRemove ? 'disabled' : ''}
        onclick="removerPosicaoPremio(${i})">${AP_ICONE_REMOVER}</button>
      ${p.textoAtivo ? `
        <input type="text" class="ap-texto" maxlength="60" placeholder="Ex: Bilhete" aria-label="Texto da ${i + 1}ª posição"
          value="${escapeHtml(p.texto || '')}" ${paga ? 'disabled' : ''} oninput="alterarTextoPosicaoPremio(${i}, this.value)">
      ` : ''}
      ${paga ? `<span class="ap-linha-pago">Pago a ${escapeHtml(paga.jogador)} na eliminação</span>` : ''}
    </div>
  `;
  }).join('');
}

function renderizarResumoPremiacao() {

  const total = apPremioTotal();
  const soma = tsSomaPremios(apPremiosDoRascunho());
  const restanteCent = tsCentavos(total) - tsCentavos(soma);
  const resumo = document.getElementById('apResumo');
  const passou = restanteCent < 0;

  resumo.classList.toggle('erro', passou);
  resumo.innerHTML = `
    <div><span>Distribuído</span><strong>${formatarMoeda(soma)} de ${formatarMoeda(total)}</strong></div>
    <div><span>${passou ? 'Passou do prêmio total' : 'Não distribuído'}</span><strong>${formatarMoeda(Math.abs(restanteCent) / 100)}</strong></div>
    ${passou ? '<div><span>Diminua as posições ou use Ajustar para aumentar o prêmio total.</span></div>' : ''}
  `;

  const brancos = apRascunho.filter(p => p.valor == null).length;
  document.getElementById('apBtnDistribuir').classList.toggle('oculto', brancos === 0);
  if (brancos > 0 && !passou) {
    resumo.insertAdjacentHTML('beforeend', `<div><span>${brancos === 1 ? 'A posição em branco recebe' : `As ${brancos} posições em branco recebem`} o restante pela estrutura ao salvar.</span></div>`);
  }

  document.getElementById('apBtnSalvar').classList.toggle('disabled', passou || !apEditado);
}

// Valores com as posições em branco preenchidas pelo restante do prêmio
// (pela estrutura), ou null com aviso quando não dá.
async function apCalcularRestante() {
  const r = tsDistribuirRestante(apPremioTotal(), apRascunho.map(p => p.valor), apPercentuaisEstrutura(), torneioAtual?.arredondamento_premiacao);
  if (r.erro) {
    await mostrarAlerta(r.erro);
    return null;
  }
  return r.valores;
}

async function distribuirRestantePremiacao() {
  const valores = await apCalcularRestante();
  if (!valores) return;
  valores.forEach((v, i) => { apRascunho[i].valor = v; });
  apMarcarEditado();
}

function renderizarHistoricoAjustes() {

  const lista = document.getElementById('apListaAjustes');
  const n = ajustesPremiacaoTorneio.length;

  document.getElementById('apHistoricoTitulo').textContent = `Histórico (${n} ${n === 1 ? 'ajuste' : 'ajustes'})`;

  // Ajustes feitos antes do histórico existir (sem linha na tabela).
  const somaHistoricoCent = ajustesPremiacaoTorneio.reduce((s, a) => s + tsCentavos(a.valor), 0);
  const anteriorCent = tsCentavos(torneioAtual.ajuste_premiacao) - somaHistoricoCent;

  const linhas = ajustesPremiacaoTorneio.map(a => {
    const proxima = a.valor_proxima != null;
    const valor = proxima ? -Number(a.valor_proxima) : Number(a.valor);
    return `
      <div class="cg-fin-lanc">
        <span class="cg-badge ${valor > 0 ? 'adicao' : 'subtracao'}">${valor > 0 ? 'Adição' : 'Subtração'}</span>
        <div class="cg-fin-lanc-info">
          <span>${formatarDataHora(a.criado_em)}</span>
          ${proxima ? `<span>Para o ${Number(a.proxima_posicao)}º lugar (prêmio total não muda)</span>` : ''}
          ${a.observacao ? `<span class="cg-obs">${escapeHtml(a.observacao)}</span>` : ''}
        </div>
        <strong>${valor > 0 ? '+' : '−'} ${formatarMoeda(Math.abs(valor))}</strong>
        <button type="button" class="cg-fin-desfazer" title="Desfazer" aria-label="Desfazer ajuste" onclick="desfazerAjustePremiacao(${Number(a.id)})">${AP_ICONE_LIXEIRA}</button>
      </div>
    `;
  });

  if (anteriorCent !== 0) {
    linhas.push(`
      <div class="cg-fin-lanc">
        <span class="cg-badge anterior">Anterior</span>
        <div class="cg-fin-lanc-info"><span>Ajuste feito antes do histórico</span></div>
        <strong>${anteriorCent > 0 ? '+' : '−'} ${formatarMoeda(Math.abs(anteriorCent) / 100)}</strong>
      </div>
    `);
  }

  lista.innerHTML = linhas.length === 0
    ? '<p class="cg-dica">Nenhum ajuste registrado.</p>'
    : linhas.join('');
}

// ---------- edição da premiação por posição ----------

function apMarcarEditado() {
  apEditado = true;
  renderizarAjustarPremiacao();
}

function alterarValorPosicaoPremio(i, valor) {
  if (!apRascunho[i]) return;
  apRascunho[i].valor = String(valor).trim() === '' ? null : Math.max(tsCentavos(String(valor).replace(',', '.')) / 100, 0);
  apEditado = true;
  // Só o resumo: redesenhar as linhas tiraria o foco do campo.
  const modo = document.getElementById('apModo');
  modo.className = 'cg-badge compra';
  modo.textContent = 'Não salvo';
  renderizarResumoPremiacao();
}

function alterarTextoPosicaoPremio(i, texto) {
  if (!apRascunho[i]) return;
  apRascunho[i].texto = texto;
  apEditado = true;
  const modo = document.getElementById('apModo');
  modo.className = 'cg-badge compra';
  modo.textContent = 'Não salvo';
  renderizarResumoPremiacao();
}

function alternarTextoPosicaoPremio(i) {
  if (!apRascunho[i]) return;
  apRascunho[i].textoAtivo = !apRascunho[i].textoAtivo;
  apMarcarEditado();
  if (apRascunho[i].textoAtivo) {
    document.querySelectorAll('#apLinhas .ap-linha')[i]?.querySelector('.ap-texto')?.focus();
  }
}

function adicionarPosicaoPremio() {
  apRascunho.push({ valor: null, texto: '', textoAtivo: false });
  apMarcarEditado();
  const campos = document.querySelectorAll('#apLinhas .ap-linha input[type="number"]');
  campos[campos.length - 1]?.focus();
}

function removerPosicaoPremio(i) {
  apRascunho.splice(i, 1);
  apMarcarEditado();
}

function apManualParaSalvar(premios) {
  return premios.map(p => ({
    valor: Math.max(tsCentavos(p.valor), 0) / 100,
    texto: String(p.texto || '').trim() || null
  }));
}

// Grava a premiação por posição (null = volta para a estrutura). esperada:
// a premiação de quando a tela leu (o banco recusa se mudou). Devolve true se gravou.
async function apGravarPremiacao(lista, esperada, mensagemErro, btn) {

  if (apGravando) return false;

  apGravando = true;
  if (btn) travarBotao(btn, true);

  let error = null;

  try {
    ({ error } = await client.rpc('salvar_premiacao_manual', {
      p_torneio_id: torneioAtual.id,
      p_premiacao: lista,
      p_esperada: esperada
    }));

    // Banco sem o sql/028: grava direto (sem conferir no banco).
    if (funcaoAusente(error)) {
      ({ error } = await client.from('torneios').update({ premiacao_manual: lista }).eq('id', torneioAtual.id));
    }
  } catch (erro) {
    error = erro;
  } finally {
    apGravando = false;
    if (btn) travarBotao(btn, false);
  }

  if (!error) return true;

  console.error(error);
  await mostrarAlerta(apMensagemErro(error, mensagemErro));

  // Mudou em outro aparelho ou encerraram: mostra o que está no banco.
  if (/^(PREMIACAO_MUDOU|TORNEIO_ENCERRADO)/.test(String(error.message || ''))) {
    apEditado = false;
    await carregarDados();
  }

  return false;
}

async function salvarPremiacaoManual() {

  if (!adminLiberado || !torneioAtual || torneioAtual.status === 'encerrado' || apGravando) return;

  // Posições em branco recebem o restante do prêmio pela estrutura.
  const brancos = apRascunho.map((p, i) => (p.valor == null ? i : -1)).filter(i => i >= 0);
  const premios = apPremiosDoRascunho();

  if (brancos.length > 0) {
    const valores = await apCalcularRestante();
    if (!valores) return;
    premios.forEach((p, i) => { p.valor = valores[i]; });
  }

  if (tsCentavos(tsSomaPremios(premios)) > tsCentavos(apPremioTotal())) {
    await mostrarAlerta('A soma das posições passa do prêmio total. Diminua os valores ou use Ajustar para aumentar o prêmio.');
    return;
  }

  const gravou = await apGravarPremiacao(
    premios.length ? apManualParaSalvar(premios) : null,
    apManualBase,
    'Erro ao salvar a premiação. Tente de novo.',
    document.getElementById('apBtnSalvar')
  );

  if (!gravou) return;

  apEditado = false;
  await carregarDados();

  if (brancos.length > 0) {
    const calculados = brancos.map(i => `${i + 1}º ${formatarMoeda(premios[i].valor)}`).join(' · ');
    await mostrarAlerta(`Premiação salva. Calculado com o restante do prêmio: ${calculados}`);
  }
}

async function restaurarPremiacaoAutomatica() {

  if (!adminLiberado || !torneioAtual || torneioAtual.status === 'encerrado' || apGravando) return;

  if (!await mostrarConfirm('Voltar a premiação para a estrutura? Os valores e textos digitados por posição serão descartados.')) return;

  const gravou = await apGravarPremiacao(
    null,
    torneioAtual.premiacao_manual ?? null,
    'Erro ao voltar para a estrutura. Tente de novo.',
    document.getElementById('apBtnRestaurar')
  );

  if (!gravou) return;

  apEditado = false;
  await carregarDados();
}

// ---------- Ajustar (adicionar / subtrair do prêmio total) ----------

async function abrirModalAjusteValorPremio() {

  if (!adminLiberado || !torneioAtual || torneioAtual.status === 'encerrado') return;

  if (premiacaoIniciada()) {
    await mostrarAlerta(MENSAGENS_ERRO_BANCO.PREMIO_TOTAL_FIXO);
    return;
  }

  document.getElementById('apAjusteValor').value = '';
  document.getElementById('apAjusteObs').value = '';
  document.getElementById('apProximaPosicao').checked = false;

  apChaveAjuste = gerarChaveOperacao();
  travarBotao(document.getElementById('apBtnConfirmarAjuste'), false);

  selecionarTipoAjustePremio(1);

  document.getElementById('modalAjusteValorPremio').classList.add('aberto');
  document.getElementById('apAjusteValor').focus();
}

function fecharModalAjusteValorPremio() {
  if (apGravando) return; // espera a resposta do banco
  document.getElementById('modalAjusteValorPremio').classList.remove('aberto');
}

function selecionarTipoAjustePremio(sinal) {

  apTipoAjuste = sinal;
  const adicionar = sinal > 0;

  const btnAdd = document.getElementById('apTipoAdicionar');
  const btnSub = document.getElementById('apTipoSubtrair');
  btnAdd.classList.toggle('ativo', adicionar);
  btnSub.classList.toggle('ativo', !adicionar);
  btnAdd.setAttribute('aria-pressed', adicionar ? 'true' : 'false');
  btnSub.setAttribute('aria-pressed', adicionar ? 'false' : 'true');

  const proxima = adicionar ? apPremiosSalvos().length + 1 : apPercentuaisEstrutura().length + 1;
  document.getElementById('apProximaPosicaoTexto').textContent =
    `Premiar a próxima posição (${proxima}º) com este valor`;

  const btn = document.getElementById('apBtnConfirmarAjuste');
  btn.className = adicionar ? 'btn-green' : 'btn-red';
  btn.textContent = adicionar ? 'Adicionar ao prêmio' : 'Subtrair do prêmio';

  atualizarPreviaAjustePremio();
}

function apPercentuaisEstrutura() {
  const estrutura = estruturasPremiacao.find(e => e.id === torneioAtual?.premiacao_estrutura_id);
  return Array.isArray(estrutura?.percentuais) ? estrutura.percentuais : [];
}

function apSubtrairProximaMarcado() {
  return apTipoAjuste < 0 && document.getElementById('apProximaPosicao').checked;
}

function apValorDigitado() {
  return tsCentavos(String(document.getElementById('apAjusteValor').value).replace(',', '.')) / 100;
}

// Subtrair + próxima posição: o prêmio total não muda; o valor sai da
// estrutura e vira o prêmio da posição seguinte (mesma conta do banco).
function apCalcularSubtrairProxima() {
  const ativa = apSubtracaoProximaAtiva();
  if (ativa) {
    return { erro: `Já existe uma subtração de ${formatarMoeda(Number(ativa.valor_proxima))} para o ${Number(ativa.proxima_posicao)}º lugar. Para mudar o valor, desfaça a anterior no Histórico.` };
  }
  return tsPremiosSubtrairProxima(apPremioTotal(), apValorDigitado(), apPercentuaisEstrutura(), torneioAtual?.arredondamento_premiacao);
}

// Refazer a subtração para a mesma posição só trocaria a anterior
// (a conta parte sempre da estrutura) e duplicaria o histórico.
function apSubtracaoProximaAtiva() {
  const posicao = apPercentuaisEstrutura().length + 1;
  return ajustesPremiacaoTorneio.find(a => a.valor_proxima != null && Number(a.proxima_posicao) === posicao);
}

function atualizarPreviaAjustePremio() {

  const previa = document.getElementById('apAjustePrevia');
  const subtrairProxima = apSubtrairProximaMarcado();

  document.getElementById('apAjusteDica').textContent = apTipoAjuste > 0
    ? 'O valor soma no prêmio total do torneio.'
    : subtrairProxima
      ? 'O prêmio total não muda: o valor sai da estrutura (as posições são recalculadas sobre o restante) e vai para a próxima posição.'
      : 'O valor sai do prêmio total do torneio.';

  if (!subtrairProxima) {
    previa.classList.add('oculto');
    previa.innerHTML = '';
    return;
  }

  const r = apCalcularSubtrairProxima();
  previa.classList.remove('oculto');
  previa.classList.toggle('erro', !!r.erro);

  if (r.erro) {
    previa.innerHTML = `<div><span>${escapeHtml(r.erro)}</span></div>`;
    return;
  }

  previa.innerHTML = r.valores
    .map((v, i) => `<div><span>${i + 1}º</span><strong>${formatarMoeda(v)}</strong></div>`)
    .join('');
}

// Grava um ajuste pelo banco. chamada: () => Promise<{ error }>.
async function apGravarAjuste(chamada, mensagemErro) {

  const btn = document.getElementById('apBtnConfirmarAjuste');

  apGravando = true;
  travarBotao(btn, true);

  let error = null;

  try {
    ({ error } = await chamada());
  } catch (erro) {
    error = erro;
  } finally {
    apGravando = false;
    travarBotao(btn, false);
  }

  if (error) {
    // A chave continua a mesma: tocar de novo não soma duas vezes.
    console.error(error);
    await mostrarAlerta(apMensagemErro(error, mensagemErro));
    return false;
  }

  apChaveAjuste = null;
  fecharModalAjusteValorPremio();
  await carregarDados();
  return true;
}

async function confirmarAjusteValorPremio() {

  if (!adminLiberado || !torneioAtual || torneioAtual.status === 'encerrado' || apGravando) return;

  const valor = apValorDigitado();
  const observacao = document.getElementById('apAjusteObs').value.trim();
  const proximaPosicao = apTipoAjuste > 0 && document.getElementById('apProximaPosicao').checked;

  if (!(valor > 0) || valor > 1000000) {
    await mostrarAlerta('Informe um valor válido (até R$ 1.000.000,00).');
    document.getElementById('apAjusteValor').focus();
    return;
  }

  if (!observacao) {
    await mostrarAlerta('A observação é obrigatória.');
    document.getElementById('apAjusteObs').focus();
    return;
  }

  if (apSubtrairProximaMarcado()) return confirmarSubtrairProximaPosicao();

  const total = apPremioTotal();
  const delta = apTipoAjuste * valor;
  const novoTotalCent = tsCentavos(total) + tsCentavos(delta);

  if (novoTotalCent < 0) {
    await mostrarAlerta(`Não dá para subtrair mais que o prêmio total (${formatarMoeda(total)}).`);
    return;
  }

  if (apTipoAjuste < 0 && tsTemPremiacaoManual(torneioAtual)) {
    const somaManual = tsSomaPremios(apPremiosSalvos());
    if (tsCentavos(somaManual) > novoTotalCent) {
      await mostrarAlerta(`A premiação por posição soma ${formatarMoeda(somaManual)} e o prêmio ficaria em ${formatarMoeda(novoTotalCent / 100)}. Diminua os valores das posições antes de subtrair.`);
      return;
    }
  }

  // A próxima posição parte da premiação salva (o banco monta a lista).
  if (proximaPosicao && apEditado) {
    await mostrarAlerta('Salve (ou descarte, fechando e abrindo de novo) as alterações da premiação por posição antes de premiar a próxima posição.');
    return;
  }

  const chave = apChaveAjuste || (apChaveAjuste = gerarChaveOperacao());

  const gravou = await apGravarAjuste(async () => {
    const r = await client.rpc('ajustar_premio_torneio', {
      p_torneio_id: torneioAtual.id,
      p_valor: delta,
      p_observacao: observacao,
      p_proxima_posicao: proximaPosicao,
      p_chave: chave
    });
    return funcaoAusente(r.error) ? ajustarPremioSemFuncao(delta, observacao, proximaPosicao) : r;
  }, 'Erro ao ajustar o prêmio. Tente de novo.');

  if (gravou && proximaPosicao) apEditado = false;
}

// Banco sem o sql/028: função antiga (sql/011), sem chave de operação.
async function ajustarPremioSemFuncao(delta, observacao, proximaPosicao) {

  const novaManual = proximaPosicao
    ? apManualParaSalvar([...apPremiosSalvos(), { valor: delta, texto: '' }])
    : null;

  const r = await client.rpc('registrar_ajuste_premiacao', {
    p_torneio_id: String(torneioAtual.id),
    p_valor: delta,
    p_observacao: observacao,
    p_alterar_manual: proximaPosicao,
    p_premiacao_manual: novaManual
  });

  return funcaoAusente(r.error) ? { error: AP_ERRO_SEM_FUNCAO } : r;
}

// O prêmio total fica igual: só a premiação por posição muda (vira manual).
async function confirmarSubtrairProximaPosicao() {

  const r = apCalcularSubtrairProxima();

  if (r.erro) {
    await mostrarAlerta(r.erro);
    return;
  }

  if (tsTemPremiacaoManual(torneioAtual)
      && !await mostrarConfirm('A premiação por posição digitada à mão será trocada pela estrutura recalculada com a nova posição. Continuar?')) {
    return;
  }

  const observacao = document.getElementById('apAjusteObs').value.trim();
  const valor = r.valores[r.valores.length - 1];
  const chave = apChaveAjuste || (apChaveAjuste = gerarChaveOperacao());

  const gravou = await apGravarAjuste(async () => {
    const res = await client.rpc('subtrair_premio_proxima_posicao', {
      p_torneio_id: torneioAtual.id,
      p_valor: valor,
      p_observacao: observacao,
      p_chave: chave
    });

    if (!funcaoAusente(res.error)) return res;

    // Banco sem o sql/028: função antiga (sql/021).
    const antiga = await client.rpc('registrar_subtracao_proxima_posicao', {
      p_torneio_id: String(torneioAtual.id),
      p_valor: valor,
      p_observacao: observacao,
      p_premiacao_manual: r.valores.map(v => ({ valor: v, texto: null }))
    });
    return funcaoAusente(antiga.error) ? { error: AP_ERRO_SEM_FUNCAO } : antiga;
  }, 'Erro ao premiar a próxima posição. Tente de novo.');

  if (gravou) apEditado = false;
}

async function desfazerAjustePremiacao(id) {

  if (!adminLiberado || !torneioAtual || torneioAtual.status === 'encerrado' || apGravando) return;

  const ajuste = ajustesPremiacaoTorneio.find(a => Number(a.id) === Number(id));
  if (!ajuste) return;

  let pergunta;

  if (ajuste.valor_proxima != null) {
    pergunta = `Desfazer a subtração de ${formatarMoeda(Number(ajuste.valor_proxima))} para o ${Number(ajuste.proxima_posicao)}º lugar${ajuste.observacao ? ` (${ajuste.observacao})` : ''}? A premiação por posição volta a ser a de antes desse ajuste.`;
  } else {
    const valor = Number(ajuste.valor);
    const novoTotalCent = tsCentavos(apPremioTotal()) - tsCentavos(valor);

    if (novoTotalCent < 0) {
      await mostrarAlerta('Desfazer este ajuste deixaria o prêmio total negativo.');
      return;
    }

    // Ajuste que também premiou a próxima posição: a premiação volta junto.
    const voltaPremiacao = ajuste.premiacao_nova != null;

    if (!voltaPremiacao && tsTemPremiacaoManual(torneioAtual) && tsCentavos(tsSomaPremios(apPremiosSalvos())) > novoTotalCent) {
      await mostrarAlerta(`Sem este ajuste o prêmio ficaria em ${formatarMoeda(novoTotalCent / 100)}, menos que a soma das posições. Diminua ou remova posições antes de desfazer.`);
      return;
    }

    const descricao = `${valor > 0 ? 'adição' : 'subtração'} de ${formatarMoeda(Math.abs(valor))}${ajuste.observacao ? ` (${ajuste.observacao})` : ''}`;
    pergunta = `Desfazer a ${descricao}? O prêmio total volta para ${formatarMoeda(novoTotalCent / 100)}.${voltaPremiacao ? ' A premiação por posição volta a ser a de antes desse ajuste.' : ''}`;
  }

  if (!await mostrarConfirm(pergunta)) return;

  apGravando = true;
  let error = null;

  try {
    ({ error } = await client.rpc('desfazer_ajuste_premiacao', { p_ajuste_id: Number(id) }));
  } catch (erro) {
    error = erro;
  } finally {
    apGravando = false;
  }

  if (error) {
    console.error(error);
    await mostrarAlerta(apMensagemErro(error, 'Erro ao desfazer o ajuste. Tente de novo.'));
  }

  apEditado = false;
  await carregarDados();
}

// ---------- prêmios do encerramento ----------

// O que a confirmação do Encerrar mostra e o que o banco confere (sql/028):
// {
//   lista: [{ posicao, jogador_id (null = sem jogador), valor_cent, texto }],
//          só as posições com prêmio (valor ou texto), na ordem;
//   linhas: texto dos premiados; semJogador: posições premiadas sem jogador;
//   totalCent, pagoCent, semJogadorCent, naoDistribuidoCent;
//   semPremiacao: há prêmio e nenhuma posição premiada;
//   pagamentosAntigos: linhas de movimentacoes (banco sem o sql/028);
//   erro
// }
function montarEncerramento() {

  const premios = premiosTorneioAtual();
  const totalCent = tsPremioTotalCent(movimentacoesTorneio, torneioAtual);
  const somaCent = premios.reduce((s, p) => s + tsCentavos(p.valor), 0);

  if (somaCent > totalCent) {
    return { erro: `A premiação por posição soma ${formatarMoeda(somaCent / 100)}, mais que o prêmio total (${formatarMoeda(totalCent / 100)}). Corrija em Ajustar Prêmio antes de encerrar.` };
  }

  const lista = [];
  const linhas = [];
  const linhasJaPagas = [];
  const semJogador = [];
  const pagamentosAntigos = [];
  const agora = new Date(agoraServidorMs()).toISOString();
  // Já pagos na eliminação (sql/031): entram na lista, mas não são lançados de novo.
  const lancados = new Map(premiosLancadosTorneio().map(l => [l.posicao, l]));
  let pagoCent = 0;
  let jaPagoCent = 0;
  let semJogadorCent = 0;

  for (const p of premios) {

    const valorCent = tsCentavos(p.valor);
    const texto = String(p.texto || '').trim();

    if (valorCent <= 0 && !texto) continue;

    const naPosicao = resultadosTorneio.filter(r => Number(r.posicao) === p.posicao);

    if (naPosicao.length > 1) {
      return { erro: `Há mais de um jogador na ${p.posicao}ª posição (${naPosicao.map(r => r.jogador).join(', ')}). Corrija em Classificação antes de encerrar.` };
    }

    const resultado = naPosicao[0] || null;
    const premioTexto = tsTextoPremio(p, formatarMoeda);

    lista.push({ posicao: p.posicao, jogador_id: resultado ? Number(resultado.jogador_id) : null, valor_cent: valorCent, texto });

    if (!resultado) {
      semJogador.push(`${p.posicao}º (${premioTexto})`);
      semJogadorCent += valorCent;
      continue;
    }

    pagoCent += valorCent;

    const jaPago = lancados.get(p.posicao);

    if (valorCent > 0 && jaPago && String(jaPago.jogador_id) === String(resultado.jogador_id)) {
      jaPagoCent += valorCent;
      linhasJaPagas.push(`${p.posicao}º ${resultado.jogador}: ${premioTexto}`);
      continue;
    }

    linhas.push(`${p.posicao}º ${resultado.jogador}: ${premioTexto}${valorCent > 0 ? '' : ' (sem valor em dinheiro)'}`);

    if (valorCent > 0) {
      pagamentosAntigos.push({
        jogador: resultado.jogador,
        jogador_id: Number(resultado.jogador_id),
        tipo: 'Saída',
        valor: valorCent / 100,
        modalidade: 'Torneio',
        tipo_registro: 'Prêmio',
        torneio_id: torneioAtual.id,
        pago: false,
        data: agora,
        observacao: `Prêmio ${p.posicao}º lugar - ${torneioAtual.nome}${texto ? ` (${texto})` : ''}`
      });
    }
  }

  return {
    lista,
    linhas,
    linhasJaPagas,
    semJogador,
    totalCent,
    pagoCent,
    jaPagoCent,
    semJogadorCent,
    naoDistribuidoCent: totalCent - pagoCent,
    semPremiacao: totalCent > 0 && lista.length === 0,
    pagamentosAntigos
  };
}
