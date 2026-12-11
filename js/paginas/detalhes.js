// Código da página detalhes.html (fora do HTML por causa da política de segurança CSP).

  // ---------------------------------------------------------------------------
  // Tela da TV: fica aberta por horas. Regras desta tela (auditoria do Bloco 5):
  // - o relógio usa a hora do servidor (agora_servidor), não a do aparelho;
  // - o nível só avança pela função avancar_nivel_torneio do banco, que
  //   confere o tempo com a hora dele (sql/026);
  // - falha de rede nunca apaga a tela: ela continua com os últimos dados,
  //   mostra "Reconectando..." / "Erro ao atualizar" no canto e tenta de novo;
  // - cada carga busca tudo antes de trocar o que está na tela (nada de
  //   nome de um torneio com o prêmio de outro);
  // - "ao vivo" só do torneio atual (iniciarRealtimeRobusto, js/comum.js).
  // ---------------------------------------------------------------------------

  let torneioAtual = null;
  let valoresTorneio = [];
  let movimentacoesTorneio = [];
  let resultadosTorneio = []; // colocações/eliminações (torneio_resultados)
  let estruturaPremiacao = null; // só a do torneio atual
  let estruturaBlinds = null;    // só a do torneio atual
  let idTorneioCarregadoTv = null;
  let dadosCompletos = false;    // a tela tem todos os dados do torneio atual

  client.auth.onAuthStateChange((event, session) => {

    if (!session) {
      window.location.href = `login.html?redirect=${encodeURIComponent(window.location.href)}`;
    }
  });

  async function exigirSessaoOuRedirecionar() {

    const { data } = await client.auth.getSession();

    if (!data.session) {
      window.location.href = `login.html?redirect=${encodeURIComponent(window.location.href)}`;
      return false;
    }

    return true;
  }

  // ---- Hora do servidor ----
  // diferença = hora do banco − hora do aparelho, medida no meio da ida e volta.

  let diferencaServidorMs = 0;
  let horaSincronizadaEm = 0;

  function agoraServidorMs() {
    return Date.now() + diferencaServidorMs;
  }

  function ajustarDiferencaServidor(horaServidor, inicio, fim) {
    const servidor = new Date(horaServidor).getTime();
    // Resposta lenta demais não serve para medir a diferença.
    if (!Number.isFinite(servidor) || fim - inicio > 5000) return;
    diferencaServidorMs = servidor - (inicio + fim) / 2;
    horaSincronizadaEm = Date.now();
  }

  async function sincronizarHoraServidor() {

    try {
      const inicio = Date.now();
      const { data, error } = await client.rpc('agora_servidor');
      const fim = Date.now();

      if (error) {
        console.error('Erro ao ler a hora do servidor:', error);
        return;
      }

      ajustarDiferencaServidor(data, inicio, fim);
    } catch (erro) {
      console.error('Erro ao ler a hora do servidor:', erro);
    }
  }

  // ---- Tela cheia (botão ⛶, tecla F ou duplo clique no relógio) ----

  function alternarTelaCheiaTV() {

    const el = document.documentElement;
    const emTelaCheia = document.fullscreenElement || document.webkitFullscreenElement;

    if (emTelaCheia) {
      (document.exitFullscreen || document.webkitExitFullscreen).call(document);
      return;
    }

    const pedir = el.requestFullscreen || el.webkitRequestFullscreen;

    if (pedir) {
      Promise.resolve(pedir.call(el)).catch(() => document.body.classList.toggle('tela-cheia'));
    } else {
      // iPhone não tem tela cheia de verdade: só esconde a barra de cima.
      document.body.classList.toggle('tela-cheia');
    }
  }

  function aoMudarTelaCheia() {
    const ativo = !!(document.fullscreenElement || document.webkitFullscreenElement);
    document.body.classList.toggle('tela-cheia', ativo);
  }

  document.addEventListener('fullscreenchange', aoMudarTelaCheia);
  document.addEventListener('webkitfullscreenchange', aoMudarTelaCheia);

  document.addEventListener('keydown', e => {
    const seletorAberto = document.getElementById('tvSeletor').classList.contains('aberto');
    if ((e.key === 'f' || e.key === 'F') && !e.ctrlKey && !e.metaKey && !seletorAberto && !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) {
      alternarTelaCheiaTV();
    }
    if (e.key === 'Escape' && document.body.classList.contains('tela-cheia') && !document.fullscreenElement) {
      document.body.classList.remove('tela-cheia');
    }
  });

  document.getElementById('tvContador').addEventListener('dblclick', alternarTelaCheiaTV);

  // Em tela cheia, o cursor some depois de 3 s parado.
  let timerCursorTV = null;

  document.addEventListener('mousemove', () => {
    document.body.classList.remove('cursor-oculto');
    clearTimeout(timerCursorTV);
    timerCursorTV = setTimeout(() => document.body.classList.add('cursor-oculto'), 3000);
  });

  // ---- Torneio desta tela: automático ou fixo ----
  // Automático: mostra o torneio aberto no Diretor (troca quando ele troca).
  // Fixo: mostra sempre o torneio escolhido aqui, salvo neste aparelho.

  const CHAVE_TORNEIO_FIXO = 'rpgPokerTvTorneioFixo';

  function lerTorneioFixo() {
    try {
      const valor = localStorage.getItem(CHAVE_TORNEIO_FIXO);
      return valor ? valor : null;
    } catch (e) {
      return null; // navegador sem storage: fica no automático
    }
  }

  function gravarTorneioFixo(id) {
    try {
      if (id === null) localStorage.removeItem(CHAVE_TORNEIO_FIXO);
      else localStorage.setItem(CHAVE_TORNEIO_FIXO, String(id));
    } catch (e) {
      // Navegador sem storage: o botão continua mostrando "Automático".
      console.error('Não foi possível salvar o torneio desta tela:', e);
    }
    atualizarBotaoTorneio();
  }

  function atualizarBotaoTorneio() {
    const fixo = lerTorneioFixo() !== null;
    const botao = document.getElementById('btnTorneioTV');
    botao.dataset.fixo = fixo ? '1' : '0';
    document.getElementById('btnTorneioTVTexto').textContent = fixo ? 'Fixo' : 'Automático';
    botao.title = fixo
      ? 'Torneio fixo nesta tela. Clique para trocar.'
      : 'Mostrando o torneio aberto no Diretor. Clique para fixar um torneio.';
  }

  function criarOpcaoTorneio({ titulo, detalhe, escolhida, aoEscolher }) {

    const botao = document.createElement('button');
    botao.type = 'button';
    botao.className = 'tv-opcao' + (escolhida ? ' escolhida' : '');
    if (escolhida) botao.setAttribute('aria-current', 'true');

    const nome = document.createElement('span');
    nome.textContent = titulo;
    botao.append(nome);

    if (detalhe) {
      const sub = document.createElement('span');
      sub.className = 'tv-opcao-detalhe';
      sub.textContent = detalhe;
      botao.append(sub);
    }

    botao.addEventListener('click', aoEscolher);
    return botao;
  }

  function avisoSeletor(texto) {
    const aviso = document.createElement('div');
    aviso.className = 'tv-seletor-aviso';
    aviso.textContent = texto;
    return aviso;
  }

  function grupoSeletor(texto) {
    const grupo = document.createElement('div');
    grupo.className = 'tv-seletor-grupo';
    grupo.textContent = texto;
    return grupo;
  }

  function formatarDataCurta(valor) {
    if (!valor) return '';
    return new Date(valor).toLocaleDateString('pt-BR', { timeZone: FUSO_CLUBE, day: '2-digit', month: '2-digit', year: 'numeric' });
  }

  let cargaSeletor = 0;

  async function abrirSeletorTorneio() {

    const lista = document.getElementById('tvSeletorLista');
    const carga = ++cargaSeletor;

    lista.textContent = '';
    lista.append(avisoSeletor('Carregando torneios...'));
    document.getElementById('tvSeletor').classList.add('aberto');

    let torneios;

    try {
      // Os abertos e os 10 últimos encerrados (status vazio = aberto).
      const [abertos, encerrados] = await Promise.all([
        client.from('torneios').select('id,nome,status,criado_em')
          .or('status.is.null,status.neq.encerrado')
          .order('criado_em', { ascending: false }),
        client.from('torneios').select('id,nome,status,criado_em')
          .eq('status', 'encerrado')
          .order('criado_em', { ascending: false })
          .limit(10)
      ]);
      if (abertos.error || encerrados.error) throw abertos.error || encerrados.error;
      torneios = { abertos: abertos.data || [], encerrados: encerrados.data || [] };
    } catch (erro) {
      console.error('Erro ao listar os torneios:', erro);
      if (carga !== cargaSeletor) return;
      lista.textContent = '';
      lista.append(avisoSeletor('Não foi possível carregar os torneios. Feche e tente de novo.'));
      return;
    }

    if (carga !== cargaSeletor) return; // fecharam e abriram de novo

    const fixo = lerTorneioFixo();

    lista.textContent = '';
    lista.append(criarOpcaoTorneio({
      titulo: 'Automático',
      detalhe: 'Segue o torneio aberto no Diretor',
      escolhida: fixo === null,
      aoEscolher: () => escolherTorneio(null)
    }));

    const opcao = t => criarOpcaoTorneio({
      titulo: t.nome || `Torneio ${t.id}`,
      detalhe: [t.status === 'encerrado' ? 'Encerrado' : 'Em aberto', formatarDataCurta(t.criado_em)].filter(Boolean).join(' · '),
      escolhida: fixo !== null && String(t.id) === fixo,
      aoEscolher: () => escolherTorneio(t.id)
    });

    lista.append(grupoSeletor('Torneios em aberto'));
    if (torneios.abertos.length === 0) lista.append(avisoSeletor('Nenhum torneio em aberto.'));
    else lista.append(...torneios.abertos.map(opcao));

    if (torneios.encerrados.length > 0) {
      lista.append(grupoSeletor('Encerrados recentes'));
      lista.append(...torneios.encerrados.map(opcao));
    }

    lista.querySelector('.tv-opcao.escolhida')?.focus();
  }

  function fecharSeletorTorneio() {
    cargaSeletor += 1;
    document.getElementById('tvSeletor').classList.remove('aberto');
  }

  function escolherTorneio(id) {
    fecharSeletorTorneio();
    if (String(id) === String(lerTorneioFixo())) return;
    gravarTorneioFixo(id);
    pedirCarga().catch(() => {}); // erro: pedirCarga já tenta de novo sozinha
  }

  document.getElementById('btnTorneioTV').addEventListener('click', abrirSeletorTorneio);
  document.getElementById('btnFecharSeletorTV').addEventListener('click', fecharSeletorTorneio);
  document.getElementById('tvSeletor').addEventListener('click', e => {
    if (e.target.id === 'tvSeletor') fecharSeletorTorneio(); // tocou fora da caixa
  });
  atualizarBotaoTorneio();

  // ---- Formatação ----

  function formatarTempoRelogio(segundos) {

    const s = Math.max(Math.floor(segundos), 0);
    const min = Math.floor(s / 60);
    const seg = s % 60;

    return `${String(min).padStart(2, '0')}:${String(seg).padStart(2, '0')}`;
  }

  function formatarMoedaSemZeros(valor) {

    const centavos = paraCentavos(valor);

    return deCentavos(centavos).toLocaleString('pt-BR', {
      style: 'currency',
      currency: 'BRL',
      minimumFractionDigits: centavos % 100 === 0 ? 0 : 2
    });
  }

  function formatarTempoDecorrido(segundos) {

    const s = Math.max(Math.floor(segundos), 0);
    const h = Math.floor(s / 3600);
    const min = Math.floor((s % 3600) / 60);

    return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
  }

  // Níveis da estrutura de blinds do torneio atual ([] se não carregou ou não tem).
  function niveisDoTorneio() {

    if (!torneioAtual || !estruturaBlinds) return [];
    if (String(estruturaBlinds.id) !== String(torneioAtual.estrutura_blinds_id)) return [];

    return Array.isArray(estruturaBlinds.niveis) ? estruturaBlinds.niveis : [];
  }

  // ---- Carga dos dados ----
  // Numa mudança avisada pelo Realtime busca de novo só as tabelas que
  // mudaram; ao abrir, ao reconectar e na garantia de 5 min, busca tudo.
  // Busca tudo primeiro e só então troca o que está na tela: se uma consulta
  // falha, a tela continua inteira com os dados anteriores.

  // Qual torneio mostrar: o fixo desta tela ou, no automático, o que está
  // aberto no Diretor (configuracoes.torneio_atual_id).
  async function idTorneioDaTela() {

    const fixo = lerTorneioFixo();

    if (fixo !== null) return fixo;

    const { data: configuracaoDB, error: erroConfig } = await client
      .from('configuracoes')
      .select('torneio_atual_id')
      .eq('id', 1)
      .maybeSingle();

    if (erroConfig) throw erroConfig;

    return configuracaoDB?.torneio_atual_id ?? null;
  }

  async function carregarDados(tabelas) {

    const torneioFixo = lerTorneioFixo();
    const torneioId = await idTorneioDaTela();

    if (torneioId === null) {
      aplicarSemTorneio();
      return;
    }

    const trocouTorneio = String(torneioId) !== String(idTorneioCarregadoTv);
    const completa = !tabelas || trocouTorneio || !dadosCompletos;
    const mudou = tabela => completa || tabelas.has(tabela);

    const { data: torneioDB, error: erroTorneio } = await client
      .from('torneios')
      .select('*')
      .eq('id', torneioId)
      .maybeSingle();

    if (erroTorneio) throw erroTorneio;

    if (!torneioDB) {
      if (torneioFixo !== null) {
        // O torneio fixo foi excluído: a tela volta para o automático.
        gravarTorneioFixo(null);
        return carregarDados();
      }
      // O torneio atual foi excluído.
      aplicarSemTorneio();
      return;
    }

    const novo = {
      valores: valoresTorneio,
      movimentacoes: movimentacoesTorneio,
      resultados: resultadosTorneio,
      premiacao: estruturaPremiacao,
      blinds: estruturaBlinds
    };

    const tarefas = [];

    if (mudou('torneio_valores')) {
      tarefas.push((async () => {
        const { data, error } = await client
          .from('torneio_valores')
          .select('tipo,valor_total,fichas')
          .eq('torneio_id', torneioId);
        if (error) throw error;
        novo.valores = data || [];
      })());
    }

    if (mudou('movimentacoes')) {
      // Só as colunas que a TV usa (contagem, fichas e prêmio), sem o limite
      // de 1000 linhas.
      tarefas.push((async () => {
        novo.movimentacoes = await buscarTodasPorId(() => client
          .from('movimentacoes')
          .select('id,jogador,tipo,tipo_registro,valor_prize,nivel_relogio')
          .eq('torneio_id', torneioId));
      })());
    }

    if (mudou('torneio_resultados')) {
      tarefas.push((async () => {
        const { data, error } = await client
          .from('torneio_resultados')
          .select('jogador,posicao')
          .eq('torneio_id', String(torneioId));
        if (error) throw error;
        novo.resultados = data || [];
      })());
    }

    // Só a estrutura do torneio (antes baixava todas as estruturas do clube).
    const idBlinds = torneioDB.estrutura_blinds_id ?? null;

    if (mudou('estruturas_blinds') || String(estruturaBlinds?.id ?? null) !== String(idBlinds)) {
      tarefas.push((async () => {
        if (idBlinds === null) { novo.blinds = null; return; }
        const { data, error } = await client
          .from('estruturas_blinds')
          .select('id,niveis')
          .eq('id', idBlinds)
          .maybeSingle();
        if (error) throw error;
        novo.blinds = data || null;
      })());
    }

    const idPremiacao = torneioDB.premiacao_estrutura_id ?? null;

    if (mudou('premiacao_estruturas') || String(estruturaPremiacao?.id ?? null) !== String(idPremiacao)) {
      tarefas.push((async () => {
        if (idPremiacao === null) { novo.premiacao = null; return; }
        const { data, error } = await client
          .from('premiacao_estruturas')
          .select('id,percentuais')
          .eq('id', idPremiacao)
          .maybeSingle();
        if (error) throw error;
        novo.premiacao = data || null;
      })());
    }

    await Promise.all(tarefas);

    // Tudo chegou: agora sim troca o que está na tela.
    torneioAtual = torneioDB;
    valoresTorneio = novo.valores;
    movimentacoesTorneio = novo.movimentacoes;
    resultadosTorneio = novo.resultados;
    estruturaBlinds = novo.blinds;
    estruturaPremiacao = novo.premiacao;
    idTorneioCarregadoTv = torneioId;
    dadosCompletos = true;

    renderizarDados();
    atualizarAssinaturas();
  }

  function aplicarSemTorneio() {

    torneioAtual = null;
    valoresTorneio = [];
    movimentacoesTorneio = [];
    resultadosTorneio = [];
    estruturaBlinds = null;
    estruturaPremiacao = null;
    idTorneioCarregadoTv = null;
    dadosCompletos = false;

    renderizarDados();
    atualizarAssinaturas();
  }

  // Pedidos de carga: um de cada vez (executarSerial, js/comum.js), juntando
  // as tabelas pedidas enquanto outra carga roda. Falhou: tenta de novo com
  // espera crescente, sem apagar a tela.
  const ESPERAS_NOVA_TENTATIVA = [5000, 10000, 30000, 60000];

  let pedidoCompleto = false;
  let pedidoTabelas = new Set();
  let falhasCarga = 0;
  let timerNovaTentativa = null;
  let ultimaCargaCompletaEm = 0;

  function pedirCarga(tabelas) {

    if (!tabelas) pedidoCompleto = true;
    else tabelas.forEach(t => pedidoTabelas.add(t));

    return executarSerial('tv', async () => {

      const completa = pedidoCompleto;
      const pedido = completa ? undefined : pedidoTabelas;

      pedidoCompleto = false;
      pedidoTabelas = new Set();

      if (!completa && pedido.size === 0) return; // já atendido pela carga anterior

      try {
        if (completa && Date.now() - horaSincronizadaEm > 600000) await sincronizarHoraServidor();
        await carregarDados(pedido);
        falhasCarga = 0;
        clearTimeout(timerNovaTentativa);
        timerNovaTentativa = null;
        if (completa) ultimaCargaCompletaEm = Date.now();
      } catch (erro) {
        const espera = ESPERAS_NOVA_TENTATIVA[Math.min(falhasCarga, ESPERAS_NOVA_TENTATIVA.length - 1)];
        falhasCarga += 1;
        clearTimeout(timerNovaTentativa);
        timerNovaTentativa = setTimeout(() => pedirCarga(), espera);
        if (!torneioAtual && idTorneioCarregadoTv === null) {
          document.getElementById('tvNomeTorneio').textContent = 'Sem conexão. Tentando de novo...';
        }
        throw erro; // executarSerial registra e mostra "Erro ao atualizar"
      }
    });
  }

  // ---- "Ao vivo": só o torneio atual ----

  let realtimeTv = null;
  let chaveAssinatura = null;

  function aoMudarRealtime(tabelas) {

    // Conectou logo depois de uma carga completa (troca de torneio): basta
    // conferir o relógio, o resto acabou de chegar.
    if (!tabelas && Date.now() - ultimaCargaCompletaEm < 3000) {
      return pedirCarga(new Set(['torneios']));
    }

    return pedirCarga(tabelas);
  }

  function atualizarAssinaturas() {

    const id = torneioAtual?.id ?? null;
    const idBlinds = torneioAtual?.estrutura_blinds_id ?? null;
    const idPremiacao = torneioAtual?.premiacao_estrutura_id ?? null;
    const fixo = lerTorneioFixo() !== null;
    const chave = (fixo ? 'fixo:' : 'auto:') + (id === null ? 'nenhum' : `${id}:${idBlinds}:${idPremiacao}`);

    if (chave === chaveAssinatura) return;

    chaveAssinatura = chave;

    if (realtimeTv) realtimeTv.parar();

    // configuracoes: troca do torneio atual no Diretor (só no automático;
    // com torneio fixo, a troca no Diretor não muda esta tela).
    const tabelas = fixo ? [] : ['configuracoes'];

    if (id !== null) {
      tabelas.push(
        { tabela: 'torneios', filtro: `id=eq.${id}` },
        { tabela: 'movimentacoes', filtro: `torneio_id=eq.${id}` },
        { tabela: 'torneio_valores', filtro: `torneio_id=eq.${id}` },
        { tabela: 'torneio_resultados', filtro: `torneio_id=eq.${id}` }
      );
      if (idBlinds !== null) tabelas.push({ tabela: 'estruturas_blinds', filtro: `id=eq.${idBlinds}` });
      if (idPremiacao !== null) tabelas.push({ tabela: 'premiacao_estruturas', filtro: `id=eq.${idPremiacao}` });
    }

    realtimeTv = iniciarRealtimeRobusto({ nome: 'tv', tabelas, aoMudar: aoMudarRealtime });
  }

  // ---- Desenho da tela ----
  // renderizarDados: quando os dados mudam. atualizarRelogio: a cada segundo
  // (só o relógio, os tempos e a hora).

  function renderizarDados() {

    if (!torneioAtual) {
      document.getElementById('tvNomeTorneio').textContent = 'Nenhum torneio ativo';
      document.getElementById('tvConteudo').classList.add('oculto');
      document.getElementById('tvVazio').classList.remove('oculto');
      return;
    }

    document.getElementById('tvVazio').classList.add('oculto');
    document.getElementById('tvConteudo').classList.remove('oculto');

    document.getElementById('tvNomeTorneio').textContent = torneioAtual.nome;

    const niveis = niveisDoTorneio();
    const indiceAtual = tsIndiceNivel(torneioAtual, niveis);
    const nivelAtual = niveis[indiceAtual];
    const emIntervalo = !!torneioAtual.relogio_em_intervalo;
    // Intervalo manual volta ao mesmo nível; os outros casos seguem para o próximo.
    const voltaAoMesmoNivel = emIntervalo && !torneioAtual.relogio_intervalo_avanca_nivel;
    const nivelProximo = voltaAoMesmoNivel ? nivelAtual : niveis[indiceAtual + 1];

    document.getElementById('tvNivel').textContent = emIntervalo ? '— Intervalo' : (indiceAtual + 1);
    document.getElementById('tvContador').classList.toggle('intervalo', emIntervalo);

    let status = 'Pausado';
    let estado = 'pausado';

    if (torneioAtual.status === 'encerrado') {
      status = 'Encerrado';
      estado = 'encerrado';
    } else if (emIntervalo) {
      status = 'Intervalo';
      estado = 'intervalo';
    } else if (torneioAtual.relogio_rodando) {
      status = 'Em Andamento';
      estado = 'rodando';
    }

    const statusEl = document.getElementById('tvStatus');
    statusEl.textContent = status;
    statusEl.dataset.estado = estado;

    if (niveis.length === 0) {
      document.getElementById('tvBlindsAtuais').textContent = 'Sem estrutura de blinds';
      document.getElementById('tvProximoBlind').textContent = '-';
    } else {
      document.getElementById('tvBlindsAtuais').textContent = emIntervalo ? 'Intervalo' : tsTextoBlinds(nivelAtual);
      document.getElementById('tvProximoBlind').textContent = nivelProximo ? tsTextoBlinds(nivelProximo, '/') : 'Último nível';
    }

    const entradas = movimentacoesTorneio.filter(
      m => m.tipo === 'Entrada' || m.tipo === 'Registro' || m.tipo === 'Rebuy'
    ).length;

    document.getElementById('tvEntradas').textContent = entradas;

    // Contador de eliminação: restantes / registrados (ex.: 9/10 Jogadores).
    const resumoJogadores = tsResumoJogadores(movimentacoesTorneio, resultadosTorneio);

    document.getElementById('tvJogadores').textContent = `${resumoJogadores.restantes}/${resumoJogadores.total} Jogadores`;

    const chipCount = tsChipCount(movimentacoesTorneio, valoresTorneio, torneioAtual);

    document.getElementById('tvChipCount').textContent = chipCount > 0 ? tsFormatarFichas(chipCount) : '-';
    document.getElementById('tvAvgStack').textContent = chipCount > 0 && resumoJogadores.restantes > 0
      ? tsFormatarFichas(tsAvgStack(chipCount, resumoJogadores.restantes))
      : '-';

    const bounty = valoresTorneio.find(v => v.tipo === 'Bounty (K.O.)');

    document.getElementById('tvBounty').textContent = (bounty && Number(bounty.valor_total) > 0)
      ? formatarMoeda(Number(bounty.valor_total))
      : 'N/D';

    const totalPrize = tsPremioTotal(movimentacoesTorneio, torneioAtual);

    document.getElementById('tvPremioTotal').textContent = formatarMoeda(totalPrize);

    const premiosEl = document.getElementById('tvPremios');

    // textContent + append: replaceChildren não existe nos navegadores de TV mais antigos.
    premiosEl.textContent = '';
    premiosEl.append(...tsPremiosTorneio(torneioAtual, totalPrize, estruturaPremiacao).map(p => {

      const premio = document.createElement('span');
      premio.className = 'tv-premio';

      const posicao = document.createElement('span');
      posicao.className = 'tv-premio-pos';
      posicao.textContent = `${p.posicao}º`;

      premio.append(posicao, tsTextoPremio(p, formatarMoedaSemZeros));
      return premio;
    }));

    atualizarRelogio();
  }

  function atualizarRelogioParede() {

    document.getElementById('tvRelogioParede').textContent = new Date(agoraServidorMs()).toLocaleTimeString('pt-BR', {
      timeZone: FUSO_CLUBE,
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  function atualizarRelogio() {

    atualizarRelogioParede();

    if (!torneioAtual) return;

    const agora = agoraServidorMs();
    const niveis = niveisDoTorneio();
    const restante = tsSegundosRestantes(torneioAtual, niveis, agora);

    document.getElementById('tvContador').textContent = restante === null ? '--:--' : formatarTempoRelogio(restante);

    const ateIntervalo = tsSegundosAteProximoIntervalo(torneioAtual, niveis, agora);

    document.getElementById('tvProximoIntervalo').textContent = ateIntervalo === null
      ? 'Nenhum'
      : (torneioAtual.relogio_em_intervalo ? 'Agora' : formatarTempoRelogio(ateIntervalo));

    document.getElementById('tvTempoDecorrido').textContent = formatarTempoDecorrido(tsTempoDecorrido(torneioAtual, agora));

    if (podeTentarAvancar(niveis, agora)) avancarNivel();
  }

  // Um "tique" por segundo, no começo de cada segundo do servidor (o relógio
  // não pula números). Um erro no desenho não para os próximos tiques.
  function agendarTique() {

    setTimeout(agendarTique, 1000 - (agoraServidorMs() % 1000) + 30);

    try {
      atualizarRelogio();
    } catch (erro) {
      console.error('Erro ao atualizar o relógio da TV:', erro);
    }
  }

  // ---- Avanço de nível ----
  // Pelo banco (avancar_nivel_torneio, sql/026): ele confere com a hora dele
  // que o tempo acabou, que há níveis e que o próximo tem duração.

  let avancoEmAndamento = false;
  let avancoBloqueadoPara = null; // estado do relógio em que o banco disse que não dá para avançar
  let proximaTentativaAvancoEm = 0;

  function chaveRelogio(torneio) {
    return `${torneio.id}|${torneio.relogio_iniciado_em}`;
  }

  function podeTentarAvancar(niveis, agora) {
    return !avancoEmAndamento
      && dadosCompletos
      && Date.now() >= proximaTentativaAvancoEm
      && avancoBloqueadoPara !== chaveRelogio(torneioAtual)
      && tsRelogioPrecisaAvancar(torneioAtual, niveis, agora);
  }

  async function avancarNivel() {

    const torneio = torneioAtual;

    avancoEmAndamento = true;

    try {
      const inicio = Date.now();
      const { data, error } = await client.rpc('avancar_nivel_torneio', {
        p_torneio_id: torneio.id,
        p_iniciado_em_esperado: torneio.relogio_iniciado_em
      });
      const fim = Date.now();

      if (error) throw error;

      if (data?.agora) ajustarDiferencaServidor(data.agora, inicio, fim);

      if (data?.avancou) {
        if (torneioAtual?.id === torneio.id) {
          torneioAtual = { ...torneioAtual, ...data.torneio };
          renderizarDados();
        }
        return;
      }

      if (data?.motivo === 'ainda_nao') {
        // O relógio desta TV adiantou: espera o que falta pela hora do banco.
        proximaTentativaAvancoEm = Date.now() + Math.max(Number(data.restante) || 1, 1) * 1000;
      } else if (data?.motivo === 'sem_niveis' || data?.motivo === 'nivel_sem_duracao') {
        // Estrutura sem níveis ou nível sem duração: não tenta de novo até o
        // diretor mudar o relógio (senão gravava a cada segundo).
        avancoBloqueadoPara = chaveRelogio(torneio);
        console.warn('Relógio não avançou:', data.motivo);
      } else {
        // Outra tela já avançou, ou pausaram/encerraram: confere o relógio.
        proximaTentativaAvancoEm = Date.now() + 3000;
        pedirCarga(new Set(['torneios']));
      }
    } catch (erro) {
      console.error('Erro ao avançar o nível:', erro);
      proximaTentativaAvancoEm = Date.now() + 10000;
    } finally {
      avancoEmAndamento = false;
    }
  }

  // ---- Tela sempre acordada ----

  let wakeLockAtivo = null;

  async function pedirWakeLock() {

    if (!('wakeLock' in navigator) || wakeLockAtivo || document.visibilityState !== 'visible') return false;

    try {
      wakeLockAtivo = await navigator.wakeLock.request('screen');
      // O sistema pode soltar a trava (economia de bateria, aba escondida).
      // Quando cair, tenta de novo na hora; se não conseguir, liga o vídeo.
      wakeLockAtivo.addEventListener('release', () => {
        wakeLockAtivo = null;
        setTimeout(garantirTelaAcordada, 1000);
      });
      return true;
    } catch (erro) {
      console.log('Wake Lock indisponível:', erro.message);
      return false;
    }
  }

  // Vídeo mudo de 1 pixel em loop: segura a tela em navegadores sem Wake Lock.
  function ligarVideoDeReforco() {

    if (document.getElementById('tvVideoAcordada')) return;

    const video = document.createElement('video');
    video.id = 'tvVideoAcordada';
    video.setAttribute('playsinline', '');
    video.muted = true;
    video.loop = true;
    video.autoplay = true;
    video.style.cssText = 'position:fixed;bottom:0;right:0;width:1px;height:1px;opacity:0;pointer-events:none;';

    const fonte = document.createElement('source');
    fonte.src = 'data:video/mp4;base64,AAAAIGZ0eXBpc29tAAACAGlzb21pc28yYXZjMW1wNDEAAAMXbW9vdgAAAGxtdmhkAAAAAAAAAAAAAAAAAAAD6AAAA+gAAQAAAQAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgAAAkF0cmFrAAAAXHRraGQAAAADAAAAAAAAAAAAAAABAAAAAAAAA+gAAAAAAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAABAAAAAAAIAAAACAAAAAAAkZWR0cwAAABxlbHN0AAAAAAAAAAEAAAPoAAAAAAABAAAAAAG5bWRpYQAAACBtZGhkAAAAAAAAAAAAAAAAAABAAAAAQABVxAAAAAAALWhkbHIAAAAAAAAAAHZpZGUAAAAAAAAAAAAAAABWaWRlb0hhbmRsZXIAAAABZG1pbmYAAAAUdm1oZAAAAAEAAAAAAAAAAAAAACRkaW5mAAAAHGRyZWYAAAAAAAAAAQAAAAx1cmwgAAAAAQAAASRzdGJsAAAAwHN0c2QAAAAAAAAAAQAAALBhdmMxAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAAAAAIAAgBIAAAASAAAAAAAAAABFUxhdmM2MC4zMS4xMDIgbGlieDI2NAAAAAAAAAAAAAAAGP//AAAANmF2Y0MBZAAK/+EAGWdkAAqs2V+IiMBEAAADAAQAAAMACDxIllgBAAZo6+PLIsD9+PgAAAAAEHBhc3AAAAABAAAAAQAAABRidHJ0AAAAAAAAFigAABYoAAAAGHN0dHMAAAAAAAAAAQAAAAEAAEAAAAAAHHN0c2MAAAAAAAAAAQAAAAEAAAABAAAAAQAAABRzdHN6AAAAAAAAAsUAAAABAAAAFHN0Y28AAAAAAAAAAQAAA0cAAABidWR0YQAAAFptZXRhAAAAAAAAACFoZGxyAAAAAAAAAABtZGlyYXBwbAAAAAAAAAAAAAAAAC1pbHN0AAAAJal0b28AAAAdZGF0YQAAAAEAAAAATGF2ZjYwLjE2LjEwMAAAAAhmcmVlAAACzW1kYXQAAAKtBgX//6ncRem95tlIt5Ys2CDZI+7veDI2NCAtIGNvcmUgMTY0IHIzMTA4IDMxZTE5ZjkgLSBILjI2NC9NUEVHLTQgQVZDIGNvZGVjIC0gQ29weWxlZnQgMjAwMy0yMDIzIC0gaHR0cDovL3d3dy52aWRlb2xhbi5vcmcveDI2NC5odG1sIC0gb3B0aW9uczogY2FiYWM9MSByZWY9MyBkZWJsb2NrPTE6MDowIGFuYWx5c2U9MHgzOjB4MTEzIG1lPWhleCBzdWJtZT03IHBzeT0xIHBzeV9yZD0xLjAwOjAuMDAgbWl4ZWRfcmVmPTEgbWVfcmFuZ2U9MTYgY2hyb21hX21lPTEgdHJlbGxpcz0xIDh4OGRjdD0xIGNxbT0wIGRlYWR6b25lPTIxLDExIGZhc3RfcHNraXA9MSBjaHJvbWFfcXBfb2Zmc2V0PS0yIHRocmVhZHM9MSBsb29rYWhlYWRfdGhyZWFkcz0xIHNsaWNlZF90aHJlYWRzPTAgbnI9MCBkZWNpbWF0ZT0xIGludGVybGFjZWQ9MCBibHVyYXlfY29tcGF0PTAgY29uc3RyYWluZWRfaW50cmE9MCBiZnJhbWVzPTMgYl9weXJhbWlkPTIgYl9hZGFwdD0xIGJfYmlhcz0wIGRpcmVjdD0xIHdlaWdodGI9MSBvcGVuX2dvcD0wIHdlaWdodHA9MiBrZXlpbnQ9MjUwIGtleWludF9taW49MSBzY2VuZWN1dD00MCBpbnRyYV9yZWZyZXNoPTAgcmNfbG9va2FoZWFkPTQwIHJjPWNyZiBtYnRyZWU9MSBjcmY9MjMuMCBxY29tcD0wLjYwIHFwbWluPTAgcXBtYXg9NjkgcXBzdGVwPTQgaXBfcmF0aW89MS40MCBhcT0xOjEuMDAAgAAAABBliIQAFf/+98nvwKbr29+B';
    fonte.type = 'video/mp4';

    video.appendChild(fonte);
    document.body.appendChild(video);

    video.play().catch(() => {});
  }

  // Garante que algo segura a tela: a trava, ou o vídeo se a trava falhar.
  let garantindoTela = false;

  async function garantirTelaAcordada() {

    if (garantindoTela || wakeLockAtivo || document.visibilityState !== 'visible') return;

    garantindoTela = true;
    try {
      if (!await pedirWakeLock()) ligarVideoDeReforco();
    } finally {
      garantindoTela = false;
    }

    // O navegador pausa o vídeo com a aba escondida; volta a tocar.
    const video = document.getElementById('tvVideoAcordada');
    if (video && video.paused) video.play().catch(() => {});
  }

  function manterTelaAcordada() {

    garantirTelaAcordada();

    // Ao voltar para a aba, num clique (alguns navegadores só liberam depois
    // de um toque na tela) e a cada minuto, confere se a tela segue segura.
    document.addEventListener('visibilitychange', garantirTelaAcordada);
    document.addEventListener('click', garantirTelaAcordada);
    setInterval(garantirTelaAcordada, 60 * 1000);
  }

  // ---- Início ----

  (async function inicializar() {

    const autenticado = await exigirSessaoOuRedirecionar();

    if (!autenticado) return;

    manterTelaAcordada();

    await sincronizarHoraServidor();

    agendarTique();

    // pedirCarga nunca falha: se der erro, tenta de novo sozinha.
    await pedirCarga();

    // Liga o "ao vivo" mesmo se a primeira carga falhou (ao conectar, ele
    // carrega tudo de novo).
    atualizarAssinaturas();
  })();

