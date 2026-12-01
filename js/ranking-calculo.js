/*
 * Pontos do Ranking: o mesmo cálculo na tela Rankings, no Ranking público e
 * na Classificação do Diretor (js/torneio-extras.js).
 *
 * Só funções puras: não usa o banco nem a página. Fica fora do comum.js
 * para o link público (sem login) carregar só o necessário.
 */

// ---------------------------------------------------------------------------
// Pontos de um torneio
// ---------------------------------------------------------------------------
// total = pontos_base + pontos_por_jogador × nº de jogadores + ajuste do torneio
// posição N recebe total × percentuais[N-1] / 100 (arredondado)
// todo participante recebe ainda pontos_participacao (fixos ou % do total)

function calcularPontosTorneio(ranking, qtdJogadores, ajuste = 0) {

  const total = Math.max(
    Number(ranking.pontos_base || 0)
      + Number(ranking.pontos_por_jogador || 0) * qtdJogadores
      + Number(ajuste || 0),
    0
  );

  const percentuais = Array.isArray(ranking.percentuais) ? ranking.percentuais : [];

  // Participação: pontos fixos, ou % do total do torneio (participacao_tipo = 'percentual').
  const participacao = ranking.participacao_tipo === 'percentual'
    ? Math.round(total * Number(ranking.pontos_participacao || 0) / 100)
    : Number(ranking.pontos_participacao || 0);

  return {
    total,
    porPosicao: percentuais.map(p => Math.round(total * (Number(p) || 0) / 100)),
    participacao
  };
}

// ---------------------------------------------------------------------------
// Classificação do ranking
// ---------------------------------------------------------------------------
// resultados: linhas de torneio_resultados (de todos os torneios do ranking)
// vinculos:   linhas de ranking_torneios do ranking
// ajustes:    linhas de ranking_ajustes do ranking (ou já somadas por jogador)
// inscritos:  Map torneio_id (texto) → nº de inscritos (buy-in). O número de
//             jogadores do torneio é o de inscritos, ou o de classificados se
//             for maior (torneio antigo sem os lançamentos de inscrição).
//
// Agrupa pelo código do jogador (jogador_id) quando ele vem nas linhas (tela
// logada). O link público não recebe o código: o banco já manda um nome
// público único por jogador (sql/029), e aí o agrupamento é pelo nome.

function montarClassificacaoRanking(ranking, vinculos, resultados, ajustes, inscritos = new Map()) {

  const porJogador = new Map();

  function linha(item) {
    const chave = item.jogador_id != null ? `id:${item.jogador_id}` : `nome:${item.jogador}`;
    if (!porJogador.has(chave)) {
      porJogador.set(chave, {
        jogador: String(item.jogador ?? ''),
        jogadorId: item.jogador_id ?? null,
        pontos: 0,
        pontosTorneios: 0,
        pontosAjuste: 0,
        torneios: 0,
        vitorias: 0,
        premiados: 0,
        melhor: null,
        detalhes: []
      });
    }
    return porJogador.get(chave);
  }

  // Resultados agrupados por torneio uma vez só.
  const resultadosPorTorneio = new Map();
  resultados.forEach(r => {
    const chave = String(r.torneio_id);
    if (!resultadosPorTorneio.has(chave)) resultadosPorTorneio.set(chave, []);
    resultadosPorTorneio.get(chave).push(r);
  });

  vinculos.forEach(v => {

    const doTorneio = resultadosPorTorneio.get(String(v.torneio_id)) || [];

    if (doTorneio.length === 0) return;

    const qtdJogadores = Math.max(Number(inscritos.get(String(v.torneio_id))) || 0, doTorneio.length);
    const calc = calcularPontosTorneio(ranking, qtdJogadores, v.ajuste_pontos);

    doTorneio.forEach(r => {

      const posicao = Number(r.posicao);
      const pontosPosicao = calc.porPosicao[posicao - 1] || 0;
      const pontos = pontosPosicao + calc.participacao;
      const l = linha(r);

      l.pontos += pontos;
      l.pontosTorneios += pontos;
      l.torneios += 1;
      if (posicao === 1) l.vitorias += 1;
      if (pontosPosicao > 0) l.premiados += 1;
      l.melhor = l.melhor === null ? posicao : Math.min(l.melhor, posicao);
      l.detalhes.push({ torneio_id: v.torneio_id, posicao, pontos, jogadores: qtdJogadores });
    });
  });

  ajustes.forEach(a => {
    const l = linha(a);
    l.pontos += Number(a.pontos || 0);
    l.pontosAjuste += Number(a.pontos || 0);
  });

  return Array.from(porJogador.values()).sort((a, b) =>
    b.pontos - a.pontos
    || b.vitorias - a.vitorias
    || (a.melhor ?? 999) - (b.melhor ?? 999)
    || a.jogador.localeCompare(b.jogador, 'pt-BR')
  );
}

// Posição de cada linha da classificação (mesma ordem). Empate em pontos,
// vitórias e melhor colocação = mesma posição (1, 1, 3...); o nome só decide
// a ordem da lista. Usada na tabela e no pódio.
function posicoesClassificacao(classificacao) {

  const posicoes = [];

  classificacao.forEach((l, i) => {
    const a = classificacao[i - 1];
    const empate = !!a
      && Math.abs(a.pontos - l.pontos) < 1e-9
      && a.vitorias === l.vitorias
      && (a.melhor ?? null) === (l.melhor ?? null);
    posicoes.push(empate ? posicoes[i - 1] : i + 1);
  });

  return posicoes;
}

// ---------------------------------------------------------------------------
// Texto
// ---------------------------------------------------------------------------

function formatarPontos(valor) {
  return Number(valor || 0).toLocaleString('pt-BR', { maximumFractionDigits: 0 });
}

// Distribuição por posição digitada na configuração do ranking.
// "30, 20, 15" ou "30 20 15". Com decimais por vírgula, separe com ponto e
// vírgula: "12,5; 7,5". Ponto também vale como decimal: "12.5, 7.5".
// Devolve um número por item (NaN no que não for número).
function lerPercentuais(texto) {
  const t = String(texto ?? '').trim();
  if (!t) return [];
  const partes = t.includes(';') ? t.split(/[;\s]+/) : t.split(/[,\s]+/);
  return partes.filter(Boolean).map(v => (/^\d+([.,]\d+)?$/.test(v) ? Number(v.replace(',', '.')) : NaN));
}

// Mesma regra do banco (sql/029): número maior que zero e até 100.
function percentualValido(p) {
  return typeof p === 'number' && Number.isFinite(p) && p > 0 && p <= 100;
}

// "30% / 20% / 15%" (só números; o que não for número vira "?").
function textoPercentuais(lista) {
  return (Array.isArray(lista) ? lista : [])
    .map(p => {
      const n = Number(p);
      return Number.isFinite(n) ? `${n.toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%` : '?';
    })
    .join(' / ');
}
