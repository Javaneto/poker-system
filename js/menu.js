// Menu lateral unificado do RPG Poker Club.
// Incluir <script src="js/menu.js"></script> logo depois de <body>, antes dos scripts da página.
// - Desktop: barra fixa à esquerda, recolhível (só ícones). Estado salvo no navegador.
// - Celular (< 768px) e telas de TV (<body data-menu="overlay">): gaveta aberta pelo botão ☰.
// - Cabeçalho fixo de 45px no topo (menos na TV): Cortesia e tema claro/escuro.
(function () {

  const CHAVE_RECOLHIDO = 'rpgPokerClubMenuRecolhido';

  const ICONES = {
    cash: '<path d="M3 7h18v10H3z"/><circle cx="12" cy="12" r="2.5"/><path d="M6 10v4M18 10v4"/>',
    tv: '<rect x="2" y="4" width="20" height="13" rx="2"/><path d="M8 21h8M12 17v4"/>',
    torneios: '<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3"/>',
    jogadores: '<circle cx="9" cy="8" r="3.5"/><path d="M2 20c0-3.5 3-6 7-6s7 2.5 7 6"/><circle cx="17" cy="9" r="2.5"/><path d="M17 14c2.8 0 5 2 5 5"/>',
    ranking: '<path d="M4 20V11M10 20V5M16 20v-6M22 20H2"/>',
    config: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    aberto: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h5"/><path d="M14 3l5 5h-5z"/><path d="M8 9h3M8 13h4"/><circle cx="17" cy="17" r="4.5"/><path d="M17 15v2.2l1.4 1"/>',
    relatorio: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/><path d="M8 18v-2M12 18v-4.5M16 18v-7"/>',
    ajustes: '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>',
    sair: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
    recolher: '<path d="M15 18l-6-6 6-6"/>',
    menu: '<path d="M3 6h18M3 12h18M3 18h18"/>',
    cortesia: '<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7M7.5 8a2.5 2.5 0 0 1 0-5C10 3 12 8 12 8s2-5 4.5-5a2.5 2.5 0 0 1 0 5"/>',
    sol: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    lua: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
    fechar: '<path d="M18 6L6 18M6 6l12 12"/>'
  };

  function icone(nome) {
    return '<svg class="mnu-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICONES[nome] + '</svg>';
  }

  let pagina = (location.pathname.split('/').pop() || 'index.html').toLowerCase();
  if (!pagina.endsWith('.html')) pagina += '.html';

  // acao: função da página chamada quando já estamos nela (senão navega para href).
  // id/desabilitado: mantêm os ids que as páginas já usam para liberar por permissão.
  const ITENS = [
    { grupo: 'Operação' },
    // Cash Game e Torneios abrem direto a mesa / o torneio quando só há um ativo.
    { rotulo: 'Cash Game', icone: 'cash', href: 'index.html', tambem: ['cash-mesa.html'] },
    { rotulo: 'Torneios', icone: 'torneios', href: 'torneios.html', tambem: ['diretor.html'] },
    { rotulo: 'Em Aberto', icone: 'aberto', href: 'em-aberto.html' },
    { rotulo: 'Tela da TV', icone: 'tv', href: 'detalhes.html' },
    { grupo: 'Clube' },
    { rotulo: 'Jogadores', icone: 'jogadores', href: 'jogadores.html' },
    { rotulo: 'Ranking', icone: 'ranking', href: 'rankings.html' },
    { rotulo: 'Relatório', icone: 'relatorio', href: 'relatorio.html' },
    // Só aparece para o administrador (js/supabase.js avisa o papel: evento 'rpg:usuario').
    { rotulo: 'Configurações', icone: 'ajustes', href: 'configuracoes.html', soAdmin: true }
  ];

  const CSS = `
  :root { --mnu-larg: 248px; --mnu-larg-recolhido: 72px; }
  .mnu-barra {
    position: fixed; top: 0; left: 0; bottom: 0; z-index: 2500;
    width: var(--mnu-larg); display: flex; flex-direction: column;
    background: #0f1117; color: #c9ccd4; border-right: 1px solid #1f2330;
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
    transition: width .2s ease, transform .2s ease; overflow: hidden;
  }
  .mnu-topo { display: flex; align-items: center; gap: 10px; padding: 16px 16px 12px; min-height: 64px; }
  .mnu-logo {
    flex: 0 0 40px; height: 40px; border-radius: 12px; display: grid; place-items: center;
    background: linear-gradient(135deg, #dc2626, #7f1d1d); color: #fff; font-weight: 800; font-size: 18px;
  }
  .mnu-nome { color: #fff; font-weight: 800; font-size: 15px; white-space: nowrap; }
  .mnu-lista { flex: 1; overflow-y: auto; overflow-x: hidden; padding: 4px 12px; display: flex; flex-direction: column; gap: 2px; }
  .mnu-grupo { font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: .08em; color: #5d6372; padding: 14px 12px 6px; white-space: nowrap; }
  .mnu-item {
    display: flex; align-items: center; gap: 12px; width: 100%; min-height: 44px; padding: 0 12px;
    border: 0; border-radius: 10px; background: transparent; color: inherit; font: inherit; font-size: 14px; font-weight: 600;
    text-decoration: none; text-align: left; cursor: pointer; white-space: nowrap; box-shadow: none; margin: 0;
    transition: background .15s ease, color .15s ease;
  }
  .mnu-item:hover { background: #1a1e29; color: #fff; }
  .mnu-item.ativo { background: #dc2626; color: #fff; }
  .mnu-item.disabled { opacity: .4; pointer-events: none; }
  .mnu-ico { flex: 0 0 20px; width: 20px; height: 20px; }
  .mnu-rodape { padding: 8px 12px 14px; border-top: 1px solid #1f2330; display: flex; flex-direction: column; gap: 2px; }
  .mnu-usuario { display: flex; flex-direction: column; padding: 6px 12px 8px; line-height: 1.3; white-space: nowrap; overflow: hidden; }
  .mnu-usuario-nome { color: #fff; font-size: 13px; font-weight: 700; overflow: hidden; text-overflow: ellipsis; }
  .mnu-usuario-papel { color: #8b91a0; font-size: 12px; }
  .mnu-usuario.visitante .mnu-usuario-papel { color: #fbbf24; }
  body.mnu-recolhido .mnu-usuario { display: none; }
  .mnu-recolher {
    flex: 0 0 40px; width: 40px; height: 40px; min-height: 40px; padding: 0; margin-left: auto;
    justify-content: center; color: #8b91a0;
  }
  .mnu-recolher .mnu-ico { transition: transform .2s ease; }
  .mnu-fechar { display: none; margin-left: auto; background: transparent; border: 0; color: #c9ccd4; cursor: pointer; padding: 8px; box-shadow: none; }
  .mnu-abrir {
    display: none; position: fixed; top: 10px; left: 10px; z-index: 2400; width: 44px; height: 44px;
    border-radius: 12px; border: 1px solid #1f2330; background: #0f1117; color: #fff; cursor: pointer;
    align-items: center; justify-content: center; padding: 0; box-shadow: 0 4px 14px rgba(0,0,0,.25);
  }
  .mnu-fundo { display: none; position: fixed; inset: 0; z-index: 2450; background: rgba(15,17,23,.55); }

  /* Desktop: barra fixa empurrando o conteúdo */
  body.mnu-fixo { padding-left: calc(var(--mnu-larg) + 24px); transition: padding-left .2s ease; }
  body.mnu-fixo.mnu-recolhido { padding-left: calc(var(--mnu-larg-recolhido) + 24px); }
  body.mnu-recolhido .mnu-barra { width: var(--mnu-larg-recolhido); }
  body.mnu-recolhido .mnu-nome, body.mnu-recolhido .mnu-rot { display: none; }
  body.mnu-recolhido .mnu-grupo { visibility: hidden; height: 12px; padding: 0; }
  body.mnu-recolhido .mnu-item { justify-content: center; padding: 0; }
  body.mnu-recolhido .mnu-recolher .mnu-ico { transform: rotate(180deg); }
  /* Recolhido: no topo fica só o botão de expandir, no lugar do logo */
  body.mnu-recolhido .mnu-logo { display: none; }
  body.mnu-recolhido .mnu-topo { justify-content: center; padding-left: 0; padding-right: 0; }
  body.mnu-recolhido .mnu-recolher { margin-left: 0; }

  /* Gaveta: celular e telas de TV */
  body.mnu-gaveta .mnu-barra { transform: translateX(-100%); width: min(280px, 85vw); }
  body.mnu-gaveta .mnu-abrir { display: flex; }
  body.mnu-gaveta .mnu-fechar { display: block; }
  body.mnu-gaveta .mnu-recolher { display: none; }
  body.mnu-gaveta .mnu-logo { display: grid; }
  body.mnu-gaveta .mnu-topo { justify-content: flex-start; padding: 16px 16px 12px; }
  body.mnu-gaveta.mnu-aberto .mnu-barra { transform: none; box-shadow: 8px 0 30px rgba(0,0,0,.35); }
  body.mnu-gaveta.mnu-aberto .mnu-fundo { display: block; }
  body.mnu-gaveta .mnu-nome, body.mnu-gaveta .mnu-rot { display: inline; }
  body.mnu-gaveta .mnu-grupo { visibility: visible; height: auto; padding: 14px 12px 6px; }
  body.mnu-gaveta .mnu-item { justify-content: flex-start; padding: 0 12px; }
  body.mnu-gaveta:not(.mnu-tv) { padding-top: 64px; }
  body.mnu-tv .mnu-abrir { width: 36px; height: 36px; top: 8px; left: 8px; opacity: .6; }
  body.mnu-tv .mnu-abrir:hover { opacity: 1; }
  body.mnu-tv .tv-topo { padding-left: 56px; }
  /* Tela cheia: o ☰ some, a barra de cima volta à margem normal */
  body.mnu-tv.tela-cheia .tv-topo { padding-left: var(--tv-margem, 16px); }

  /* Telas cheias: menu some */
  body.tela-cheia .mnu-abrir { display: none !important; }

  /* ---- Cabeçalho fixo (todas as páginas com menu, menos a TV) ---- */
  :root { --cab-alt: calc(45px + env(safe-area-inset-top, 0px)); }
  html.cab-ativo { scroll-padding-top: calc(var(--cab-alt) + 12px); }
  .cab-topo {
    position: fixed; top: 0; left: 0; right: 0; z-index: 2300;
    height: var(--cab-alt); padding: env(safe-area-inset-top, 0px) 16px 0;
    display: flex; align-items: center; justify-content: flex-end; gap: 10px;
    background: var(--superficie, #fff); border-bottom: 1px solid var(--borda, #e5e7eb);
    transition: left .2s ease;
  }
  body.mnu-fixo .cab-topo { left: var(--mnu-larg); }
  body.mnu-fixo.mnu-recolhido .cab-topo { left: var(--mnu-larg-recolhido); }
  body.cab-ativo.mnu-fixo { padding-top: calc(var(--cab-alt) + 24px); }
  body.cab-ativo.mnu-gaveta { padding-top: calc(var(--cab-alt) + 12px); }
  /* Celular: o ☰ fica dentro do cabeçalho, à esquerda */
  body.cab-ativo.mnu-gaveta .cab-topo { padding-left: 54px; padding-right: 12px; }
  body.cab-ativo .mnu-abrir {
    top: calc(2.5px + env(safe-area-inset-top, 0px)); left: 7px; width: 40px; height: 40px;
    box-shadow: none; z-index: 2350; border: 0;
    background: transparent; color: var(--texto, #16181d);
  }
  body.cab-ativo .mnu-abrir:hover { background: var(--superficie-3, #f2f3f7); }
  .cab-marca { display: none; margin-right: auto; color: var(--texto, #16181d); font-weight: 800; font-size: 14px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  body.mnu-gaveta .cab-marca { display: block; }
  .cab-cortesia {
    position: relative; display: inline-flex; align-items: center; gap: 7px; height: 32px; min-height: 32px; margin: 0; padding: 0 12px;
    border-radius: 9px; border: 1px solid currentColor; box-shadow: none; cursor: pointer;
    background: var(--tint-ambar, #fef3c7); color: var(--tx-ambar, #b45309);
    font: inherit; font-size: 13px; font-weight: 700; white-space: nowrap; flex: 0 0 auto;
  }
  /* Área de toque de 40px sem mudar o desenho */
  .cab-cortesia::after { content: ""; position: absolute; inset: -4px 0; }
  .cab-cortesia .mnu-ico { width: 16px; height: 16px; flex-basis: 16px; }
  /* Tema no cabeçalho: 90% do botão padrão (styles.css) */
  .cab-topo .tema-toggle { width: 61px; height: 32px; }
  .cab-topo .tema-toggle::after { inset: -4px -2px; }
  .cab-topo .tema-toggle-bolinha { top: 2.5px; left: 2.5px; width: 25px; height: 25px; }
  .cab-topo .tema-toggle svg { width: 16px; height: 16px; margin: 0 4.5px; }
  html[data-tema="escuro"] .cab-topo .tema-toggle-bolinha { transform: translateX(29px); }
  .cab-cortesia:focus-visible { outline: 2px solid var(--destaque, #dc2626); outline-offset: 2px; }
  @media print { .cab-topo { display: none; } body.cab-ativo { padding-top: 0 !important; } }
  `;

  function montarItem(item) {
    const naPaginaDaAcao = item.acao && pagina === item.paginaAcao;
    const ativo = !item.acao && (item.href === pagina || (item.tambem || []).includes(pagina));
    const classes = 'mnu-item' + (ativo ? ' ativo' : '') + (item.id && naPaginaDaAcao ? ' disabled' : '') + (item.soAdmin ? ' oculto mnu-so-admin' : '');
    const conteudo = icone(item.icone) + '<span class="mnu-rot">' + item.rotulo + '</span>';
    const atrib = (item.id && naPaginaDaAcao ? ' id="' + item.id + '"' : '') + ' class="' + classes + '" title="' + item.rotulo + '"' + (ativo ? ' aria-current="page"' : '');

    if (naPaginaDaAcao) {
      return '<button type="button"' + atrib + ' data-acao="' + item.acao + '">' + conteudo + '</button>';
    }
    return '<a href="' + item.href + '"' + atrib + '>' + conteudo + '</a>';
  }

  function montar() {
    if (document.getElementById('mnuBarra')) return;

    const estilo = document.createElement('style');
    estilo.textContent = CSS;
    document.head.appendChild(estilo);

    const html =
      '<button type="button" class="mnu-abrir" id="mnuAbrir" aria-label="Abrir menu">' + icone('menu') + '</button>' +
      '<div class="mnu-fundo" id="mnuFundo"></div>' +
      '<nav class="mnu-barra" id="mnuBarra" aria-label="Menu principal">' +
        '<div class="mnu-topo"><div class="mnu-logo">♠</div><span class="mnu-nome">RPG Poker Club</span>' +
        '<button type="button" class="mnu-item mnu-recolher" id="mnuRecolher" title="Recolher menu" aria-label="Recolher menu">' + icone('recolher') + '</button>' +
        '<button type="button" class="mnu-fechar" id="mnuFechar" aria-label="Fechar menu">' + icone('fechar') + '</button></div>' +
        '<div class="mnu-lista">' +
          ITENS.map(i => i.grupo ? '<div class="mnu-grupo">' + i.grupo + '</div>' : montarItem(i)).join('') +
        '</div>' +
        '<div class="mnu-rodape">' +
          '<div class="mnu-usuario oculto" id="mnuUsuario"><span class="mnu-usuario-nome"></span><span class="mnu-usuario-papel"></span></div>' +
          '<button type="button" class="mnu-item" id="mnuSair" title="Sair">' + icone('sair') + '<span class="mnu-rot">Sair</span></button>' +
        '</div>' +
      '</nav>';

    document.body.insertAdjacentHTML('afterbegin', html);

    const modoTV = document.body.dataset.menu === 'overlay';
    if (modoTV) document.body.classList.add('mnu-tv');
    else montarCabecalho();

    try {
      if (localStorage.getItem(CHAVE_RECOLHIDO) === '1') {
        document.body.classList.add('mnu-recolhido');
        const botao = document.getElementById('mnuRecolher');
        botao.title = 'Expandir menu';
        botao.setAttribute('aria-label', botao.title);
      }
    } catch (e) { /* navegador sem storage: segue expandido */ }

    const celular = window.matchMedia('(max-width: 767px)');
    function aplicarModo() {
      const gaveta = modoTV || celular.matches;
      document.body.classList.toggle('mnu-gaveta', gaveta);
      document.body.classList.toggle('mnu-fixo', !gaveta);
      if (!gaveta) document.body.classList.remove('mnu-aberto');
    }
    aplicarModo();
    celular.addEventListener('change', aplicarModo);

    document.getElementById('mnuAbrir').addEventListener('click', abrirMenu);
    document.getElementById('mnuFechar').addEventListener('click', fecharMenu);
    document.getElementById('mnuFundo').addEventListener('click', fecharMenu);
    document.getElementById('mnuRecolher').addEventListener('click', function () {
      const recolhido = document.body.classList.toggle('mnu-recolhido');
      this.title = recolhido ? 'Expandir menu' : 'Recolher menu';
      this.setAttribute('aria-label', this.title);
      try { localStorage.setItem(CHAVE_RECOLHIDO, recolhido ? '1' : '0'); } catch (e) { /* ignora */ }
    });
    document.getElementById('mnuSair').addEventListener('click', function () {
      if (typeof window.sair === 'function') window.sair();
      else location.href = 'login.html';
    });
    document.querySelectorAll('#mnuBarra [data-acao]').forEach(function (botao) {
      botao.addEventListener('click', function () {
        fecharMenu();
        const fn = window[botao.dataset.acao];
        if (typeof fn === 'function') fn();
      });
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') fecharMenu();
    });

    document.addEventListener('rpg:usuario', function (e) { mostrarUsuario(e.detail); });
    if (window.usuarioAtual) mostrarUsuario(window.usuarioAtual);
  }

  // Cabeçalho fixo no topo: atalho de Cortesia e o tema claro/escuro (js/tema.js
  // cuida de qualquer botão com data-alternar-tema). A TV tem o tema dela.
  function montarCabecalho() {
    const html =
      '<header class="cab-topo" id="cabTopo">' +
        '<span class="cab-marca">RPG Poker Club</span>' +
        // Só aparece para quem lança (administrador e colaborador): ver mostrarUsuario.
        '<button type="button" class="cab-cortesia oculto" id="cabCortesia" title="Lançar cortesia para um jogador">' +
          icone('cortesia') + '<span>Cortesia</span></button>' +
        '<button type="button" class="tema-toggle" id="cabTema" data-alternar-tema aria-label="Mudar para o modo escuro">' +
          '<span class="tema-toggle-bolinha" aria-hidden="true"></span>' +
          icone('sol').replace('class="mnu-ico"', 'class="ico-sol"') +
          icone('lua').replace('class="mnu-ico"', 'class="ico-lua"') +
        '</button>' +
      '</header>';
    document.getElementById('mnuBarra').insertAdjacentHTML('afterend', html);
    document.body.classList.add('cab-ativo');
    document.documentElement.classList.add('cab-ativo');
    document.getElementById('cabCortesia').addEventListener('click', abrirCortesia);
  }

  // O modal de Cortesia (js/cortesia.js) só é baixado no primeiro toque.
  let carregandoCortesia = null;
  function abrirCortesia() {
    fecharMenu();
    if (typeof window.abrirCortesiaGlobal === 'function') { window.abrirCortesiaGlobal(); return; }
    if (!carregandoCortesia) {
      carregandoCortesia = new Promise(function (resolve, reject) {
        const s = document.createElement('script');
        s.src = 'js/cortesia.js';
        s.onload = resolve;
        s.onerror = function () { carregandoCortesia = null; s.remove(); reject(new Error('Falha ao carregar js/cortesia.js')); };
        document.head.appendChild(s);
      });
    }
    carregandoCortesia.then(function () {
      if (typeof window.abrirCortesiaGlobal === 'function') window.abrirCortesiaGlobal();
    }).catch(function (erro) {
      console.error(erro);
      if (typeof window.mostrarAlerta === 'function') window.mostrarAlerta('Não foi possível abrir a Cortesia. Confira a internet e tente de novo.');
    });
  }

  // Quem está logado no rodapé do menu; Configurações só para o administrador.
  function mostrarUsuario(usuario) {
    if (!usuario) return;
    const NOMES_PAPEL = { administrador: 'Administrador', colaborador: 'Colaborador', visitante: 'Visitante · só visualiza' };
    document.querySelectorAll('#mnuBarra .mnu-so-admin').forEach(function (el) {
      el.classList.toggle('oculto', usuario.papel !== 'administrador');
    });
    // Cortesia: só quem lança (o Visitante só visualiza).
    const botaoCortesia = document.getElementById('cabCortesia');
    if (botaoCortesia) botaoCortesia.classList.toggle('oculto', usuario.papel !== 'administrador' && usuario.papel !== 'colaborador');
    const caixa = document.getElementById('mnuUsuario');
    if (!caixa) return;
    caixa.querySelector('.mnu-usuario-nome').textContent = usuario.nome || usuario.nome_usuario || '';
    caixa.querySelector('.mnu-usuario-papel').textContent = NOMES_PAPEL[usuario.papel] || '';
    caixa.title = (usuario.nome || '') + ' (' + (usuario.nome_usuario || '') + ')';
    caixa.classList.toggle('visitante', usuario.papel === 'visitante');
    caixa.classList.remove('oculto');
  }

  function abrirMenu() { document.body.classList.add('mnu-aberto'); }
  function fecharMenu() { document.body.classList.remove('mnu-aberto'); }

  // ---- Botão X de fechar em todos os modais (.modal-box) ----
  // O X aciona o botão de fechar do próprio modal, para manter a limpeza que
  // cada página faz ao fechar; sem ele, só esconde o modal.
  // Preferência: botão marcado com data-fechar-modal. Sem marca, procura pelo
  // texto ("Fechar"/"Cancelar"/"Voltar"/"OK"/"Não").

  const CSS_MODAL = `
  .modal-box { position: relative; }
  .modal-fechar-x {
    position: absolute; top: 8px; right: 8px; z-index: 2;
    width: 40px; height: 40px; min-height: 40px; padding: 0; margin: 0; border: 0; border-radius: 10px;
    display: flex; align-items: center; justify-content: center;
    background: transparent; color: var(--apagado, #8b91a0); cursor: pointer; box-shadow: none;
    transition: background .15s ease, color .15s ease;
  }
  .modal-fechar-x:hover { background: var(--superficie-3, #f2f3f7); color: var(--texto, #16181d); }
  .modal-fechar-x:focus-visible { outline: 2px solid var(--destaque, #dc2626); outline-offset: 2px; }
  .modal-fechar-x .mnu-ico { width: 20px; height: 20px; }
  /* Modais acima do menu lateral (z-index 2500) */
  .modal-overlay { z-index: 3000; }
  #modalCentralHistorico { z-index: 2900; } /* abaixo dos confirm/alerta abertos sobre ela */
  .modal-box > h2:first-of-type, .modal-box > .modal-fechar-x + .topbar { padding-right: 44px; }
  `;

  const TEXTOS_FECHAR = /^(fechar|cancelar|voltar|ok|não|nao)$/i;

  function fecharModalPeloX(overlay) {
    const botoes = Array.from(overlay.querySelectorAll('button:not(.modal-fechar-x)')).reverse();
    const alvo = botoes.find(b => b.hasAttribute('data-fechar-modal')) ||
      botoes.find(b => TEXTOS_FECHAR.test(b.textContent.trim()) || b.textContent.trim() === '×');
    if (alvo) alvo.click();
    else overlay.classList.remove('aberto');
  }

  function adicionarXNosModais(raiz) {
    const caixas = raiz.matches && raiz.matches('.modal-box') ? [raiz] : Array.from((raiz.querySelectorAll ? raiz : document).querySelectorAll('.modal-box'));
    caixas.forEach(caixa => {
      if (caixa.querySelector(':scope > .modal-fechar-x')) return;
      const overlay = caixa.closest('.modal-overlay');
      if (!overlay) return;
      const botao = document.createElement('button');
      botao.type = 'button';
      botao.className = 'modal-fechar-x';
      botao.setAttribute('aria-label', 'Fechar');
      botao.title = 'Fechar';
      botao.innerHTML = icone('fechar');
      botao.addEventListener('click', e => { e.stopPropagation(); fecharModalPeloX(overlay); });
      caixa.insertBefore(botao, caixa.firstChild);
    });
  }

  // ---- Tecla ESC: fecha só o modal que está por cima, um de cada vez ----
  // Roda na fase de captura (antes dos atalhos das páginas, que fechavam todos
  // de uma vez) e usa o mesmo caminho do X para manter a limpeza de cada página.

  function modalDoTopo() {
    const abertos = Array.from(document.querySelectorAll('.modal-overlay.aberto'))
      .filter(el => getComputedStyle(el).display !== 'none');
    if (abertos.length === 0) return null;
    // Mesmo z-index: o último no DOM é o que aparece por cima.
    return abertos.reduce((topo, el) => {
      const zTopo = Number(getComputedStyle(topo).zIndex) || 0;
      const zEl = Number(getComputedStyle(el).zIndex) || 0;
      return zEl >= zTopo ? el : topo;
    });
  }

  window.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape' || e.defaultPrevented) return;
    const modal = modalDoTopo();
    if (!modal) return; // sem modal aberto: segue para os atalhos da página (fechar menu, tela cheia...)
    e.preventDefault();
    e.stopPropagation();
    fecharModalPeloX(modal);
  }, true);

  // ---- Modal aberto por último fica sempre por cima ----
  // Evita o Aviso/Confirmar abrir atrás de outro modal (z-index fixo ou ordem no DOM).
  let zModalTopo = 3000;

  function trazerModalParaFrente(overlay) {
    zModalTopo += 1;
    overlay.style.zIndex = String(zModalTopo);
  }

  // ---- Botão voltar (celular) fecha o modal de cima, como o ESC ----
  // Cada camada aberta (modal ou menu-gaveta do celular) ganha uma entrada no
  // histórico do navegador. O voltar consome essa entrada e fecha a camada de cima
  // pelo mesmo caminho do X, mantendo a limpeza que cada página faz ao fechar.
  // Se a camada fechar de outro jeito (X, botão, ESC, tocar fora), a entrada que
  // sobrou é retirada com history.go(-n), para o próximo voltar não "fazer nada".
  const historicoCamadas = (function () {
    const CHAVE = 'rpgPokerCamada';
    let entradas = 0;            // entradas nossas acima da página
    let esperandoVolta = false;  // o próximo popstate é do nosso history.go()
    let agendado = false;
    let saindo = false;          // indo para outra página: não mexe no histórico

    function camadasAbertas() {
      let n = Array.from(document.querySelectorAll('.modal-overlay.aberto'))
        .filter(el => getComputedStyle(el).display !== 'none').length;
      if (document.body.classList.contains('mnu-aberto')) n++;
      return n;
    }

    function sincronizar() {
      agendado = false;
      if (esperandoVolta || saindo) return;
      const abertas = camadasAbertas();
      while (entradas < abertas) {
        entradas++;
        history.pushState({ [CHAVE]: entradas }, '');
      }
      if (abertas < entradas) {
        const sobrando = entradas - abertas;
        entradas = abertas;
        esperandoVolta = true;
        history.go(-sobrando);
      }
    }

    // Espera a página terminar o que estava fazendo (fechar um modal e abrir
    // outro na mesma ação não mexe no histórico).
    function agendar() {
      if (agendado) return;
      agendado = true;
      setTimeout(sincronizar, 0);
    }

    function fecharCamadaDoTopo() {
      const modal = modalDoTopo();
      if (modal) fecharModalPeloX(modal);
      else if (document.body.classList.contains('mnu-aberto')) fecharMenu();
    }

    window.addEventListener('popstate', function (e) {
      if (esperandoVolta) {
        esperandoVolta = false;
        agendar();
        return;
      }
      if (entradas === 0) return;
      const temNivel = e.state && typeof e.state[CHAVE] === 'number';
      const nivel = temNivel ? e.state[CHAVE] : entradas - 1;
      if (nivel >= entradas) {
        // Avançar (seta "para frente"): volta para onde estava, sem abrir nada.
        if (nivel > entradas) {
          esperandoVolta = true;
          history.go(entradas - nivel);
        }
        return;
      }
      let fechar = entradas - nivel;
      entradas = nivel;
      while (fechar-- > 0) fecharCamadaDoTopo();
      agendar(); // a camada não fechou (botão travado) ou abriu outra: refaz a entrada
    });

    // Um botão que fecha o modal e vai para outra página não pode chamar
    // history.go(): isso cancelaria a navegação.
    function marcarSaida() {
      saindo = true;
      setTimeout(function () { saindo = false; agendar(); }, 3000); // navegação cancelada
    }

    if (window.navigation && typeof window.navigation.addEventListener === 'function') {
      window.navigation.addEventListener('navigate', function (e) {
        if (!e.destination.sameDocument && !e.downloadRequest) marcarSaida();
      });
    }
    window.addEventListener('beforeunload', marcarSaida);
    window.addEventListener('pageshow', function (e) {
      if (e.persisted) { saindo = false; agendar(); }
    });

    return { agendar };
  })();

  // Elemento novo que é (ou contém) um modal. getElementsByClassName é uma
  // consulta ao vivo e barata; evita varrer cada linha de tabela redesenhada.
  function contemModal(n) {
    return n.nodeType === 1 && (n.classList.contains('modal-box') || n.getElementsByClassName('modal-box').length > 0);
  }

  // Um só observador para os dois casos:
  //   - modal criado depois (Central de Histórico, relatórios do torneio...): ganha o X;
  //   - modal que acabou de abrir: vai para cima dos outros;
  //   - modal ou menu que abriu/fechou: acerta as entradas do botão voltar.
  function aoMudarDom(mutacoes) {
    for (const m of mutacoes) {
      if (m.type === 'childList') {
        m.addedNodes.forEach(n => {
          if (contemModal(n)) { adicionarXNosModais(n); historicoCamadas.agendar(); }
        });
        m.removedNodes.forEach(n => { if (contemModal(n)) historicoCamadas.agendar(); });
        continue;
      }
      const el = m.target;
      if (el === document.body) { historicoCamadas.agendar(); continue; } // menu-gaveta (mnu-aberto)
      if (!el.classList.contains('modal-overlay')) continue;
      const estavaAberto = /(^|\s)aberto(\s|$)/.test(m.oldValue || '');
      if (el.classList.contains('aberto') && !estavaAberto) trazerModalParaFrente(el);
      historicoCamadas.agendar();
    }
  }

  function iniciarXNosModais() {
    const estilo = document.createElement('style');
    estilo.textContent = CSS_MODAL;
    document.head.appendChild(estilo);
    adicionarXNosModais(document);
    document.querySelectorAll('.modal-overlay.aberto').forEach(trazerModalParaFrente);
    historicoCamadas.agendar();
    new MutationObserver(aoMudarDom).observe(document.body, {
      childList: true, subtree: true,
      attributes: true, attributeFilter: ['class'], attributeOldValue: true
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciarXNosModais);
  else iniciarXNosModais();

  window.abrirMenu = abrirMenu;
  window.fecharMenu = fecharMenu;

  // Monta já (o script fica logo após <body>), antes dos scripts da página,
  // que habilitam itens do menu por id assim que confirmam o login.
  if (document.body) montar();
  else document.addEventListener('DOMContentLoaded', montar);
})();
