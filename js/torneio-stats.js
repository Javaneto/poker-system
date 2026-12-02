/*
 * Estatísticas de torneio usadas no Diretor e na Tela da TV:
 * fichas por entrada, Chip Count, jogadores restantes, Avg Stack, premiação,
 * formato dos blinds e as contas do relógio (funções puras, sem tela nem banco).
 *
 * Fichas: cada tipo de entrada (torneio_valores.tipo) tem um montante de
 * fichas (coluna fichas, sql/010_fichas_torneio.sql). A movimentação guarda o
 * tipo em tipo_registro; as variantes "Buy-in Duplo", "Rebuy Triplo" usam a
 * linha "Duplo"/"Triplo".
 *
 * Eliminação: quem tem colocação em torneio_resultados (posição > 1) está fora.
 */

const TS_TIPOS_ENTRADA = ['Entrada', 'Registro', 'Rebuy', 'Add-on'];
const TS_NOMES_BUYIN = ['Buy-in', 'Free', 'Buy-in Free', 'Buy-in Duplo', 'Buy-in Triplo'];

function tsValorDaMovimentacao(mov, valores) {
  const tipo = String(mov.tipo_registro || '');
  return valores.find(v => v.tipo === tipo)
    || valores.find(v => tipo === `Buy-in ${v.tipo}` || tipo === `Rebuy ${v.tipo}`)
    || null;
}

function tsFichasDaMovimentacao(mov, valores) {
  const valor = tsValorDaMovimentacao(mov, valores);
  return Math.max(parseInt(valor?.fichas, 10) || 0, 0);
}

// Total de fichas que entraram no torneio (registros, rebuys e add-ons).
function tsChipCount(movs, valores) {
  return movs
    .filter(m => TS_TIPOS_ENTRADA.includes(m.tipo))
    .reduce((soma, m) => soma + tsFichasDaMovimentacao(m, valores), 0);
}

function tsJogadoresRegistrados(movs) {
  return Array.from(new Set(movs.filter(m => TS_NOMES_BUYIN.includes(m.tipo_registro)).map(m => m.jogador)));
}

// Jogadores registrados que já foram eliminados (têm colocação maior que 1).
function tsEliminados(registrados, resultados) {
  const nomes = new Set(registrados);
  return (resultados || []).filter(r => nomes.has(r.jogador) && Number(r.posicao) > 1);
}

function tsResumoJogadores(movs, resultados) {
  const registrados = tsJogadoresRegistrados(movs);
  const eliminados = tsEliminados(registrados, resultados);
  return { total: registrados.length, restantes: Math.max(registrados.length - eliminados.length, 0) };
}

function tsAvgStack(chipCount, restantes) {
  return restantes > 0 ? Math.round(chipCount / restantes) : 0;
}

function tsFormatarFichas(valor) {
  return Number(valor || 0).toLocaleString('pt-BR', { maximumFractionDigits: 0 });
}

// Blind exato e curto: 500 → "500", 1000 → "1K", 1250 → "1,25K",
// 12500 → "12,5K". Valor que não cabe em 2 casas sai inteiro (1125 → "1.125").
// Antes arredondava para 1 casa: 1.250 aparecia como "1,3K".
function tsFormatarBlind(valor) {
  const n = Math.round(Number(valor) || 0);
  if (Math.abs(n) < 1000) return String(n);
  if (n % 10 !== 0) return n.toLocaleString('pt-BR');
  return `${(n / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}K`;
}

function tsTextoBlinds(nivel, separador = ' / ') {
  if (!nivel) return '-';
  return `${tsFormatarBlind(nivel.sb)}${separador}${tsFormatarBlind(nivel.bb)} - ${tsFormatarBlind(nivel.ante || 0)}`;
}

// ---------------------------------------------------------------------------
// Relógio do torneio (funções puras: recebem a hora "agora" em ms)
// ---------------------------------------------------------------------------
// O estado fica no banco: relogio_nivel_atual, relogio_segundos_restantes
// (no momento do início), relogio_iniciado_em, relogio_rodando, flags de
// intervalo e tempo_decorrido_segundos. "agoraMs" deve ser a hora do
// servidor (Date.now() + diferença medida com agora_servidor, sql/026).

// Minutos de um nível em segundos; vazio, inválido ou negativo = 0
// (mesma regra de torneio_minutos_em_segundos no banco).
function tsMinutosEmSegundos(minutos) {
  const n = Number(minutos);
  return Number.isFinite(n) && n > 0 ? Math.round(n * 60) : 0;
}

function tsIndiceNivel(torneio, niveis) {
  if (!niveis || niveis.length === 0) return 0;
  return Math.min(Math.max(Number(torneio?.relogio_nivel_atual) || 0, 0), niveis.length - 1);
}

function tsSegundosDesdeInicio(torneio, agoraMs) {
  if (!torneio?.relogio_rodando || !torneio.relogio_iniciado_em) return 0;
  const inicio = new Date(torneio.relogio_iniciado_em).getTime();
  if (!Number.isFinite(inicio)) return 0;
  return Math.max(Math.floor((agoraMs - inicio) / 1000), 0);
}

// Segundos que faltam no nível (ou intervalo) atual. Sem níveis = null
// (não há relógio), para nunca confundir com "tempo acabou".
function tsSegundosRestantes(torneio, niveis, agoraMs) {
  if (!torneio || !niveis || niveis.length === 0) return null;
  const nivel = niveis[tsIndiceNivel(torneio, niveis)];
  const base = torneio.relogio_segundos_restantes ?? tsMinutosEmSegundos(nivel?.duracao);
  return Math.max(base - tsSegundosDesdeInicio(torneio, agoraMs), 0);
}

function tsTempoDecorrido(torneio, agoraMs) {
  if (!torneio) return 0;
  return (Number(torneio.tempo_decorrido_segundos) || 0) + tsSegundosDesdeInicio(torneio, agoraMs);
}

// Segundos até o próximo intervalo da estrutura; 0 = em intervalo agora;
// null = nenhum intervalo pela frente.
function tsSegundosAteProximoIntervalo(torneio, niveis, agoraMs) {
  const restante = tsSegundosRestantes(torneio, niveis, agoraMs);
  if (restante === null) return null;
  if (torneio.relogio_em_intervalo) return 0;
  const indice = tsIndiceNivel(torneio, niveis);
  if (tsMinutosEmSegundos(niveis[indice]?.pausa) > 0) return restante;
  let acumulado = restante;
  for (let i = indice + 1; i < niveis.length; i++) {
    acumulado += tsMinutosEmSegundos(niveis[i]?.duracao);
    if (tsMinutosEmSegundos(niveis[i]?.pausa) > 0) return acumulado;
  }
  return null;
}

// O relógio chegou a zero e precisa avançar? Só com níveis válidos.
function tsRelogioPrecisaAvancar(torneio, niveis, agoraMs) {
  if (!torneio || torneio.status === 'encerrado' || !torneio.relogio_rodando) return false;
  const restante = tsSegundosRestantes(torneio, niveis, agoraMs);
  return restante !== null && restante <= 0;
}

// Próximo estado do relógio quando o tempo acaba (mesma regra da função
// avancar_nivel_torneio do banco). Devolve os campos a gravar, ou null se não
// dá para avançar (sem níveis ou próximo nível sem duração): assim a tela
// nunca grava nível -1 nem fica avançando a cada segundo.
// Usado só enquanto o banco ainda não tem o sql/026.
function tsProximoEstadoRelogio(torneio, niveis, agoraMs) {
  if (!torneio || !niveis || niveis.length === 0) return null;
  const indice = tsIndiceNivel(torneio, niveis);
  const nivel = niveis[indice];
  const comum = {
    relogio_iniciado_em: new Date(agoraMs).toISOString(),
    relogio_rodando: true,
    tempo_decorrido_segundos: tsTempoDecorrido(torneio, agoraMs)
  };

  if (torneio.relogio_em_intervalo && !torneio.relogio_intervalo_avanca_nivel) {
    return {
      ...comum,
      relogio_em_intervalo: false,
      relogio_intervalo_avanca_nivel: false,
      relogio_segundos_pre_intervalo: null,
      relogio_segundos_restantes: torneio.relogio_segundos_pre_intervalo ?? tsMinutosEmSegundos(nivel?.duracao)
    };
  }

  const pausa = tsMinutosEmSegundos(nivel?.pausa);

  if (torneio.relogio_em_intervalo || pausa <= 0) {
    const proximo = Math.min(indice + 1, niveis.length - 1);
    const segundos = tsMinutosEmSegundos(niveis[proximo]?.duracao);
    if (segundos <= 0) return null;
    return {
      ...comum,
      relogio_nivel_atual: proximo,
      relogio_em_intervalo: false,
      relogio_intervalo_avanca_nivel: false,
      relogio_segundos_pre_intervalo: null,
      relogio_segundos_restantes: segundos
    };
  }

  return {
    ...comum,
    relogio_nivel_atual: indice,
    relogio_em_intervalo: true,
    relogio_intervalo_avanca_nivel: true,
    relogio_segundos_restantes: pausa
  };
}

// Pior colocação ainda livre (de N até 2) para o próximo eliminado.
function tsProximaPosicaoEliminacao(totalRegistrados, resultados) {
  const usadas = new Set((resultados || []).map(r => Number(r.posicao)).filter(p => p > 0));
  for (let p = totalRegistrados; p >= 2; p--) {
    if (!usadas.has(p)) return p;
  }
  return null;
}

// ---------------------------------------------------------------------------
// Premiação
// ---------------------------------------------------------------------------
// Prêmio total = soma do valor_prize das entradas + ajustes manuais.
// Por posição: a premiação manual do torneio (torneios.premiacao_manual,
// sql/011) quando houver; senão a estrutura de premiação arredondada.
// Contas em centavos inteiros, com o mesmo arredondamento do banco
// (o sql/028 faz exatamente a mesma conta ao encerrar).

function tsCentavos(valor) {
  const n = Number(valor);
  if (!Number.isFinite(n)) return 0;
  return (Math.sign(n) * Math.round(Math.abs(n) * 100 + 1e-6)) || 0;
}

function tsPremioTotalCent(movs, torneio) {
  const prizeCent = (movs || []).reduce((soma, m) => soma + tsCentavos(m.valor_prize), 0);
  return prizeCent + tsCentavos(torneio?.ajuste_premiacao);
}

function tsPremioTotal(movs, torneio) {
  return tsPremioTotalCent(movs, torneio) / 100;
}

// Percentual em centésimos inteiros (33,33% → 3333); inválido ou ≤ 0 → 0.
function tsCentesimosPercentual(pct) {
  const n = Number(pct);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.round(Number((n * 100).toFixed(6)));
}

// Valores da estrutura em centavos, pela regra dos "maiores restos":
// cada posição recebe o múltiplo inteiro da unidade de arredondamento; as
// unidades que sobram vão para quem tem a maior fração (no empate, a melhor
// posição); os centavos finais vão para o 1º. A soma é sempre igual ao
// prêmio total, nenhuma posição recebe mais que a anterior (com percentuais
// em ordem) e nenhum valor fica negativo. Arredondamento 0 = centavo.
function tsValoresEstruturaCent(totalCent, percentuais, arredondamento) {

  const pesos = (Array.isArray(percentuais) ? percentuais : []).map(tsCentesimosPercentual);
  const soma = pesos.reduce((s, p) => s + p, 0);

  if (!(totalCent > 0) || soma <= 0) return pesos.map(() => 0);

  const unidade = Math.max(tsCentavos(arredondamento), 0) || 1;
  const divisor = soma * unidade;

  // Contas inteiras (exatas até 2^53): resto e divisão sem ponto flutuante.
  const restos = pesos.map(p => (totalCent * p) % divisor);
  const unidades = pesos.map((p, i) => (totalCent * p - restos[i]) / divisor);

  const unidadesTotais = (totalCent - (totalCent % unidade)) / unidade;
  const faltam = unidadesTotais - unidades.reduce((s, u) => s + u, 0);

  pesos
    .map((_, i) => i)
    .sort((a, b) => (restos[b] - restos[a]) || (a - b))
    .slice(0, Math.max(faltam, 0))
    .forEach(i => { unidades[i] += 1; });

  const valores = unidades.map(u => u * unidade);
  valores[0] += totalCent % unidade;

  return valores;
}

function tsValoresEstrutura(totalPrize, percentuais, arredondamento) {
  return tsValoresEstruturaCent(tsCentavos(totalPrize), percentuais, arredondamento).map(c => c / 100);
}

function tsTemPremiacaoManual(torneio) {
  return Array.isArray(torneio?.premiacao_manual) && torneio.premiacao_manual.length > 0;
}

// [{ posicao, valor, texto }] na ordem das posições.
function tsPremiosTorneio(torneio, totalPrize, estrutura) {

  if (tsTemPremiacaoManual(torneio)) {
    return torneio.premiacao_manual.map((p, i) => ({
      posicao: i + 1,
      valor: Math.max(tsCentavos(p?.valor), 0) / 100,
      texto: String(p?.texto || '').trim()
    }));
  }

  if (!estrutura) return [];

  return tsValoresEstrutura(totalPrize, estrutura.percentuais, torneio?.arredondamento_premiacao)
    .map((valor, i) => ({ posicao: i + 1, valor, texto: '' }));
}

// Subtrair "premiando a próxima posição": o valor sai do total da estrutura,
// as posições da estrutura são recalculadas sobre o que sobrou e o valor
// vira o prêmio da posição seguinte. A soma continua igual ao total.
// Retorna { valores } (em reais, na ordem das posições) ou { erro }.
function tsPremiosSubtrairProxima(totalPrize, valor, percentuais, arredondamento) {
  const totalCent = tsCentavos(totalPrize);
  const valorCent = tsCentavos(valor);
  if (!(valorCent > 0)) return { erro: 'Informe um valor válido.' };
  if (valorCent >= totalCent) return { erro: 'O valor tem que ser menor que o prêmio total.' };
  if (!Array.isArray(percentuais) || percentuais.length === 0) {
    return { erro: 'O torneio não tem estrutura de premiação para recalcular as posições.' };
  }
  const estrutura = tsValoresEstruturaCent(totalCent - valorCent, percentuais, arredondamento);
  return { valores: [...estrutura, valorCent].map(c => c / 100) };
}

// Posições em branco (null) recebem o restante do prêmio (total − posições
// digitadas), dividido conforme os percentuais da estrutura dessas posições.
// Usa o mesmo arredondamento da estrutura. Em branco sem percentual = 0.
// Retorna { valores } (todas as posições, em reais) ou { erro }.
function tsDistribuirRestante(totalPrize, valores, percentuais, arredondamento) {
  const lista = valores || [];
  const brancos = lista.map((v, i) => (v == null ? i : -1)).filter(i => i >= 0);
  if (brancos.length === 0) return { valores: lista.map(v => tsCentavos(v) / 100) };

  const pcts = Array.isArray(percentuais) ? percentuais : [];
  const comPct = brancos.filter(i => tsCentesimosPercentual(pcts[i]) > 0);
  if (comPct.length === 0) {
    return { erro: 'Nenhuma posição em branco tem porcentagem na estrutura de premiação. Digite um valor nelas (ou 0).' };
  }

  const fixoCent = lista.reduce((s, v) => s + (v == null ? 0 : tsCentavos(v)), 0);
  const restanteCent = tsCentavos(totalPrize) - fixoCent;
  if (restanteCent < 0) {
    return { erro: 'As posições digitadas já passam do prêmio total. Diminua os valores antes de distribuir o restante.' };
  }

  // A conta divide pela soma dos percentuais dessas posições.
  const distribuidos = tsValoresEstruturaCent(restanteCent, comPct.map(i => pcts[i]), arredondamento);

  const resultado = lista.map(v => (v == null ? 0 : tsCentavos(v) / 100));
  comPct.forEach((i, k) => { resultado[i] = distribuidos[k] / 100; });
  return { valores: resultado };
}

function tsSomaPremios(premios) {
  return (premios || []).reduce((soma, p) => soma + tsCentavos(p.valor), 0) / 100;
}

// "Bilhete + R$ 100", "Bilhete" ou "R$ 100".
function tsTextoPremio(premio, formatar) {
  const texto = String(premio?.texto || '').trim();
  const valor = Number(premio?.valor || 0);
  if (texto && valor > 0) return `${texto} + ${formatar(valor)}`;
  if (texto) return texto;
  return formatar(valor);
}

// ---------------------------------------------------------------------------
// Prêmio pago na eliminação (sql/031)
// ---------------------------------------------------------------------------
// Com o torneio aberto, quem fica numa posição premiada (eliminação ou
// Classificação) recebe na hora: um lançamento de Prêmio com a posição em
// premio_posicao. As contas abaixo mostram ao diretor o que vai ser pago; o
// banco faz a mesma conta e recusa se não bater.

// Prêmios já pagos pelo torneio: [{ id, posicao, jogador_id, jogador, valor_cent, fechado }].
function tsPremiosLancados(movs) {
  return (movs || [])
    .filter(m => m.tipo_registro === 'Prêmio' && Number(m.premio_posicao) > 0)
    .map(m => ({
      id: m.id,
      posicao: Number(m.premio_posicao),
      jogador_id: Number(m.jogador_id),
      jogador: m.jogador,
      valor_cent: tsCentavos(m.valor),
      fechado: !!m.sessao_finalizada_em
    }))
    .sort((a, b) => b.posicao - a.posicao);
}

// Posições com dinheiro, com jogador na classificação e ainda sem prêmio
// pago, da pior para a melhor: [{ posicao, jogador_id, jogador, valor_cent }].
function tsPremiosPendentes(premios, resultados, movs) {
  const pagas = new Set(tsPremiosLancados(movs).map(l => l.posicao));
  const porPosicao = new Map((resultados || []).map(r => [Number(r.posicao), r]));
  return (premios || [])
    .filter(p => tsCentavos(p.valor) > 0 && !pagas.has(p.posicao) && porPosicao.has(p.posicao))
    .map(p => {
      const r = porPosicao.get(p.posicao);
      return { posicao: p.posicao, jogador_id: Number(r.jogador_id), jogador: r.jogador, valor_cent: tsCentavos(p.valor) };
    })
    .sort((a, b) => b.posicao - a.posicao);
}

// Colocações depois de eliminar um jogador, com a regra do banco (sql/028):
// a pior posição livre (de N até 2); se sobrar um jogador e o 1º estiver
// livre, ele vira o campeão. registrados: [{ jogador, jogador_id }].
// Devolve { posicao, campeao, resultados } ou null se não há posição livre.
function tsSimularEliminacao(registrados, resultados, jogador, jogadorId) {
  const lista = (resultados || []).map(r => ({ ...r }));
  const posicao = tsProximaPosicaoEliminacao(registrados.length, lista);
  if (!posicao) return null;
  lista.push({ jogador, jogador_id: Number(jogadorId), posicao });
  const fora = new Set(lista.filter(r => Number(r.posicao) > 1).map(r => String(r.jogador_id)));
  const restantes = registrados.filter(r => !fora.has(String(r.jogador_id)));
  let campeao = null;
  if (!lista.some(r => Number(r.posicao) === 1) && restantes.length === 1) {
    campeao = { jogador: restantes[0].jogador, jogador_id: Number(restantes[0].jogador_id) };
    lista.push({ ...campeao, posicao: 1 });
  }
  return { posicao, campeao, resultados: lista };
}

// Colocações para quem ainda não tem: as piores posições livres primeiro, na
// ordem da lista, nunca acima de "menorPosicao" (o 1º nunca é preenchido
// automaticamente: o campeão sai da última eliminação ou é digitado).
// semPosicao: jogadores, na ordem; usadas: posições já ocupadas.
// Devolve [{ jogador, posicao }]; quem não couber fica de fora.
function tsPreencherColocacoes(semPosicao, usadas, total, menorPosicao = 2) {
  const ocupadas = new Set(Array.from(usadas || [], Number));
  const livres = [];
  for (let p = total; p >= Math.max(menorPosicao, 2); p--) {
    if (!ocupadas.has(p)) livres.push(p);
  }
  return (semPosicao || []).slice(0, livres.length).map((jogador, i) => ({ jogador, posicao: livres[i] }));
}
