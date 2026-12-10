// Código da página diretor.html (fora do HTML por causa da política de segurança CSP).
  const ICONES_SVG = {
    play: '<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>',
    pause: '<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>',
    coffee: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8h1a4 4 0 0 1 0 8h-1"/><path d="M2 8h16v9a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4V8z"/><line x1="6" y1="1" x2="6" y2="4"/><line x1="10" y1="1" x2="10" y2="4"/><line x1="14" y1="1" x2="14" y2="4"/></svg>',
    stop: '<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor"><rect x="5" y="5" width="14" height="14" rx="2"/></svg>',
    clock: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 16 14"/></svg>',
    gear: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.6 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.6a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>',
    money: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>',
    flag: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" y1="22" x2="4" y2="15"/></svg>',
    register: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 3H8a2 2 0 0 0-2 2v16l6-3 6 3V5a2 2 0 0 0-2-2z"/></svg>',
    refresh: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/></svg>',
    plus: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>',
    undo: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 14 4 9 9 4"/><path d="M20 20v-7a4 4 0 0 0-4-4H4"/></svg>',
    pencil: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3a2.83 2.83 0 0 1 4 4L7 21l-4 1 1-4z"/></svg>',
    copy: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>'
  };

  function inicializarIconesEstaticos() {

    document.getElementById('editarRelogioIcone').innerHTML = ICONES_SVG.clock;
    document.getElementById('configTorneioIcone').innerHTML = ICONES_SVG.gear;
    document.getElementById('ajustarPremiacaoIcone').innerHTML = ICONES_SVG.money;
    document.getElementById('encerrarTorneioIcone').innerHTML = ICONES_SVG.flag;
    document.getElementById('iconeEditarPremiacao').innerHTML = ICONES_SVG.pencil;
    document.getElementById('iconeEditarValores').innerHTML = ICONES_SVG.pencil;
    document.getElementById('iconeEditarBlinds').innerHTML = ICONES_SVG.pencil;
    document.getElementById('iconeEditarLimites').innerHTML = ICONES_SVG.pencil;
    document.querySelectorAll('.icone-lapis').forEach(el => { el.innerHTML = ICONES_SVG.pencil; });
  }

  const TIPOS_REGISTRO_FIXOS = [
    { chave: 'buy-in', nome: 'Buy-in' },
    { chave: 'free', nome: 'Buy-in Free' },
    { chave: 'rebuy', nome: 'Rebuy' },
    { chave: 'duplo', nome: 'Duplo' },
    { chave: 'triplo', nome: 'Triplo' },
    { chave: 'addon', nome: 'Add-on' },
    { chave: 'bounty', nome: 'Bounty (K.O.)' }
  ];

  // Tipos gravados em tipo_registro (mesmos da TV e do banco, sql/027).
  // NOMES_BUYIN também é usado por js/torneio-extras.js.
  const NOMES_BUYIN = TS_NOMES_BUYIN;
  const NOMES_REBUY = ['Rebuy', 'Rebuy Duplo', 'Rebuy Triplo'];
  // Tipos de torneio_valores que viram opção de Registro / de Rebuy.
  const VALORES_REGISTRO = ['Buy-in', 'Free', 'Buy-in Free', 'Duplo', 'Triplo'];
  const VALORES_REBUY = ['Rebuy', 'Duplo', 'Triplo'];

  // Sessão do diretor (login.html). Também lido por js/torneio-extras.js e
  // js/torneio-premiacao.js.
  let adminLiberado = false;

  let jogadores = []; // cadastro sem CPF/telefone (busca por dígitos no banco)
  let torneioAtual = null;
  let valoresTorneio = [];
  let estruturasPremiacao = [];
  let estruturasBlinds = [];
  // Sempre ativos: não aparecem na lista de Tipos de Registro e não podem ser desabilitados.
  const TIPOS_REGISTRO_OBRIGATORIOS = ['buy-in', 'rebuy'];

  let tiposRegistroAtivos = [];

  // Padrões de "Estruturas de Torneio" (configuracoes.padrao_torneio).
  let padraoTorneio = {};

  // As telas de Premiação, Blinds e Limites servem a dois lugares:
  // 'torneio' = Configurar (torneio atual) · 'padrao' = Estruturas de Torneio.
  let modoEdicaoEstruturas = 'torneio';

  function lerLimiteInput(id) {
    const valor = document.getElementById(id).value.trim();
    return valor === '' ? null : Math.max(parseInt(valor, 10) || 0, 0);
  }

  function textoResumoPremiacao(estruturaId, arredondamento) {
    const estrutura = estruturasPremiacao.find(e => e.id === Number(estruturaId));
    const textoArredondamento = arredondamento > 0
      ? ` · Arredondado a cada R$ ${arredondamento}`
      : ' · Sem arredondamento';
    return (estrutura ? estrutura.nome : 'Nenhuma estrutura selecionada.') + textoArredondamento;
  }

  function textoResumoBlinds(estruturaId) {
    const estrutura = estruturasBlinds.find(e => e.id === Number(estruturaId));
    return estrutura ? textoEstruturaBlinds(estrutura) : 'Nenhuma estrutura selecionada.';
  }

  // "Turbo (12 níveis) · Timechip +5.000 até o nível 6"
  function textoEstruturaBlinds(estrutura) {
    const timechip = textoTimechip(estrutura);
    return `${estrutura.nome} (${(estrutura.niveis || []).length} níveis)${timechip ? ` · ${timechip}` : ''}`;
  }

  function textoTimechip(estrutura) {
    const timechip = tsTimechip(estrutura);
    return timechip ? `Timechip +${tsFormatarFichas(timechip.fichas)} até o nível ${timechip.ateNivel}` : '';
  }

  function textoResumoLimites(limiteRebuy, limiteAddon) {
    const texto = (v, nome) => v === null || v === undefined || v === ''
      ? `${nome}: sem limite`
      : `${nome}: até ${v} por jogador`;
    return `${texto(limiteRebuy, 'Rebuy')} · ${texto(limiteAddon, 'Add-on')}`;
  }

  // Valor do campo de arredondamento (vazio = R$ 1; 0 desliga).
  function lerArredondamentoInput() {
    const valor = document.getElementById('inputArredondamentoPremiacao').value;
    return valor === '' ? 1 : Math.max(parseInt(valor, 10) || 0, 0);
  }

  function modalPaiEdicaoEstruturas() {
    return modoEdicaoEstruturas === 'padrao' ? 'modalEstruturas' : 'modalConfigTorneioAtual';
  }

  async function salvarPadraoTorneio(parcial) {

    const novo = { ...padraoTorneio, ...parcial };

    const { error } = await client
      .from('configuracoes')
      .update({ padrao_torneio: novo })
      .eq('id', 1);

    if (error) {
      console.error(error);
      await mostrarAlerta('Erro ao salvar o padrão. Tente de novo.');
      return false;
    }

    padraoTorneio = novo;
    return true;
  }

  let movimentacoesTorneio = [];
  let resultadosTorneio = []; // torneio_resultados: colocações / eliminações
  let pagamentoTipoSelecionado = null;

  function travarBotao(btn, travar) {
    btn.disabled = travar;
    btn.classList.toggle('disabled', travar);
  }

  // Aviso de erro ao gravar: queda de rede, recusa do banco ou a mensagem padrão.
  function mensagemErroGravar(error, padrao) {
    if (erroDeRede(error)) {
      return 'Sem resposta do servidor. Não dá para saber se foi gravado. Quando a internet voltar, toque no botão de novo: não grava duas vezes.';
    }
    return mensagemErroBanco(error, padrao);
  }

  // ---------------------------------------------------------------------------
  // Relógio do torneio
  // ---------------------------------------------------------------------------
  // O estado fica no banco (nível, segundos restantes, início, intervalo). A
  // tela só calcula a exibição, com a hora do servidor (como a TV), usando as
  // funções ts* de js/torneio-stats.js. Toda mudança passa por funções do
  // banco (sql/026 e sql/027): elas usam a hora do banco e recusam quando
  // outra tela mexeu no relógio desde que esta leu.

  let relogioIntervalId = null;
  let relogioSincIntervalId = null;

  let diferencaServidorMs = 0; // hora do banco − hora do aparelho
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
      if (error) throw error;
      ajustarDiferencaServidor(data, inicio, fim);
    } catch (erro) {
      console.error('Erro ao ler a hora do servidor:', erro);
    }
  }

  function estruturaBlindsTorneioAtual() {

    if (!torneioAtual) return null;

    return estruturasBlinds.find(e => e.id === torneioAtual.estrutura_blinds_id) || null;
  }

  function obterNiveisTorneioAtual() {

    const estrutura = estruturaBlindsTorneioAtual();

    return estrutura && Array.isArray(estrutura.niveis) ? estrutura.niveis : [];
  }

  function segundosRestantesRelogio() {
    return tsSegundosRestantes(torneioAtual, obterNiveisTorneioAtual(), agoraServidorMs()) ?? 0;
  }

  function formatarTempoRelogio(segundos) {

    const s = Math.max(Math.floor(segundos), 0);
    const min = Math.floor(s / 60);
    const seg = s % 60;

    return `${String(min).padStart(2, '0')}:${String(seg).padStart(2, '0')}`;
  }

  function formatarTempoDecorrido(segundos) {

    const s = Math.max(Math.floor(segundos), 0);
    const h = Math.floor(s / 3600);
    const min = Math.floor((s % 3600) / 60);

    return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
  }

  function textoNivel(nivel) {
    return `${nivel.sb}/${nivel.bb} - ${nivel.ante || 0}`;
  }

  // Estatísticas que só mudam com os dados (chamada pelo atualizarTela, não
  // a cada segundo).
  function atualizarEstatisticasTorneio() {

    const painel = document.getElementById('painelEstatisticasTorneio');

    if (!painel) return;

    if (!torneioAtual) {
      painel.classList.add('oculto');
      return;
    }

    painel.classList.remove('oculto');

    // Contador de eliminação: restantes / registrados (ex.: 9/10).
    const resumoJogadores = tsResumoJogadores(movimentacoesTorneio, resultadosTorneio);

    document.getElementById('statJogadoresRegistrados').textContent = `${resumoJogadores.restantes}/${resumoJogadores.total}`;

    const chipCount = tsChipCount(movimentacoesTorneio, valoresTorneio, estruturaBlindsTorneioAtual());

    document.getElementById('statChipCount').textContent = chipCount > 0 ? tsFormatarFichas(chipCount) : '-';
    document.getElementById('statAvgStack').textContent = chipCount > 0 && resumoJogadores.restantes > 0
      ? tsFormatarFichas(tsAvgStack(chipCount, resumoJogadores.restantes))
      : '-';

    // Entradas sem Add-on (lançamentos antigos 'Entrada' guardam o tipo em tipo_registro).
    document.getElementById('statEntradas').textContent = movimentacoesTorneio.filter(m =>
      m.tipo === 'Registro' || m.tipo === 'Rebuy' || (m.tipo === 'Entrada' && m.tipo_registro !== 'Add-on')
    ).length;

    const bounty = valoresTorneio.find(v => v.tipo === 'Bounty (K.O.)');

    document.getElementById('statBounty').textContent = (bounty && Number(bounty.valor_total) > 0)
      ? formatarMoeda(Number(bounty.valor_total))
      : 'N/D';

    document.getElementById('statPremioTotal').textContent = formatarMoeda(tsPremioTotal(movimentacoesTorneio, torneioAtual));

    atualizarRakeAcumulado();

    document.getElementById('linhasPremiosInfo').innerHTML = premiosTorneioAtual().map(p => `
      <div class="painel-info-linha">
        <span>${Number(p.posicao)}º Colocado</span>
        <span>${escapeHtml(tsTextoPremio(p, formatarMoedaSemZeros))}</span>
      </div>
    `).join('');
  }

  // Tempos do painel: a cada segundo, junto com o relógio.
  function atualizarTemposEstatisticas(niveis, agora) {

    if (!torneioAtual) return;

    const nivelProximo = niveis[tsIndiceNivel(torneioAtual, niveis) + 1];

    document.getElementById('statProximoBlind').textContent = nivelProximo
      ? textoNivel(nivelProximo)
      : (niveis.length > 0 ? 'Último nível' : '-');

    document.getElementById('statTempoDecorrido').textContent = formatarTempoDecorrido(tsTempoDecorrido(torneioAtual, agora));

    const ateIntervalo = tsSegundosAteProximoIntervalo(torneioAtual, niveis, agora);

    document.getElementById('statProximoIntervalo').textContent = ateIntervalo === null
      ? 'Nenhum programado'
      : (torneioAtual.relogio_em_intervalo ? 'Agora' : formatarTempoRelogio(ateIntervalo));
  }

  // Premiação final por posição do torneio atual (manual ou da estrutura).
  function premiosTorneioAtual() {
    if (!torneioAtual) return [];
    const estrutura = estruturasPremiacao.find(e => e.id === torneioAtual.premiacao_estrutura_id);
    return tsPremiosTorneio(torneioAtual, tsPremioTotal(movimentacoesTorneio, torneioAtual), estrutura);
  }

  // R$ 100 (sem centavos quando são zero) ou R$ 100,50. Arredonda em centavos
  // como o banco (js/comum.js).
  function formatarMoedaSemZeros(valor) {

    const centavos = paraCentavos(valor);

    return deCentavos(centavos).toLocaleString('pt-BR', {
      style: 'currency',
      currency: 'BRL',
      minimumFractionDigits: centavos % 100 === 0 ? 0 : 2
    });
  }

  // Estado do relógio devolvido pelo banco: vale na hora, sem esperar a recarga.
  function aplicarEstadoTorneio(dados) {

    if (!dados || !torneioAtual || String(dados.id) !== String(torneioAtual.id)) return;

    torneioAtual = { ...torneioAtual, ...dados };

    atualizarRelogioTorneio();
  }

  // Garantia (aviso do Realtime perdido): a cada 2 min, com a aba visível.
  async function sincronizarRelogioTorneio() {

    if (!torneioAtual) return;

    if (Date.now() - horaSincronizadaEm > 600000) sincronizarHoraServidor();

    const { data, error } = await client
      .from('torneios')
      .select('id, status, relogio_nivel_atual, relogio_segundos_restantes, relogio_iniciado_em, relogio_rodando, relogio_em_intervalo, relogio_intervalo_avanca_nivel, relogio_segundos_pre_intervalo, tempo_decorrido_segundos')
      .eq('id', torneioAtual.id)
      .maybeSingle();

    if (error) {
      console.error('Erro ao conferir o relógio:', error);
      return;
    }

    aplicarEstadoTorneio(data);
  }

  function iniciarTickerRelogio() {

    if (relogioIntervalId) return;

    relogioIntervalId = setInterval(atualizarRelogioTorneio, 1000);

    // Mudanças de outra tela chegam pelo Realtime (tabela torneios); esta
    // conferência é só uma garantia.
    relogioSincIntervalId = setInterval(() => {
      if (document.visibilityState === 'visible') sincronizarRelogioTorneio();
    }, 120000);

    // Com a aba escondida o navegador atrasa o timer: ao voltar, redesenha na
    // hora (o tempo é calculado pela hora, então não fica atrasado).
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'visible') return;
      if (Date.now() - horaSincronizadaEm > 600000) sincronizarHoraServidor();
      atualizarRelogioTorneio();
    });
  }

  function atualizarRelogioTorneio() {

    const painel = document.getElementById('relogioTorneio');
    const semEstrutura = document.getElementById('relogioSemEstrutura');

    if (!painel) return;

    if (!torneioAtual) {
      painel.classList.add('oculto');
      semEstrutura.classList.remove('oculto');
      semEstrutura.textContent = 'Nenhum torneio selecionado.';
      return;
    }

    const niveis = obterNiveisTorneioAtual();
    const agora = agoraServidorMs();

    atualizarTemposEstatisticas(niveis, agora);

    if (niveis.length === 0) {
      painel.classList.add('oculto');
      semEstrutura.classList.remove('oculto');
      semEstrutura.textContent = 'Selecione um torneio com Estrutura de Blinds configurada.';
      return;
    }

    semEstrutura.classList.add('oculto');
    painel.classList.remove('oculto');

    const nivelAtual = niveis[tsIndiceNivel(torneioAtual, niveis)];
    const emIntervalo = !!torneioAtual.relogio_em_intervalo;
    const estaEncerrado = torneioAtual.status === 'encerrado';
    const restante = tsSegundosRestantes(torneioAtual, niveis, agora) ?? 0;
    const travado = restante <= 0 && avancoBloqueadoPara === chaveRelogio(torneioAtual);

    document.getElementById('relogioNivelNumero').textContent = emIntervalo ? '— Intervalo' : (tsIndiceNivel(torneioAtual, niveis) + 1);

    document.getElementById('relogioContador').textContent = formatarTempoRelogio(restante);
    document.getElementById('relogioContador').classList.toggle('relogio-contador-intervalo', emIntervalo);

    document.getElementById('relogioStatusTexto').textContent = !torneioAtual.relogio_rodando
      ? 'Pausado'
      : travado
        ? 'Parado: o próximo nível não tem duração (corrija a Estrutura de Blinds)'
        : (emIntervalo ? 'Em intervalo' : 'Em andamento');

    document.getElementById('relogioBlindsAtual').textContent = emIntervalo ? 'Intervalo' : textoNivel(nivelAtual);

    const btnPlayPause = document.getElementById('btnRelogioPlayPause');
    const btnIniciarIntervalo = document.getElementById('btnIniciarIntervalo');
    const btnEditar = document.getElementById('btnEditarRelogio');
    const bloqueado = !adminLiberado || estaEncerrado || relogioAcaoEmAndamento;

    document.getElementById('relogioPlayPauseIcone').innerHTML = torneioAtual.relogio_rodando ? ICONES_SVG.pause : ICONES_SVG.play;
    document.getElementById('relogioPlayPauseTexto').textContent = torneioAtual.relogio_rodando ? 'Pausar' : 'Iniciar';

    btnPlayPause.className = 'btn-tile ' + (torneioAtual.relogio_rodando ? 'btn-gray' : 'btn-green') + (bloqueado ? ' disabled' : '');
    btnPlayPause.disabled = bloqueado;

    document.getElementById('intervaloIcone').innerHTML = emIntervalo ? ICONES_SVG.stop : ICONES_SVG.coffee;
    document.getElementById('intervaloTexto').textContent = emIntervalo ? 'Encerrar' : 'Intervalo';

    btnIniciarIntervalo.className = 'btn-tile ' + (emIntervalo ? 'btn-gray' : 'btn-red') + (bloqueado ? ' disabled' : '');
    btnIniciarIntervalo.disabled = bloqueado;

    btnEditar.classList.toggle('disabled', bloqueado);
    btnEditar.disabled = bloqueado;

    if (adminLiberado && !estaEncerrado && podeTentarAvancar(niveis, agora)) {
      avancarNivelAutomatico();
    }
  }

  // ---- Avanço automático (fim do nível ou do intervalo) ----
  // Pelo banco (avancar_nivel_torneio): ele confere com a hora dele que o
  // tempo acabou, que há níveis e que o próximo tem duração. Várias telas ao
  // mesmo tempo (Diretor, TV): só a primeira avança.

  let relogioAcaoEmAndamento = false; // Iniciar/Pausar, Intervalo ou Editar gravando
  let avancoEmAndamento = false;
  let avancoBloqueadoPara = null; // estado do relógio em que o banco disse que não dá para avançar
  let proximaTentativaAvancoEm = 0;
  let falhasAvanco = 0;
  const ESPERAS_AVANCO = [5000, 10000, 30000, 60000];

  function chaveRelogio(torneio) {
    return `${torneio.id}|${torneio.relogio_iniciado_em}`;
  }

  function podeTentarAvancar(niveis, agora) {
    return !avancoEmAndamento
      && !relogioAcaoEmAndamento
      && Date.now() >= proximaTentativaAvancoEm
      && avancoBloqueadoPara !== chaveRelogio(torneioAtual)
      && tsRelogioPrecisaAvancar(torneioAtual, niveis, agora);
  }

  async function avancarNivelAutomatico() {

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

      falhasAvanco = 0;

      if (data?.agora) ajustarDiferencaServidor(data.agora, inicio, fim);

      if (data?.avancou) {
        aplicarEstadoTorneio(data.torneio);
        return;
      }

      if (data?.motivo === 'ainda_nao') {
        // O relógio desta tela adiantou: espera o que falta pela hora do banco.
        proximaTentativaAvancoEm = Date.now() + Math.max(Number(data.restante) || 1, 1) * 1000;
      } else if (data?.motivo === 'sem_niveis' || data?.motivo === 'nivel_sem_duracao') {
        // Não tenta de novo até o relógio mudar (senão pedia a cada segundo).
        avancoBloqueadoPara = chaveRelogio(torneio);
        console.warn('Relógio não avançou:', data.motivo);
      } else {
        // Outra tela já avançou, ou pausaram/encerraram: confere o relógio.
        proximaTentativaAvancoEm = Date.now() + 3000;
        carregarDadosParcial(['torneios']);
      }
    } catch (erro) {
      // Sem internet ou erro do banco: tenta de novo cada vez mais devagar.
      console.error('Erro ao avançar o nível:', erro);
      proximaTentativaAvancoEm = Date.now() + ESPERAS_AVANCO[Math.min(falhasAvanco, ESPERAS_AVANCO.length - 1)];
      falhasAvanco++;
    } finally {
      avancoEmAndamento = false;
    }
  }

  // ---- Ações do diretor: Iniciar/Pausar, Intervalo, Editar ----

  // Quando o banco não mudou o relógio.
  const MOTIVOS_RELOGIO = {
    mudou: 'O relógio foi alterado em outro aparelho. A tela foi atualizada: confira e tente de novo.',
    ja_avancado: 'O relógio foi alterado em outro aparelho. A tela foi atualizada: confira e tente de novo.',
    encerrado: 'Este torneio já foi encerrado.',
    sem_niveis: 'Este torneio não tem Estrutura de Blinds com níveis.',
    em_intervalo: 'O torneio já está em intervalo.',
    nivel_sem_duracao: 'O próximo nível não tem duração. Corrija a Estrutura de Blinds.',
    pausado: 'O relógio está pausado.'
  };

  function podeMexerNoRelogio() {
    return adminLiberado
      && !!torneioAtual
      && torneioAtual.status !== 'encerrado'
      && !relogioAcaoEmAndamento
      && obterNiveisTorneioAtual().length > 0;
  }

  // Grava uma mudança do relógio pelo banco. torneio: o estado que a tela
  // mostrava quando o diretor tocou no botão (o banco recusa se mudou).
  // Devolve true se o relógio mudou.
  async function executarAcaoRelogio(torneio, nomeFuncao, parametros, mensagemErro) {

    if (relogioAcaoEmAndamento) return false;

    relogioAcaoEmAndamento = true;
    atualizarRelogioTorneio();

    let resultado = null;
    let falha = null;

    try {
      const inicio = Date.now();
      const { data, error } = await client.rpc(nomeFuncao, {
        p_torneio_id: torneio.id,
        p_iniciado_em_esperado: torneio.relogio_iniciado_em,
        ...parametros
      });
      const fim = Date.now();

      if (error) throw error;

      if (data?.agora) ajustarDiferencaServidor(data.agora, inicio, fim);

      resultado = data;
    } catch (erro) {
      falha = erro;
    } finally {
      relogioAcaoEmAndamento = false;
    }

    if (resultado && (resultado.ok || resultado.avancou)) {
      avancoBloqueadoPara = null;
      aplicarEstadoTorneio(resultado.torneio);
      return true;
    }

    atualizarRelogioTorneio();

    if (falha) {
      console.error(falha);
      await mostrarAlerta(mensagemErroGravar(falha, mensagemErro));
    } else {
      await mostrarAlerta(MOTIVOS_RELOGIO[resultado?.motivo] || 'O relógio não foi alterado. Tente de novo.');
    }

    await carregarDados();
    return false;
  }

  async function alternarRelogio() {

    if (!podeMexerNoRelogio()) return;

    const torneio = torneioAtual;

    // Primeira vez que o relógio é iniciado: pedir confirmação.
    const primeiroInicio = !torneio.relogio_rodando
      && !torneio.relogio_iniciado_em
      && !(Number(torneio.tempo_decorrido_segundos) > 0)
      && !(Number(torneio.relogio_nivel_atual) > 0)
      && !torneio.relogio_em_intervalo;

    if (primeiroInicio) {
      relogioAcaoEmAndamento = true;
      let confirmou = false;
      try {
        confirmou = await mostrarConfirm(`Iniciar o torneio "${torneio.nome}"? O relógio começa a contar o nível 1.`);
      } finally {
        relogioAcaoEmAndamento = false;
      }
      if (!confirmou) return;
    }

    await executarAcaoRelogio(torneio, 'alternar_relogio_torneio', {}, 'Erro ao atualizar o relógio. Tente de novo.');
  }

  function iniciarIntervaloManual() {

    if (!podeMexerNoRelogio() || torneioAtual.relogio_em_intervalo) return;

    // Pergunta a duração na hora; vem preenchido com o último intervalo usado.
    const input = document.getElementById('inputIntervaloMinutos');
    input.value = Number(torneioAtual.intervalo_manual_minutos) || 10;

    document.getElementById('modalIntervalo').classList.add('aberto');
    input.focus();
    input.select();
  }

  function abrirCentralDoTorneio() {
    abrirCentralHistorico({ torneioId: torneioAtual ? torneioAtual.id : null, aoAlterar: carregarDados });
  }

  function fecharModalIntervalo() {

    document.getElementById('modalIntervalo').classList.remove('aberto');
  }

  async function confirmarIntervaloManual() {

    if (!podeMexerNoRelogio() || torneioAtual.relogio_em_intervalo) return;

    const minutos = Number(document.getElementById('inputIntervaloMinutos').value);

    if (!Number.isInteger(minutos) || minutos < 1 || minutos > 240) {
      await mostrarAlerta('Informe a duração do intervalo: de 1 a 240 minutos.');
      return;
    }

    fecharModalIntervalo();

    await executarAcaoRelogio(torneioAtual, 'iniciar_intervalo_torneio', { p_minutos: minutos },
      'Erro ao iniciar o intervalo. Tente de novo.');
  }

  // Encerrar o intervalo antes da hora (p_forcar): o nível começa agora.
  async function encerrarIntervaloManual() {

    if (!podeMexerNoRelogio() || !torneioAtual.relogio_em_intervalo) return;

    await executarAcaoRelogio(torneioAtual, 'avancar_nivel_torneio', { p_forcar: true },
      'Erro ao encerrar o intervalo. Tente de novo.');
  }

  function alternarIntervalo() {

    if (torneioAtual && torneioAtual.relogio_em_intervalo) {
      encerrarIntervaloManual();
    } else {
      iniciarIntervaloManual();
    }
  }

  // Estado do relógio quando o Editar foi aberto (o banco recusa se mudou).
  let torneioEditandoRelogio = null;

  async function abrirModalEditarRelogio() {

    if (!adminLiberado || !torneioAtual || torneioAtual.status === 'encerrado' || relogioAcaoEmAndamento) return;

    const niveis = obterNiveisTorneioAtual();

    if (niveis.length === 0) {
      await mostrarAlerta('Nenhuma Estrutura de Blinds configurada para este torneio.');
      return;
    }

    const select = document.getElementById('selectEditarRelogioNivel');

    select.replaceChildren(...niveis.map((n, i) =>
      new Option(`${i + 1}: ${n.sb}/${n.bb} ante ${n.ante || 0} - ${n.duracao} min`, String(i))
    ));

    select.value = String(tsIndiceNivel(torneioAtual, niveis));

    document.getElementById('inputEditarRelogioMinutos').value = Math.round(segundosRestantesRelogio() / 60);

    torneioEditandoRelogio = torneioAtual;

    document.getElementById('modalEditarRelogio').classList.add('aberto');
  }

  function fecharModalEditarRelogio() {

    torneioEditandoRelogio = null;

    document.getElementById('modalEditarRelogio').classList.remove('aberto');
  }

  async function confirmarEditarRelogio() {

    const torneio = torneioEditandoRelogio;

    if (!adminLiberado || !torneio || relogioAcaoEmAndamento) return;

    const indice = Number(document.getElementById('selectEditarRelogioNivel').value);
    const texto = document.getElementById('inputEditarRelogioMinutos').value.trim().replace(',', '.');
    const minutos = Number(texto);

    if (texto === '' || !Number.isFinite(minutos) || minutos < 0 || minutos > 1440) {
      await mostrarAlerta('Informe os minutos restantes no nível: de 0 a 1440.');
      return;
    }

    const segundos = Math.round(minutos * 60);
    const btn = document.getElementById('btnSalvarEditarRelogio');

    travarBotao(btn, true);

    try {
      await executarAcaoRelogio(torneio, 'editar_relogio_torneio', { p_nivel: indice, p_segundos: segundos },
        'Erro ao salvar o relógio. Tente de novo.');
    } finally {
      travarBotao(btn, false);
    }

    fecharModalEditarRelogio();
  }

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
    liberarAcoes();

    return true;
  }

  // ---- "Ao vivo" ----
  // Só as linhas do torneio atual: movimentações de outros torneios e do cash
  // não recarregam o Diretor. Ao trocar de torneio, o canal é refeito.
  // Reconexão, recarga ao voltar para a aba e garantia: js/comum.js.

  let realtimeTorneio = null;
  let chaveAssinaturaRealtime = null;

  function assinarRealtimeTorneio(id) {

    const chave = id === null || id === undefined ? 'nenhum' : String(id);

    if (chave === chaveAssinaturaRealtime) return realtimeTorneio;

    chaveAssinaturaRealtime = chave;

    if (realtimeTorneio) realtimeTorneio.parar();

    // configuracoes: tipos de registro e padrões. jogadores e estruturas: listas da tela.
    const tabelas = ['configuracoes', 'jogadores', 'estruturas_blinds', 'premiacao_estruturas'];

    if (chave !== 'nenhum') {
      tabelas.push(
        { tabela: 'torneios', filtro: `id=eq.${chave}` },
        { tabela: 'movimentacoes', filtro: `torneio_id=eq.${chave}` },
        { tabela: 'torneio_valores', filtro: `torneio_id=eq.${chave}` },
        { tabela: 'torneio_resultados', filtro: `torneio_id=eq.${chave}` }
      );
    }

    realtimeTorneio = iniciarRealtimeRobusto({
      nome: 'torneio-realtime',
      tabelas,
      aoMudar: mudadas => mudadas ? carregarDadosParcial(mudadas) : carregarDados()
    });

    return realtimeTorneio;
  }

  // Recarga parcial (economia de tráfego): num aviso do Realtime só são
  // buscadas de novo as tabelas que mudaram. Qualquer outro pedido de carga
  // (depois de salvar algo nesta tela, ao conectar, ao voltar à aba) é
  // completo.
  let cargaCompletaPedida = true;
  let tabelasMudadasRealtime = null;
  let idTorneioCarregado; // torneio cujos dados estão na tela

  // Torneio desta tela, vindo do endereço (diretor.html?id=…), como a mesa do
  // Cash Game. Sem id no endereço, abre o torneio atual e passa a ficar preso
  // a ele: trocar o torneio atual em outro aparelho não muda esta tela.
  let idTorneioDaTela = (() => {
    const id = new URLSearchParams(window.location.search).get('id');
    return id && /^\d+$/.test(id) ? id : null;
  })();

  function fixarTorneioDaTela(id) {
    if (idTorneioDaTela !== null || id === null || id === undefined) return;
    idTorneioDaTela = String(id);
    const url = new URL(window.location.href);
    url.searchParams.set('id', idTorneioDaTela);
    history.replaceState(null, '', url.pathname + url.search + url.hash);
  }
  let ultimaCargaOk = false; // a última carga terminou sem erro (o Encerrar confere)

  // Uma carga por vez; se pedirem outra durante a carga, roda de novo no fim
  // (a tela nunca fica com dados mais velhos que o último pedido).
  // Depois de recarregar, atualiza também o modal Em Aberto do jogador, se
  // estiver aberto (o Fechamento percebe se os lançamentos mudaram).
  function carregarDados() {
    cargaCompletaPedida = true;
    return executarSerial('dados-torneio', carregarDadosAgora).then(agendarRecargaHistoricoJogador);
  }

  function carregarDadosParcial(tabelas) {
    tabelasMudadasRealtime = new Set([...(tabelasMudadasRealtime || []), ...tabelas]);
    return executarSerial('dados-torneio', carregarDadosAgora).then(agendarRecargaHistoricoJogador);
  }

  // ---- Prêmio pago na eliminação (sql/031) ----
  // Com o torneio aberto, quem fica numa posição premiada recebe na hora (o
  // lançamento de Prêmio guarda a posição em premio_posicao).
  function buscarMovimentacoesTorneio(torneioId) {
    return buscarTodas(() => client
      .from('movimentacoes')
      .select(COLUNAS_MOV + ',premio_posicao,nivel_relogio')
      .eq('torneio_id', torneioId)
      .order('id', { ascending: true }));
  }

  // A tela paga o prêmio na eliminação / Classificação.
  function pagaNaEliminacao() {
    return !!torneioAtual && torneioAtual.status === 'aberto';
  }

  // Prêmios já pagos neste torneio aberto: [{ id, posicao, jogador_id, jogador, valor_cent, fechado }].
  function premiosLancadosTorneio() {
    return torneioAtual && torneioAtual.status === 'aberto' ? tsPremiosLancados(movimentacoesTorneio) : [];
  }

  // Já pagou algum prêmio: prêmio total fixo, sem novas entradas.
  function premiacaoIniciada() {
    return premiosLancadosTorneio().length > 0;
  }

  // Texto da confirmação: quem recebe agora e, no primeiro pagamento, o aviso
  // de que o prêmio total fica fixo. pagar: [{ posicao, jogador, valor_cent }].
  function textoPremiosNaHora(pagar) {
    let texto = `Prêmio lançado agora na conta (Em Aberto):\n${pagar
      .map(p => `${p.posicao}º ${p.jogador}: ${formatarMoeda(p.valor_cent / 100)}`)
      .join('\n')}`;
    if (!premiacaoIniciada()) {
      texto += `\n\nÉ o primeiro prêmio pago: a partir dele o prêmio total fica fixo em ${formatarMoeda(tsPremioTotal(movimentacoesTorneio, torneioAtual))} e o torneio não aceita mais registro, rebuy nem add-on.`;
    }
    return texto;
  }

  // Erro numa consulta interrompe a carga: a tela mantém os dados que tinha
  // (antes uma falha passageira mostrava "Nenhum torneio" e sumia com o
  // relógio) e executarSerial mostra "Erro ao atualizar" no canto.
  function dadosOuErro({ data, error }) {
    if (error) throw error;
    return data;
  }

  async function carregarDadosAgora() {

    const tabelasDestaCarga = tabelasMudadasRealtime;
    const completa = cargaCompletaPedida || !tabelasDestaCarga;
    const mudou = tabela => completa || tabelasDestaCarga.has(tabela);
    cargaCompletaPedida = false;
    tabelasMudadasRealtime = null;

    try {

      // Busca tudo antes de trocar a tela (sem misturar dados de duas cargas).
      // Jogadores: só nome e apelido (a busca por CPF/telefone é feita no
      // banco), sem o limite de 1000 linhas.
      const jogadoresDB = mudou('jogadores')
        ? (await buscarTodas(() => client
          .from('jogadores')
          .select('id,nome,apelido,ativo')
          .order('id', { ascending: true })))
          .sort((a, b) => a.nome.localeCompare(b.nome))
        : jogadores;

      const configuracaoDB = dadosOuErro(await client
        .from('configuracoes')
        .select('torneio_atual_id,tipos_registro_ativos,padrao_torneio')
        .eq('id', 1)
        .maybeSingle());

      const torneioAtualId = idTorneioDaTela ?? (configuracaoDB?.torneio_atual_id || null);
      const trocouTorneio = String(torneioAtualId) !== String(idTorneioCarregado);

      // O relógio muda a tabela torneios várias vezes por nível: isso não
      // precisa baixar as movimentações nem os valores de novo.
      const torneioDB = torneioAtualId
        ? dadosOuErro(await client.from('torneios').select('*').eq('id', torneioAtualId).maybeSingle())
        : null;

      const valoresDB = !torneioAtualId
        ? []
        : (mudou('torneio_valores') || trocouTorneio)
          ? dadosOuErro(await client
            .from('torneio_valores')
            .select('*')
            .eq('torneio_id', torneioAtualId)
            .order('ordem', { ascending: true }))
          : valoresTorneio;

      const premiacaoDB = mudou('premiacao_estruturas')
        ? dadosOuErro(await client.from('premiacao_estruturas').select('*').order('id', { ascending: true }))
        : estruturasPremiacao;

      const blindsDB = mudou('estruturas_blinds')
        ? dadosOuErro(await client.from('estruturas_blinds').select('*').order('id', { ascending: true }))
        : estruturasBlinds;

      const movimentacoesDB = !torneioAtualId
        ? []
        : (mudou('movimentacoes') || trocouTorneio)
          ? await buscarMovimentacoesTorneio(torneioAtualId)
          : movimentacoesTorneio;

      jogadores = jogadoresDB || [];
      tiposRegistroAtivos = [...new Set([
        ...TIPOS_REGISTRO_OBRIGATORIOS,
        ...(configuracaoDB?.tipos_registro_ativos || TIPOS_REGISTRO_FIXOS.map(t => t.chave))
      ])];
      padraoTorneio = configuracaoDB?.padrao_torneio || {};
      estruturasPremiacao = premiacaoDB || [];
      estruturasBlinds = blindsDB || [];
      torneioAtual = torneioDB || null;
      valoresTorneio = valoresDB || [];
      movimentacoesTorneio = movimentacoesDB || [];
      idTorneioCarregado = torneioAtualId;
      fixarTorneioDaTela(torneioAtualId);

      if (mudou('torneio_resultados') || trocouTorneio) await carregarResultadosTorneio();
      await carregarAjustesPremiacao();

      assinarRealtimeTorneio(torneioAtualId);

    } catch (erro) {
      // Pedido não atendido: a próxima carga busca tudo de novo.
      cargaCompletaPedida = true;
      ultimaCargaOk = false;
      throw erro;
    }

    ultimaCargaOk = true;
    atualizarTela();
  }

  function atualizarModaisAbertosSeNecessario() {

    if (document.getElementById('modalSelecionarJogador').classList.contains('aberto')) {
      filtrarJogadoresModal();
    }

    atualizarModalAjustarPremiacaoSeAberto();

    // Relatório aberto acompanha os lançamentos em tempo real.
    if (document.getElementById('modalRelatorioTorneio')?.classList.contains('aberto')) {
      renderizarRelatorioTorneio();
    }
  }

  function atualizarTela() {

    atualizarEstatisticasTorneio();
    atualizarRelogioTorneio();

    const semTorneio = document.getElementById('semTorneio');
    const infoTorneio = document.getElementById('infoTorneio');
    const painelPagamento = document.getElementById('painelRegistrarPagamento');
    const faixaNomeTorneio = document.getElementById('faixaNomeTorneio');

    if (!torneioAtual) {

      semTorneio.classList.remove('oculto');
      infoTorneio.classList.add('oculto');
      painelPagamento.classList.add('oculto');
      faixaNomeTorneio.classList.add('oculto');

      atualizarBotoesPagamento();
      renderizarTabelaJogadoresTorneio();
      atualizarModaisAbertosSeNecessario();

      return;
    }

    semTorneio.classList.add('oculto');
    infoTorneio.classList.remove('oculto');
    painelPagamento.classList.remove('oculto');

    faixaNomeTorneio.classList.remove('oculto');
    faixaNomeTorneio.textContent = torneioAtual.nome;

    const estaEncerrado = torneioAtual.status === 'encerrado';

    const btnConfig = document.getElementById('btnConfigTorneioAtual');
    const btnAjustar = document.getElementById('btnAjustarPremiacao');
    const btnEncerrar = document.getElementById('btnEncerrarTorneio');

    if (estaEncerrado) {
      btnConfig.classList.add('disabled');
      btnAjustar.classList.add('disabled');
      btnEncerrar.classList.add('disabled');
      document.getElementById('textoEncerrarTorneio').textContent = 'Encerrado';
    } else {
      document.getElementById('textoEncerrarTorneio').textContent = 'Encerrar';
      if (adminLiberado) {
        btnConfig.classList.remove('disabled');
        btnAjustar.classList.remove('disabled');
        btnEncerrar.classList.remove('disabled');
      }
    }

    atualizarBotoesPagamento();
    renderizarTabelaJogadoresTorneio();
    atualizarModaisAbertosSeNecessario();
  }

  async function abrirModalConfigTorneioAtual() {

    if (!adminLiberado || !torneioAtual) return;

    if (torneioAtual.status === 'encerrado') {
      await mostrarAlerta('Este torneio está encerrado e não pode mais ser configurado.');
      return;
    }

    modoEdicaoEstruturas = 'torneio';

    preencherCamposEstruturas({
      premiacaoId: torneioAtual.premiacao_estrutura_id,
      arredondamento: torneioAtual.arredondamento_premiacao ?? 1,
      blindsId: torneioAtual.estrutura_blinds_id,
      limiteRebuy: torneioAtual.limite_rebuy,
      limiteAddon: torneioAtual.limite_addon
    });

    document.getElementById('premiacaoResumoTexto').textContent =
      textoResumoPremiacao(torneioAtual.premiacao_estrutura_id, torneioAtual.arredondamento_premiacao ?? 1);

    const container = document.getElementById('linhasTiposEditar');
    container.innerHTML = '';

    const tiposDisponiveis = TIPOS_REGISTRO_FIXOS.filter(t => tiposRegistroAtivos.includes(t.chave));

    if (tiposDisponiveis.length === 0) {
      container.innerHTML = '<p style="color:var(--apagado);">Nenhum tipo ativo globalmente. Ative em "Estruturas de Torneio".</p>';
    } else {
      tiposDisponiveis.forEach(t => {
        const existente = valoresTorneio.find(v => v.tipo === t.nome);
        criarLinhaTipoFixo(t, existente ? existente.valor_total : 0, existente ? existente.valor_rake : 0, 'linhasTiposEditar', !!existente, existente ? existente.fichas : 0);
      });
    }

    document.getElementById('valoresResumoTexto').innerHTML = valoresTorneio.length > 0
      ? valoresTorneio.map(v => `${escapeHtml(v.tipo)}: ${formatarMoeda(Number(v.valor_total))}`).join('<br>')
      : 'Nenhum valor configurado ainda.';

    document.getElementById('blindsResumoTexto').textContent = textoResumoBlinds(torneioAtual.estrutura_blinds_id);
    document.getElementById('limitesResumoTexto').textContent = textoResumoLimites(torneioAtual.limite_rebuy, torneioAtual.limite_addon);

    document.getElementById('modalConfigTorneioAtual').classList.add('aberto');
  }

  // Preenche os campos das telas de Premiação, Blinds e Limites.
  function preencherCamposEstruturas({ premiacaoId, arredondamento, blindsId, limiteRebuy, limiteAddon }) {

    const estruturaPremiacao = estruturasPremiacao.find(e => e.id === Number(premiacaoId));

    document.getElementById('selectEstruturaPremiacaoModal').value = premiacaoId || '';
    document.getElementById('nomeEstruturaPremiacaoEscolhida').textContent = estruturaPremiacao ? estruturaPremiacao.nome : 'Nenhuma selecionada';
    document.getElementById('inputArredondamentoPremiacao').value = arredondamento;

    document.getElementById('selectEstruturaBlindsModal').value = blindsId || '';
    document.getElementById('nomeEstruturaBlindsEscolhida').textContent = textoResumoBlinds(blindsId);

    document.getElementById('inputLimiteRebuy').value = limiteRebuy ?? '';
    document.getElementById('inputLimiteAddon').value = limiteAddon ?? '';
  }

  function abrirModalEditarPremiacaoTorneio(modo) {

    if (modo) modoEdicaoEstruturas = modo;

    document.getElementById(modalPaiEdicaoEstruturas()).classList.remove('aberto');
    document.getElementById('modalEditarPremiacaoTorneio').classList.add('aberto');
  }

  async function fecharModalEditarPremiacaoTorneio() {

    const estruturaId = document.getElementById('selectEstruturaPremiacaoModal').value;
    const arredondamento = lerArredondamentoInput();

    if (modoEdicaoEstruturas === 'padrao') {
      const salvou = await salvarPadraoTorneio({
        premiacao_estrutura_id: estruturaId ? Number(estruturaId) : null,
        arredondamento_premiacao: arredondamento
      });
      if (!salvou) return;
      atualizarPreviewsConfigTorneio();
    } else {
      document.getElementById('premiacaoResumoTexto').textContent = textoResumoPremiacao(estruturaId, arredondamento);
    }

    document.getElementById('modalEditarPremiacaoTorneio').classList.remove('aberto');
    document.getElementById(modalPaiEdicaoEstruturas()).classList.add('aberto');
  }

  function abrirModalLimitesTorneio(modo) {

    if (modo) modoEdicaoEstruturas = modo;

    document.getElementById(modalPaiEdicaoEstruturas()).classList.remove('aberto');
    document.getElementById('modalLimitesTorneio').classList.add('aberto');
  }

  async function fecharModalLimitesTorneio() {

    const limiteRebuy = lerLimiteInput('inputLimiteRebuy');
    const limiteAddon = lerLimiteInput('inputLimiteAddon');

    if (modoEdicaoEstruturas === 'padrao') {
      const salvou = await salvarPadraoTorneio({ limite_rebuy: limiteRebuy, limite_addon: limiteAddon });
      if (!salvou) return;
      atualizarPreviewsConfigTorneio();
    } else {
      document.getElementById('limitesResumoTexto').textContent = textoResumoLimites(limiteRebuy, limiteAddon);
    }

    document.getElementById('modalLimitesTorneio').classList.remove('aberto');
    document.getElementById(modalPaiEdicaoEstruturas()).classList.add('aberto');
  }

  function abrirModalEditarValoresTorneio() {

    document.getElementById('modalConfigTorneioAtual').classList.remove('aberto');
    document.getElementById('modalEditarValoresTorneio').classList.add('aberto');
  }

  function fecharModalEditarValoresTorneio() {

    const tiposPreenchidos = lerLinhasTiposPagamento('linhasTiposEditar');

    document.getElementById('valoresResumoTexto').innerHTML = tiposPreenchidos.length > 0
      ? tiposPreenchidos.map(t => `${escapeHtml(t.tipo)}: ${formatarMoeda(Number(t.valor_total))}`).join('<br>')
      : 'Nenhum valor configurado ainda.';

    document.getElementById('modalEditarValoresTorneio').classList.remove('aberto');
    document.getElementById('modalConfigTorneioAtual').classList.add('aberto');
  }

  function abrirModalEditarBlindsTorneio(modo) {

    if (modo) modoEdicaoEstruturas = modo;

    document.getElementById(modalPaiEdicaoEstruturas()).classList.remove('aberto');
    document.getElementById('modalEditarBlindsTorneio').classList.add('aberto');
  }

  async function fecharModalEditarBlindsTorneio() {

    const estruturaId = document.getElementById('selectEstruturaBlindsModal').value;

    if (modoEdicaoEstruturas === 'padrao') {
      const salvou = await salvarPadraoTorneio({ estrutura_blinds_id: estruturaId ? Number(estruturaId) : null });
      if (!salvou) return;
      atualizarPreviewsConfigTorneio();
    } else {
      document.getElementById('blindsResumoTexto').textContent = textoResumoBlinds(estruturaId);
    }

    document.getElementById('modalEditarBlindsTorneio').classList.remove('aberto');
    document.getElementById(modalPaiEdicaoEstruturas()).classList.add('aberto');
  }

  function fecharModalConfigTorneioAtual() {

    document.getElementById('modalConfigTorneioAtual').classList.remove('aberto');
  }

  async function confirmarConfigTorneioAtual() {

    if (!torneioAtual) return;

    const tipos = lerLinhasTiposPagamento('linhasTiposEditar')
      .map(t => ({ ...t, torneio_id: torneioAtual.id }));

    if (tipos.length === 0) {
      await mostrarAlerta('Adicione ao menos um tipo de pagamento com valor');
      return;
    }

    const select = document.getElementById('selectEstruturaPremiacaoModal');
    const novaEstruturaId = select.value ? Number(select.value) : null;

    const selectBlinds = document.getElementById('selectEstruturaBlindsModal');
    const novaEstruturaBlindsId = selectBlinds.value ? Number(selectBlinds.value) : null;

    const arredondamento = lerArredondamentoInput();
    const limiteRebuy = lerLimiteInput('inputLimiteRebuy');
    const limiteAddon = lerLimiteInput('inputLimiteAddon');

    const btn = document.getElementById('btnSalvarConfigTorneio');
    btn.classList.add('disabled');

    const { error: erroDelete } = await client
      .from('torneio_valores')
      .delete()
      .eq('torneio_id', torneioAtual.id);

    if (erroDelete) {
      btn.classList.remove('disabled');
      await mostrarAlerta('Erro ao salvar valores do torneio');
      console.error(erroDelete);
      return;
    }

    const { error: erroInsert } = await client
      .from('torneio_valores')
      .insert(tipos);

    if (erroInsert) {
      btn.classList.remove('disabled');
      await mostrarAlerta('Erro ao salvar valores do torneio');
      console.error(erroInsert);
      return;
    }

    const dadosEstrutura = {
      premiacao_estrutura_id: novaEstruturaId,
      estrutura_blinds_id: novaEstruturaBlindsId,
      arredondamento_premiacao: arredondamento
    };

    const { error: erroEstrutura } = await client
      .from('torneios')
      .update({ ...dadosEstrutura, limite_rebuy: limiteRebuy, limite_addon: limiteAddon })
      .eq('id', torneioAtual.id);

    btn.classList.remove('disabled');

    if (erroEstrutura) {
      await mostrarAlerta('Erro ao salvar estrutura de premiação');
      console.error(erroEstrutura);
      return;
    }

    fecharModalConfigTorneioAtual();

    carregarDados();
  }

  // ---------------------------------------------------------------------------
  // Encerrar o torneio
  // ---------------------------------------------------------------------------
  // Os prêmios (manuais ou da estrutura) vão para o Em Aberto de cada premiado.
  // O banco (sql/028) calcula tudo de novo e confere com o que a confirmação
  // mostrou: se a classificação, as entradas ou a premiação mudaram enquanto
  // ela estava aberta, recusa e nada é gravado. A chave da operação fica a
  // mesma até encerrar: tocar de novo depois de uma queda de rede não paga
  // duas vezes.

  let encerramentoEmAndamento = false;
  let chaveEncerramento = null; // { torneioId, chave }

  // Inscritos sem colocação: oferece preencher das piores posições livres
  // para cima, sem tocar nas posições premiadas (nem no 1º).
  async function oferecerPreencherColocacoes() {

    const inscritos = inscritosDoTorneio();
    const comPosicao = new Set(resultadosTorneio.map(r => r.jogador));
    const faltando = Array.from(inscritos.keys()).filter(nome => !comPosicao.has(nome)).sort((a, b) => a.localeCompare(b));

    if (faltando.length === 0) return;

    const premiadas = premiosTorneioAtual().filter(p => tsCentavos(p.valor) > 0 || String(p.texto || '').trim());
    const ultimaPremiada = premiadas.length ? Math.max(...premiadas.map(p => p.posicao)) : 0;
    const usadas = resultadosTorneio.map(r => Number(r.posicao));
    const preenchidas = tsPreencherColocacoes(faltando, usadas, inscritos.size, Math.max(ultimaPremiada + 1, 2));

    if (preenchidas.length === 0) return;

    const sobram = faltando.length - preenchidas.length;
    const ok = await mostrarConfirm(
      `${faltando.length} jogador(es) sem colocação: ${faltando.join(', ')}.\n\n`
      + 'Preencher automaticamente, das piores posições livres para cima? As posições premiadas e o 1º lugar não são preenchidos.\n'
      + preenchidas.map(p => `${p.jogador}: ${p.posicao}º`).join('\n')
      + (sobram > 0 ? `\n\n${sobram} jogador(es) continuam sem colocação (só cabem em posições premiadas).` : '')
      + '\n\nConfirmar preenche e continua. Cancelar continua sem preencher.'
    );

    if (!ok) return;

    const atuais = resultadosTorneio.map(r => ({ jogador_id: Number(r.jogador_id), posicao: Number(r.posicao) }));
    const novos = preenchidas.map(p => ({ jogador_id: Number(inscritos.get(p.jogador)), posicao: p.posicao }));

    const { error } = await client.rpc('salvar_classificacao_torneio', {
      p_torneio_id: torneioAtual.id,
      p_resultados: [...resultadosTorneio.map(r => ({
        jogador_id: Number(r.jogador_id), posicao: Number(r.posicao), eliminado_por_id: r.eliminado_por_id ?? null
      })), ...novos],
      p_esperado: atuais,
      p_rankings: []
    });

    if (error) {
      console.error(error);
      await mostrarAlerta(mensagemErroGravar(error, 'Erro ao preencher as colocações. Confira em Classificação.'));
    }

    await carregarDados();
  }

  async function encerrarTorneio() {

    if (!adminLiberado || !torneioAtual || torneioAtual.status === 'encerrado' || encerramentoEmAndamento) return;

    const btn = document.getElementById('btnEncerrarTorneio');
    encerramentoEmAndamento = true;
    travarBotao(btn, true);

    try {
      await executarEncerramento();
    } finally {
      encerramentoEmAndamento = false;
      travarBotao(btn, false);
      atualizarTela();
    }
  }

  async function executarEncerramento() {

    // Dados de agora: a tela pode estar com dados velhos (ao vivo caído).
    await carregarDados();

    if (!ultimaCargaOk) {
      await mostrarAlerta('Não deu para atualizar os dados do torneio. Confira a internet e tente encerrar de novo.');
      return;
    }

    if (!torneioAtual || torneioAtual.status === 'encerrado') {
      await mostrarAlerta('Este torneio já foi encerrado (em outro aparelho).');
      return;
    }

    await oferecerPreencherColocacoes();

    const enc = montarEncerramento();

    if (enc.erro) {
      await mostrarAlerta(enc.erro);
      return;
    }

    if (enc.semPremiacao) {
      await mostrarAlerta(`Este torneio tem ${formatarMoeda(enc.totalCent / 100)} de prêmio e nenhuma premiação definida. Escolha uma estrutura em Configurar ou defina os valores em Ajustar Prêmio antes de encerrar.`);
      return;
    }

    const partes = [`Encerrar o torneio "${torneioAtual.nome}"? Não será mais possível registrar pagamentos nem mudar a premiação. As colocações premiadas ficam travadas.`];

    if (enc.linhas.length > 0) {
      partes.push(`Prêmios que serão lançados agora no Em Aberto (abre a comanda de quem não tiver uma aberta):\n${enc.linhas.join('\n')}`);
    }

    if (enc.linhasJaPagas.length > 0) {
      partes.push(`Já pagos na eliminação (não são lançados de novo):\n${enc.linhasJaPagas.join('\n')}`);
    }

    if (enc.semJogador.length > 0) {
      partes.push(`Sem jogador na classificação (não serão pagos): ${enc.semJogador.join(', ')}. Para pagar, cancele e defina a colocação em Classificação.`);
    }

    partes.push(enc.jaPagoCent > 0
      ? `Prêmio total: ${formatarMoeda(enc.totalCent / 100)} · Já pago: ${formatarMoeda(enc.jaPagoCent / 100)} · Será pago agora: ${formatarMoeda((enc.pagoCent - enc.jaPagoCent) / 100)}`
      : `Prêmio total: ${formatarMoeda(enc.totalCent / 100)} · Será pago: ${formatarMoeda(enc.pagoCent / 100)}`);

    if (enc.naoDistribuidoCent > 0) {
      const motivos = [];
      if (enc.semJogadorCent > 0) motivos.push(`${formatarMoeda(enc.semJogadorCent / 100)} de posições sem jogador`);
      const foraDaPremiacao = enc.naoDistribuidoCent - enc.semJogadorCent;
      if (foraDaPremiacao > 0) motivos.push(`${formatarMoeda(foraDaPremiacao / 100)} que a premiação por posição não distribui`);
      partes.push(`ATENÇÃO: ${formatarMoeda(enc.naoDistribuidoCent / 100)} do prêmio NÃO serão pagos (${motivos.join(' e ')}).`);
    }

    if (!await mostrarConfirm(partes.join('\n\n'))) return;

    if (enc.naoDistribuidoCent > 0
        && !await mostrarConfirm(`Confirma encerrar deixando ${formatarMoeda(enc.naoDistribuidoCent / 100)} do prêmio sem pagar? Depois de encerrado, esse valor não pode mais ser lançado por aqui.`)) {
      return;
    }

    if (!chaveEncerramento || chaveEncerramento.torneioId !== torneioAtual.id) {
      chaveEncerramento = { torneioId: torneioAtual.id, chave: gerarChaveOperacao() };
    }

    let error = null;

    try {
      ({ error } = await client.rpc('encerrar_torneio', {
        p_torneio_id: torneioAtual.id,
        p_premios_esperados: enc.lista,
        p_nao_distribuido_cent: enc.naoDistribuidoCent,
        p_chave: chaveEncerramento.chave
      }));
    } catch (erro) {
      error = erro;
    }

    if (error) {
      console.error(error);
      const texto = String(error.message || '');
      await mostrarAlerta(/^TORNEIO_ENCERRADO|já encerrado/.test(texto)
        ? 'Este torneio já foi encerrado (em outro aparelho). Os prêmios não foram lançados de novo.'
        : mensagemErroGravar(error, 'Erro ao encerrar o torneio. Nada foi gravado; tente de novo.'));
      await carregarDados();
      return;
    }

    // O torneio continua como "torneio atual" depois de encerrado, para o
    // diretor permanecer na página dele e conferir o fechamento. Ele deixa
    // de ser o atual quando outro torneio for selecionado.
    chaveEncerramento = null;

    await carregarDados();
  }

  function variantesRegistro() {

    return valoresTorneio
      .filter(v => VALORES_REGISTRO.includes(v.tipo))
      .map(v => {
        if (v.tipo === 'Buy-in' || v.tipo === 'Free' || v.tipo === 'Buy-in Free') return { ...v };
        return { ...v, tipo: `Buy-in ${v.tipo}` };
      });
  }

  function variantesRebuy() {

    return valoresTorneio
      .filter(v => VALORES_REBUY.includes(v.tipo))
      .map(v => ({ ...v, tipo: v.tipo === 'Rebuy' ? 'Rebuy' : `Rebuy ${v.tipo}` }));
  }

  function atualizarBotoesPagamento() {

    const container = document.getElementById('botoesPagamento');
    const semTipo = document.getElementById('semTipoPagamento');

    container.innerHTML = '';

    if (!torneioAtual || valoresTorneio.length === 0) {
      container.classList.add('oculto');
      semTipo.classList.remove('oculto');
      semTipo.textContent = 'Nenhum torneio em andamento.';
      return;
    }

    if (torneioAtual.status === 'encerrado') {
      container.classList.add('oculto');
      semTipo.classList.remove('oculto');
      semTipo.textContent = 'Este torneio está encerrado. Não é possível registrar novos pagamentos.';
      return;
    }

    if (premiacaoIniciada()) {
      container.classList.add('oculto');
      semTipo.classList.remove('oculto');
      semTipo.textContent = 'O torneio já começou a pagar prêmios: não aceita mais registro, rebuy nem add-on. Para corrigir uma entrada, desfaça antes as eliminações premiadas.';
      return;
    }

    container.classList.remove('oculto');
    semTipo.classList.add('oculto');

    const registros = variantesRegistro();
    const rebuys = variantesRebuy();
    const outros = valoresTorneio.filter(v => v.tipo === 'Add-on');

    function criarBotaoTilePagamento(icone, texto, onclick) {

      const btn = document.createElement('button');

      btn.className = 'btn-tile btn-blue' + (adminLiberado ? '' : ' disabled');
      btn.innerHTML = `<span class="btn-tile-icone">${icone}</span><span>${escapeHtml(texto)}</span>`;
      btn.onclick = onclick;

      container.appendChild(btn);
    }

    if (registros.length > 0) {
      criarBotaoTilePagamento(ICONES_SVG.register, 'Registro', () => abrirModalSelecionarJogador('REGISTRO'));
    }

    // Um único botão Rebuy; se houver Duplo/Triplo, a escolha é feita após selecionar o jogador.
    if (rebuys.length === 1) {
      criarBotaoTilePagamento(ICONES_SVG.refresh, rebuys[0].tipo, () => abrirModalSelecionarJogador(rebuys[0]));
    } else if (rebuys.length > 1) {
      criarBotaoTilePagamento(ICONES_SVG.refresh, 'Rebuy', () => abrirModalSelecionarJogador('REBUY'));
    }

    outros.forEach(v => {
      criarBotaoTilePagamento(ICONES_SVG.plus, v.tipo, () => abrirModalSelecionarJogador(v));
    });
  }

  function renderizarTabelaJogadoresTorneio() {

    const tabela = document.getElementById('tabelaJogadoresTorneio');

    tabela.innerHTML = '';

    if (!torneioAtual) {
      tabela.innerHTML = '<tr><td colspan="5" style="color:var(--apagado);">Nenhum torneio selecionado.</td></tr>';
      return;
    }

    // Uma passada só pelas movimentações, agrupando por jogador.
    const movsPorJogador = new Map();

    movimentacoesTorneio.forEach(m => {
      if (m.tipo === 'Pagamento') return;
      if (!movsPorJogador.has(m.jogador)) movsPorJogador.set(m.jogador, []);
      movsPorJogador.get(m.jogador).push(m);
    });

    if (movsPorJogador.size === 0) {
      tabela.innerHTML = '<tr><td colspan="5" style="color:var(--apagado);">Nenhum jogador registrado ainda.</td></tr>';
      return;
    }

    // Eliminados vão para o fim, do melhor para o pior colocado.
    const posicoes = new Map(resultadosTorneio.map(r => [r.jogador, Number(r.posicao) || 0]));
    const posicaoDe = nome => posicoes.get(nome) || 0;
    const eliminado = nome => posicaoDe(nome) > 1;

    const nomesJogadores = Array.from(movsPorJogador.keys())
      .sort((a, b) => (eliminado(a) - eliminado(b)) || (posicaoDe(a) - posicaoDe(b)) || a.localeCompare(b));

    // Prêmio já pago na eliminação: a colocação aparece em verde, com o valor.
    const premioPagoPorJogador = new Map(premiosLancadosTorneio().map(l => [String(l.jogador_id), l]));

    tabela.innerHTML = nomesJogadores.map(nome => {

      const movsJogador = movsPorJogador.get(nome);
      const posicao = posicaoDe(nome);
      const premioPago = premioPagoPorJogador.get(String(movsJogador[0].jogador_id));
      const pagoAqui = !!premioPago && premioPago.posicao === posicao;
      // No celular só a posição (verde = pago): o valor está no quadro Premiação.
      const textoPosicao = pagoAqui
        ? `${posicao}º<span class="dir-posicao-valor"> · ${formatarMoedaSemZeros(premioPago.valor_cent / 100)}</span>`
        : `${posicao}º`;

      const registro = movsJogador.find(m => m.tipo === 'Registro' || (m.tipo === 'Entrada' && NOMES_BUYIN.includes(m.tipo_registro)));
      const qtdRebuys = movsJogador.filter(m => m.tipo === 'Rebuy' || (m.tipo === 'Entrada' && m !== registro && m.tipo_registro !== 'Add-on')).length;
      const temAddon = movsJogador.some(m => m.tipo === 'Add-on' || m.tipo_registro === 'Add-on');
      const totalPagoCentavos = movsJogador
        .filter(m => m.tipo !== 'Saída')
        .reduce((soma, m) => soma + paraCentavos(m.valor), 0);

      return `
        <tr class="${posicao > 1 ? 'dir-linha-eliminado' : ''}">
          <td>
            <button type="button" class="dir-jogador-nome" data-nome="${escapeHtml(nome)}" data-jogador-id="${Number(movsJogador[0].jogador_id) || ''}" title="Opções do jogador">
              ${posicao ? `<span class="dir-posicao${posicao === 1 ? ' campeao' : ''}${pagoAqui ? ' pago' : ''}"${pagoAqui ? ` title="Prêmio de ${formatarMoeda(premioPago.valor_cent / 100)} já lançado na conta"` : ''}>${textoPosicao}</span>` : ''}
              <span>${escapeHtml(nome)}</span>
            </button>
          </td>
          <td>${registro ? escapeHtml(registro.tipo_registro) : '-'}</td>
          <td>${qtdRebuys}</td>
          <td>${temAddon ? '✓' : '-'}</td>
          <td>${formatarMoeda(deCentavos(totalPagoCentavos))}</td>
        </tr>
      `;
    }).join('');
  }

  function abrirModalSelecionarJogador(valorTipo) {

    if (!adminLiberado || !torneioAtual || torneioAtual.status === 'encerrado') return;

    pagamentoTipoSelecionado = valorTipo;

    document.getElementById('modalSelecionarJogadorTitulo').textContent = valorTipo === 'REGISTRO'
      ? 'Selecionar Jogador — Registro/Inscrição'
      : valorTipo === 'REBUY'
        ? 'Selecionar Jogador — Rebuy'
        : `Selecionar Jogador — ${valorTipo.tipo} (${formatarMoeda(Number(valorTipo.valor_total))})`;

    document.getElementById('pesquisaJogadorModal').value = '';

    mostrarBuscaJogadorModal();
    renderizarListaJogadoresModal('');

    document.getElementById('modalSelecionarJogador').classList.add('aberto');

    document.getElementById('pesquisaJogadorModal').focus();
  }

  function fecharModalSelecionarJogador() {

    pagamentoTipoSelecionado = null;

    document.getElementById('modalSelecionarJogador').classList.remove('aberto');
  }

  function mostrarBuscaJogadorModal() {
    document.getElementById('selecionarJogadorBusca').classList.remove('oculto');
    document.getElementById('acoesSelecionarJogador').classList.remove('oculto');
    document.getElementById('selecionarJogadorNovo').classList.add('oculto');
  }

  function mostrarCadastroJogadorModal() {
    if (pagamentoTipoSelecionado !== 'REGISTRO') return;
    document.getElementById('novoJogadorNomeDiretor').value = document.getElementById('pesquisaJogadorModal').value.trim();
    document.getElementById('novoJogadorTelefoneDiretor').value = '';
    document.getElementById('selecionarJogadorBusca').classList.add('oculto');
    document.getElementById('acoesSelecionarJogador').classList.add('oculto');
    document.getElementById('selecionarJogadorNovo').classList.remove('oculto');
    setTimeout(() => document.getElementById('novoJogadorNomeDiretor').focus(), 50);
  }

  let cadastrandoJogador = false;

  async function cadastrarERegistrarJogador() {

    const btn = document.getElementById('btnCadastrarRegistrar');

    if (!adminLiberado || pagamentoTipoSelecionado !== 'REGISTRO' || cadastrandoJogador) return;

    const nome = document.getElementById('novoJogadorNomeDiretor').value.trim().replace(/\s+/g, ' ');
    const telefone = document.getElementById('novoJogadorTelefoneDiretor').value.trim();

    if (!nome) {
      await mostrarAlerta('Informe o nome do jogador');
      return;
    }

    const existente = jogadores.find(j => j.nome.toLowerCase() === nome.toLowerCase());

    if (existente) {
      if (existente.ativo === false) {
        await mostrarAlerta(`Já existe um jogador chamado ${existente.nome}, mas está inativo. Reative o cadastro em Jogadores.`);
        return;
      }
      if (!await mostrarConfirm(`Já existe um jogador chamado ${existente.nome}. Registrar esse jogador?`)) return;
      selecionarJogadorModal(existente);
      return;
    }

    cadastrandoJogador = true;
    travarBotao(btn, true);

    let resposta;
    try {
      resposta = await client
        .from('jogadores')
        .insert([{ nome, telefone, cpf: '' }])
        .select('id,nome,apelido,ativo')
        .single();
    } catch (erro) {
      resposta = { error: erro };
    } finally {
      cadastrandoJogador = false;
      travarBotao(btn, false);
    }

    if (resposta.error) {
      console.error(resposta.error);
      await mostrarAlerta(resposta.error.code === '23505'
        ? 'Já existe um jogador com esse nome (cadastrado em outro aparelho). Volte e pesquise pelo nome.'
        : mensagemErroGravar(resposta.error, 'Erro ao cadastrar jogador. Tente de novo.'));
      if (resposta.error.code === '23505') carregarDados();
      return;
    }

    jogadores.push(resposta.data);
    jogadores.sort((a, b) => a.nome.localeCompare(b.nome));

    selecionarJogadorModal(resposta.data);
  }

  document.getElementById('novoJogadorNomeDiretor').addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); cadastrarERegistrarJogador(); }
  });

  function filtrarJogadoresModal() {

    const pesquisa = document.getElementById('pesquisaJogadorModal').value;

    renderizarListaJogadoresModal(pesquisa);
  }

  // ---- Busca por CPF / telefone (no banco, sql/025) ----
  // A tela não baixa CPF nem telefone: com 3 dígitos ou mais o banco devolve
  // só o código de quem combina.

  const idsPorDigitos = criarBuscaPorDigitos(() => {
    if (document.getElementById('modalSelecionarJogador').classList.contains('aberto')) filtrarJogadoresModal();
  });

  // Inscritos no torneio atual (fizeram buy-in), pelo código do jogador.
  function idsInscritosTorneio() {
    return new Set(movimentacoesTorneio
      .filter(m => NOMES_BUYIN.includes(m.tipo_registro))
      .map(m => String(m.jogador_id)));
  }

  let sugestoesModal = [];
  let indiceSugestaoModal = 0;

  const ICONE_NOVO_JOGADOR_DIRETOR = '<svg class="cg-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="10" cy="8" r="3.5"/><path d="M3 20c0-3.5 3-6 7-6 1.5 0 2.9.3 4 1M18 14v6M15 17h6"/></svg>';

  function renderizarListaJogadoresModal(pesquisa) {

    const lista = document.getElementById('listaJogadoresModal');

    const termo = pesquisa.trim().toLowerCase();

    const ehRegistro = pagamentoTipoSelecionado === 'REGISTRO';

    // Rebuy e Add-on: só quem já se inscreveu neste torneio.
    const inscritos = ehRegistro ? null : idsInscritosTorneio();

    let candidatos;

    if (!termo) {

      candidatos = ehRegistro
        ? [] // limpo até digitar
        : movimentacoesTorneio
          .filter(m => NOMES_BUYIN.includes(m.tipo_registro))
          .map(m => jogadores.find(j => String(j.id) === String(m.jogador_id)) || { id: m.jogador_id, nome: m.jogador })
          .filter((j, i, todos) => todos.findIndex(x => String(x.id) === String(j.id)) === i)
          .sort((a, b) => a.nome.localeCompare(b.nome));

    } else {

      const ids = idsPorDigitos(termo);

      candidatos = jogadores
        .filter(j => j.ativo !== false)
        .filter(j => jogadorCombinaBusca(j, termo) || (!!ids && ids.has(String(j.id))))
        .sort((a, b) => compararBuscaJogador(a, b, termo));

      if (inscritos) {
        candidatos = candidatos.filter(j => inscritos.has(String(j.id)));
      }
    }

    sugestoesModal = candidatos.slice(0, 50);
    indiceSugestaoModal = 0;

    let html = '';

    if (sugestoesModal.length) {
      html = sugestoesModal.map((j, i) => `
        <button type="button" class="cg-busca-item${i === 0 ? ' destacado' : ''}" data-indice="${i}">
          ${escapeHtml(j.nome)}
          ${j.apelido ? `<small>${escapeHtml(j.apelido)}</small>` : ''}
        </button>
      `).join('');
    } else if (termo || !ehRegistro) {
      html = `<div class="cg-busca-vazio">${
        termo
          ? 'Nenhum jogador encontrado.'
          : 'Nenhum jogador registrado neste torneio ainda.'
      }</div>`;
    }

    // Registro: depois de digitar, oferece cadastrar o jogador ali mesmo (como no Cash Game).
    if (ehRegistro && termo) {
      html += `<button type="button" class="cg-busca-novo" data-click="mostrarCadastroJogadorModal()">${ICONE_NOVO_JOGADOR_DIRETOR}<span>Cadastrar novo jogador</span></button>`;
    }

    lista.innerHTML = html;
  }

  function destacarSugestaoModal(novo) {
    indiceSugestaoModal = novo;
    document.querySelectorAll('#listaJogadoresModal .cg-busca-item').forEach((el, i) => {
      el.classList.toggle('destacado', i === indiceSugestaoModal);
      if (i === indiceSugestaoModal) el.scrollIntoView({ block: 'nearest' });
    });
  }

  document.getElementById('listaJogadoresModal').addEventListener('click', e => {
    const item = e.target.closest('.cg-busca-item');
    if (item) selecionarJogadorModal(sugestoesModal[Number(item.dataset.indice)]);
  });

  // jogador: { id, nome } (da lista da busca ou recém-cadastrado).
  function selecionarJogadorModal(jogador) {

    if (!jogador || !jogador.id || !pagamentoTipoSelecionado) return;

    const alvo = pagamentoTipoSelecionado;

    fecharModalSelecionarJogador();

    if (alvo === 'REGISTRO') {
      processarRegistro(jogador);
      return;
    }

    if (alvo === 'REBUY') {
      const rebuys = variantesRebuy();
      if (rebuys.length === 1) abrirModalPagamento(jogador, rebuys[0]);
      else if (rebuys.length > 1) abrirModalEscolherBuyIn(jogador, rebuys);
      return;
    }

    abrirModalPagamento(jogador, alvo);
  }

  async function processarRegistro(jogador) {

    // Conferência rápida na tela; o banco confere de novo ao gravar
    // (outro aparelho pode ter inscrito o jogador agora).
    if (idsInscritosTorneio().has(String(jogador.id))) {
      await mostrarAlerta(`${jogador.nome} já está registrado neste torneio.`);
      return;
    }

    const registros = variantesRegistro();

    if (registros.length === 0) {
      await mostrarAlerta('Nenhuma opção de registro configurada para este torneio.');
      return;
    }

    if (registros.length === 1) {
      abrirModalPagamento(jogador, registros[0]);
      return;
    }

    abrirModalEscolherBuyIn(jogador, registros);
  }

  function abrirModalEscolherBuyIn(jogador, registros) {

    document.getElementById('escolherBuyInResumo').textContent = `Jogador: ${jogador.nome}`;

    const container = document.getElementById('opcoesBuyIn');
    container.innerHTML = '';

    registros.forEach(v => {

      const btn = document.createElement('button');

      btn.className = 'btn-blue';
      btn.style.marginBottom = '8px';
      btn.textContent = `${v.tipo} — ${formatarMoeda(Number(v.valor_total))}`;
      btn.onclick = () => {
        fecharModalEscolherBuyIn();
        abrirModalPagamento(jogador, v);
      };

      container.appendChild(btn);
    });

    document.getElementById('modalEscolherBuyIn').classList.add('aberto');
  }

  function fecharModalEscolherBuyIn() {

    document.getElementById('modalEscolherBuyIn').classList.remove('aberto');
  }

  document.getElementById('pesquisaJogadorModal')
    .addEventListener('keydown', function(e) {

      if (e.key === 'ArrowDown' && sugestoesModal.length) {
        e.preventDefault();
        destacarSugestaoModal(Math.min(indiceSugestaoModal + 1, sugestoesModal.length - 1));
      }

      if (e.key === 'ArrowUp' && sugestoesModal.length) {
        e.preventDefault();
        destacarSugestaoModal(Math.max(indiceSugestaoModal - 1, 0));
      }

      if (e.key === 'Enter') {

        e.preventDefault();

        const escolhido = sugestoesModal[indiceSugestaoModal];

        if (escolhido) {
          selecionarJogadorModal(escolhido);
        } else if (pagamentoTipoSelecionado === 'REGISTRO' && this.value.trim()) {
          mostrarCadastroJogadorModal();
        }
      }
  });

  function criarLinhaTipoFixo(tipoFixo, total, rake, containerId, ativo = false, fichas = 0) {

    const div = document.createElement('div');

    div.className = 'linha-tipo-pagamento';
    div.dataset.tipoChave = tipoFixo.chave;
    div.dataset.tipoNome = tipoFixo.nome;

    if (tipoFixo.chave === 'bounty') {

      div.innerHTML = `
        <span class="tipo-nome-fixo">${escapeHtml(tipoFixo.nome)}</span>
        <input type="number" class="tipo-total" placeholder="Valor do bounty" min="0" value="${total}" style="flex:2;">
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
        <input type="number" class="tipo-total" placeholder="Valor (pode ser 0)" min="0" value="${total || ''}">
        <input type="number" class="tipo-rake" placeholder="Rake" min="0" value="${rake || ''}">
        <input type="number" class="tipo-fichas" placeholder="Fichas" title="Montante de fichas desta entrada" min="0" step="1" inputmode="numeric" value="${fichas || ''}">
      `;

      document.getElementById(containerId).appendChild(div);
      return;
    }

    div.innerHTML = `
      <span class="tipo-nome-fixo">${escapeHtml(tipoFixo.nome)}</span>
      <input type="number" class="tipo-total" placeholder="Valor total (deixe vazio p/ desativar)" min="0" value="${total}">
      <input type="number" class="tipo-rake" placeholder="Rake" min="0" value="${rake}">
      <span class="tipo-prize">R$ 0,00</span>
      <input type="number" class="tipo-fichas" placeholder="Fichas" title="Montante de fichas desta entrada" min="0" step="1" inputmode="numeric" value="${fichas || ''}">
    `;

    const inputTotal = div.querySelector('.tipo-total');
    const inputRake = div.querySelector('.tipo-rake');
    const spanPrize = div.querySelector('.tipo-prize');

    function recalcular() {
      const total = parseFloat(inputTotal.value) || 0;
      const rake = parseFloat(inputRake.value) || 0;
      const prize = Math.max(total - rake, 0);
      spanPrize.textContent = `${formatarMoeda(prize)}`;
    }

    inputTotal.addEventListener('input', recalcular);
    inputRake.addEventListener('input', recalcular);

    recalcular();

    document.getElementById(containerId).appendChild(div);
  }

  function lerLinhasTiposPagamento(containerId) {

    const linhas = Array.from(document.querySelectorAll(`#${containerId} .linha-tipo-pagamento`));

    return linhas
      .map((linha, index) => {

        const tipoNome = linha.dataset.tipoNome;
        const total = parseFloat(linha.querySelector('.tipo-total').value) || 0;
        const inputRake = linha.querySelector('.tipo-rake');
        const rake = inputRake ? (parseFloat(inputRake.value) || 0) : 0;
        const ehBounty = linha.dataset.tipoChave === 'bounty';
        const checkAtivo = linha.querySelector('.tipo-ativo');
        const inputFichas = linha.querySelector('.tipo-fichas');

        return {
          tipo: tipoNome,
          valor_total: total,
          valor_rake: rake,
          valor_prize: ehBounty ? 0 : Math.max(total - rake, 0),
          ordem: index,
          ...(inputFichas ? { fichas: Math.max(parseInt(inputFichas.value, 10) || 0, 0) } : {}),
          _ativo: checkAtivo ? checkAtivo.checked : total > 0
        };
      })
      .filter(t => t.tipo && t._ativo)
      .map(({ _ativo, ...t }) => t);
  }

  let estruturaEditandoId = null;
  let estruturaPremiacaoModoSelecao = false;
  let estruturaBlindsEditandoId = null;
  let estruturaBlindsModoSelecao = false;
  let niveisBlindAtual = [];

  function atualizarPreviewsConfigTorneio() {

    const tiposAtivos = TIPOS_REGISTRO_FIXOS.filter(t => tiposRegistroAtivos.includes(t.chave));

    document.getElementById('previewTiposPagamento').textContent = tiposAtivos.length > 0
      ? tiposAtivos.map(t => t.nome).join(' · ')
      : 'Nenhum ativo';

    const p = padraoPreenchido();

    document.getElementById('previewEstruturasPremiacao').textContent = textoResumoPremiacao(p.premiacaoId, p.arredondamento);
    document.getElementById('previewEstruturasBlinds').textContent = textoResumoBlinds(p.blindsId);
    document.getElementById('previewLimites').textContent = textoResumoLimites(p.limiteRebuy, p.limiteAddon);
  }

  // Padrão salvo, com os valores de antes (50-30-20, R$ 1) quando nada foi escolhido.
  function padraoPreenchido() {

    const padrao5030 = estruturasPremiacao.find(e => e.nome === '50% - 30% - 20%');

    return {
      premiacaoId: 'premiacao_estrutura_id' in padraoTorneio ? padraoTorneio.premiacao_estrutura_id : (padrao5030 ? padrao5030.id : null),
      arredondamento: padraoTorneio.arredondamento_premiacao ?? 1,
      blindsId: padraoTorneio.estrutura_blinds_id ?? null,
      limiteRebuy: padraoTorneio.limite_rebuy ?? null,
      limiteAddon: padraoTorneio.limite_addon ?? null
    };
  }

  function abrirModalEstruturas() {

    if (!adminLiberado) return;

    modoEdicaoEstruturas = 'padrao';
    preencherCamposEstruturas(padraoPreenchido());

    atualizarPreviewsConfigTorneio();

    document.getElementById('modalEstruturas').classList.add('aberto');
  }

  function fecharModalEstruturas() {

    document.getElementById('modalEstruturas').classList.remove('aberto');
  }

  function abrirModalTiposPagamento() {

    if (!adminLiberado) return;

    document.getElementById('modalEstruturas').classList.remove('aberto');

    const container = document.getElementById('listaTiposFixosGlobal');
    container.innerHTML = '';

    TIPOS_REGISTRO_FIXOS.filter(t => !TIPOS_REGISTRO_OBRIGATORIOS.includes(t.chave)).forEach(t => {

      const label = document.createElement('label');
      label.style.display = 'flex';
      label.style.alignItems = 'center';
      label.style.gap = '8px';
      label.style.marginBottom = '10px';
      label.style.fontWeight = 'normal';

      label.innerHTML = `
        <input type="checkbox" class="tipo-global-ativo" data-chave="${t.chave}" style="width:auto;margin:0;" ${tiposRegistroAtivos.includes(t.chave) ? 'checked' : ''}>
        ${escapeHtml(t.nome)}
      `;

      container.appendChild(label);
    });

    document.getElementById('modalTiposPagamento').classList.add('aberto');
  }

  function fecharModalTiposPagamento() {

    document.getElementById('modalTiposPagamento').classList.remove('aberto');
    document.getElementById('modalEstruturas').classList.add('aberto');
  }

  async function confirmarTiposFixosGlobal() {

    if (!adminLiberado) return;

    const checkboxes = Array.from(document.querySelectorAll('.tipo-global-ativo'));

    const novasChaves = [
      ...TIPOS_REGISTRO_OBRIGATORIOS,
      ...checkboxes.filter(c => c.checked).map(c => c.dataset.chave)
    ];

    const btn = document.getElementById('btnSalvarTiposFixosGlobal');
    btn.classList.add('disabled');

    const { error } = await client
      .from('configuracoes')
      .update({ tipos_registro_ativos: novasChaves })
      .eq('id', 1);

    btn.classList.remove('disabled');

    if (error) {
      await mostrarAlerta('Erro ao salvar');
      console.error(error);
      return;
    }

    tiposRegistroAtivos = novasChaves;

    fecharModalTiposPagamento();

    atualizarPreviewsConfigTorneio();

    await carregarDados();
  }

  function abrirModalEstruturasPremiacao(modoSelecao) {

    if (!adminLiberado) return;

    estruturaEditandoId = null;
    estruturaPremiacaoModoSelecao = !!modoSelecao;

    document.getElementById('modalEditarPremiacaoTorneio').classList.remove('aberto');
    document.getElementById('modalEstruturas').classList.remove('aberto');

    renderizarListaEstruturas();

    document.getElementById('novaEstruturaNome').value = '';
    document.getElementById('novaEstruturaPercentuais').value = '';
    document.getElementById('btnCriarEstrutura').textContent = 'Criar Estrutura';

    document.getElementById('modalEstruturasPremiacao').classList.add('aberto');
  }

  function fecharModalEstruturasPremiacao() {

    estruturaEditandoId = null;

    document.getElementById('modalEstruturasPremiacao').classList.remove('aberto');

    if (estruturaPremiacaoModoSelecao) {
      document.getElementById('modalEditarPremiacaoTorneio').classList.add('aberto');
    } else {
      document.getElementById('modalEstruturas').classList.add('aberto');
    }

    atualizarPreviewsConfigTorneio();
  }

  function abrirModalEstruturasBlinds(modoSelecao) {

    if (!adminLiberado) return;

    estruturaBlindsModoSelecao = !!modoSelecao;

    document.getElementById('modalEditarBlindsTorneio').classList.remove('aberto');
    document.getElementById('modalEstruturas').classList.remove('aberto');

    renderizarListaEstruturasBlinds();

    document.getElementById('modalEstruturasBlinds').classList.add('aberto');
  }

  function fecharModalEstruturasBlinds() {

    document.getElementById('modalEstruturasBlinds').classList.remove('aberto');

    if (estruturaBlindsModoSelecao) {
      document.getElementById('modalEditarBlindsTorneio').classList.add('aberto');
    } else {
      document.getElementById('modalEstruturas').classList.add('aberto');
    }

    atualizarPreviewsConfigTorneio();
  }

  function renderizarListaEstruturasBlinds() {

    const lista = document.getElementById('listaEstruturasBlinds');

    lista.innerHTML = '';

    if (estruturasBlinds.length === 0) {
      lista.innerHTML = '<p style="color:var(--apagado);">Nenhuma estrutura cadastrada ainda.</p>';
      return;
    }

    estruturasBlinds.forEach(e => {

      const div = document.createElement('div');

      div.className = 'linha-desfazer';

      const qtdNiveis = (e.niveis || []).length;

      const timechip = textoTimechip(e);

      div.innerHTML = `<div class="linha-desfazer-info"><strong>${escapeHtml(e.nome)}</strong>${qtdNiveis} níveis${timechip ? ` · ${escapeHtml(timechip)}` : ""}</div>`;

      const acoes = document.createElement('div');
      acoes.style.display = 'flex';
      acoes.style.gap = '8px';

      if (estruturaBlindsModoSelecao) {

        const btnSelecionar = document.createElement('button');
        btnSelecionar.className = 'btn-dark';
        btnSelecionar.textContent = 'Selecionar';
        btnSelecionar.onclick = () => selecionarEstruturaBlindsParaConfigTorneio(e.id);

        acoes.appendChild(btnSelecionar);
      }

      const btnEditar = document.createElement('button');
      btnEditar.className = 'btn-gray';
      btnEditar.innerHTML = ICONES_SVG.pencil;
      btnEditar.title = 'Editar';
      btnEditar.onclick = () => editarEstruturaBlinds(e.id);

      const btnClonar = document.createElement('button');
      btnClonar.className = 'btn-gray';
      btnClonar.innerHTML = ICONES_SVG.copy;
      btnClonar.title = 'Clonar (criar nova a partir desta)';
      btnClonar.onclick = () => clonarEstruturaBlinds(e.id);

      const btnExcluir = document.createElement('button');
      btnExcluir.className = 'btn-red';
      btnExcluir.textContent = 'Excluir';
      btnExcluir.onclick = () => excluirEstruturaBlinds(e.id);

      acoes.appendChild(btnEditar);
      acoes.appendChild(btnClonar);
      acoes.appendChild(btnExcluir);

      div.appendChild(acoes);

      lista.appendChild(div);
    });
  }

  function selecionarEstruturaBlindsParaConfigTorneio(id) {

    const estrutura = estruturasBlinds.find(e => e.id === id);

    if (!estrutura) return;

    document.getElementById('selectEstruturaBlindsModal').value = id;

    document.getElementById('nomeEstruturaBlindsEscolhida').textContent = textoEstruturaBlinds(estrutura);

    document.getElementById('modalEstruturasBlinds').classList.remove('aberto');
    document.getElementById('modalEditarBlindsTorneio').classList.add('aberto');
  }

  function abrirFormularioNovaEstruturaBlinds() {

    if (!adminLiberado) return;

    estruturaBlindsEditandoId = null;
    niveisBlindAtual = [];

    document.getElementById('novaEstruturaBlindsNome').value = '';
    preencherTimechipFormulario(null);
    document.getElementById('tituloFormularioEstruturaBlinds').textContent = 'Nova Estrutura de Blinds';
    document.getElementById('btnCriarEstruturaBlinds').textContent = 'Criar Estrutura';

    renderizarNiveisBlindEditor();

    document.getElementById('modalEstruturasBlinds').classList.remove('aberto');
    document.getElementById('modalEstruturaBlindsForm').classList.add('aberto');
  }

  function fecharModalEstruturaBlindsForm() {

    estruturaBlindsEditandoId = null;

    document.getElementById('modalEstruturaBlindsForm').classList.remove('aberto');
  }

  function cancelarFormularioEstruturaBlinds() {

    fecharModalEstruturaBlindsForm();

    document.getElementById('modalEstruturasBlinds').classList.add('aberto');
  }

  function editarEstruturaBlinds(id) {

    const estrutura = estruturasBlinds.find(e => e.id === id);

    if (!estrutura) return;

    estruturaBlindsEditandoId = id;

    document.getElementById('novaEstruturaBlindsNome').value = estrutura.nome;
    niveisBlindAtual = JSON.parse(JSON.stringify(estrutura.niveis || []));
    preencherTimechipFormulario(estrutura);

    renderizarNiveisBlindEditor();

    document.getElementById('tituloFormularioEstruturaBlinds').textContent = 'Editar Estrutura de Blinds';
    document.getElementById('btnCriarEstruturaBlinds').textContent = 'Salvar Alterações';

    document.getElementById('modalEstruturasBlinds').classList.remove('aberto');
    document.getElementById('modalEstruturaBlindsForm').classList.add('aberto');
  }

  function clonarEstruturaBlinds(id) {

    if (!adminLiberado) return;

    const estrutura = estruturasBlinds.find(e => e.id === id);

    if (!estrutura) return;

    // Abre o formulário como NOVA estrutura (insert), já preenchido com os níveis da original.
    estruturaBlindsEditandoId = null;
    niveisBlindAtual = JSON.parse(JSON.stringify(estrutura.niveis || []));

    document.getElementById('novaEstruturaBlindsNome').value = `${estrutura.nome} (cópia)`;
    preencherTimechipFormulario(estrutura);
    document.getElementById('tituloFormularioEstruturaBlinds').textContent = 'Nova Estrutura de Blinds (cópia)';
    document.getElementById('btnCriarEstruturaBlinds').textContent = 'Criar Estrutura';

    renderizarNiveisBlindEditor();

    document.getElementById('modalEstruturasBlinds').classList.remove('aberto');
    document.getElementById('modalEstruturaBlindsForm').classList.add('aberto');

    const campoNome = document.getElementById('novaEstruturaBlindsNome');
    campoNome.focus();
    campoNome.select();
  }

  function renderizarNiveisBlindEditor() {

    const container = document.getElementById('niveisBlindEditor');

    container.innerHTML = '';

    niveisBlindAtual.forEach((nivel, index) => {

      const div = document.createElement('div');

      div.className = 'linha-nivel-blind';

      // Só números entram no HTML (o JSON da estrutura vem do banco).
      div.innerHTML = `
        <span class="nivel-numero">${index + 1}</span>
        <input type="number" class="nivel-sb" value="${valorCampoNivel(nivel.sb)}" min="0" inputmode="numeric">
        <input type="number" class="nivel-bb" value="${valorCampoNivel(nivel.bb)}" min="0" inputmode="numeric">
        <input type="number" class="nivel-ante" value="${valorCampoNivel(nivel.ante)}" min="0" inputmode="numeric">
        <input type="number" class="nivel-duracao" value="${valorCampoNivel(nivel.duracao)}" min="1" max="600" inputmode="decimal">
        <input type="number" class="nivel-pausa" value="${valorCampoNivel(nivel.pausa)}" min="0" max="600" inputmode="decimal">
      `;

      const btnAdicionar = document.createElement('button');
      btnAdicionar.type = 'button';
      btnAdicionar.className = 'btn-icone';
      btnAdicionar.title = 'Adicionar nível depois deste';
      btnAdicionar.textContent = '➕';
      btnAdicionar.onclick = () => inserirNivelBlindApos(index);

      div.appendChild(btnAdicionar);

      const btnRemover = document.createElement('button');
      btnRemover.type = 'button';
      btnRemover.className = 'btn-icone';
      btnRemover.title = 'Remover nível';
      btnRemover.textContent = '🗑️';
      btnRemover.onclick = () => removerNivelBlind(index);

      div.appendChild(btnRemover);

      container.appendChild(div);
    });
  }

  // Valor do campo: número, ou vazio (texto inválido ou campo em branco).
  function valorCampoNivel(valor) {
    if (valor === '' || valor === null || valor === undefined) return '';
    const numero = Number(valor);
    return Number.isFinite(numero) ? numero : '';
  }

  // Campo em branco: Ante e Pausa valem 0; SB, BB e Duração ficam inválidos
  // (NaN) para a conferência ao salvar (antes viravam 0 sem avisar e um nível
  // de 0 minutos fazia o relógio avançar sem parar).
  function lerNiveisBlindDoDOM() {

    const linhas = Array.from(document.querySelectorAll('#niveisBlindEditor .linha-nivel-blind'));

    const ler = (linha, classe, seVazio) => {
      const campo = linha.querySelector(classe);
      const texto = campo.value.trim();
      if (campo.validity?.badInput) return NaN;
      if (texto === '') return seVazio;
      const numero = Number(texto);
      return Number.isFinite(numero) ? numero : NaN;
    };

    return linhas.map(linha => ({
      sb: ler(linha, '.nivel-sb', NaN),
      bb: ler(linha, '.nivel-bb', NaN),
      ante: ler(linha, '.nivel-ante', 0),
      duracao: ler(linha, '.nivel-duracao', NaN),
      pausa: ler(linha, '.nivel-pausa', 0)
    }));
  }

  // Timechip (sql/037): bônus de fichas para quem se registra até um nível.
  function preencherTimechipFormulario(estrutura) {
    const timechip = tsTimechip(estrutura);
    document.getElementById('timechipFichas').value = timechip ? timechip.fichas : '';
    document.getElementById('timechipAteNivel').value = timechip ? timechip.ateNivel : '';
  }

  // { fichas, ateNivel } como digitado (NaN = inválido; vazio = 0 / null).
  function lerTimechipFormulario() {
    const ler = id => {
      const campo = document.getElementById(id);
      const texto = campo.value.trim();
      if (campo.validity?.badInput) return NaN;
      if (texto === '') return null;
      const numero = Number(texto);
      return Number.isInteger(numero) ? numero : NaN;
    };
    return { fichas: ler('timechipFichas') ?? 0, ateNivel: ler('timechipAteNivel') };
  }

  // Mesma regra do banco (sql/037). Devolve a mensagem do problema, ou null.
  function validarTimechip(timechip, qtdNiveis) {
    if (!Number.isInteger(timechip.fichas) || timechip.fichas < 0 || timechip.fichas > 100000000) {
      return 'Timechip: o bônus precisa ser um número inteiro de fichas, de 0 a 100.000.000.';
    }
    if (timechip.fichas === 0) return null;
    if (!Number.isInteger(timechip.ateNivel) || timechip.ateNivel < 1 || timechip.ateNivel > qtdNiveis) {
      return `Timechip: informe até qual nível o bônus vale (de 1 a ${qtdNiveis}).`;
    }
    return null;
  }

  // Mesma regra do banco (salvar_estrutura_blinds, sql/027). Devolve a
  // mensagem do primeiro problema, ou null.
  function validarNiveisBlind(niveis) {

    for (let i = 0; i < niveis.length; i++) {

      const n = niveis[i];

      if (['sb', 'bb', 'ante', 'duracao', 'pausa'].some(c => !Number.isFinite(n[c]) || n[c] < 0)) {
        return `Nível ${i + 1}: preencha SB, BB e Duração com números, sem sinal negativo.`;
      }

      if (n.duracao < 1 || n.duracao > 600) {
        return `Nível ${i + 1}: a duração precisa ser de 1 a 600 minutos.`;
      }

      if (n.pausa > 600) {
        return `Nível ${i + 1}: a pausa pode ter no máximo 600 minutos.`;
      }

      if (n.bb < n.sb) {
        return `Nível ${i + 1}: o big blind não pode ser menor que o small blind.`;
      }
    }

    return null;
  }

  function adicionarNivelBlind() {

    niveisBlindAtual = lerNiveisBlindDoDOM();

    const ultimo = niveisBlindAtual[niveisBlindAtual.length - 1];

    niveisBlindAtual.push({
      sb: ultimo ? ultimo.sb * 2 : 100,
      bb: ultimo ? ultimo.bb * 2 : 200,
      ante: ultimo ? ultimo.ante : 0,
      duracao: ultimo ? ultimo.duracao : 20,
      pausa: 0
    });

    renderizarNiveisBlindEditor();
  }

  function inserirNivelBlindApos(index) {

    niveisBlindAtual = lerNiveisBlindDoDOM();

    const atual = niveisBlindAtual[index];

    niveisBlindAtual.splice(index + 1, 0, {
      sb: atual ? atual.sb * 2 : 100,
      bb: atual ? atual.bb * 2 : 200,
      ante: atual ? atual.ante : 0,
      duracao: atual ? atual.duracao : 20,
      pausa: 0
    });

    renderizarNiveisBlindEditor();
  }

  function removerNivelBlind(index) {

    niveisBlindAtual = lerNiveisBlindDoDOM();
    niveisBlindAtual.splice(index, 1);

    renderizarNiveisBlindEditor();
  }

  let salvandoEstruturaBlinds = false;

  async function confirmarEstruturaBlinds() {

    if (!adminLiberado || salvandoEstruturaBlinds) return;

    const nome = document.getElementById('novaEstruturaBlindsNome').value.trim();

    if (!nome) {
      await mostrarAlerta('Informe o nome da estrutura');
      return;
    }

    niveisBlindAtual = lerNiveisBlindDoDOM();

    if (niveisBlindAtual.length === 0) {
      await mostrarAlerta('Adicione pelo menos um nível');
      return;
    }

    const problema = validarNiveisBlind(niveisBlindAtual);

    if (problema) {
      await mostrarAlerta(problema);
      return;
    }

    const timechip = lerTimechipFormulario();
    const problemaTimechip = validarTimechip(timechip, niveisBlindAtual.length);

    if (problemaTimechip) {
      await mostrarAlerta(problemaTimechip);
      return;
    }

    const btn = document.getElementById('btnCriarEstruturaBlinds');
    const idEditando = estruturaBlindsEditandoId;

    salvandoEstruturaBlinds = true;
    travarBotao(btn, true);

    // Pelo banco (sql/027 e sql/037): confere os níveis e o Timechip e, se a
    // estrutura está em uso, ajusta o nível que está rodando só se a duração
    // dele mudou.
    let error;
    try {
      ({ error } = await client.rpc('salvar_estrutura_blinds', {
        p_id: idEditando,
        p_nome: nome,
        p_niveis: niveisBlindAtual,
        p_timechip_fichas: timechip.fichas,
        p_timechip_ate_nivel: timechip.fichas > 0 ? timechip.ateNivel : null
      }));
    } catch (erro) {
      error = erro;
    } finally {
      salvandoEstruturaBlinds = false;
      travarBotao(btn, false);
    }

    if (error) {
      console.error(error);
      await mostrarAlerta(mensagemErroGravar(error, 'Erro ao salvar estrutura de blinds. Tente de novo.'));
      return;
    }

    await carregarDados();

    document.getElementById('modalEstruturaBlindsForm').classList.remove('aberto');
    document.getElementById('modalEstruturasBlinds').classList.add('aberto');

    document.getElementById('novaEstruturaBlindsNome').value = '';
    niveisBlindAtual = [];
    estruturaBlindsEditandoId = null;
    btn.textContent = 'Criar Estrutura';

    renderizarNiveisBlindEditor();

    renderizarListaEstruturasBlinds();
  }

  async function excluirEstruturaBlinds(id) {

    if (!adminLiberado) return;

    // O banco também recusa (sql/027) para qualquer torneio aberto.
    if (torneioAtual && torneioAtual.status !== 'encerrado' && torneioAtual.estrutura_blinds_id === id) {
      await mostrarAlerta(MENSAGENS_ERRO_BANCO.ESTRUTURA_EM_USO);
      return;
    }

    if (!await mostrarConfirm('Excluir esta estrutura de blinds?')) return;

    const { error } = await client
      .from('estruturas_blinds')
      .delete()
      .eq('id', id);

    if (error) {
      console.error(error);
      await mostrarAlerta(mensagemErroGravar(error, 'Erro ao excluir a estrutura. Tente de novo.'));
      return;
    }

    await carregarDados();

    renderizarListaEstruturasBlinds();
  }

  function renderizarListaEstruturas() {

    const lista = document.getElementById('listaEstruturas');

    lista.innerHTML = '';

    if (estruturasPremiacao.length === 0) {
      lista.innerHTML = '<p style="color:var(--apagado);">Nenhuma estrutura cadastrada ainda.</p>';
      return;
    }

    estruturasPremiacao.forEach(e => {

      const div = document.createElement('div');

      div.className = 'linha-desfazer';

      div.innerHTML = `<div class="linha-desfazer-info"><strong>${escapeHtml(e.nome)}</strong></div>`;

      const acoes = document.createElement('div');
      acoes.style.display = 'flex';
      acoes.style.gap = '8px';

      if (estruturaPremiacaoModoSelecao) {

        const btnSelecionar = document.createElement('button');
        btnSelecionar.className = 'btn-dark';
        btnSelecionar.textContent = 'Selecionar';
        btnSelecionar.onclick = () => selecionarEstruturaPremiacaoParaConfigTorneio(e.id);

        acoes.appendChild(btnSelecionar);
      }

      const btnEditar = document.createElement('button');
      btnEditar.className = 'btn-gray';
      btnEditar.innerHTML = ICONES_SVG.pencil;
      btnEditar.title = 'Editar';
      btnEditar.onclick = () => editarEstrutura(e.id);

      const btnExcluir = document.createElement('button');
      btnExcluir.className = 'btn-red';
      btnExcluir.textContent = 'Excluir';
      btnExcluir.onclick = () => excluirEstrutura(e.id);

      acoes.appendChild(btnEditar);
      acoes.appendChild(btnExcluir);

      div.appendChild(acoes);

      lista.appendChild(div);
    });
  }

  function selecionarEstruturaPremiacaoParaConfigTorneio(id) {

    const estrutura = estruturasPremiacao.find(e => e.id === id);

    if (!estrutura) return;

    document.getElementById('selectEstruturaPremiacaoModal').value = id;
    document.getElementById('nomeEstruturaPremiacaoEscolhida').textContent = estrutura.nome;

    document.getElementById('modalEstruturasPremiacao').classList.remove('aberto');
    document.getElementById('modalEditarPremiacaoTorneio').classList.add('aberto');
  }

  function editarEstrutura(id) {

    const estrutura = estruturasPremiacao.find(e => e.id === id);

    if (!estrutura) return;

    estruturaEditandoId = id;

    document.getElementById('novaEstruturaNome').value = estrutura.nome;
    document.getElementById('novaEstruturaPercentuais').value = (estrutura.percentuais || [])
      .map(p => String(p).replace('.', ','))
      .join('; ');
    document.getElementById('btnCriarEstrutura').textContent = 'Salvar Alterações';
  }

  // Percentuais da estrutura de premiação. Separados por ";" (aceita vírgula
  // decimal: "33,33; 33,33; 33,34") ou, sem ";", por vírgula ("50,30,20").
  // Cada um maior que zero, soma 100% (tolerância de 0,01). Devolve
  // { valores } ou { erro }.
  function lerPercentuaisEstrutura(texto) {

    const comPontoEVirgula = texto.includes(';');
    const partes = texto
      .split(comPontoEVirgula ? ';' : ',')
      .map(p => p.trim())
      .filter(p => p !== '');

    const valores = [];

    for (const parte of partes) {
      const numero = Number(comPontoEVirgula ? parte.replace(',', '.') : parte);
      if (!Number.isFinite(numero) || numero <= 0 || numero > 100) {
        return { erro: `Percentual inválido: "${parte}". Use números maiores que zero, separados por ponto e vírgula (ex.: 50; 30; 20).` };
      }
      valores.push(Math.round(numero * 100) / 100);
    }

    if (valores.length === 0) {
      return { erro: 'Informe os percentuais, separados por ponto e vírgula (ex.: 50; 30; 20).' };
    }

    const somaCentesimos = valores.reduce((s, v) => s + Math.round(v * 100), 0);

    if (Math.abs(somaCentesimos - 10000) > 1) {
      const soma = (somaCentesimos / 100).toLocaleString('pt-BR', { maximumFractionDigits: 2 });
      return { erro: `A soma dos percentuais precisa ser 100%. Está em ${soma}%.` };
    }

    return { valores };
  }

  async function confirmarNovaEstrutura() {

    const nome = document.getElementById('novaEstruturaNome').value.trim();
    const percentuaisTexto = document.getElementById('novaEstruturaPercentuais').value.trim();

    if (!nome || !percentuaisTexto) {
      await mostrarAlerta('Preencha o nome e os percentuais');
      return;
    }

    const percentuais = lerPercentuaisEstrutura(percentuaisTexto);

    if (percentuais.erro) {
      await mostrarAlerta(percentuais.erro);
      return;
    }

    const btn = document.getElementById('btnCriarEstrutura');
    if (btn.disabled) return;
    travarBotao(btn, true);

    let error = null;

    try {
      ({ error } = estruturaEditandoId
        ? await client.from('premiacao_estruturas').update({ nome, percentuais: percentuais.valores }).eq('id', estruturaEditandoId)
        : await client.from('premiacao_estruturas').insert([{ nome, percentuais: percentuais.valores }]));
    } catch (erro) {
      error = erro;
    } finally {
      travarBotao(btn, false);
    }

    if (error) {
      console.error(error);
      await mostrarAlerta(mensagemErroGravar(error, 'Erro ao salvar a estrutura. Tente de novo.'));
      return;
    }

    document.getElementById('novaEstruturaNome').value = '';
    document.getElementById('novaEstruturaPercentuais').value = '';
    estruturaEditandoId = null;
    btn.textContent = 'Criar Estrutura';

    await carregarDados();

    renderizarListaEstruturas();
  }

  async function excluirEstrutura(id) {

    if (!adminLiberado) return;

    if (!await mostrarConfirm('Excluir esta estrutura de premiação?')) return;

    const { error } = await client
      .from('premiacao_estruturas')
      .delete()
      .eq('id', id);

    if (error) {
      console.error(error);
      await mostrarAlerta(mensagemErroGravar(error, 'Erro ao excluir. Ela pode estar em uso por algum torneio.'));
      return;
    }

    await carregarDados();

    renderizarListaEstruturas();
  }

  // Lançamento aberto no modal Confirmar Pagamento: { jogador, valorTipo, chave }.
  // A chave fica a mesma enquanto o modal estiver aberto: tocar de novo
  // depois de uma queda de rede não grava duas vezes.
  let pagamentoPendente = null;
  let gravandoPagamento = false;

  // Limite de Rebuy / Add-on por jogador do torneio atual (vazio = sem limite).
  // Devolve a mensagem de bloqueio, ou null se pode registrar. O banco confere
  // de novo ao gravar (sql/027).
  function limiteAtingido(jogador, tipo) {

    const ehRebuy = NOMES_REBUY.includes(tipo);
    const ehAddon = tipo === 'Add-on';

    if (!ehRebuy && !ehAddon) return null;

    const limite = ehRebuy ? torneioAtual.limite_rebuy : torneioAtual.limite_addon;

    if (limite === null || limite === undefined) return null;

    const feitos = movimentacoesTorneio.filter(m =>
      String(m.jogador_id) === String(jogador.id)
      && (ehRebuy ? NOMES_REBUY.includes(m.tipo_registro) : m.tipo_registro === 'Add-on')
    ).length;

    if (feitos < Number(limite)) return null;

    const nome = ehRebuy ? 'rebuy' : 'add-on';

    return Number(limite) === 0
      ? `Este torneio não permite ${nome}.`
      : `${jogador.nome} já fez ${feitos} ${nome}(s). O limite deste torneio é ${limite} por jogador.`;
  }

  function bountyDoTorneio() {
    const bounty = valoresTorneio.find(v => v.tipo === 'Bounty (K.O.)');
    return bounty ? Number(bounty.valor_total) || 0 : 0;
  }

  function abrirModalPagamento(jogador, valorTipo) {

    if (!adminLiberado || !torneioAtual) return;

    if (torneioAtual.status === 'encerrado') {
      mostrarAlerta(MENSAGENS_ERRO_BANCO.TORNEIO_ENCERRADO);
      return;
    }

    const limite = limiteAtingido(jogador, valorTipo.tipo);

    if (limite) {
      mostrarAlerta(limite);
      return;
    }

    pagamentoPendente = { jogador, valorTipo, chave: gerarChaveOperacao() };

    let resumo = `${jogador.nome} — ${valorTipo.tipo} de ${formatarMoeda(Number(valorTipo.valor_total))}`;

    if ((NOMES_BUYIN.includes(valorTipo.tipo) || NOMES_REBUY.includes(valorTipo.tipo)) && bountyDoTorneio() > 0) {
      resumo += ` (${formatarMoeda(bountyDoTorneio())} vai pro bounty)`;
    }

    document.getElementById('modalPagamentoResumo').textContent = resumo;

    travarBotao(document.getElementById('btnConfirmarPagamento'), false);

    document.getElementById('modalPagamento').classList.add('aberto');
  }

  function fecharModalPagamento() {

    if (gravandoPagamento) return; // espera a resposta do banco

    pagamentoPendente = null;

    document.getElementById('modalPagamento').classList.remove('aberto');
  }

  // Grava a entrada pelo banco (sql/027): ele confere torneio encerrado,
  // inscrição repetida e limites, e calcula o valor pela configuração do
  // torneio. Devolve o erro, ou null.
  async function gravarEntradaTorneio({ jogador, valorTipo, chave }) {

    const { error } = await client.rpc('registrar_entrada_torneio', {
      p_torneio_id: torneioAtual.id,
      p_jogador_id: jogador.id,
      p_tipo: valorTipo.tipo,
      p_chave: chave
    });

    return error;
  }

  // Recusas definitivas do banco: não adianta tentar de novo no mesmo modal.
  const RECUSAS_ENTRADA = ['TORNEIO_ENCERRADO', 'TORNEIO_NAO_ENCONTRADO', 'JA_INSCRITO', 'NAO_INSCRITO',
    'LIMITE_REBUY', 'LIMITE_ADDON', 'TIPO_ENTRADA_INVALIDO', 'JOGADOR_NAO_ENCONTRADO'];

  async function confirmarPagamento() {

    // Trava em variável: Enter/Espaço com o botão focado disparam o clique
    // mesmo com a aparência de desabilitado.
    if (!pagamentoPendente || gravandoPagamento) return;

    const contexto = pagamentoPendente;
    const btn = document.getElementById('btnConfirmarPagamento');

    gravandoPagamento = true;
    travarBotao(btn, true);

    let error;
    try {
      error = await gravarEntradaTorneio(contexto);
    } catch (erro) {
      error = erro;
    } finally {
      gravandoPagamento = false;
      travarBotao(btn, false);
    }

    if (error) {
      console.error(error);
      const definitiva = RECUSAS_ENTRADA.some(c => String(error.message || '').startsWith(c));
      if (definitiva) fecharModalPagamento();
      await mostrarAlerta(mensagemErroGravar(error, 'Erro ao registrar pagamento. Tente de novo.'));
      await carregarDados();
      return;
    }

    fecharModalPagamento();

    await carregarDados();

    // Rebuy de quem estava como eliminado: pergunta se ele voltou (js/torneio-extras.js).
    if (NOMES_REBUY.includes(contexto.valorTipo.tipo)) await perguntarVoltaAposRebuy(contexto.jogador);

    // Depois do add-on, abre o Em Aberto do jogador (js/historico-jogador.js)
    // para já receber e fazer o fechamento.
    if (contexto.valorTipo.tipo === 'Add-on') {
      abrirHistoricoJogador(contexto.jogador.nome, { aoMudar: () => carregarDados() });
    }
  }

  // ESC: tratado só pelo js/menu.js (fecha o modal de cima pelo botão
  // Cancelar/Voltar/OK dele).

  function liberarAcoes() {

    document.getElementById('btnDesfazerTorneio').classList.remove('disabled');
    document.getElementById('btnClassificacaoTorneio').classList.remove('disabled');
    document.getElementById('btnConfigTorneioMenu').classList.remove('disabled');

    if (torneioAtual && torneioAtual.status !== 'encerrado') {
      document.getElementById('btnConfigTorneioAtual').classList.remove('disabled');
      document.getElementById('btnAjustarPremiacao').classList.remove('disabled');
      document.getElementById('btnEncerrarTorneio').classList.remove('disabled');
    }

    atualizarBotoesPagamento();
  }

  function tratarHashInicial() {

    const hash = window.location.hash.replace('#', '');

    if (!hash) return;

    history.replaceState(null, '', window.location.pathname + window.location.search);

    if (hash === 'config' && adminLiberado) {
      abrirModalEstruturas();
    }
  }

  window.addEventListener('hashchange', tratarHashInicial);

  (async function inicializar() {

    const autenticado = await exigirSessaoOuRedirecionar();

    if (!autenticado) return;

    sincronizarHoraServidor();

    // O "ao vivo" já assina as linhas do torneio atual e faz uma carga
    // completa ao conectar. A primeira carga da tela usa essa (espera a
    // conexão até 3 s) em vez de buscar tudo duas vezes.
    let idInicial = idTorneioDaTela;

    if (idInicial === null) {
      const { data: configuracao, error } = await client
        .from('configuracoes')
        .select('torneio_atual_id')
        .eq('id', 1)
        .maybeSingle();

      if (error) console.error('Erro ao ler o torneio atual:', error);
      idInicial = configuracao?.torneio_atual_id ?? null;
    }

    const conectou = await Promise.race([
      assinarRealtimeTorneio(idInicial).primeiraCarga,
      new Promise(resolve => setTimeout(() => resolve(false), 3000))
    ]);
    if (!conectou) await carregarDados();
    tratarHashInicial();

    iniciarTickerRelogio();
    inicializarIconesEstaticos();
  })();
