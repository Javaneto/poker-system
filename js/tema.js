// Tema claro/escuro do RPG Poker Club, compartilhado por todas as páginas.
// Incluir no <head> de cada página (antes do CSS ser aplicado), para não piscar:
//   <script src="js/tema.js"></script>
// - Guarda a escolha no navegador e aplica <html data-tema="claro|escuro">.
// - Muda junto em todas as abas abertas.
// - Qualquer botão com [data-alternar-tema] alterna o tema ao ser clicado.
// - Página com tema próprio: <html data-tema-escopo="tv" data-tema-padrao="escuro">.
//   Ela guarda a escolha em outra chave, então não afeta nem é afetada pelas demais.
(function () {

  const raiz = document.documentElement;
  const escopo = raiz.dataset.temaEscopo || '';
  const padrao = raiz.dataset.temaPadrao === 'escuro' ? 'escuro' : 'claro';

  const CHAVE = escopo ? 'rpgPokerClubTema_' + escopo : 'rpgPokerClubTema';
  const CHAVE_ANTIGA = 'rpgPokerClubModoEscuro'; // usada pelo botão antigo do Diretor

  function lerTemaSalvo() {
    try {
      // Migra a chave antiga uma única vez e apaga.
      if (!escopo) {
        const antiga = localStorage.getItem(CHAVE_ANTIGA);
        if (antiga !== null) {
          if (antiga === '1' && !localStorage.getItem(CHAVE)) localStorage.setItem(CHAVE, 'escuro');
          localStorage.removeItem(CHAVE_ANTIGA);
        }
      }
      const salvo = localStorage.getItem(CHAVE);
      if (salvo === 'claro' || salvo === 'escuro') return salvo;
    } catch (e) { /* navegador sem storage: segue no padrão */ }
    return padrao;
  }

  function aplicar(tema) {
    document.documentElement.dataset.tema = tema;
    document.documentElement.style.colorScheme = tema === 'escuro' ? 'dark' : 'light';
    document.querySelectorAll('[data-alternar-tema]').forEach(atualizarBotao);
  }

  function atualizarBotao(botao) {
    const escuro = document.documentElement.dataset.tema === 'escuro';
    const rotulo = escuro ? 'Mudar para o modo claro' : 'Mudar para o modo escuro';
    botao.setAttribute('aria-pressed', escuro ? 'true' : 'false');
    botao.setAttribute('aria-label', rotulo);
    botao.title = rotulo;
  }

  function definirTema(tema) {
    aplicar(tema);
    try { localStorage.setItem(CHAVE, tema); } catch (e) { /* ignora */ }
  }

  function alternarTema() {
    definirTema(document.documentElement.dataset.tema === 'escuro' ? 'claro' : 'escuro');
  }

  window.definirTema = definirTema;
  window.alternarTema = alternarTema;

  aplicar(lerTemaSalvo());

  // Outra aba mudou o tema: acompanha.
  window.addEventListener('storage', function (e) {
    if (e.key === CHAVE && (e.newValue === 'claro' || e.newValue === 'escuro')) aplicar(e.newValue);
  });

  document.addEventListener('click', function (e) {
    const botao = e.target.closest && e.target.closest('[data-alternar-tema]');
    if (botao) alternarTema();
  });

  document.addEventListener('DOMContentLoaded', function () {
    document.querySelectorAll('[data-alternar-tema]').forEach(atualizarBotao);
  });
})();
