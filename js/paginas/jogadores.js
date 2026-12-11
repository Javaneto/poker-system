// Código da página jogadores.html (fora do HTML por causa da política de segurança CSP).

  // escapeHtml, mostrarAlerta, mostrarConfirm, paraCentavos, textoSaldo,
  // htmlValorSaldo, gerarChaveOperacao e o fechar com ESC (js/menu.js) vêm
  // dos arquivos compartilhados.

  // Lista: só o necessário para mostrar e pesquisar por nome. CPF, telefone,
  // e-mail e observação são buscados só ao abrir um jogador (privacidade).
  const COLUNAS_LISTA = 'id,nome,apelido,ativo,data_nascimento';
  const COLUNAS_CADASTRO = 'id,nome,apelido,telefone,cpf,email,data_nascimento,observacao,ativo';
  const COLUNAS_RESUMO = 'jogador_id,qtd_movs,qtd_abertas,saldo_geral,saldo_aberto,total_entrou,total_saiu,sessoes_cash,torneios,ultima';

  // Acima disto, Registrar Pagamento / Lançar Débito pedem confirmação a mais
  // (igual ao Lançar do Em Aberto). Máximo aceito: igual ao banco (sql/025).
  const LIMITE_CONFIRMACAO_CENTAVOS = 500000;    // R$ 5.000,00
  const VALOR_MAXIMO_CENTAVOS = 100000000;       // R$ 1.000.000,00

  let jogadores = [];
  let resumoPorId = new Map();     // String(jogador_id) → resumo (valores em centavos)
  let carregou = false;
  let erroCarga = false;
  let precisaJogadores = true;     // a próxima carga também busca o cadastro
  let filtroStatus = 'todos';
  let filtroSituacao = 'todas';
  let tipoLancamento = 'pagamento';
  let jogadorDetalhe = null;       // linha da lista (sem CPF/telefone)
  let jogadorEditando = null;      // cadastro completo em edição
  let adminLiberado = false;

  // ---------- utilitários ----------

  function fecharModal(id) { document.getElementById(id).classList.remove('aberto'); }

  function iniciais(nome) {
    const partes = String(nome || '?').trim().split(/\s+/);
    return ((partes[0] || '?')[0] + (partes.length > 1 ? partes[partes.length - 1][0] : '')).toUpperCase();
  }

  function soDigitos(texto) {
    return String(texto || '').replace(/\D/g, '');
  }

  function resumoDe(j) {
    return resumoPorId.get(String(j.id)) || RESUMO_VAZIO;
  }

  // Data de hoje no fuso do clube ('AAAA-MM-DD').
  function hojeNoClube() {
    return new Date().toLocaleDateString('en-CA', { timeZone: FUSO_CLUBE });
  }

  function cpfValido(digitos) {
    if (!/^\d{11}$/.test(digitos) || /^(\d)\1{10}$/.test(digitos)) return false;
    const dv = n => {
      let soma = 0;
      for (let i = 0; i < n; i++) soma += Number(digitos[i]) * (n + 1 - i);
      const resto = (soma * 10) % 11;
      return resto === 10 ? 0 : resto;
    };
    return dv(9) === Number(digitos[9]) && dv(10) === Number(digitos[10]);
  }

  function formatarCpf(digitos) {
    return `${digitos.slice(0, 3)}.${digitos.slice(3, 6)}.${digitos.slice(6, 9)}-${digitos.slice(9)}`;
  }

  // CPF mascarado: só os dígitos do meio aparecem.
  function mascararCpf(cpf) {
    const d = soDigitos(cpf);
    if (d.length === 11) return `***.${d.slice(3, 6)}.${d.slice(6, 9)}-**`;
    return d.length > 3 ? '***' + d.slice(-3) : '***';
  }

  // ---------- busca por CPF / telefone (no banco, sql/025) ----------
  // A lista não tem CPF nem telefone: quando o termo tem 3 dígitos ou mais,
  // o banco devolve só o código de quem combina.

  const idsBuscaLista = criarBuscaPorDigitos(() => renderizar());
  const idsBuscaLancamento = criarBuscaPorDigitos(() => filtrarBuscaLancamento());

  function combinaBusca(j, termo, ids) {
    return jogadorCombinaBusca(j, termo) || (!!ids && ids.has(String(j.id)));
  }

  // ---------- dados ----------

  // tabelas: Set do que mudou (aviso do Realtime) ou nada (recarregar tudo).
  function carregarDados(tabelas) {
    if (!tabelas || tabelas.has('jogadores')) precisaJogadores = true;
    return executarSerial('dados-jogadores', carregarDadosAgora);
  }

  // Só movimentações mudaram (ex.: compras no cash): junta os avisos de
  // alguns segundos numa carga só do resumo. Cadastro mudou: carrega já.
  let esperaResumo = null;

  function aoMudarRealtime(tabelas) {
    if (!tabelas || tabelas.has('jogadores')) {
      clearTimeout(esperaResumo);
      esperaResumo = null;
      return carregarDados(tabelas);
    }
    if (!esperaResumo) {
      esperaResumo = setTimeout(() => {
        esperaResumo = null;
        carregarDados(new Set(['movimentacoes']));
      }, 3000);
    }
  }

  async function carregarDadosAgora() {

    const buscarJogadores = precisaJogadores;
    precisaJogadores = false;

    try {

      // Paginado: o Supabase devolve no máximo 1000 linhas por consulta.
      const [jogadoresDB, resumosDB] = await Promise.all([
        buscarJogadores
          ? buscarTodas(() => client.from('jogadores').select(COLUNAS_LISTA).order('id', { ascending: true }))
          : null,
        // Resumos prontos do banco (visão jogadores_resumo, sql/016).
        buscarTodas(() => client.from('jogadores_resumo').select(COLUNAS_RESUMO).order('jogador_id', { ascending: true }))
      ]);

      if (jogadoresDB) {
        jogadores = jogadoresDB.sort((a, b) => a.nome.localeCompare(b.nome));
        limparCacheBuscaPorDigitos(); // CPF/telefone podem ter mudado
      }

      montarResumosDoBanco(resumosDB);
      carregou = true;
      erroCarga = false;

    } catch (erro) {
      if (buscarJogadores) precisaJogadores = true;
      erroCarga = true;
      renderizar();
      throw erro;   // executarSerial registra e mostra "Erro ao atualizar"
    }

    if (buscarJogadores) renderizarAniversariantes();
    renderizarResumoGeral();
    renderizar();

    if (jogadorDetalhe && document.getElementById('modalDetalhe').classList.contains('aberto')) {
      if (jogadores.some(j => String(j.id) === String(jogadorDetalhe.id))) {
        abrirDetalhe(jogadorDetalhe.id, { recarregarCadastro: buscarJogadores });
      } else {
        fecharModal('modalDetalhe');
      }
    }
  }

  const RESUMO_VAZIO = {
    qtdMovs: 0, qtdAbertas: 0, saldoGeral: 0, saldoAberto: 0, totalEntrou: 0, totalSaiu: 0,
    sessoesCash: 0, torneios: 0, jogos: 0, ultima: null, situacao: 'ok'
  };

  function situacaoJogador(j, qtdAbertas, saldoGeral) {
    if (j.ativo === false) return 'inativo';
    if (qtdAbertas > 0) return 'jogo';
    if (saldoGeral < 0) return 'deve';
    if (saldoGeral > 0) return 'credito';
    return 'ok';
  }

  // Valores em centavos inteiros (paraCentavos arredonda como o banco).
  function montarResumosDoBanco(linhas) {

    const porId = new Map(linhas.map(l => [String(l.jogador_id), l]));

    resumoPorId = new Map();

    jogadores.forEach(j => {
      const l = porId.get(String(j.id)) || {};
      const qtdAbertas = Number(l.qtd_abertas || 0);
      const saldoGeral = paraCentavos(l.saldo_geral);
      const sessoesCash = Number(l.sessoes_cash || 0);
      const torneios = Number(l.torneios || 0);

      resumoPorId.set(String(j.id), {
        qtdMovs: Number(l.qtd_movs || 0),
        qtdAbertas,
        saldoGeral,
        saldoAberto: paraCentavos(l.saldo_aberto),
        totalEntrou: paraCentavos(l.total_entrou),
        totalSaiu: paraCentavos(l.total_saiu),
        sessoesCash,
        torneios,
        jogos: sessoesCash + torneios + (qtdAbertas > 0 ? 1 : 0),
        ultima: l.ultima || null,
        situacao: situacaoJogador(j, qtdAbertas, saldoGeral)
      });
    });
  }

  const ROTULOS_SITUACAO = {
    jogo: 'Em jogo / a apurar',
    deve: 'Devendo ao clube',
    credito: 'Clube deve',
    ok: 'Em dia',
    inativo: 'Inativo'
  };

  function htmlSituacao(situacao) {
    return `<span class="situacao situacao-${situacao}">${ROTULOS_SITUACAO[situacao]}</span>`;
  }

  // Saldo em centavos → "+ R$ 10,00" / "- R$ 5,00" / "R$ 0,00", com a cor.
  function htmlSaldo(centavos) {
    return htmlValorSaldo(deCentavos(centavos));
  }

  // ---------- lista ----------

  function marcarChips(grupoId, filtro) {
    document.querySelectorAll(`#${grupoId} .chip`).forEach(c => {
      const ativo = c.dataset.filtro === filtro;
      c.classList.toggle('ativo', ativo);
      c.setAttribute('aria-pressed', ativo ? 'true' : 'false');
    });
  }

  function definirFiltroStatus(filtro) {
    filtroStatus = filtro;
    marcarChips('chipsStatus', filtro);
    renderizar();
  }

  function definirFiltroSituacao(filtro) {
    filtroSituacao = filtro;
    marcarChips('chipsSituacao', filtro);
    renderizar();
  }

  // KPIs (sobre todos os jogadores): só mudam quando os dados mudam.
  function renderizarResumoGeral() {

    const resumos = jogadores.map(resumoDe);
    const devendo = resumos.filter(r => r.saldoGeral < 0);
    const credito = resumos.filter(r => r.saldoGeral > 0);

    document.getElementById('kpiAtivos').textContent = jogadores.filter(j => j.ativo !== false).length;
    document.getElementById('kpiTotal').textContent = `${jogadores.length} cadastrados`;
    document.getElementById('kpiEmJogo').textContent = resumos.filter(r => r.qtdAbertas > 0).length;
    document.getElementById('kpiDevendo').textContent = formatarMoeda(deCentavos(-devendo.reduce((s, r) => s + r.saldoGeral, 0)));
    document.getElementById('kpiDevendoQtd').textContent = `${devendo.length} jogador(es)`;
    document.getElementById('kpiCredito').textContent = formatarMoeda(deCentavos(credito.reduce((s, r) => s + r.saldoGeral, 0)));
    document.getElementById('kpiCreditoQtd').textContent = `${credito.length} jogador(es)`;
  }

  function mostrarMensagemLista(html) {
    document.getElementById('tabelaJogadores').innerHTML = `<tr><td colspan="5" style="color:var(--apagado);">${html}</td></tr>`;
    document.getElementById('listaJogadoresMobile').innerHTML = `<p style="color:var(--apagado);">${html}</p>`;
  }

  function renderizar() {

    // Falhou antes de carregar qualquer coisa: avisa em vez de ficar em "-".
    if (!carregou) {
      if (erroCarga) {
        mostrarMensagemLista('Não foi possível carregar os jogadores. <button type="button" class="btn-gray" data-tentar-de-novo>Tentar de novo</button>');
      }
      return;
    }

    const termo = document.getElementById('busca').value.trim();
    const ordenacao = document.getElementById('ordenacao').value;
    const ids = idsBuscaLista(termo);

    const lista = jogadores.filter(j => {

      const r = resumoDe(j);

      if (filtroStatus === 'ativo' && j.ativo === false) return false;
      if (filtroStatus === 'inativo' && j.ativo !== false) return false;
      if (filtroSituacao === 'jogo' && r.qtdAbertas === 0) return false;
      if (filtroSituacao === 'deve' && !(r.saldoGeral < 0)) return false;
      if (filtroSituacao === 'credito' && !(r.saldoGeral > 0)) return false;

      return combinaBusca(j, termo, ids);
    });

    const r = resumoDe;

    if (ordenacao === 'saldo-deve') lista.sort((a, b) => r(a).saldoGeral - r(b).saldoGeral);
    if (ordenacao === 'saldo-credito') lista.sort((a, b) => r(b).saldoGeral - r(a).saldoGeral);
    if (ordenacao === 'atividade') lista.sort((a, b) => new Date(r(b).ultima || 0) - new Date(r(a).ultima || 0));
    if (ordenacao === 'jogos') lista.sort((a, b) => r(b).jogos - r(a).jogos);

    document.getElementById('contagem').textContent = `${lista.length} de ${jogadores.length} jogadores`;

    if (lista.length === 0) {
      mostrarMensagemLista('Nenhum jogador encontrado.');
      return;
    }

    document.getElementById('tabelaJogadores').innerHTML = lista.map(j => {
      const res = r(j);
      return `
        <tr class="linha-jogador" data-id="${escapeHtml(j.id)}">
          <td>
            <div class="nome-com-avatar">
              <span class="avatar">${escapeHtml(iniciais(j.nome))}</span>
              <div>
                <span class="jogador-clicavel">${escapeHtml(j.nome)}</span>
                ${j.apelido ? `<br><span style="color:var(--apagado-2);font-size:12px;">${escapeHtml(j.apelido)}</span>` : ''}
              </div>
            </div>
          </td>
          <td>${htmlSituacao(res.situacao)}</td>
          <td>${htmlSaldo(res.saldoGeral)}</td>
          <td>${res.ultima ? formatarDataHora(res.ultima) : '-'}</td>
          <td>${res.jogos}</td>
        </tr>
      `;
    }).join('');

    document.getElementById('listaJogadoresMobile').innerHTML = lista.map(j => {
      const res = r(j);
      return `
        <div class="card-jogador-mobile" data-id="${escapeHtml(j.id)}">
          <div class="nome-com-avatar" style="min-width:0;">
            <span class="avatar">${escapeHtml(iniciais(j.nome))}</span>
            <div class="info">
              <strong>${escapeHtml(j.nome)}</strong>
              ${htmlSituacao(res.situacao)}
            </div>
          </div>
          <div style="text-align:right;font-size:14px;">${htmlSaldo(res.saldoGeral)}</div>
        </div>
      `;
    }).join('');
  }

  function tratarCliqueLista(e) {
    if (e.target.closest('[data-tentar-de-novo]')) {
      carregarDados();
      return;
    }
    const linha = e.target.closest('[data-id]');
    if (linha) abrirDetalhe(linha.dataset.id);
  }

  document.getElementById('tabelaJogadores').addEventListener('click', tratarCliqueLista);
  document.getElementById('listaJogadoresMobile').addEventListener('click', tratarCliqueLista);

  // Aniversários dos próximos 30 dias, contados no fuso do clube.
  // Quem nasceu em 29/02 comemora em 28/02 nos anos que não são bissextos.
  function renderizarAniversariantes() {

    const [ano, mes, dia] = hojeNoClube().split('-').map(Number);
    const hoje = Date.UTC(ano, mes - 1, dia);

    const aniversario = (a, m, d) => {
      const bissexto = (a % 4 === 0 && a % 100 !== 0) || a % 400 === 0;
      return Date.UTC(a, m - 1, m === 2 && d === 29 && !bissexto ? 28 : d);
    };

    const proximos = jogadores
      .filter(j => j.data_nascimento && j.ativo !== false)
      .map(j => {
        const [, m, d] = j.data_nascimento.split('-').map(Number);
        let proximo = aniversario(ano, m, d);
        if (proximo < hoje) proximo = aniversario(ano + 1, m, d);
        return { j, dias: Math.round((proximo - hoje) / 86400000), proximo: new Date(proximo) };
      })
      .filter(x => x.dias <= 30)
      .sort((a, b) => a.dias - b.dias);

    document.getElementById('cardAniversariantes').style.display = proximos.length ? '' : 'none';

    document.getElementById('listaAniversariantes').innerHTML = proximos.map(x =>
      `<strong>${escapeHtml(x.j.nome)}</strong> — ${x.proximo.toLocaleDateString('pt-BR', { timeZone: 'UTC', day: '2-digit', month: '2-digit' })}${x.dias === 0 ? ' (hoje!)' : ` (em ${x.dias} dia${x.dias > 1 ? 's' : ''})`}`
    ).join('<br>');
  }

  // ---------- detalhe ----------

  // Cadastro completo (com CPF e telefone) só do jogador aberto.
  let cadastroDetalhe = { id: null, dados: null, erro: false, cpfVisivel: false };

  async function buscarCadastro(id) {
    const { data, error } = await client.from('jogadores').select(COLUNAS_CADASTRO).eq('id', id).maybeSingle();
    if (error) throw error;
    return data;
  }

  async function carregarCadastroDetalhe(id) {
    const pedido = String(id);
    try {
      const dados = await buscarCadastro(id);
      if (cadastroDetalhe.id !== pedido) return;
      cadastroDetalhe.dados = dados;
      cadastroDetalhe.erro = !dados;
    } catch (erro) {
      console.error(erro);
      if (cadastroDetalhe.id !== pedido) return;
      cadastroDetalhe.erro = true;
    }
    renderizarDadosDetalhe();
  }

  function renderizarDadosDetalhe() {

    const alvo = document.getElementById('detalheDados');
    const j = jogadorDetalhe;
    if (!j) return;

    const c = cadastroDetalhe.dados;
    const nascimento = j.data_nascimento
      ? new Date(j.data_nascimento + 'T00:00:00').toLocaleDateString('pt-BR')
      : null;

    const linhas = [
      j.apelido ? `Apelido: <strong>${escapeHtml(j.apelido)}</strong>` : null,
      nascimento ? `Nascimento: <strong>${nascimento}</strong>` : null
    ];

    if (c) {
      const cpf = c.cpf
        ? `<strong>${escapeHtml(cadastroDetalhe.cpfVisivel ? c.cpf : mascararCpf(c.cpf))}</strong>
           <button type="button" class="btn-link-cpf" data-alternar-cpf>${cadastroDetalhe.cpfVisivel ? 'Ocultar' : 'Mostrar'}</button>`
        : '<strong>-</strong>';
      linhas.push(
        `Telefone: <strong>${escapeHtml(c.telefone || '-')}</strong>`,
        `CPF: ${cpf}`,
        c.email ? `E-mail: <strong>${escapeHtml(c.email)}</strong>` : null,
        c.observacao ? `Obs: <em>${escapeHtml(c.observacao)}</em>` : null
      );
    } else {
      linhas.push(cadastroDetalhe.erro
        ? '<span style="color:var(--apagado);">Não foi possível carregar telefone, CPF e e-mail.</span>'
        : '<span style="color:var(--apagado);">Carregando cadastro...</span>');
    }

    alvo.innerHTML = linhas.filter(Boolean).join('<br>');
  }

  document.getElementById('detalheDados').addEventListener('click', e => {
    if (!e.target.closest('[data-alternar-cpf]')) return;
    cadastroDetalhe.cpfVisivel = !cadastroDetalhe.cpfVisivel;
    renderizarDadosDetalhe();
  });

  function abrirDetalhe(id, { recarregarCadastro = false } = {}) {

    const j = jogadores.find(x => String(x.id) === String(id));

    if (!j) return;

    jogadorDetalhe = j;

    const res = resumoDe(j);

    if (cadastroDetalhe.id !== String(j.id)) {
      cadastroDetalhe = { id: String(j.id), dados: null, erro: false, cpfVisivel: false };
      carregarCadastroDetalhe(j.id);
    } else if (recarregarCadastro || cadastroDetalhe.erro) {
      cadastroDetalhe.erro = false;
      carregarCadastroDetalhe(j.id);
    }

    document.getElementById('detalheAvatar').textContent = iniciais(j.nome);
    document.getElementById('detalheNome').textContent = j.nome;
    document.getElementById('detalheSituacao').innerHTML = htmlSituacao(res.situacao);

    renderizarDadosDetalhe();

    document.getElementById('detalheNumeros').innerHTML = `
      <div class="item"><span>Saldo geral</span><strong>${htmlSaldo(res.saldoGeral)}</strong></div>
      <div class="item"><span>Em aberto agora</span><strong>${res.qtdAbertas ? htmlSaldo(res.saldoAberto) : '-'}</strong></div>
      <div class="item"><span>Sessões de cash</span><strong>${res.sessoesCash}</strong></div>
      <div class="item"><span>Torneios</span><strong>${res.torneios}</strong></div>
      <div class="item"><span>Total que entrou</span><strong>${formatarMoeda(deCentavos(res.totalEntrou))}</strong></div>
      <div class="item"><span>Total que saiu</span><strong>${formatarMoeda(deCentavos(res.totalSaiu))}</strong></div>
    `;

    document.getElementById('btnAtivarDetalhe').textContent = j.ativo === false ? 'Reativar' : 'Inativar';

    ['btnEditarDetalhe', 'btnAtivarDetalhe', 'btnExcluirDetalhe'].forEach(b =>
      document.getElementById(b).classList.toggle('disabled', !adminLiberado)
    );

    const modal = document.getElementById('modalDetalhe');
    const reabrindo = modal.classList.contains('aberto') && cacheDetalhe.jogadorId === String(j.id);

    // Assinatura do resumo: se nada mudou para este jogador, o que já foi
    // buscado continua valendo (o Realtime reabre o detalhe a cada mudança
    // de qualquer jogador; assim não repetimos consultas à toa).
    const assinatura = [res.qtdMovs, res.qtdAbertas, res.saldoGeral, res.saldoAberto, res.sessoesCash, res.torneios, res.ultima].join('|');

    if (cacheDetalhe.jogadorId !== String(j.id) || cacheDetalhe.assinatura !== assinatura) {
      // Mesmo jogador com dados novos: as sessões que estavam abertas continuam abertas.
      const expandidas = reabrindo ? cacheDetalhe.expandidas : new Set();
      cacheDetalhe = { jogadorId: String(j.id), assinatura, sessoes: null, temMaisSessoes: false, movs: null, itens: new Map(), expandidas, ordemChaves: [], buscando: new Set() };
    }

    if (!reabrindo) abaDetalhe = 'sessoes';

    modal.classList.add('aberto');

    mostrarAbaDetalhe(abaDetalhe);
  }

  // ---------- abas do detalhe (Sessões / Últimas movimentações) ----------

  const SESSOES_POR_PAGINA = 20;
  let abaDetalhe = 'sessoes';
  let cacheDetalhe = { jogadorId: null, assinatura: null, sessoes: null, temMaisSessoes: false, movs: null, itens: new Map(), expandidas: new Set(), ordemChaves: [], buscando: new Set() };

  // Cada aba só busca no banco quando é aberta, e uma vez por jogador.
  function mostrarAbaDetalhe(aba) {

    abaDetalhe = aba;

    const sessoes = aba === 'sessoes';
    document.getElementById('abaDetSessoes').classList.toggle('ativa', sessoes);
    document.getElementById('abaDetSessoes').setAttribute('aria-selected', String(sessoes));
    document.getElementById('abaDetMovs').classList.toggle('ativa', !sessoes);
    document.getElementById('abaDetMovs').setAttribute('aria-selected', String(!sessoes));
    document.getElementById('detalheSessoes').classList.toggle('oculto', !sessoes);
    document.getElementById('detalheMovs').classList.toggle('oculto', sessoes);

    if (!jogadorDetalhe) return;

    if (sessoes) renderizarSessoesDetalhe(jogadorDetalhe);
    else renderizarMovsDetalhe(jogadorDetalhe);
  }

  const ICONE_SETA_SESSAO = '<svg class="sessao-jog-seta" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>';

  // chave: 'aberta' (sessão em andamento) ou o sessao_finalizada_em da sessão.
  // valor: centavos.
  function htmlSessaoJogador({ chave, data, etiqueta, classeEtiqueta, valor }) {
    const classeValor = valor === 0 ? '' : (valor > 0 ? 'positivo' : 'negativo');
    const aberta = cacheDetalhe.expandidas.has(chave);
    const idItens = 'sessaoItens' + (cacheDetalhe.ordemChaves.push(chave) - 1);
    return `
      <div class="sessao-bloco">
        <button type="button" class="sessao-jog" aria-expanded="${aberta}" aria-controls="${idItens}" data-chave="${escapeHtml(chave)}">
          <span class="sessao-jog-data">${data}</span>
          <span class="sessao-jog-direita">
            <span class="situacao ${classeEtiqueta}">${etiqueta}</span>
            <strong class="sessao-jog-valor ${classeValor}">${textoSaldo(deCentavos(valor))}</strong>
            ${ICONE_SETA_SESSAO}
          </span>
        </button>
        <div id="${idItens}" class="sessao-itens${aberta ? '' : ' oculto'}">${aberta ? htmlItensSessao(chave) : ''}</div>
      </div>
    `;
  }

  // Valor com o sinal do efeito no resultado do jogador (mesma conta do saldo):
  // entrada fiado tira, saída e pagamento do jogador somam.
  function htmlItemSessao(m) {

    const valor = paraCentavos(m.valor);
    const ehTorneio = m.torneio_id != null;
    let titulo;
    const detalhe = [];
    let efeito;
    let apagado = false;

    if (m.tipo === 'Pagamento') {
      titulo = ['Cobrança', 'Dívida'].includes(m.modalidade) ? 'Cobrança'
        : m.modalidade === 'Cortesia' ? 'Cortesia da casa'
        : (valor < 0 ? 'Pago ao jogador' : 'Pagamento do jogador');
      efeito = valor;
    } else if (m.tipo === 'Saída') {
      titulo = `Saída (${ehTorneio ? 'torneio' : 'cash'})`;
      efeito = valor;
    } else {
      const tipo = ehTorneio && m.tipo_registro && m.tipo_registro !== m.tipo ? m.tipo_registro : m.tipo;
      titulo = `${tipo} (${ehTorneio ? 'torneio' : 'cash'})`;
      detalhe.push(m.pago ? 'pago na hora' : 'fiado');
      efeito = -valor;
      apagado = !!m.pago; // pago na hora: não mexe no saldo
    }

    if (m.observacao) detalhe.push('Obs: ' + m.observacao);

    const classe = apagado || efeito === 0 ? 'apagado' : (efeito > 0 ? 'positivo' : 'negativo');
    const d = new Date(m.data);
    const dia = d.toLocaleDateString('pt-BR', { timeZone: FUSO_CLUBE });
    const hora = d.toLocaleTimeString('pt-BR', { timeZone: FUSO_CLUBE, hour: '2-digit', minute: '2-digit' });

    return `
      <div class="sessao-item">
        <span class="sessao-item-data">${dia}<br>${hora}</span>
        <span class="sessao-item-info">
          <strong>${escapeHtml(titulo)} ${formatarMoeda(deCentavos(Math.abs(valor)))}</strong>
          ${detalhe.length ? `<span>${escapeHtml(detalhe.join(' · '))}</span>` : ''}
        </span>
        <strong class="sessao-item-valor ${classe}">${textoSaldo(deCentavos(efeito))}</strong>
      </div>
    `;
  }

  function htmlItensSessao(chave) {
    const itens = cacheDetalhe.itens.get(chave);
    if (itens === undefined) return '<p class="sessao-itens-msg">Carregando...</p>';
    if (itens === null) return '<p class="sessao-itens-msg">Não foi possível carregar os lançamentos. Toque na sessão de novo para tentar.</p>';
    if (!itens.length) return '<p class="sessao-itens-msg">Sessão sem lançamentos.</p>';
    return itens.map(htmlItemSessao).join('');
  }

  // Lançamentos da sessão: buscados só ao tocar nela, uma vez por sessão
  // (guardados até o resumo do jogador mudar), só as colunas usadas.
  function alternarItensSessao(botao) {

    const chave = botao.dataset.chave;
    const div = document.getElementById(botao.getAttribute('aria-controls'));
    const abrir = botao.getAttribute('aria-expanded') !== 'true';

    botao.setAttribute('aria-expanded', String(abrir));
    div.classList.toggle('oculto', !abrir);

    if (!abrir) {
      cacheDetalhe.expandidas.delete(chave);
      return;
    }

    cacheDetalhe.expandidas.add(chave);

    if (cacheDetalhe.itens.get(chave)) {
      div.innerHTML = htmlItensSessao(chave);
      return;
    }

    cacheDetalhe.itens.delete(chave); // tenta de novo se a última falhou
    div.innerHTML = htmlItensSessao(chave);

    carregarItensSessao(chave);
  }

  async function carregarItensSessao(chave) {

    if (!jogadorDetalhe) return;

    const cache = cacheDetalhe;
    if (cache.buscando.has(chave)) return; // já está buscando
    cache.buscando.add(chave);

    let consulta = client
      .from('movimentacoes')
      .select('id,tipo,tipo_registro,modalidade,valor,pago,data,observacao,torneio_id')
      .eq('jogador_id', jogadorDetalhe.id);

    consulta = chave === 'aberta'
      ? consulta.is('sessao_finalizada_em', null)
      : consulta.eq('sessao_finalizada_em', chave);

    const { data, error } = await consulta.order('data', { ascending: false }).limit(500);

    cache.buscando.delete(chave);
    if (error) console.error(error);

    if (cache !== cacheDetalhe) return; // trocou de jogador ou os dados mudaram

    cache.itens.set(chave, error ? null : (data || []));

    const atual = document.querySelector(`#detalheSessoes .sessao-jog[data-chave="${CSS.escape(chave)}"]`);
    if (atual && atual.getAttribute('aria-expanded') === 'true') {
      document.getElementById(atual.getAttribute('aria-controls')).innerHTML = htmlItensSessao(chave);
    }
  }

  // Sessões finalizadas: uma linha pronta por sessão (visão relatorio_sessoes,
  // sql/017), só as colunas usadas, 20 por vez. A sessão em aberto vem do
  // resumo que já está na tela (sem consulta extra).
  async function renderizarSessoesDetalhe(j, { maisSessoes = false } = {}) {

    const alvo = document.getElementById('detalheSessoes');

    if (!cacheDetalhe.sessoes || maisSessoes) {

      if (!cacheDetalhe.sessoes) alvo.innerHTML = '<p style="color:var(--apagado);">Carregando...</p>';

      const inicio = maisSessoes ? cacheDetalhe.sessoes.length : 0;
      const { data, error } = await client
        .from('relatorio_sessoes')
        .select('sessao_finalizada_em,resultado')
        .eq('jogador_id', j.id)
        .order('ultimo_id', { ascending: false })
        .range(inicio, inicio + SESSOES_POR_PAGINA); // uma a mais: diz se há outra página

      if (jogadorDetalhe?.id !== j.id || cacheDetalhe.jogadorId !== String(j.id)) return;

      if (error) {
        console.error(error);
        if (maisSessoes) {
          // Mantém as sessões que já estavam na tela; o botão volta a funcionar.
          await mostrarAlerta('Não foi possível carregar mais sessões. Confira a internet e tente de novo.');
        } else {
          alvo.innerHTML = '<p style="color:var(--apagado);">Não foi possível carregar as sessões.</p>';
          return;
        }
      } else {
        const linhas = data || [];
        cacheDetalhe.temMaisSessoes = linhas.length > SESSOES_POR_PAGINA;
        cacheDetalhe.sessoes = (maisSessoes ? cacheDetalhe.sessoes : []).concat(linhas.slice(0, SESSOES_POR_PAGINA));
      }
    }

    if (abaDetalhe !== 'sessoes') return;

    const res = resumoDe(j);
    const linhas = [];
    cacheDetalhe.ordemChaves = [];

    if (res.qtdAbertas > 0) {
      linhas.push(htmlSessaoJogador({
        chave: 'aberta',
        data: 'Em aberto agora',
        etiqueta: 'Em jogo',
        classeEtiqueta: 'situacao-jogo',
        valor: res.saldoAberto
      }));
    }

    cacheDetalhe.sessoes.forEach(s => {
      const valor = paraCentavos(s.resultado);
      linhas.push(htmlSessaoJogador({
        chave: String(s.sessao_finalizada_em),
        data: `Finalizada em ${formatarDataHora(s.sessao_finalizada_em)}`,
        etiqueta: valor === 0 ? 'Quitada' : (valor > 0 ? 'Crédito' : 'Pendente'),
        classeEtiqueta: valor === 0 ? 'situacao-ok' : (valor > 0 ? 'situacao-credito' : 'situacao-deve'),
        valor
      }));
    });

    alvo.innerHTML = linhas.length
      ? linhas.join('') + (cacheDetalhe.temMaisSessoes
        ? '<button type="button" class="btn-gray btn-mais-sessoes">Ver mais sessões</button>'
        : '')
      : '<p style="color:var(--apagado);">Nenhuma sessão.</p>';

    // Sessões que continuaram abertas depois de dados novos: recarrega os itens.
    cacheDetalhe.expandidas.forEach(chave => {
      if (!cacheDetalhe.ordemChaves.includes(chave)) cacheDetalhe.expandidas.delete(chave);
      else if (!cacheDetalhe.itens.has(chave)) carregarItensSessao(chave);
    });
  }

  function carregarMaisSessoesDetalhe(botao) {
    if (!jogadorDetalhe) return;
    botao.disabled = true;
    botao.textContent = 'Carregando...';
    renderizarSessoesDetalhe(jogadorDetalhe, { maisSessoes: true });
  }

  document.getElementById('detalheSessoes').addEventListener('click', e => {
    const sessao = e.target.closest('.sessao-jog');
    if (sessao) return alternarItensSessao(sessao);
    const mais = e.target.closest('.btn-mais-sessoes');
    if (mais && !mais.disabled) carregarMaisSessoesDetalhe(mais);
  });

  // Últimas 50 movimentações do jogador: buscadas só ao abrir a aba.
  async function renderizarMovsDetalhe(j) {

    const alvo = document.getElementById('detalheMovs');
    let ultimas;

    if (cacheDetalhe.movs && cacheDetalhe.jogadorId === String(j.id)) {
      ultimas = cacheDetalhe.movs;
    } else {
      alvo.innerHTML = '<p style="color:var(--apagado);">Carregando...</p>';
      const { data, error } = await client
        .from('movimentacoes')
        .select('id,tipo,tipo_registro,modalidade,valor,data,sessao_finalizada_em,observacao')
        .eq('jogador_id', j.id)
        .order('data', { ascending: false })
        .limit(50);
      if (jogadorDetalhe?.id !== j.id) return;
      if (error) {
        console.error(error);
        alvo.innerHTML = '<p style="color:var(--apagado);">Não foi possível carregar as movimentações.</p>';
        return;
      }
      ultimas = data || [];
      if (cacheDetalhe.jogadorId === String(j.id)) cacheDetalhe.movs = ultimas;
    }

    if (abaDetalhe !== 'movs') return;

    alvo.innerHTML = ultimas.length
      ? ultimas.map(m => `
          <div class="linha-desfazer">
            <div class="linha-desfazer-info">
              <strong>${escapeHtml(m.tipo)}${m.tipo_registro && m.tipo_registro !== m.tipo ? ' · ' + escapeHtml(m.tipo_registro) : ''}</strong>
              ${escapeHtml(m.modalidade || '-')} · ${m.sessao_finalizada_em ? 'finalizada' : '<span style="color:var(--tx-azul);font-weight:700;">em aberto</span>'}
              ${m.observacao ? `<br><em style="color:var(--apagado);">Obs: ${escapeHtml(m.observacao)}</em>` : ''}<br>
              <span style="color:var(--apagado-2);font-size:12px;">${formatarDataHora(m.data)}</span>
            </div>
            <div class="linha-desfazer-valor"><strong>${formatarMoeda(deCentavos(paraCentavos(m.valor)))}</strong></div>
          </div>
        `).join('')
      : '<p style="color:var(--apagado);">Nenhuma movimentação.</p>';
  }

  // ---------- novo / editar ----------

  // Sem argumento: novo jogador. Com o jogador aberto no detalhe: busca o
  // cadastro completo (CPF, telefone...) antes de abrir o formulário.
  function editarJogadorDetalhe() {
    return abrirFormJogador(jogadorDetalhe);
  }

  async function abrirFormJogador(jogador = null) {

    if (!adminLiberado) return;

    let cadastro = null;

    if (jogador) {
      cadastro = cadastroDetalhe.id === String(jogador.id) ? cadastroDetalhe.dados : null;
      if (!cadastro) {
        try {
          cadastro = await buscarCadastro(jogador.id);
        } catch (erro) {
          console.error(erro);
        }
        if (!cadastro) {
          await mostrarAlerta('Não foi possível carregar o cadastro deste jogador. Confira a internet e tente de novo.');
          return;
        }
      }
    }

    jogadorEditando = cadastro;

    document.getElementById('formTitulo').textContent = cadastro ? 'Editar Jogador' : 'Novo Jogador';
    document.getElementById('fNome').value = cadastro?.nome || '';
    document.getElementById('fApelido').value = cadastro?.apelido || '';
    document.getElementById('fTelefone').value = cadastro?.telefone || '';
    document.getElementById('fCpf').value = cadastro?.cpf || '';
    document.getElementById('fNascimento').value = cadastro?.data_nascimento || '';
    document.getElementById('fNascimento').max = hojeNoClube();
    document.getElementById('fEmail').value = cadastro?.email || '';
    document.getElementById('fObs').value = cadastro?.observacao || '';
    document.getElementById('fAtivo').checked = cadastro ? cadastro.ativo !== false : true;
    document.getElementById('formAvisoNome').classList.add('oculto');

    document.getElementById('modalForm').classList.add('aberto');
    setTimeout(() => document.getElementById('fNome').focus(), 50);
  }

  document.getElementById('fNome').addEventListener('input', () => {
    const mudou = jogadorEditando && document.getElementById('fNome').value.trim() !== jogadorEditando.nome;
    document.getElementById('formAvisoNome').classList.toggle('oculto', !mudou);
  });

  // Confere o formulário. Devolve os dados prontos para gravar, ou null
  // (depois de avisar o que está errado).
  async function lerFormularioJogador() {

    const nome = document.getElementById('fNome').value.trim().replace(/\s+/g, ' ');
    const telefone = document.getElementById('fTelefone').value.trim();
    const cpfTexto = document.getElementById('fCpf').value.trim();
    const email = document.getElementById('fEmail').value.trim();
    const nascimento = document.getElementById('fNascimento').value;

    const recusar = async (mensagem, campo) => {
      await mostrarAlerta(mensagem);
      document.getElementById(campo).focus();
      return null;
    };

    if (!nome) return recusar('Informe o nome do jogador.', 'fNome');

    const telDigitos = soDigitos(telefone);
    if (telefone && (telDigitos.length < 8 || telDigitos.length > 13)) {
      return recusar('Telefone inválido: use DDD e número (ex.: 11 98765-4321).', 'fTelefone');
    }

    // CPF: confere os dígitos e grava sempre no formato 000.000.000-00.
    // Cadastro antigo com CPF que não foi mexido continua como está.
    let cpf = null;
    if (cpfTexto) {
      const d = soDigitos(cpfTexto);
      const semMudanca = jogadorEditando && cpfTexto === (jogadorEditando.cpf || '');
      if (cpfValido(d)) cpf = formatarCpf(d);
      else if (semMudanca) cpf = cpfTexto;
      else return recusar('CPF inválido. Confira os 11 números.', 'fCpf');
    }

    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return recusar('E-mail inválido.', 'fEmail');
    }

    if (nascimento && (nascimento > hojeNoClube() || nascimento < '1900-01-01')) {
      return recusar('Data de nascimento inválida.', 'fNascimento');
    }

    const duplicado = jogadores.find(j =>
      String(j.id) !== String(jogadorEditando?.id) && j.nome.toLowerCase() === nome.toLowerCase()
    );

    if (duplicado) return recusar(`Já existe um jogador com esse nome: ${duplicado.nome}`, 'fNome');

    return {
      nome,
      apelido: document.getElementById('fApelido').value.trim() || null,
      telefone: telefone || null,
      cpf,
      data_nascimento: nascimento || null,
      email: email || null,
      observacao: document.getElementById('fObs').value.trim() || null,
      ativo: document.getElementById('fAtivo').checked
    };
  }

  // CPF já usado por outro jogador? (busca no banco, sql/025)
  async function cpfDeOutroJogador(cpf) {
    if (!cpf) return null;
    const { data, error } = await client.rpc('buscar_jogadores_por_digitos', { p_digitos: soDigitos(cpf), p_cpf_exato: true });
    if (error) {
      console.error(error);
      return null; // falha passageira: o banco recusa CPF repetido ao gravar (sql/035)
    }
    return (data || []).find(j => String(j.id) !== String(jogadorEditando?.id)) || null;
  }

  function mensagemErroJogador(error, padrao) {
    if (error?.code === '23505') {
      return /cpf/i.test(`${error.message || ''} ${error.details || ''}`)
        ? 'Já existe um jogador com esse CPF.'
        : 'Já existe um jogador com esse nome.';
    }
    return mensagemErroBanco(error, padrao);
  }

  let salvandoJogador = false;

  async function salvarJogador() {

    const btn = document.getElementById('btnSalvarJogador');

    if (!adminLiberado || salvandoJogador) return;

    salvandoJogador = true;
    btn.disabled = true;

    try {

      const dados = await lerFormularioJogador();
      if (!dados) return;

      if (dados.cpf && dados.cpf !== (jogadorEditando?.cpf || null)) {
        const outro = await cpfDeOutroJogador(dados.cpf);
        if (outro) {
          await mostrarAlerta(`Já existe um jogador com esse CPF: ${outro.nome}`);
          return;
        }
      }

      if (!jogadorEditando) {

        const { error } = await client.from('jogadores').insert([dados]);

        if (error) {
          console.error(error);
          await mostrarAlerta(mensagemErroJogador(error, 'Erro ao cadastrar jogador. Tente de novo.'));
          return;
        }

      } else {

        const nomeAntigo = jogadorEditando.nome;

        if (nomeAntigo !== dados.nome) {
          const qtd = resumoPorId.get(String(jogadorEditando.id))?.qtdMovs || 0;
          if (!await mostrarConfirm(`Renomear "${nomeAntigo}" para "${dados.nome}"? O nome será atualizado em todo o histórico: ${qtd} movimentação(ões), classificações de torneios, ranking e mesas de cash.`)) return;
        }

        // O nome em todo o histórico é atualizado pelo próprio banco
        // (gatilho propagar_renome_jogador, sql/013 e sql/015).
        const { error } = await client.from('jogadores').update(dados).eq('id', jogadorEditando.id);

        if (error) {
          console.error(error);
          await mostrarAlerta(mensagemErroJogador(error, 'Erro ao salvar jogador. Tente de novo.'));
          return;
        }

        if (cadastroDetalhe.id === String(jogadorEditando.id)) cadastroDetalhe.dados = null;
      }

      fecharModal('modalForm');
      await carregarDados();

    } finally {
      salvandoJogador = false;
      btn.disabled = false;
    }
  }

  let alterandoJogador = false;

  async function alternarAtivo() {

    if (!adminLiberado || !jogadorDetalhe || alterandoJogador) return;

    alterandoJogador = true;

    try {
      const { error } = await client.from('jogadores').update({ ativo: jogadorDetalhe.ativo === false }).eq('id', jogadorDetalhe.id);

      if (error) {
        console.error(error);
        await mostrarAlerta(mensagemErroBanco(error, 'Erro ao atualizar o jogador. Tente de novo.'));
        return;
      }

      await carregarDados();
    } finally {
      alterandoJogador = false;
    }
  }

  async function excluirJogador() {

    if (!adminLiberado || !jogadorDetalhe || alterandoJogador) return;

    const j = jogadorDetalhe;
    const res = resumoDe(j);

    if (res.qtdMovs > 0) {
      await mostrarAlerta(`${j.nome} tem ${res.qtdMovs} movimentação(ões) e não pode ser excluído, para não perder o histórico. Use "Inativar": ele some das buscas mas o histórico continua.`);
      return;
    }

    if (!await mostrarConfirm(`Excluir o cadastro de ${j.nome}?`)) return;

    alterandoJogador = true;

    try {
      const { error } = await client.from('jogadores').delete().eq('id', j.id);

      if (error) {
        console.error(error);
        // 23503: o banco (sql/015) impede excluir quem tem histórico em qualquer
        // tabela (classificação de torneio, ranking, mesa de cash).
        await mostrarAlerta(error.code === '23503'
          ? `${j.nome} aparece no histórico (classificação de torneio, ranking ou mesa de cash) e não pode ser excluído. Use "Inativar": ele some das buscas mas o histórico continua.`
          : mensagemErroBanco(error, 'Erro ao excluir o jogador. Tente de novo.'));
        return;
      }

      fecharModal('modalDetalhe');
      jogadorDetalhe = null;
      await carregarDados();
    } finally {
      alterandoJogador = false;
    }
  }

  // ---------- registrar pagamento / lançar débito ----------
  // Mesmo formato do "Lançar" do Em Aberto (js/historico-jogador.js), para o
  // saldo continuar igual em todas as telas:
  //   Pagamento → tipo 'Pagamento', valor positivo, modalidade 'Cash'
  //   Débito    → tipo 'Pagamento', valor negativo, modalidade 'Cobrança'
  // Já entra finalizado: só ajusta o saldo do jogador e NÃO abre comanda no
  // Em Aberto, que é para o dia do evento. Gravado pela função
  // lancar_ajuste_jogador (sql/025): hora do banco e chave que não repete.

  let lancChave = null;
  let lancando = false;

  // Cortesia: a casa dá o valor ao jogador (soma no saldo, mas não é dinheiro
  // que entrou no caixa). Gravada por lancar_cortesia_jogador (sql/038) como
  // tipo 'Pagamento', valor positivo, modalidade 'Cortesia'.
  const TEXTOS_LANCAMENTO = {
    pagamento: {
      titulo: 'Registrar Pagamento', nome: 'pagamento', botao: 'Registrar Pagamento', classeBotao: 'btn-green',
      rotuloObs: 'Observações', placeholderObs: 'Observações', motivoObrigatorio: false,
      dica: 'O jogador pagou ao clube: o valor soma (+) no saldo dele.'
    },
    debito: {
      titulo: 'Lançar Débito Manual', nome: 'débito', botao: 'Confirmar Débito', classeBotao: 'btn-red',
      rotuloObs: 'Descrição / Motivo *', placeholderObs: 'Ex: Mensalidade, multa, ajuste...', motivoObrigatorio: true,
      dica: 'O valor desconta (−) do saldo do jogador: ele passa a dever ao clube.'
    },
    cortesia: {
      titulo: 'Cortesia', nome: 'cortesia', botao: 'Confirmar Cortesia', classeBotao: 'btn-cortesia',
      rotuloObs: 'Motivo *', placeholderObs: 'Ex: aniversário, promoção, fidelidade...', motivoObrigatorio: true,
      dica: 'A casa dá este valor ao jogador: soma (+) no saldo dele, mas não entra no caixa. Aparece no Relatório > Resumo.'
    }
  };

  function abrirLancamento(tipo) {

    if (!adminLiberado) return;

    tipoLancamento = tipo;
    const textos = TEXTOS_LANCAMENTO[tipo];

    document.getElementById('lancTitulo').textContent = textos.titulo;
    document.getElementById('lancObsRotulo').textContent = textos.rotuloObs;
    document.getElementById('lancObs').placeholder = textos.placeholderObs;
    document.getElementById('lancDica').textContent = textos.dica;

    const btn = document.getElementById('btnConfirmarLancamento');
    btn.textContent = textos.botao;
    btn.classList.remove('btn-red', 'btn-green', 'btn-cortesia');
    btn.classList.add(textos.classeBotao);

    document.getElementById('lancJogador').value = '';
    lancJogadorSelecionado = null;
    filtrarBuscaLancamento();

    document.getElementById('lancValor').value = '';
    document.getElementById('lancObs').value = '';

    // Uma chave por operação: tocar de novo depois de uma queda de rede não duplica.
    lancChave = gerarChaveOperacao();

    document.getElementById('modalLancamento').classList.add('aberto');
    setTimeout(() => document.getElementById('lancJogador').focus(), 50);
  }

  // Busca padrão do sistema (igual Cash Game/Diretor): lista só ao digitar.
  let lancJogadorSelecionado = null;
  let lancSugestoes = [];
  let lancIndice = 0;

  function filtrarBuscaLancamento() {

    const termo = document.getElementById('lancJogador').value.trim();
    const lista = document.getElementById('lancListaJogadores');

    // Já escolhido e o texto é o nome dele: esconde a lista.
    if (!termo || (lancJogadorSelecionado && termo === lancJogadorSelecionado.nome)) {
      lancSugestoes = [];
      lista.innerHTML = '';
      return;
    }

    const ids = idsBuscaLancamento(termo);

    lancSugestoes = jogadores
      .filter(j => j.ativo !== false && combinaBusca(j, termo, ids))
      .sort((a, b) => compararBuscaJogador(a, b, termo))
      .slice(0, 50);
    lancIndice = 0;

    lista.innerHTML = lancSugestoes.length
      ? lancSugestoes.map((j, i) => `
          <button type="button" class="cg-busca-item${i === 0 ? ' destacado' : ''}" data-indice="${i}">
            ${escapeHtml(j.nome)}
            ${j.apelido ? `<small>${escapeHtml(j.apelido)}</small>` : ''}
          </button>
        `).join('')
      : '<div class="cg-busca-vazio">Nenhum jogador encontrado.</div>';
  }

  // Outro jogador ou outro valor é outra operação: chave nova.
  function escolherJogadorLancamento(jogador) {
    if (lancJogadorSelecionado?.id !== jogador.id) lancChave = gerarChaveOperacao();
    lancJogadorSelecionado = jogador;
    document.getElementById('lancJogador').value = jogador.nome;
    filtrarBuscaLancamento();
    document.getElementById('lancValor').focus();
  }

  document.getElementById('lancValor').addEventListener('input', () => {
    lancChave = gerarChaveOperacao();
  });

  function destacarBuscaLancamento(novo) {
    lancIndice = novo;
    document.querySelectorAll('#lancListaJogadores .cg-busca-item').forEach((el, i) => {
      el.classList.toggle('destacado', i === lancIndice);
      if (i === lancIndice) el.scrollIntoView({ block: 'nearest' });
    });
  }

  document.getElementById('lancJogador').addEventListener('input', () => {
    const texto = document.getElementById('lancJogador').value.trim();
    if (lancJogadorSelecionado && texto !== lancJogadorSelecionado.nome) lancJogadorSelecionado = null;
    filtrarBuscaLancamento();
  });

  document.getElementById('lancJogador').addEventListener('keydown', e => {
    if (e.key === 'ArrowDown' && lancSugestoes.length) { e.preventDefault(); destacarBuscaLancamento(Math.min(lancIndice + 1, lancSugestoes.length - 1)); }
    if (e.key === 'ArrowUp' && lancSugestoes.length) { e.preventDefault(); destacarBuscaLancamento(Math.max(lancIndice - 1, 0)); }
    if (e.key === 'Enter') {
      e.preventDefault();
      if (lancSugestoes[lancIndice]) escolherJogadorLancamento(lancSugestoes[lancIndice]);
    }
  });

  document.getElementById('lancListaJogadores').addEventListener('click', e => {
    const item = e.target.closest('.cg-busca-item');
    if (item) escolherJogadorLancamento(lancSugestoes[Number(item.dataset.indice)]);
  });

  // Valor digitado → centavos, ou null se inválido (texto, mais de 2 casas).
  function lerValorLancamento() {
    const campo = document.getElementById('lancValor');
    if (campo.validity.badInput) return null;
    const n = Number(campo.value);
    if (!campo.value.trim() || !Number.isFinite(n)) return null;
    const c = paraCentavos(n);
    if (Math.abs(n * 100 - c) > 1e-6) return null;
    return c;
  }

  async function confirmarLancamento() {

    const btn = document.getElementById('btnConfirmarLancamento');

    if (!adminLiberado || lancando) return;

    const debito = tipoLancamento === 'debito';
    const cortesia = tipoLancamento === 'cortesia';
    const textos = TEXTOS_LANCAMENTO[tipoLancamento];
    const nomeTipo = textos.nome;
    const jogador = lancJogadorSelecionado;
    const centavos = lerValorLancamento();
    const observacao = document.getElementById('lancObs').value.trim();

    if (!jogador) {
      await mostrarAlerta('Selecione um jogador.');
      return;
    }

    if (centavos === null || centavos <= 0) {
      await mostrarAlerta('Informe um valor válido, maior que zero e com no máximo 2 casas decimais.');
      document.getElementById('lancValor').focus();
      return;
    }

    if (centavos > VALOR_MAXIMO_CENTAVOS) {
      await mostrarAlerta(`O valor máximo é ${formatarMoeda(deCentavos(VALOR_MAXIMO_CENTAVOS))}.`);
      return;
    }

    if (textos.motivoObrigatorio && !observacao) {
      await mostrarAlerta(cortesia ? 'Informe o motivo da cortesia.' : 'Informe a descrição / motivo do débito.');
      document.getElementById('lancObs').focus();
      return;
    }

    lancando = true;
    btn.disabled = true;

    try {

      if (centavos > LIMITE_CONFIRMACAO_CENTAVOS
          && !await mostrarConfirm(`Confirmar ${nomeTipo} de ${formatarMoeda(deCentavos(centavos))} para ${jogador.nome}? O valor é alto: confira se não houve erro de digitação.`)) {
        return;
      }

      const { error } = cortesia
        ? await client.rpc('lancar_cortesia_jogador', {
          p_jogador_id: jogador.id,
          p_valor: deCentavos(centavos),
          p_observacao: observacao,
          p_chave: lancChave
        })
        : await client.rpc('lancar_ajuste_jogador', {
          p_jogador_id: jogador.id,
          p_valor: deCentavos(centavos),
          p_debito: debito,
          p_observacao: observacao || null,
          p_chave: lancChave
        });

      if (error) {
        console.error(error);
        await mostrarAlerta(erroDeRede(error)
          ? `Sem conexão com o servidor. Não dá para saber se o ${nomeTipo} foi gravado. Quando a internet voltar, toque em "${btn.textContent}" de novo, sem mudar nada: ele não duplica.`
          : mensagemErroBanco(error, `Erro ao gravar o ${nomeTipo}. Tente de novo.`));
        return;
      }

      lancChave = null;
      fecharModal('modalLancamento');
      await carregarDados();

    } finally {
      lancando = false;
      btn.disabled = false;
    }
  }

  // ---------- início ----------

  (async function inicializar() {

    try {

      const { data, error } = await client.auth.getSession();

      if (error) throw error;

      if (!data.session) {
        window.location.href = 'login.html?redirect=' + encodeURIComponent('jogadores.html');
        return;
      }

      adminLiberado = true;
      ['btnNovoJogador', 'btnRegistrarPagamento', 'btnLancarDebito', 'btnCortesia'].forEach(id =>
        document.getElementById(id).classList.remove('disabled')
      );

      // Uma carga só ao abrir: usa a que o Realtime faz ao conectar (js/comum.js).
      await iniciarRealtimeComCarga({
        nome: 'jogadores-realtime',
        tabelas: ['jogadores', 'movimentacoes'],
        aoMudar: aoMudarRealtime,
        cargaInicial: () => carregarDados()
      });

      if (window.location.hash === '#novo') {
        history.replaceState(null, '', 'jogadores.html');
        abrirFormJogador();
      }

    } catch (erro) {
      console.error(erro);
      erroCarga = true;
      renderizar();
      await mostrarAlerta('Não foi possível abrir a tela de Jogadores. Confira a internet e atualize a página.');
    }
  })();

