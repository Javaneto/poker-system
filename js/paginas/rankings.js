// Código da página rankings.html (fora do HTML por causa da política de segurança CSP).

  // escapeHtml, mostrarAlerta, mostrarConfirm, buscarTodas, executarSerial,
  // gerarChaveOperacao, mensagemErroBanco: js/comum.js.
  // calcularPontosTorneio, montarClassificacaoRanking, posicoesClassificacao,
  // formatarPontos, lerPercentuais: js/ranking-calculo.js.

  const PERCENTUAIS_PADRAO = [30, 20, 15, 10, 8, 6, 5, 3, 2, 1];
  const COLUNAS_RANKING = 'id,nome,data_inicio,data_fim,ativo,pontos_base,pontos_por_jogador,pontos_participacao,participacao_tipo,percentuais,token_publico,criado_em';
  const MAX_PONTOS_AJUSTE = 100000;
  const MAX_AJUSTE_TORNEIO = 1000000;

  let rankings = [];
  let vinculos = [];
  let ajustes = [];
  let resultados = [];
  // Só dos torneios ligados a algum ranking: torneio_id (texto) → nome / inscritos (buy-in).
  let nomesTorneios = new Map();
  let inscritosPorTorneio = new Map();

  let rankingAtual = null;
  let rankingEditando = null;
  let classificacaoAtual = [];
  let posicoesAtuais = [];
  let sessaoOk = false;
  let carregouUmaVez = false;
  // 'tudo' ou 'resultados' (Realtime avisou só mudança de classificação).
  let cargaPendente = null;

  // Janela "Torneios": o que a tela leu ao abrir (o banco confere ao salvar).
  let vinculosEsperados = null;
  let torneiosDaJanela = null;
  let pedidoJanelaTorneios = 0;

  // Ajuste manual: chave repetida no "tentar de novo" depois de queda de rede.
  let chaveAjuste = null;
  let jogadoresAjuste = [];

  // Gravações em andamento (Enter repetido ou duplo toque não grava de novo).
  const travas = new Set();

  function travar(nome, botao) {
    if (travas.has(nome)) return false;
    travas.add(nome);
    if (botao) botao.disabled = true;
    return true;
  }

  function destravar(nome, botao) {
    travas.delete(nome);
    if (botao) botao.disabled = false;
  }

  function fecharModal(id) { document.getElementById(id).classList.remove('aberto'); }

  function nomeTorneio(id) {
    return nomesTorneios.get(String(id)) || `Torneio ${id}`;
  }

  // Busca uma lista de ids em lotes (o endereço da consulta tem limite de tamanho).
  async function buscarPorIds(ids, montarConsulta, tamanhoLote = 150) {
    const todas = [];
    for (let i = 0; i < ids.length; i += tamanhoLote) {
      const lote = ids.slice(i, i + tamanhoLote);
      todas.push(...await buscarTodas(() => montarConsulta(lote)));
    }
    return todas;
  }

  // ---------- dados ----------

  // tabelas: Set com o que o Realtime avisou (sem ele: recarrega tudo).
  function carregarDados(tabelas) {
    const soResultados = !!tabelas && tabelas.size > 0 && [...tabelas].every(t => t === 'torneio_resultados');
    cargaPendente = (cargaPendente === 'tudo' || !soResultados || !carregouUmaVez) ? 'tudo' : 'resultados';
    return executarSerial('dados-ranking', carregarDadosAgora);
  }

  async function carregarDadosAgora() {

    const escopo = cargaPendente || 'tudo';
    cargaPendente = null;

    try {

      let novos = { rankings, vinculos, ajustes };

      if (escopo === 'tudo') {
        const [r, v, a] = await Promise.all([
          buscarTodas(() => client.from('rankings').select(COLUNAS_RANKING).order('id', { ascending: true })),
          buscarTodas(() => client.from('ranking_torneios').select('id,ranking_id,torneio_id,ajuste_pontos').order('id', { ascending: true })),
          buscarTodas(() => client.from('ranking_ajustes').select('id,ranking_id,jogador,jogador_id,pontos,motivo,criado_em').order('id', { ascending: true }))
        ]);
        novos = {
          rankings: r.sort((x, y) => String(y.criado_em).localeCompare(String(x.criado_em))),
          vinculos: v,
          ajustes: a.sort((x, y) => y.id - x.id)
        };
      }

      // Só os torneios que contam em algum ranking.
      const ids = [...new Set(novos.vinculos.map(x => String(x.torneio_id)))];

      const [res, tot, tor] = await Promise.all([
        buscarPorIds(ids, lote => client.from('torneio_resultados').select('id,torneio_id,jogador,jogador_id,posicao').in('torneio_id', lote).order('id', { ascending: true })),
        buscarPorIds(ids, lote => client.from('torneios_totais').select('torneio_id,jogadores').in('torneio_id', lote).order('torneio_id', { ascending: true })),
        escopo === 'tudo'
          ? buscarPorIds(ids, lote => client.from('torneios').select('id,nome').in('id', lote).order('id', { ascending: true }))
          : Promise.resolve(null)
      ]);

      // Tudo chegou: só agora troca os dados da tela (sem misturar carga nova com velha).
      rankings = novos.rankings;
      vinculos = novos.vinculos;
      ajustes = novos.ajustes;
      resultados = res;
      inscritosPorTorneio = new Map(tot.map(x => [String(x.torneio_id), Number(x.jogadores) || 0]));
      if (tor) nomesTorneios = new Map(tor.map(x => [String(x.id), x.nome]));

    } catch (erro) {
      console.error('Erro ao carregar o ranking:', erro);
      if (!carregouUmaVez) {
        document.getElementById('carregandoRanking').classList.add('oculto');
        document.getElementById('erroCargaTexto').textContent = 'Não foi possível carregar o ranking. Confira a internet e tente de novo.';
        document.getElementById('erroCarga').classList.remove('oculto');
      }
      throw erro;
    }

    carregouUmaVez = true;
    document.getElementById('carregandoRanking').classList.add('oculto');
    document.getElementById('erroCarga').classList.add('oculto');

    const idSalvo = rankingAtual?.id ?? Number(new URLSearchParams(location.search).get('id'));

    rankingAtual = rankings.find(x => x.id === idSalvo) || rankings.find(x => x.ativo) || rankings[0] || null;

    renderizar();
  }

  // ---------- tela principal ----------

  function selecionarRanking(id) {
    rankingAtual = rankings.find(r => r.id === id) || null;
    history.replaceState(null, '', rankingAtual ? `?id=${rankingAtual.id}` : location.pathname);
    renderizar();
  }

  function renderizar() {

    document.getElementById('listaRankings').innerHTML = rankings.map(r => `
      <button class="chip-ranking ${rankingAtual && r.id === rankingAtual.id ? 'ativo' : ''}" data-click="selecionarRanking(${Number(r.id)})">
        ${escapeHtml(r.nome)}${r.ativo ? '' : '<span class="inativo-tag">(encerrado)</span>'}
      </button>
    `).join('');

    document.getElementById('semRanking').classList.toggle('oculto', rankings.length > 0);
    document.getElementById('areaRanking').classList.toggle('oculto', !rankingAtual);
    document.getElementById('btnTelaTV').classList.toggle('oculto', !rankingAtual);

    if (!rankingAtual) return;

    const meusVinculos = vinculos.filter(v => v.ranking_id === rankingAtual.id);
    const meusAjustes = ajustes.filter(a => a.ranking_id === rankingAtual.id);

    classificacaoAtual = montarClassificacaoRanking(rankingAtual, meusVinculos, resultados, meusAjustes, inscritosPorTorneio);
    posicoesAtuais = posicoesClassificacao(classificacaoAtual);

    document.getElementById('nomeRanking').textContent = rankingAtual.nome;

    const periodo = [rankingAtual.data_inicio, rankingAtual.data_fim]
      .map(d => d ? new Date(d + 'T00:00:00').toLocaleDateString('pt-BR') : '…')
      .join(' a ');

    const comClassificacao = new Set(resultados.map(r => String(r.torneio_id)));
    const semClassificacao = meusVinculos.filter(v => !comClassificacao.has(String(v.torneio_id))).length;
    const participacao = Number(rankingAtual.pontos_participacao) || 0;

    document.getElementById('resumoRanking').innerHTML = `
      ${rankingAtual.ativo ? '<span class="positivo">Ativo</span>' : '<span class="rk-encerrado">Encerrado</span>'}
      · Período: ${escapeHtml(periodo)}
      · ${meusVinculos.length} torneio(s)${semClassificacao ? ` <span class="tag-aviso">${semClassificacao} sem classificação</span>` : ''}
      · ${meusAjustes.length} ajuste(s) manual(is)<br>
      Pontos por torneio: ${formatarPontos(rankingAtual.pontos_base)} + ${formatarPontos(rankingAtual.pontos_por_jogador)} por jogador,
      distribuídos ${textoPercentuais(rankingAtual.percentuais)}
      ${participacao ? ` · +${formatarPontos(participacao)}${rankingAtual.participacao_tipo === 'percentual' ? '% do total' : ''} por participar` : ''}
    `;

    document.getElementById('podio').innerHTML = htmlPodio(classificacaoAtual, posicoesAtuais);

    const tabela = document.getElementById('tabelaRanking');

    if (classificacaoAtual.length === 0) {
      tabela.innerHTML = `<tr><td colspan="7" class="vazio-col">
        Ainda sem pontos. Vincule torneios em <strong>Torneios</strong> e preencha a <strong>Classificação</strong> de cada torneio no Diretor.
      </td></tr>`;
      return;
    }

    tabela.innerHTML = classificacaoAtual.map((l, i) => {
      const pos = posicoesAtuais[i];
      return `
        <tr class="linha-ranking" data-click="abrirDetalheJogadorRanking(${i})">
          <td class="pos-col"><span class="pos ${pos <= 3 ? 'pos-' + pos : ''}">${pos}</span></td>
          <td class="nome-col">${escapeHtml(l.jogador)}${l.pontosAjuste ? ` <span class="ch-badge" title="Inclui ajuste manual">${l.pontosAjuste > 0 ? '+' : ''}${formatarPontos(l.pontosAjuste)}</span>` : ''}</td>
          <td class="pontos-col">${formatarPontos(l.pontos)}</td>
          <td class="col-extra">${l.torneios}</td>
          <td>${l.vitorias}</td>
          <td class="col-extra">${l.premiados}</td>
          <td class="col-extra">${l.melhor ? l.melhor + 'º' : '-'}</td>
        </tr>
      `;
    }).join('');
  }

  // Pódio: o lugar (meio, esquerda, direita) segue a ordem da lista; a
  // posição e a cor seguem o empate (dois empatados em 1º: dois ouros).
  function htmlPodio(classificacao, posicoes) {
    return classificacao.slice(0, 3).map((l, i) => `
      <div class="podio-item podio-${i + 1} medalha-${posicoes[i]}">
        <span class="podio-pos">${posicoes[i]}º</span>
        <span class="podio-nome" title="${escapeHtml(l.jogador)}">${escapeHtml(l.jogador)}</span>
        <span class="podio-pontos"><strong>${formatarPontos(l.pontos)}</strong> pts</span>
      </div>
    `).join('');
  }

  function abrirDetalheJogadorRanking(i) {

    const l = classificacaoAtual[i];

    if (!l || !rankingAtual) return;

    document.getElementById('detRankingNome').textContent = `${l.jogador} — ${formatarPontos(l.pontos)} pts`;

    const ajustesJogador = ajustes.filter(a => a.ranking_id === rankingAtual.id && String(a.jogador_id) === String(l.jogadorId));

    document.getElementById('detRankingConteudo').innerHTML = `
      <h3>Torneios</h3>
      ${l.detalhes.length ? l.detalhes
        .slice()
        .sort((a, b) => b.pontos - a.pontos)
        .map(d => `
          <div class="linha-desfazer">
            <div class="linha-desfazer-info">
              <strong>${escapeHtml(nomeTorneio(d.torneio_id))}</strong>
              ${Number(d.posicao)}º de ${Number(d.jogadores)}
            </div>
            <div class="linha-desfazer-valor"><strong>${formatarPontos(d.pontos)} pts</strong></div>
          </div>
        `).join('') : '<p class="ch-vazio">Nenhum torneio.</p>'}
      ${ajustesJogador.length ? `
        <h3 class="rk-sub">Ajustes manuais</h3>
        ${ajustesJogador.map(a => `
          <div class="linha-desfazer">
            <div class="linha-desfazer-info">${escapeHtml(a.motivo || 'Sem motivo')}<br><span class="ch-data">${formatarDataHora(a.criado_em)}</span></div>
            <div class="linha-desfazer-valor"><strong>${Number(a.pontos) > 0 ? '+' : ''}${formatarPontos(a.pontos)} pts</strong></div>
          </div>
        `).join('')}
      ` : ''}
    `;

    document.getElementById('modalDetalheRanking').classList.add('aberto');
  }

  // ---------- link público / Tela da TV ----------
  // O código do link vai depois do "#": o navegador não manda essa parte para
  // o servidor do site (não fica nos registros de acesso).

  let linkModoTV = false;

  function urlLinkPublico(token, tv) {
    return new URL(`ranking-publico.html#t=${encodeURIComponent(token)}${tv ? '&tv=1' : ''}`, document.baseURI).href;
  }

  function abrirLinkPublico(tv) {

    if (!sessaoOk || !rankingAtual) return;

    linkModoTV = !!tv;

    const token = rankingAtual.token_publico;

    document.getElementById('linkTitulo').textContent = linkModoTV ? 'Tela da TV' : 'Link público';
    document.getElementById('linkTexto').textContent = linkModoTV
      ? 'Na TV, abra este link sem entrar no sistema: ele mostra só o placar, em tela grande, e não dá acesso a cadastros nem valores. Se este aparelho for o da TV, use "Abrir aqui e sair do sistema".'
      : 'Quem tiver o link vê só o placar deste ranking, sem login: o apelido do jogador (ou o primeiro nome com a inicial do sobrenome), a colocação em cada torneio e os pontos. Não mostra nome completo, CPF, telefone nem valores, e não dá acesso a mais nada do sistema.';
    document.getElementById('linkInativoTexto').textContent = linkModoTV
      ? 'A Tela da TV usa o link público do ranking, que ainda não foi criado.'
      : 'Este ranking ainda não tem link público.';

    document.getElementById('linkPublicoAtivo').classList.toggle('oculto', !token);
    document.getElementById('linkPublicoInativo').classList.toggle('oculto', !!token);
    document.getElementById('linkPublicoUrl').value = token ? urlLinkPublico(token, linkModoTV) : '';
    document.getElementById('btnCopiarLink').textContent = 'Copiar link';
    document.getElementById('btnAbrirTVSair').classList.toggle('oculto', !linkModoTV);
    document.getElementById('btnNovoLink').classList.toggle('oculto', linkModoTV);
    document.getElementById('btnDesativarLink').classList.toggle('oculto', linkModoTV);
    document.getElementById('linkNota').classList.toggle('oculto', linkModoTV);

    document.getElementById('modalLinkPublico').classList.add('aberto');
  }

  async function salvarTokenPublico(token) {

    const { data, error } = await client
      .from('rankings')
      .update({ token_publico: token })
      .eq('id', rankingAtual.id)
      .select(COLUNAS_RANKING)
      .single();

    if (error) {
      console.error(error);
      await mostrarAlerta('Não foi possível salvar o link público. Confira a internet e tente de novo.');
      return false;
    }

    rankingAtual = data;
    rankings = rankings.map(x => x.id === data.id ? data : x);
    return true;
  }

  async function gerarLinkPublico(trocar) {

    if (!sessaoOk || !rankingAtual) return;

    if (trocar && !await mostrarConfirm('Gerar um novo link? O link atual para de funcionar e quem tem ele vai precisar do novo.')) return;

    if (!travar('link')) return;
    try {
      if (await salvarTokenPublico(crypto.randomUUID())) abrirLinkPublico(linkModoTV);
    } finally {
      destravar('link');
    }
  }

  async function desativarLinkPublico() {

    if (!sessaoOk || !rankingAtual) return;

    if (!await mostrarConfirm('Desativar o link público? Quem tem o link (inclusive a Tela da TV) não vai mais conseguir ver o ranking.')) return;

    if (!travar('link')) return;
    try {
      if (await salvarTokenPublico(null)) abrirLinkPublico(linkModoTV);
    } finally {
      destravar('link');
    }
  }

  async function copiarLinkPublico() {

    const input = document.getElementById('linkPublicoUrl');

    try {
      await navigator.clipboard.writeText(input.value);
    } catch (e) {
      input.select();
      document.execCommand('copy');
    }

    document.getElementById('btnCopiarLink').textContent = 'Copiado ✓';
  }

  function abrirLinkPublicoNovaAba() {
    window.open(document.getElementById('linkPublicoUrl').value, '_blank', 'noopener');
  }

  // Aparelho da TV: sai do sistema só neste aparelho (os outros continuam
  // entrados) e abre o placar. Assim ninguém acessa os cadastros pela TV.
  async function abrirTVESair() {

    const url = document.getElementById('linkPublicoUrl').value;

    if (!url) return;

    if (!await mostrarConfirm('Sair do sistema neste aparelho e abrir a Tela da TV? Para voltar a usar o sistema aqui, será preciso entrar de novo.')) return;

    try {
      await client.auth.signOut({ scope: 'local' });
    } catch (e) {
      console.error('Falha ao sair:', e);
    }

    location.replace(url);
  }

  // ---------- configurar ranking ----------

  function configurarRankingAtual() {
    abrirFormRanking(rankingAtual);
  }

  function abrirFormRanking(ranking = null) {

    if (!sessaoOk) return;

    rankingEditando = ranking;

    document.getElementById('formRankingTitulo').textContent = ranking ? 'Configurar ranking' : 'Novo ranking';
    document.getElementById('rNome').value = ranking?.nome || '';
    document.getElementById('rInicio').value = ranking?.data_inicio || '';
    document.getElementById('rFim').value = ranking?.data_fim || '';
    document.getElementById('rBase').value = ranking ? ranking.pontos_base : 100;
    document.getElementById('rPorJogador').value = ranking ? ranking.pontos_por_jogador : 10;
    document.getElementById('rParticipacao').value = ranking ? ranking.pontos_participacao : 0;
    document.getElementById('rParticipacaoTipo').value = ranking?.participacao_tipo === 'percentual' ? 'percentual' : 'pontos';
    document.getElementById('rAtivo').checked = ranking ? ranking.ativo : true;
    document.getElementById('rPercentuais').value = textoCampoPercentuais(ranking?.percentuais || PERCENTUAIS_PADRAO);
    document.getElementById('btnExcluirRanking').classList.toggle('oculto', !ranking);

    atualizarPreviaPontos();

    document.getElementById('modalFormRanking').classList.add('aberto');
  }

  // Lista → texto do campo: com decimais, separa por ";" (a vírgula vira decimal).
  function textoCampoPercentuais(lista) {
    const nums = (Array.isArray(lista) ? lista : []).map(Number).filter(Number.isFinite);
    const temDecimal = nums.some(n => !Number.isInteger(n));
    return temDecimal
      ? nums.map(n => String(n).replace('.', ',')).join('; ')
      : nums.join(', ');
  }

  function numeroCampo(id) {
    const texto = document.getElementById(id).value.trim();
    return texto === '' ? 0 : Number(texto);
  }

  function rankingDoFormulario() {
    return {
      nome: document.getElementById('rNome').value.trim(),
      data_inicio: document.getElementById('rInicio').value || null,
      data_fim: document.getElementById('rFim').value || null,
      ativo: document.getElementById('rAtivo').checked,
      pontos_base: numeroCampo('rBase'),
      pontos_por_jogador: numeroCampo('rPorJogador'),
      pontos_participacao: numeroCampo('rParticipacao'),
      participacao_tipo: document.getElementById('rParticipacaoTipo').value,
      percentuais: lerPercentuais(document.getElementById('rPercentuais').value)
    };
  }

  // Mesmas regras do banco (sql/029). Devolve o problema ou null.
  function problemaRanking(r) {
    if (!r.nome) return 'Informe o nome do ranking.';
    if (r.percentuais.length === 0) return 'Informe a distribuição por posição (ex.: 30, 20, 15, 10...).';
    if (r.percentuais.length > 200) return 'A distribuição pode ter no máximo 200 posições.';
    if (!r.percentuais.every(percentualValido)) return 'Confira a distribuição por posição: só números maiores que zero e até 100. Com decimais, separe as posições com ponto e vírgula (12,5; 7,5).';
    for (const [campo, texto] of [['pontos_base', 'Pontos base'], ['pontos_por_jogador', 'Pontos extras por jogador'], ['pontos_participacao', 'Pontos por participar']]) {
      if (!Number.isFinite(r[campo]) || r[campo] < 0 || r[campo] > 1000000) return `${texto}: informe um número de 0 a 1.000.000.`;
    }
    if (r.participacao_tipo === 'percentual' && r.pontos_participacao > 100) return 'Pontos por participar em %: no máximo 100%.';
    if (r.data_inicio && r.data_fim && r.data_fim < r.data_inicio) return 'O fim do período não pode ser antes do início.';
    return null;
  }

  function atualizarPreviaPontos() {

    const r = rankingDoFormulario();
    const validos = r.percentuais.filter(percentualValido);
    const soma = validos.reduce((s, p) => s + p, 0);
    const comValidos = { ...r, percentuais: validos };

    const exemplo = n => {
      const c = calcularPontosTorneio(comValidos, n, 0);
      return `<strong>${n} jogadores</strong>: total ${formatarPontos(c.total)} → ${c.porPosicao.slice(0, 5).map((p, i) => `${i + 1}º ${formatarPontos(p)}`).join(', ')}${c.porPosicao.length > 5 ? '...' : ''}${c.participacao ? ` · +${formatarPontos(c.participacao)} por participar` : ''}`;
    };

    const somaOk = Math.abs(soma - 100) < 0.01;
    const invalidos = r.percentuais.length - validos.length;

    document.getElementById('previaPontos').innerHTML = `
      ${exemplo(10)}<br>${exemplo(30)}<br>
      <span class="${somaOk ? 'rk-soma-ok' : 'rk-soma-aviso'}">
        Soma dos percentuais: ${soma.toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%${somaOk ? ' ✓' : ' (o normal é 100%)'}
      </span>
      ${invalidos ? `<br><span class="negativo">${invalidos} item(ns) da distribuição não é número entre 0 e 100.</span>` : ''}
    `;
  }

  ['rBase', 'rPorJogador', 'rParticipacao', 'rParticipacaoTipo', 'rPercentuais'].forEach(id =>
    ['input', 'change'].forEach(ev => document.getElementById(id).addEventListener(ev, atualizarPreviaPontos))
  );

  // Recusa do banco (regras do sql/029) em português.
  function mensagemErroRanking(error, padrao) {
    const texto = String(error?.message || '');
    if (/rankings_percentuais_validos/.test(texto)) return 'Confira a distribuição por posição: só números maiores que zero e até 100.';
    if (/rankings_valores_validos/.test(texto)) return 'Confira os pontos (sem número negativo, participação em % até 100) e o período (fim não antes do início).';
    return mensagemErroBanco(error, padrao);
  }

  async function salvarRanking() {

    if (!sessaoOk) return;

    const dados = rankingDoFormulario();
    const problema = problemaRanking(dados);

    if (problema) {
      await mostrarAlerta(problema);
      return;
    }

    const btn = document.getElementById('btnSalvarRanking');
    if (!travar('ranking', btn)) return;

    try {

      const consulta = rankingEditando
        ? client.from('rankings').update(dados).eq('id', rankingEditando.id).select(COLUNAS_RANKING).single()
        : client.from('rankings').insert([dados]).select(COLUNAS_RANKING).single();

      const { data, error } = await consulta;

      if (error) {
        console.error(error);
        await mostrarAlerta(mensagemErroRanking(error, 'Não foi possível salvar o ranking. Confira a internet e tente de novo.'));
        return;
      }

      fecharModal('modalFormRanking');

      rankingAtual = data;
      await carregarDados();
      selecionarRanking(data.id);

    } finally {
      destravar('ranking', btn);
    }
  }

  async function excluirRanking() {

    if (!sessaoOk || !rankingEditando) return;

    if (!await mostrarConfirm(`Excluir o ranking "${rankingEditando.nome}"? Os vínculos e ajustes dele também serão apagados. As classificações dos torneios continuam.`)) return;

    const btn = document.getElementById('btnExcluirRanking');
    if (!travar('ranking', btn)) return;

    try {

      const { error } = await client.from('rankings').delete().eq('id', rankingEditando.id);

      if (error) {
        console.error(error);
        await mostrarAlerta('Não foi possível excluir o ranking. Confira a internet e tente de novo.');
        return;
      }

      fecharModal('modalFormRanking');
      rankingAtual = null;
      await carregarDados();

    } finally {
      destravar('ranking', btn);
    }
  }

  // ---------- torneios do ranking ----------

  async function abrirVinculos() {

    if (!sessaoOk || !rankingAtual) return;

    const pedido = ++pedidoJanelaTorneios;
    const lista = document.getElementById('listaVinculos');
    const btn = document.getElementById('btnSalvarVinculos');

    vinculosEsperados = vinculos
      .filter(v => v.ranking_id === rankingAtual.id)
      .map(v => ({ torneio_id: Number(v.torneio_id), ajuste: Number(v.ajuste_pontos) || 0 }));
    torneiosDaJanela = null;
    btn.disabled = true;
    lista.innerHTML = '<p class="ch-dica">Carregando torneios...</p>';
    document.getElementById('modalVinculos').classList.add('aberto');

    let torneios, contagem, totais;

    try {
      [torneios, contagem, totais] = await Promise.all([
        buscarTodas(() => client.from('torneios').select('id,nome,status,criado_em').order('id', { ascending: false })),
        buscarTodas(() => client.from('torneio_resultados').select('id,torneio_id').order('id', { ascending: true })),
        buscarTodas(() => client.from('torneios_totais').select('torneio_id,jogadores').order('torneio_id', { ascending: true }))
      ]);
    } catch (erro) {
      console.error(erro);
      if (pedido !== pedidoJanelaTorneios) return;
      // Sem a lista não dá para salvar: "Salvar" com a lista vazia desmarcaria tudo.
      lista.innerHTML = '<p class="negativo">Não foi possível carregar a lista de torneios.</p><button class="btn-gray" data-click="abrirVinculos()">Tentar de novo</button>';
      return;
    }

    if (pedido !== pedidoJanelaTorneios) return;

    const classificados = new Map();
    contagem.forEach(r => classificados.set(String(r.torneio_id), (classificados.get(String(r.torneio_id)) || 0) + 1));
    const inscritos = new Map(totais.map(x => [String(x.torneio_id), Number(x.jogadores) || 0]));
    const meus = new Map(vinculosEsperados.map(v => [String(v.torneio_id), v]));

    torneiosDaJanela = torneios;

    lista.innerHTML = torneios.length ? torneios.map(t => {

      const v = meus.get(String(t.id));
      const qtd = classificados.get(String(t.id)) || 0;
      const jogadores = Math.max(inscritos.get(String(t.id)) || 0, qtd);
      const calc = calcularPontosTorneio(rankingAtual, jogadores, v?.ajuste || 0);
      const id = Number(t.id);

      return `
        <div class="linha-vinculo">
          <label class="rk-vinculo-marca">
            <input type="checkbox" class="vinc-check" data-torneio="${id}" ${v ? 'checked' : ''} aria-label="${escapeHtml(t.nome)} conta no ranking">
            <span class="info">
              <strong>${escapeHtml(t.nome)}</strong>
              ${formatarDataHora(t.criado_em)} · ${t.status === 'encerrado' ? 'encerrado' : 'em andamento'} ·
              ${qtd ? `${jogadores} jogadores · ${qtd} classificados · ${formatarPontos(calc.total)} pts no total` : '<span class="tag-aviso">sem classificação</span>'}
            </span>
          </label>
          <input type="number" class="vinc-ajuste" data-torneio="${id}" value="${v && v.ajuste ? Number(v.ajuste) : ''}" placeholder="Ajuste ±" step="1" title="Pontos a mais ou a menos no total deste torneio" aria-label="Ajuste de pontos de ${escapeHtml(t.nome)}">
        </div>
      `;
    }).join('') : '<p class="ch-vazio">Nenhum torneio cadastrado.</p>';

    btn.disabled = false;
  }

  async function salvarVinculos() {

    if (!sessaoOk || !rankingAtual || !torneiosDaJanela || !vinculosEsperados) return;

    const marcados = [];

    for (const c of document.querySelectorAll('#listaVinculos .vinc-check')) {
      if (!c.checked) continue;
      const torneioId = Number(c.dataset.torneio);
      const texto = document.querySelector(`#listaVinculos .vinc-ajuste[data-torneio="${torneioId}"]`).value.trim();
      const ajuste = texto === '' ? 0 : Number(texto);
      if (!Number.isInteger(ajuste) || Math.abs(ajuste) > MAX_AJUSTE_TORNEIO) {
        await mostrarAlerta('Ajuste de torneio inválido: use um número inteiro de -1.000.000 a 1.000.000 (ou deixe vazio).');
        return;
      }
      marcados.push({ torneio_id: torneioId, ajuste });
    }

    // Vínculo de um torneio que não apareceu na lista continua como estava.
    const naLista = new Set(torneiosDaJanela.map(t => Number(t.id)));
    vinculosEsperados.filter(v => !naLista.has(v.torneio_id)).forEach(v => marcados.push(v));

    const btn = document.getElementById('btnSalvarVinculos');
    if (!travar('vinculos', btn)) return;

    try {

      const { error } = await client.rpc('salvar_torneios_ranking', {
        p_ranking_id: rankingAtual.id,
        p_vinculos: marcados,
        p_esperado: vinculosEsperados
      });

      if (error) throw error;

      fecharModal('modalVinculos');
      await carregarDados();

    } catch (erro) {
      console.error(erro);
      await mostrarAlerta(mensagemErroBanco(erro, 'Não foi possível salvar os torneios do ranking. Confira a internet e tente de novo.'));
    } finally {
      destravar('vinculos', btn);
    }
  }

  // ---------- ajustes manuais ----------

  async function abrirAjustes() {

    if (!sessaoOk || !rankingAtual) return;

    const select = document.getElementById('ajJogador');

    chaveAjuste = null;
    document.getElementById('ajPontos').value = '';
    document.getElementById('ajMotivo').value = '';
    select.innerHTML = '<option value="">Carregando jogadores...</option>';
    renderizarAjustes();
    document.getElementById('modalAjustes').classList.add('aberto');

    try {
      jogadoresAjuste = await buscarTodas(() => client.from('jogadores').select('id,nome,ativo').order('id', { ascending: true }));
    } catch (erro) {
      console.error(erro);
      select.innerHTML = '<option value="">Não foi possível carregar os jogadores</option>';
      return;
    }

    // Quem já está no ranking + jogadores ativos.
    const nomes = new Map(jogadoresAjuste.filter(j => j.ativo !== false).map(j => [String(j.id), j.nome]));
    classificacaoAtual.forEach(l => { if (l.jogadorId != null) nomes.set(String(l.jogadorId), l.jogador); });

    const opcoes = Array.from(nomes.entries()).sort((a, b) => String(a[1]).localeCompare(String(b[1]), 'pt-BR'));

    select.innerHTML = '<option value="">Selecione o jogador</option>'
      + opcoes.map(([id, nome]) => `<option value="${escapeHtml(id)}">${escapeHtml(nome)}</option>`).join('');
  }

  // Mudou o jogador, os pontos ou o motivo: é outro ajuste (outra chave).
  ['ajJogador', 'ajPontos', 'ajMotivo'].forEach(id =>
    document.getElementById(id).addEventListener('input', () => { chaveAjuste = null; })
  );

  function renderizarAjustes() {

    if (!rankingAtual) return;

    const meus = ajustes.filter(a => a.ranking_id === rankingAtual.id);

    document.getElementById('listaAjustes').innerHTML = meus.length ? meus.map(a => `
      <div class="linha-desfazer">
        <div class="linha-desfazer-info">
          <strong>${escapeHtml(a.jogador)}</strong>
          ${escapeHtml(a.motivo || 'Sem motivo')}<br>
          <span class="ch-data">${formatarDataHora(a.criado_em)}</span>
        </div>
        <div class="linha-desfazer-valor">
          <strong class="${Number(a.pontos) >= 0 ? 'positivo' : 'negativo'}">${Number(a.pontos) > 0 ? '+' : ''}${formatarPontos(a.pontos)}</strong>
          <button class="btn-red" data-click="removerAjuste(${Number(a.id)}, this)">Remover</button>
        </div>
      </div>
    `).join('') : '<p class="ch-vazio">Nenhum ajuste neste ranking.</p>';
  }

  async function adicionarAjuste() {

    if (!sessaoOk || !rankingAtual) return;

    const jogadorId = Number(document.getElementById('ajJogador').value);
    const textoPontos = document.getElementById('ajPontos').value.trim();
    const pontos = Number(textoPontos);
    const motivo = document.getElementById('ajMotivo').value.trim();

    if (!jogadorId) {
      await mostrarAlerta('Escolha o jogador.');
      return;
    }

    if (!textoPontos || !Number.isInteger(pontos) || pontos === 0 || Math.abs(pontos) > MAX_PONTOS_AJUSTE) {
      await mostrarAlerta('Informe os pontos: número inteiro diferente de zero, de -100.000 a 100.000 (positivo soma, negativo tira).');
      return;
    }

    const btn = document.getElementById('btnAdicionarAjuste');
    if (!travar('ajuste', btn)) return;

    chaveAjuste = chaveAjuste || gerarChaveOperacao();

    try {

      const { error } = await client.rpc('lancar_ajuste_ranking', {
        p_ranking_id: rankingAtual.id,
        p_jogador_id: jogadorId,
        p_pontos: pontos,
        p_motivo: motivo || null,
        p_chave: chaveAjuste
      });

      if (error) throw error;

      chaveAjuste = null;
      document.getElementById('ajPontos').value = '';
      document.getElementById('ajMotivo').value = '';

      await carregarDados();
      renderizarAjustes();

    } catch (erro) {
      console.error(erro);
      if (erroDeRede(erro)) {
        // Mesma chave no "tentar de novo": o banco não lança duas vezes.
        await mostrarAlerta('Sem resposta do servidor. Confira a internet e toque em "Adicionar ajuste" de novo: o ajuste não será lançado duas vezes.');
      } else {
        chaveAjuste = null;
        await mostrarAlerta(mensagemErroBanco(erro, 'Não foi possível adicionar o ajuste. Tente de novo.'));
      }
    } finally {
      destravar('ajuste', btn);
    }
  }

  async function removerAjuste(id, botao) {

    if (!sessaoOk) return;

    if (!await mostrarConfirm('Remover este ajuste?')) return;

    if (!travar('remover-' + id, botao)) return;

    try {

      const { error } = await client.from('ranking_ajustes').delete().eq('id', id);

      if (error) {
        console.error(error);
        await mostrarAlerta('Não foi possível remover o ajuste. Confira a internet e tente de novo.');
        return;
      }

      await carregarDados();
      renderizarAjustes();

    } finally {
      destravar('remover-' + id, botao);
    }
  }

  // ---------- início ----------

  (async function inicializar() {

    const { data } = await client.auth.getSession();

    if (!data.session) {
      window.location.href = 'login.html?redirect=' + encodeURIComponent('rankings.html' + location.search);
      return;
    }

    sessaoOk = true;
    document.getElementById('btnNovoRanking').disabled = false;

    // Uma carga só ao abrir: usa a que o Realtime faz ao conectar (js/comum.js).
    // Não ouve "torneios": o relógio grava nela a cada nível e recarregaria tudo.
    await iniciarRealtimeComCarga({
      nome: 'ranking-realtime',
      tabelas: ['rankings', 'ranking_torneios', 'ranking_ajustes', 'torneio_resultados'],
      aoMudar: tabelas => carregarDados(tabelas),
      cargaInicial: () => carregarDados()
    });
  })();

