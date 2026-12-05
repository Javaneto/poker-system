/*
 * Diretor: Relatório do torneio (rake acumulado e detalhado), Classificação
 * final (colocações usadas no Ranking) e eliminação pelo nome do jogador.
 *
 * Classificação e eliminação passam por funções do banco (sql/028): ele
 * calcula a posição com o torneio travado, recusa posição repetida e não
 * deixa mudar as colocações que receberam prêmio depois do encerramento.
 * Enquanto o sql/028 não foi rodado, usa o caminho antigo.
 *
 * Usa globais do diretor.html: client, torneioAtual, movimentacoesTorneio,
 * resultadosTorneio, NOMES_BUYIN, adminLiberado, carregarDados, atualizarTela,
 * mensagemErroGravar, escapeHtml, mostrarAlerta, mostrarConfirm.
 */

// fecharAoTocarFora: false para modais com edição (não perde o que foi digitado).
function criarModalExtras(id, conteudoHtml, larguraMax = 820, { fecharAoTocarFora = true } = {}) {

  let el = document.getElementById(id);

  if (el) return el;

  el = document.createElement('div');
  el.id = id;
  el.className = 'modal-overlay';
  el.innerHTML = `<div class="modal-box">${conteudoHtml}</div>`;
  // Largura pelo CSSOM (não por atributo style no HTML, que a política CSP bloqueia)
  el.firstElementChild.style.maxWidth = Number(larguraMax) + 'px';
  if (fecharAoTocarFora) {
    el.addEventListener('click', e => { if (e.target === el) el.classList.remove('aberto'); });
  }

  document.body.appendChild(el);

  return el;
}

// ---------------------------------------------------------------------------
// Rake acumulado e totais (em centavos inteiros)
// ---------------------------------------------------------------------------

function calcularTotaisTorneio(movs) {

  const entradas = movs.filter(m => TS_TIPOS_ENTRADA.includes(m.tipo));

  const totais = {
    arrecadado: 0,
    rake: 0,
    prize: 0,
    bounty: 0,
    naoPago: 0,
    qtdEntradas: 0,
    qtdAddons: 0,
    porTipo: new Map(),
    porJogador: new Map()
  };

  entradas.forEach(m => {

    const valor = paraCentavos(m.valor);
    const rake = paraCentavos(m.valor_rake);
    const prize = paraCentavos(m.valor_prize);
    // Lançamento antigo sem o prêmio separado: não dá para saber o bounty.
    const bounty = m.valor_prize == null ? 0 : Math.max(valor - rake - prize, 0);
    const tipo = m.tipo_registro || m.tipo;

    totais.arrecadado += valor;
    totais.rake += rake;
    totais.prize += prize;
    totais.bounty += bounty;
    if (!m.pago) totais.naoPago += valor;

    if (tipo === 'Add-on' || m.tipo === 'Add-on') totais.qtdAddons += 1;
    else totais.qtdEntradas += 1;

    const t = totais.porTipo.get(tipo) || { qtd: 0, valor: 0, rake: 0, prize: 0, bounty: 0 };
    t.qtd += 1; t.valor += valor; t.rake += rake; t.prize += prize; t.bounty += bounty;
    totais.porTipo.set(tipo, t);

    const j = totais.porJogador.get(m.jogador) || { qtd: 0, valor: 0, rake: 0, naoPago: 0 };
    j.qtd += 1; j.valor += valor; j.rake += rake; if (!m.pago) j.naoPago += valor;
    totais.porJogador.set(m.jogador, j);
  });

  return totais;
}

function moedaCentavos(centavos) {
  return formatarMoeda(deCentavos(centavos));
}

function atualizarRakeAcumulado() {

  const el = document.getElementById('statRakeAcumulado');

  if (!el || !torneioAtual) return;

  el.textContent = moedaCentavos(calcularTotaisTorneio(movimentacoesTorneio).rake);
}

// ---------------------------------------------------------------------------
// Relatório do torneio
// ---------------------------------------------------------------------------

function abrirRelatorioTorneio() {

  if (!torneioAtual) return;

  const modal = criarModalExtras('modalRelatorioTorneio', `
    <div class="topbar" style="margin-bottom:8px;">
      <h2 style="margin:0;" id="relTitulo">Relatório do Torneio</h2>
      <div style="display:flex;gap:8px;">
        <button class="btn-gray" onclick="imprimirRelatorioTorneio()">Imprimir / PDF</button>
      </div>
    </div>
    <div id="relConteudo"></div>
  `);

  renderizarRelatorioTorneio();

  modal.classList.add('aberto');
}

function renderizarRelatorioTorneio() {

  const conteudo = document.getElementById('relConteudo');

  if (!conteudo || !torneioAtual) return;

  const tot = calcularTotaisTorneio(movimentacoesTorneio);
  const ajuste = paraCentavos(torneioAtual.ajuste_premiacao);
  const premioTotal = tsPremioTotalCent(movimentacoesTorneio, torneioAtual);
  const jogadores = tsJogadoresRegistrados(movimentacoesTorneio).length;
  const pctRake = tot.arrecadado > 0 ? (tot.rake / tot.arrecadado * 100) : 0;
  const somaPartes = tot.rake + tot.prize + tot.bounty;

  document.getElementById('relTitulo').textContent = `Relatório — ${torneioAtual.nome}`;

  const linhasTipo = Array.from(tot.porTipo.entries())
    .sort((a, b) => b[1].valor - a[1].valor)
    .map(([tipo, t]) => `
      <tr>
        <td>${escapeHtml(tipo)}</td>
        <td>${t.qtd}</td>
        <td>${moedaCentavos(t.valor)}</td>
        <td>${moedaCentavos(t.rake)}</td>
        <td>${moedaCentavos(t.prize)}</td>
        <td>${t.bounty > 0 ? moedaCentavos(t.bounty) : '-'}</td>
      </tr>
    `).join('');

  const linhasJogador = Array.from(tot.porJogador.entries())
    .sort((a, b) => b[1].valor - a[1].valor || a[0].localeCompare(b[0]))
    .map(([nome, j]) => `
      <tr>
        <td>${escapeHtml(nome)}</td>
        <td>${j.qtd}</td>
        <td>${moedaCentavos(j.valor)}</td>
        <td>${moedaCentavos(j.rake)}</td>
        <td class="${j.naoPago > 0 ? 'negativo' : ''}">${j.naoPago > 0 ? moedaCentavos(j.naoPago) : 'Pago'}</td>
      </tr>
    `).join('');

  conteudo.innerHTML = `
    <p class="ch-dica" style="margin-bottom:12px;">
      ${escapeHtml(torneioAtual.status === 'encerrado' ? 'Torneio encerrado' : 'Torneio em andamento')}
      · gerado em ${formatarDataHora(new Date())}
    </p>

    <div class="rel-kpis">
      <div class="rel-kpi"><span>Arrecadado</span><strong>${moedaCentavos(tot.arrecadado)}</strong></div>
      <div class="rel-kpi rel-kpi-destaque"><span>Rake acumulado</span><strong>${moedaCentavos(tot.rake)}</strong><em>${pctRake.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}% do arrecadado</em></div>
      <div class="rel-kpi"><span>Prêmio total</span><strong>${moedaCentavos(premioTotal)}</strong>${ajuste ? `<em>inclui ajuste de ${moedaCentavos(ajuste)}</em>` : ''}</div>
      <div class="rel-kpi"><span>Bounty arrecadado</span><strong>${moedaCentavos(tot.bounty)}</strong><em>acerto manual do clube</em></div>
      <div class="rel-kpi"><span>Jogadores</span><strong>${jogadores}</strong></div>
      <div class="rel-kpi"><span>Entradas / Add-ons</span><strong>${tot.qtdEntradas} / ${tot.qtdAddons}</strong></div>
      <div class="rel-kpi"><span>Não pago (em aberto)</span><strong class="${tot.naoPago > 0 ? 'negativo' : ''}">${moedaCentavos(tot.naoPago)}</strong></div>
      <div class="rel-kpi"><span>Conferência</span><strong style="font-size:13px;">${moedaCentavos(tot.rake)} + ${moedaCentavos(tot.prize)} + ${moedaCentavos(tot.bounty)} = ${moedaCentavos(somaPartes)}</strong><em>${somaPartes === tot.arrecadado ? 'bate com o arrecadado ✓' : 'diferente do arrecadado'}</em></div>
    </div>

    <h3>Por tipo de entrada</h3>
    <div class="tabela-rolavel">
      <table>
        <thead><tr><th>Tipo</th><th>Qtd</th><th>Valor</th><th>Rake</th><th>Prêmio</th><th>Bounty</th></tr></thead>
        <tbody>${linhasTipo || '<tr><td colspan="6" style="color:var(--apagado);">Nenhuma entrada.</td></tr>'}</tbody>
        ${linhasTipo ? `<tfoot><tr><th>Total</th><th>${tot.qtdEntradas + tot.qtdAddons}</th><th>${moedaCentavos(tot.arrecadado)}</th><th>${moedaCentavos(tot.rake)}</th><th>${moedaCentavos(tot.prize)}</th><th>${moedaCentavos(tot.bounty)}</th></tr></tfoot>` : ''}
      </table>
    </div>

    <h3 style="margin-top:18px;">Por jogador</h3>
    <div class="tabela-rolavel">
      <table>
        <thead><tr><th>Jogador</th><th>Entradas</th><th>Total</th><th>Rake gerado</th><th>Situação</th></tr></thead>
        <tbody>${linhasJogador || '<tr><td colspan="5" style="color:var(--apagado);">Nenhum jogador.</td></tr>'}</tbody>
      </table>
    </div>
  `;
}

function imprimirRelatorioTorneio() {

  const conteudo = document.getElementById('relConteudo');
  const titulo = document.getElementById('relTitulo').textContent;
  const janela = window.open('', '_blank');

  if (!janela) {
    mostrarAlerta('O navegador bloqueou a janela de impressão. Permita pop-ups para este site.');
    return;
  }

  const estilos = new URL('styles.css', location.href).href;

  janela.document.write(`
    <!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8">
    <title>${escapeHtml(titulo)}</title>
    <link rel="stylesheet" href="${escapeHtml(estilos)}">
    <style>
      body { background: white; padding: 16px; }
      .rel-kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-bottom: 14px; }
      .rel-kpi { border: 1px solid #ddd; border-radius: 8px; padding: 8px; }
      .rel-kpi span { display: block; font-size: 11px; color: #666; text-transform: uppercase; }
      .rel-kpi em { display: block; font-size: 11px; color: #666; }
      table { display: table !important; }
      th, td { padding: 6px; font-size: 12px; white-space: normal !important; }
    </style></head>
    <body><h1>${escapeHtml(titulo)}</h1>${conteudo.innerHTML}</body></html>
  `);

  janela.document.close();
  janela.onload = () => { janela.focus(); janela.print(); };
}

// ---------------------------------------------------------------------------
// Celular: mini relógio fixo no topo quando o relógio sai da tela
// ---------------------------------------------------------------------------

(function iniciarMiniRelogio() {

  function montar() {

    const card = document.getElementById('cardRelogio');
    const contador = document.getElementById('relogioContador');

    if (!card || !contador || !('IntersectionObserver' in window)) return;

    const barra = document.createElement('div');
    barra.id = 'miniRelogio';
    barra.className = 'mini-relogio';
    barra.innerHTML = '<span class="mini-nivel"></span><strong class="mini-tempo"></strong><span class="mini-blinds"></span>';
    barra.onclick = () => card.scrollIntoView({ behavior: 'smooth', block: 'start' });
    document.body.appendChild(barra);

    let fora = false;

    new IntersectionObserver(entradas => {
      fora = !entradas[0].isIntersecting;
      atualizar();
    }, { threshold: 0 }).observe(card);

    function atualizar() {

      const temRelogio = !document.getElementById('relogioTorneio')?.classList.contains('oculto');
      const celular = window.matchMedia('(max-width: 768px)').matches;

      barra.classList.toggle('visivel', fora && temRelogio && celular);

      if (!barra.classList.contains('visivel')) return;

      barra.querySelector('.mini-nivel').textContent = 'Nível ' + (document.getElementById('relogioNivelNumero')?.textContent || '-');
      barra.querySelector('.mini-tempo').textContent = contador.textContent.trim();
      barra.querySelector('.mini-blinds').textContent = document.getElementById('relogioBlindsAtual')?.textContent.trim() || '';
      barra.classList.toggle('intervalo', contador.classList.contains('relogio-contador-intervalo'));
    }

    // O contador muda a cada segundo; com a aba escondida não há o que mostrar.
    setInterval(() => { if (!document.hidden) atualizar(); }, 1000);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', montar);
  else montar();
})();

// ---------------------------------------------------------------------------
// Colocações travadas e jogadores do torneio
// ---------------------------------------------------------------------------

// Códigos dos jogadores cuja colocação recebeu prêmio no torneio encerrado:
// não muda mais (sql/028). Torneio encerrado antes do 028: quem recebeu
// lançamento de Prêmio.
function jogadoresComColocacaoTravada() {

  const travados = new Set();

  if (!torneioAtual || torneioAtual.status !== 'encerrado') return travados;

  if (Array.isArray(torneioAtual.premios_pagos)) {
    torneioAtual.premios_pagos.forEach(p => { if (p?.jogador_id != null) travados.add(String(p.jogador_id)); });
  } else {
    movimentacoesTorneio.filter(m => m.tipo_registro === 'Prêmio').forEach(m => travados.add(String(m.jogador_id)));
  }

  return travados;
}

// Inscritos (buy-in): nome → código.
function inscritosDoTorneio() {
  const mapa = new Map();
  movimentacoesTorneio
    .filter(m => NOMES_BUYIN.includes(m.tipo_registro))
    .forEach(m => { if (!mapa.has(m.jogador)) mapa.set(m.jogador, m.jogador_id); });
  return mapa;
}

// ---------------------------------------------------------------------------
// Classificação final (para o Ranking)
// ---------------------------------------------------------------------------

// [{ jogador, jogador_id, posicao (texto do campo), eliminado_por (nome), travada }]
let classificacaoTorneioAtual = [];
// Colocações lidas ao abrir: o banco recusa salvar se outro aparelho mudou.
let classificacaoEsperada = [];
let rankingsClassificacao = [];
let rankingsClassificacaoComErro = false;
let salvandoClassificacao = false;

function formatarPontosClassif(valor) {
  return Number(valor || 0).toLocaleString('pt-BR', { maximumFractionDigits: 0 });
}

function posicaoDigitada(valor) {
  const texto = String(valor ?? '').trim().replace(',', '.');
  return texto === '' ? null : Number(texto);
}

// Texto do total de pontos do torneio num ranking (colocações + ajuste).
// O número de jogadores é o de inscritos (ou o de classificados, se maior).
function textoTotalRankingClassif(item) {
  const classificados = classificacaoTorneioAtual.filter(c => posicaoDigitada(c.posicao)).length;
  if (!classificados) return 'Informe as colocações para ver os pontos';
  const qtd = Math.max(inscritosDoTorneio().size, classificados);
  const calc = calcularPontosTorneio(item.ranking, qtd, item.ajuste);
  const campeao = (calc.porPosicao[0] || 0) + calc.participacao;
  return `${qtd} jogadores · <b>${formatarPontosClassif(calc.total)} pts</b> no total · campeão ${formatarPontosClassif(campeao)} pts`;
}

// Pontos do torneio em cada ranking: vincular e ajustar sem ir em Rankings.
function renderizarPontosClassificacao() {

  const el = document.getElementById('classifPontos');

  if (!el) return;

  if (rankingsClassificacaoComErro) {
    el.innerHTML = '<p class="ch-vazio negativo">Não deu para carregar os rankings agora: ao salvar, os vínculos com o ranking não mudam.</p>';
    return;
  }

  el.innerHTML = rankingsClassificacao.length === 0 ? '' : `
    <h3>Pontos no Ranking</h3>
    ${rankingsClassificacao.map((item, i) => `
      <div class="classif-ranking">
        <label class="classif-ranking-info">
          <input type="checkbox" ${item.conta ? 'checked' : ''} onchange="rankingsClassificacao[${i}].conta = this.checked">
          <span>
            <strong>${escapeHtml(item.ranking.nome)}</strong>
            <span class="classif-ranking-total" data-i="${i}">${textoTotalRankingClassif(item)}</span>
          </span>
        </label>
        <input type="number" step="1" class="classif-ajuste" value="${Number(item.ajuste) || ''}" placeholder="Ajuste ±"
          title="Pontos a mais ou a menos no total deste torneio"
          oninput="rankingsClassificacao[${i}].ajuste = Number(this.value) || 0; atualizarTotaisRankingClassif()">
      </div>
    `).join('')}
  `;
}

// Atualiza só os textos dos totais (sem redesenhar, para não perder o foco do campo).
function atualizarTotaisRankingClassif() {
  rankingsClassificacao.forEach((item, i) => {
    const alvo = document.querySelector(`#classifPontos .classif-ranking-total[data-i="${i}"]`);
    if (alvo) alvo.innerHTML = textoTotalRankingClassif(item);
  });
}

async function abrirClassificacaoTorneio() {

  if (!torneioAtual) return;

  const modal = criarModalExtras('modalClassificacaoTorneio', `
    <h2 style="margin-bottom:4px;">Classificação final</h2>
    <p class="ch-dica" style="margin-bottom:12px;">
      Informe a colocação de cada jogador (1 = campeão). É usada para calcular os pontos do Ranking.
      Deixe em branco quem não deve contar. O preenchimento automático usa as piores posições livres,
      na ordem da lista, e nunca preenche o 1º lugar.
    </p>
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
      <button class="btn-gray" onclick="numerarClassificacaoPelaOrdem()">Preenchimento Automático</button>
      <button class="btn-gray" onclick="limparClassificacao()">Limpar</button>
    </div>
    <div id="classifLista" style="max-height:45vh;overflow-y:auto;"></div>
    <div id="classifPontos" class="classif-pontos"></div>
    <div class="modal-acoes" style="margin-top:14px;">
      <button class="btn-gray" data-fechar-modal onclick="document.getElementById('modalClassificacaoTorneio').classList.remove('aberto')">Cancelar</button>
      <button class="btn-green" id="btnSalvarClassificacao" onclick="salvarClassificacaoTorneio()">Salvar classificação</button>
    </div>
  `, 560, { fecharAoTocarFora: false });

  const lista = document.getElementById('classifLista');

  classificacaoTorneioAtual = [];
  lista.innerHTML = '<p class="ch-vazio">Carregando...</p>';
  document.getElementById('classifPontos').innerHTML = '';
  travarBotao(document.getElementById('btnSalvarClassificacao'), true);
  modal.classList.add('aberto');

  const torneioId = torneioAtual.id;

  const [{ data, error }, rk, vc] = await Promise.all([
    client.from('torneio_resultados').select('*').eq('torneio_id', torneioId),
    client.from('rankings').select('*').order('id'),
    client.from('ranking_torneios').select('*').eq('torneio_id', torneioId)
  ]);

  if (error) {
    console.error(error);
    lista.innerHTML = '<p class="ch-vazio negativo">Não deu para carregar a classificação. Feche e abra de novo.</p>';
    return;
  }

  // Rankings ativos e os que já contam este torneio: dá para vincular e
  // ajustar os pontos do torneio aqui mesmo, sem ir em Rankings.
  rankingsClassificacaoComErro = !!(rk.error || vc.error);
  const vinculosDoTorneio = new Map((vc.data || []).map(v => [v.ranking_id, v]));

  rankingsClassificacao = rankingsClassificacaoComErro ? [] : (rk.data || [])
    .filter(r => r.ativo || vinculosDoTorneio.has(r.id))
    .map(r => ({
      ranking: r,
      conta: vinculosDoTorneio.has(r.id),
      ajuste: Number(vinculosDoTorneio.get(r.id)?.ajuste_pontos) || 0
    }));

  const salvos = data || [];
  const porNome = new Map(salvos.map(r => [r.jogador, r]));
  const travados = jogadoresComColocacaoTravada();
  const inscritos = inscritosDoTorneio();
  // Torneio aberto: colocação com prêmio já pago (sql/031) também fica travada.
  const pagos = new Map(premiosLancadosTorneio().map(l => [String(l.jogador_id), l.posicao]));

  classificacaoEsperada = salvos.map(r => ({ jogador_id: Number(r.jogador_id), posicao: Number(r.posicao) }));

  // Inscritos e quem já tem resultado salvo (mesmo sem inscrição).
  const nomes = new Map(inscritos);
  salvos.forEach(r => { if (!nomes.has(r.jogador)) nomes.set(r.jogador, r.jogador_id); });

  classificacaoTorneioAtual = Array.from(nomes.entries())
    .map(([nome, jogadorId]) => {
      const salvo = porNome.get(nome);
      const pago = !!salvo && pagos.get(String(salvo.jogador_id)) === Number(salvo.posicao);
      return {
        jogador: nome,
        jogador_id: Number(salvo?.jogador_id ?? jogadorId),
        posicao: salvo?.posicao ? String(salvo.posicao) : '',
        eliminado_por: salvo?.eliminado_por || '',
        travada: (!!salvo && travados.has(String(salvo.jogador_id))) || pago,
        pago
      };
    })
    .sort((a, b) => (Number(a.posicao) || 999999) - (Number(b.posicao) || 999999) || a.jogador.localeCompare(b.jogador));

  travarBotao(document.getElementById('btnSalvarClassificacao'), false);
  renderizarClassificacao();
}

function renderizarClassificacao() {

  const lista = document.getElementById('classifLista');
  const nomes = classificacaoTorneioAtual.map(c => c.jogador);

  renderizarPontosClassificacao();

  if (classificacaoTorneioAtual.length === 0) {
    lista.innerHTML = '<p class="ch-vazio">Nenhum jogador registrado neste torneio.</p>';
    return;
  }

  lista.innerHTML = classificacaoTorneioAtual.map((c, i) => `
    <div class="classif-linha">
      <input type="number" min="1" step="1" inputmode="numeric" class="classif-pos" value="${escapeHtml(c.posicao)}" placeholder="Pos." data-i="${i}"
        ${c.travada ? `disabled title="${c.pago ? 'Prêmio já pago: para mudar, desfaça a eliminação no Diretor' : 'Colocação premiada: o torneio já foi encerrado'}"` : ''}
        oninput="classificacaoTorneioAtual[${i}].posicao = this.value; atualizarTotaisRankingClassif()">
      <strong class="classif-nome">${escapeHtml(c.jogador)}${c.pago ? '<span class="classif-premiado pago">Prêmio pago · travado</span>' : c.travada ? '<span class="classif-premiado">Premiado · travado</span>' : ''}</strong>
      <select class="classif-elim" data-i="${i}" ${c.travada ? 'disabled' : ''} onchange="classificacaoTorneioAtual[${i}].eliminado_por = this.value" title="Eliminado por">
        <option value="">Eliminado por...</option>
        ${nomes.filter(n => n !== c.jogador).map(n => `<option value="${escapeHtml(n)}" ${n === c.eliminado_por ? 'selected' : ''}>${escapeHtml(n)}</option>`).join('')}
      </select>
    </div>
  `).join('');
}

// Preenche só as posições vazias, das piores posições livres para cima, na
// ordem da lista. As já informadas são mantidas e nunca repetidas; o 1º lugar
// nunca é preenchido automaticamente (é o campeão).
async function numerarClassificacaoPelaOrdem() {

  const usadas = classificacaoTorneioAtual.map(c => posicaoDigitada(c.posicao)).filter(p => p > 0);
  const semPosicao = classificacaoTorneioAtual.filter(c => !posicaoDigitada(c.posicao) && !c.travada);
  const total = Math.max(inscritosDoTorneio().size, classificacaoTorneioAtual.length);

  const preenchidas = tsPreencherColocacoes(semPosicao.map(c => c.jogador), usadas, total, 2);
  const porNome = new Map(preenchidas.map(p => [p.jogador, p.posicao]));

  classificacaoTorneioAtual.forEach(c => { if (porNome.has(c.jogador)) c.posicao = String(porNome.get(c.jogador)); });
  renderizarClassificacao();

  const sobraram = semPosicao.filter(c => !porNome.has(c.jogador)).map(c => c.jogador);
  const temCampeao = classificacaoTorneioAtual.some(c => posicaoDigitada(c.posicao) === 1);

  if (sobraram.length > 0) {
    await mostrarAlerta(`Ficou sem colocação: ${sobraram.join(', ')}. O 1º lugar nunca é preenchido automaticamente: digite a colocação do campeão.`);
  } else if (!temCampeao) {
    await mostrarAlerta('O 1º lugar não foi preenchido: digite a colocação do campeão.');
  }
}

function limparClassificacao() {
  classificacaoTorneioAtual.forEach(c => {
    if (c.travada) return;
    c.posicao = '';
    c.eliminado_por = '';
  });
  renderizarClassificacao();
}

async function salvarClassificacaoTorneio() {

  if (!adminLiberado || !torneioAtual || salvandoClassificacao) return;

  const comPosicao = [];

  for (const c of classificacaoTorneioAtual) {
    const posicao = posicaoDigitada(c.posicao);
    if (posicao === null) continue;
    if (!Number.isInteger(posicao) || posicao < 1 || posicao > 100000) {
      await mostrarAlerta(`Colocação inválida para ${c.jogador}: use um número inteiro a partir de 1.`);
      return;
    }
    comPosicao.push({ ...c, posicao });
  }

  const posicoes = comPosicao.map(c => c.posicao);
  const repetidas = posicoes.filter((p, i) => posicoes.indexOf(p) !== i);

  if (repetidas.length > 0) {
    await mostrarAlerta(`Há colocações repetidas: ${Array.from(new Set(repetidas)).join(', ')}º. Cada posição deve ter um jogador só.`);
    return;
  }

  const idPorNome = new Map(classificacaoTorneioAtual.map(c => [c.jogador, c.jogador_id]));
  const resultados = comPosicao.map(c => ({
    jogador_id: Number(c.jogador_id),
    posicao: c.posicao,
    eliminado_por_id: c.eliminado_por ? Number(idPorNome.get(c.eliminado_por)) || null : null
  }));

  const rankings = rankingsClassificacaoComErro ? [] : rankingsClassificacao.map(r => ({
    ranking_id: r.ranking.id,
    conta: !!r.conta,
    ajuste: Number(r.ajuste) || 0
  }));

  // Torneio aberto (sql/031): quem ficou numa posição premiada e ainda não
  // recebeu é pago ao salvar. A confirmação mostra quem e quanto; o banco
  // confere e recusa se mudou.
  let esperados = null;

  if (pagaNaEliminacao()) {
    const novas = comPosicao.map(c => ({ jogador: c.jogador, jogador_id: Number(c.jogador_id), posicao: c.posicao }));
    esperados = tsPremiosPendentes(premiosTorneioAtual(), novas, movimentacoesTorneio);
    if (esperados.length > 0 && !await mostrarConfirm(`Salvar a classificação?\n\n${textoPremiosNaHora(esperados)}`)) return;
  }

  const btn = document.getElementById('btnSalvarClassificacao');
  salvandoClassificacao = true;
  travarBotao(btn, true);

  let error = null;
  let data = null;
  let aviso = '';

  try {
    if (esperados) {
      ({ data, error } = await client.rpc('salvar_classificacao_pagando', {
        p_torneio_id: torneioAtual.id,
        p_resultados: resultados,
        p_esperado: classificacaoEsperada,
        p_rankings: rankings,
        p_premios_esperados: esperados.map(p => ({ posicao: p.posicao, jogador_id: p.jogador_id, valor_cent: p.valor_cent }))
      }));
      if (funcaoAusente(error)) {
        sem031 = true;
        if (esperados.length > 0) aviso = '\n\nO banco ainda não paga na hora (falta rodar o sql/031): os prêmios serão lançados no Encerrar.';
      }
    }

    if (!esperados || funcaoAusente(error)) {
      ({ error } = await client.rpc('salvar_classificacao_torneio', {
        p_torneio_id: torneioAtual.id,
        p_resultados: resultados,
        p_esperado: classificacaoEsperada,
        p_rankings: rankings
      }));
      data = null;
    }

    if (funcaoAusente(error)) error = await salvarClassificacaoSemFuncao(comPosicao);
  } catch (erro) {
    error = erro;
  } finally {
    salvandoClassificacao = false;
    travarBotao(btn, false);
  }

  if (error) {
    console.error(error);
    await mostrarAlerta(mensagemErroGravar(error, 'Erro ao salvar a classificação. Tente de novo.'));
    if (/^PAGAMENTO_MUDOU/.test(String(error.message || ''))) await carregarDados();
    return;
  }

  document.getElementById('modalClassificacaoTorneio').classList.remove('aberto');
  await carregarDados();

  const contam = rankingsClassificacao.filter(r => r.conta);
  const pagosAgora = Array.isArray(data?.pagos) ? data.pagos.length : 0;
  const textoPagos = pagosAgora > 0 ? ` ${pagosAgora} prêmio(s) lançado(s) na conta.` : '';

  await mostrarAlerta((contam.length > 0
    ? `Classificação salva (${comPosicao.length} jogador(es)).${textoPagos} Conta no Ranking: ${contam.map(r => r.ranking.nome).join(', ')}.`
    : `Classificação salva (${comPosicao.length} jogador(es)).${textoPagos} Marque um ranking em "Pontos no Ranking" para este torneio contar.`) + aviso);
}

// Banco sem o sql/028: apaga e grava de novo (as colocações já foram
// conferidas na tela, então o banco não recusa depois de apagar). Devolve o erro.
async function salvarClassificacaoSemFuncao(comPosicao) {

  const torneioId = torneioAtual.id;

  const { error: erroApagar } = await client.from('torneio_resultados').delete().eq('torneio_id', torneioId);
  if (erroApagar) return erroApagar;

  if (comPosicao.length > 0) {
    const { error: erroInserir } = await client.from('torneio_resultados').insert(
      comPosicao.map(c => ({
        torneio_id: torneioId,
        jogador: c.jogador,
        posicao: c.posicao,
        eliminado_por: c.eliminado_por || null
      }))
    );
    if (erroInserir) return erroInserir;
  }

  if (rankingsClassificacaoComErro) return null;

  const contam = rankingsClassificacao.filter(r => r.conta);
  const naoContam = rankingsClassificacao.filter(r => !r.conta).map(r => r.ranking.id);

  if (contam.length > 0) {
    const { error } = await client.from('ranking_torneios').upsert(
      contam.map(r => ({ ranking_id: r.ranking.id, torneio_id: torneioId, ajuste_pontos: Number(r.ajuste) || 0 })),
      { onConflict: 'ranking_id,torneio_id' }
    );
    if (error) return error;
  }

  if (naoContam.length > 0) {
    const { error } = await client.from('ranking_torneios').delete().eq('torneio_id', torneioId).in('ranking_id', naoContam);
    if (error) return error;
  }

  return null;
}

// ---------------------------------------------------------------------------
// Eliminação pelo nome do jogador (menu de contexto na tabela do Diretor)
// ---------------------------------------------------------------------------
// Cada eliminação grava a pior colocação ainda livre (de N até 2). Quando
// sobra um jogador só, ele recebe a 1ª colocação. O banco calcula a posição
// com o torneio travado (sql/028): dois toques rápidos ou dois aparelhos não
// dão a mesma posição a dois jogadores.
// Torneio aberto (sql/031): eliminado numa posição premiada recebe o prêmio
// na conta na mesma gravação (o campeão junto com o 2º). Desfazer cancela o
// prêmio e só vale de trás para frente entre os já pagos.

// Erro na leitura interrompe a carga do Diretor (a tela mantém as colocações
// que tinha), em vez de zerar a lista: com ela zerada, a próxima eliminação
// gravava uma posição já usada.
async function carregarResultadosTorneio() {

  if (!torneioAtual) { resultadosTorneio = []; return; }

  const { data, error } = await client
    .from('torneio_resultados')
    .select('*')
    .eq('torneio_id', torneioAtual.id);

  if (error) throw error;

  resultadosTorneio = data || [];
}

// Uma eliminação / desfazer por vez nesta tela.
let filaEliminacao = Promise.resolve();

function enfileirarEliminacao(tarefa) {
  const proxima = filaEliminacao.then(tarefa, tarefa);
  filaEliminacao = proxima.catch(() => {});
  return proxima;
}

function fecharMenuJogadorTorneio() {
  document.getElementById('menuJogadorTorneio')?.remove();
}

function abrirMenuJogadorTorneio(botao) {

  fecharMenuJogadorTorneio();

  if (!adminLiberado || !torneioAtual) return;

  const nome = botao.dataset.nome;
  const jogadorId = botao.dataset.jogadorId;
  const registrados = tsJogadoresRegistrados(movimentacoesTorneio);
  const resultado = resultadosTorneio.find(r => r.jogador === nome);
  const posicao = Number(resultado?.posicao) || 0;
  const proxima = tsProximaPosicaoEliminacao(registrados.length, resultadosTorneio);
  const registrado = registrados.includes(nome);
  const travada = posicao && jogadoresComColocacaoTravada().has(String(resultado?.jogador_id ?? jogadorId));
  const premioPago = posicao && premiosLancadosTorneio()
    .some(l => l.posicao === posicao && String(l.jogador_id) === String(resultado?.jogador_id ?? jogadorId));

  let opcoes;

  if (travada) {
    opcoes = `<div class="menu-ctx-vazio">Colocação premiada (${posicao}º): o torneio já foi encerrado.</div>`;
  } else if (posicao) {
    opcoes = `<button type="button" class="menu-ctx-item" data-acao="desfazer">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7v6h6"/><path d="M21 17a9 9 0 0 0-15-6.7L3 13"/></svg>
      <span>Desfazer ${posicao === 1 ? 'campeão' : 'eliminação'} (${posicao}º)${premioPago ? ' e o prêmio' : ''}</span>
    </button>`;
  } else if (!registrado) {
    opcoes = '<div class="menu-ctx-vazio">Jogador sem registro (Buy-in) neste torneio.</div>';
  } else if (!proxima) {
    opcoes = '<div class="menu-ctx-vazio">Todas as colocações já foram preenchidas.</div>';
  } else {
    // Posição premiada: o menu já mostra o prêmio que será pago na hora.
    const premio = pagaNaEliminacao()
      ? (simularEliminacaoTorneio(nome, jogadorId)?.pagar || []).find(p => String(p.jogador_id) === String(jogadorId))
      : null;
    opcoes = `<button type="button" class="menu-ctx-item perigo" data-acao="eliminar">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M15 9l-6 6M9 9l6 6"/></svg>
      <span>Eliminar jogador (${proxima}º lugar${premio ? ` · recebe ${escapeHtml(formatarMoeda(premio.valor_cent / 100))}` : ''})</span>
    </button>`;
  }

  const menu = document.createElement('div');
  menu.id = 'menuJogadorTorneio';
  menu.className = 'menu-ctx';
  menu.setAttribute('role', 'menu');
  menu.innerHTML = `<div class="menu-ctx-titulo">${escapeHtml(nome)}</div>${opcoes}`;
  document.body.appendChild(menu);

  // Abaixo do nome, sem sair da tela.
  const r = botao.getBoundingClientRect();
  const largura = menu.offsetWidth;
  const altura = menu.offsetHeight;
  let x = Math.min(r.left, window.innerWidth - largura - 8);
  let y = r.bottom + 4;
  if (y + altura > window.innerHeight - 8) y = Math.max(r.top - altura - 4, 8);
  menu.style.left = `${Math.max(x, 8)}px`;
  menu.style.top = `${y}px`;

  menu.addEventListener('click', e => {
    const item = e.target.closest('[data-acao]');
    if (!item) return;
    fecharMenuJogadorTorneio();
    if (item.dataset.acao === 'eliminar') eliminarJogadorTorneio(nome, jogadorId);
    if (item.dataset.acao === 'desfazer') desfazerEliminacaoTorneio(nome, resultado?.jogador_id ?? jogadorId);
  });

  menu.querySelector('[data-acao]')?.focus();
}

document.addEventListener('click', e => {
  const botao = e.target.closest && e.target.closest('.dir-jogador-nome');
  if (botao) {
    e.stopPropagation();
    if (document.getElementById('menuJogadorTorneio')?.dataset.nome === botao.dataset.nome) return fecharMenuJogadorTorneio();
    abrirMenuJogadorTorneio(botao);
    const menu = document.getElementById('menuJogadorTorneio');
    if (menu) menu.dataset.nome = botao.dataset.nome;
    return;
  }
  if (!(e.target.closest && e.target.closest('#menuJogadorTorneio'))) fecharMenuJogadorTorneio();
});

document.addEventListener('keydown', e => { if (e.key === 'Escape') fecharMenuJogadorTorneio(); });
window.addEventListener('scroll', fecharMenuJogadorTorneio, true);
window.addEventListener('resize', fecharMenuJogadorTorneio);

// Simula a eliminação com as colocações da tela (mesma regra do banco) e
// separa o que será pago na hora (sql/031): o prêmio da posição do eliminado
// e o do campeão, quando ele é definido agora.
// Devolve { posicao, campeao, resultados, pagar } ou null sem posição livre.
function simularEliminacaoTorneio(nome, jogadorId) {
  const registrados = Array.from(inscritosDoTorneio(), ([jogador, id]) => ({ jogador, jogador_id: Number(id) }));
  const sim = tsSimularEliminacao(registrados, resultadosTorneio, nome, jogadorId);
  if (!sim) return null;
  const posicoes = new Set([sim.posicao, 1]);
  const pagar = tsPremiosPendentes(premiosTorneioAtual(), sim.resultados, movimentacoesTorneio)
    .filter(p => posicoes.has(p.posicao));
  return { ...sim, pagar };
}

function eliminarJogadorTorneio(nome, jogadorId) {

  if (!adminLiberado || !torneioAtual) return Promise.resolve();

  const torneioId = torneioAtual.id;

  return enfileirarEliminacao(async () => {

    let error = null;
    let aviso = '';
    // null: sem pagamento na hora (banco sem o sql/031 ou torneio encerrado).
    let esperados = null;

    // Dentro da fila: as colocações já incluem a eliminação anterior.
    if (pagaNaEliminacao() && torneioAtual.id === torneioId) {
      const sim = simularEliminacaoTorneio(nome, jogadorId);
      esperados = sim ? sim.pagar : [];
      if (esperados.length > 0) {
        const pergunta = `Eliminar ${nome} em ${sim.posicao}º?`
          + (sim.campeao ? `\n${sim.campeao.jogador} fica sozinho e é o campeão.` : '')
          + `\n\n${textoPremiosNaHora(esperados)}`;
        if (!await mostrarConfirm(pergunta)) return;
      }
    }

    try {
      if (esperados) {
        ({ error } = await client.rpc('eliminar_jogador_pagando', {
          p_torneio_id: torneioId,
          p_jogador_id: Number(jogadorId),
          p_premios_esperados: esperados.map(p => ({ posicao: p.posicao, jogador_id: p.jogador_id, valor_cent: p.valor_cent }))
        }));
        if (funcaoAusente(error)) {
          sem031 = true;
          if (esperados.length > 0) aviso = 'O banco ainda não paga na eliminação (falta rodar o sql/031): o prêmio será lançado no Encerrar.';
        }
      }

      if (!esperados || funcaoAusente(error)) {
        ({ error } = await client.rpc('eliminar_jogador_torneio', {
          p_torneio_id: torneioId,
          p_jogador_id: Number(jogadorId)
        }));
      }

      if (funcaoAusente(error)) error = await eliminarSemFuncao(nome);
    } catch (erro) {
      error = erro;
    }

    if (error) {
      console.error(error);
      await mostrarAlerta(mensagemErroGravar(error, 'Erro ao eliminar o jogador. Tente de novo.'));
    } else if (aviso) {
      await mostrarAlerta(aviso);
    }

    await carregarDados();
  });
}

// Banco sem o sql/028: confere as colocações de agora e grava. Devolve o erro.
async function eliminarSemFuncao(nome) {

  await carregarResultadosTorneio();

  if (resultadosTorneio.some(r => r.jogador === nome)) return null;

  const registrados = tsJogadoresRegistrados(movimentacoesTorneio);
  const posicao = tsProximaPosicaoEliminacao(registrados.length, resultadosTorneio);

  if (!posicao) return { message: 'SEM_COLOCACAO_LIVRE' };

  const linhas = [{ jogador: nome, posicao }];

  // Sobrou um jogador: ele é o campeão (1º), se a 1ª colocação ainda estiver livre.
  const comPosicao = new Set([...resultadosTorneio.map(r => r.jogador), nome]);
  const restantes = registrados.filter(j => !comPosicao.has(j));
  const primeiroLivre = !resultadosTorneio.some(r => Number(r.posicao) === 1);

  if (restantes.length === 1 && primeiroLivre) linhas.push({ jogador: restantes[0], posicao: 1 });

  const { error } = await client.from('torneio_resultados').upsert(
    linhas.map(l => ({ torneio_id: torneioAtual.id, jogador: l.jogador, posicao: l.posicao })),
    { onConflict: 'torneio_id,jogador' }
  );

  return error;
}

async function desfazerEliminacaoTorneio(nome, jogadorId, { semConfirmar = false } = {}) {

  if (!adminLiberado || !torneioAtual) return;

  const resultado = resultadosTorneio.find(r => String(r.jogador_id) === String(jogadorId) || r.jogador === nome);
  const posicao = Number(resultado?.posicao) || 0;

  // Prêmios pagos na eliminação (sql/031): o dele e, se ele não for o
  // campeão, o do campeão (que perde o 1º) são cancelados juntos.
  const lancados = premiosLancadosTorneio();
  const premioDele = lancados.find(l => l.posicao === posicao && String(l.jogador_id) === String(resultado?.jogador_id ?? jogadorId));
  const premioCampeao = posicao > 1 ? lancados.find(l => l.posicao === 1) : null;

  // De trás para frente: quem saiu depois dele e já recebeu vem antes.
  const saiuDepois = posicao > 1
    ? lancados.filter(l => l.posicao > 1 && l.posicao < posicao).sort((a, b) => a.posicao - b.posicao)[0]
    : null;

  if (saiuDepois) {
    await mostrarAlerta(`${saiuDepois.jogador} (${saiuDepois.posicao}º) saiu depois e já recebeu o prêmio. Desfaça antes a eliminação de quem saiu por último (de trás para frente).`);
    return;
  }

  const fechado = [premioDele, premioCampeao].find(l => l?.fechado);

  if (fechado) {
    await mostrarAlerta(`${fechado.jogador} já fez o fechamento com este prêmio. Reabra a sessão dele no Histórico (Sessões finalizadas) antes de desfazer.`);
    return;
  }

  if (!semConfirmar) {
    let pergunta = posicao === 1
      ? `Desfazer o campeão (${nome})?`
      : `Desfazer a eliminação de ${nome} (${posicao}º)?${torneioAtual.status !== 'encerrado' ? ' As colocações de quem saiu depois dele são ajustadas.' : ''}`;
    if (premioDele) pergunta += `\n\nO prêmio de ${formatarMoeda(premioDele.valor_cent / 100)} lançado na conta de ${nome} é cancelado e ele volta ao torneio.`;
    if (premioCampeao) pergunta += `\nO campeão (${premioCampeao.jogador}) também volta ao torneio e o prêmio dele (${formatarMoeda(premioCampeao.valor_cent / 100)}) é cancelado.`;
    if (!await mostrarConfirm(pergunta)) return;
  }

  const torneioId = torneioAtual.id;

  await enfileirarEliminacao(async () => {

    let error = null;

    try {
      ({ error } = await client.rpc('desfazer_eliminacao_torneio', {
        p_torneio_id: torneioId,
        p_jogador_id: Number(jogadorId)
      }));

      if (funcaoAusente(error)) error = await desfazerEliminacaoSemFuncao(nome);
    } catch (erro) {
      error = erro;
    }

    if (error) {
      console.error(error);
      await mostrarAlerta(mensagemErroGravar(error, 'Erro ao desfazer. Tente de novo.'));
    }

    await carregarDados();
  });
}

// Banco sem o sql/028. Devolve o erro.
async function desfazerEliminacaoSemFuncao(nome) {

  const torneioId = torneioAtual.id;

  const { error } = await client.from('torneio_resultados').delete().eq('torneio_id', torneioId).eq('jogador', nome);
  if (error) return error;

  await carregarResultadosTorneio();

  // Voltou a ter mais de um jogador no torneio: o campeão automático deixa de valer.
  const resumo = tsResumoJogadores(movimentacoesTorneio, resultadosTorneio);
  const campeao = resultadosTorneio.find(r => Number(r.posicao) === 1);

  if (campeao && resumo.restantes > 1) {
    const { error: erroCampeao } = await client.from('torneio_resultados').delete().eq('torneio_id', torneioId).eq('jogador', campeao.jogador);
    if (erroCampeao) return erroCampeao;
  }

  return null;
}

// Rebuy de quem está como eliminado: pergunta se ele voltou ao torneio.
async function perguntarVoltaAposRebuy(jogador) {

  if (!torneioAtual || torneioAtual.status === 'encerrado') return;

  const resultado = resultadosTorneio.find(r => String(r.jogador_id) === String(jogador.id) && Number(r.posicao) > 1);

  if (!resultado) return;

  if (!await mostrarConfirm(`${jogador.nome} tem colocação de eliminado (${Number(resultado.posicao)}º). Este rebuy é a volta ao torneio?\n\nConfirmar desfaz a eliminação. Cancelar mantém a colocação.`)) return;

  await desfazerEliminacaoTorneio(jogador.nome, jogador.id, { semConfirmar: true });
}
