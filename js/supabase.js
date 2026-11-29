/*
 * Conexão com o Supabase, compartilhada por todas as páginas.
 *
 * Incluir logo depois da biblioteca supabase-js:
 *   <script src="https://unpkg.com/@supabase/supabase-js@2.119.2/dist/umd/supabase.js" integrity="..." crossorigin="anonymous"></script>
 *   <script src="js/supabase.js"></script>
 *
 * Define as globais:
 *   client  -> cliente do Supabase (null se a biblioteca não carregou)
 *   sair()  -> encerra a sessão e volta para o login
 *
 * Página pública (sem login): <script src="js/supabase.js" data-sem-sessao></script>
 * não guarda nem renova sessão no navegador.
 *
 * Só a chave "anon" pode ficar aqui. Quem protege os dados é a RLS do banco.
 */

const SUPABASE_URL = 'https://rpohgkhkfzuorngtellg.supabase.co';
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJwb2hna2hrZnp1b3JuZ3RlbGxnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzg0NDA1NzcsImV4cCI6MjA5NDAxNjU3N30.ub-kiIOB2pm6o7Z5iv1dPuTE4hKwhmz6PraRgTts-Js';

const client = (function () {

  const semSessao = !!(document.currentScript && document.currentScript.hasAttribute('data-sem-sessao'));

  if (!window.supabase || typeof window.supabase.createClient !== 'function') {
    console.error('Biblioteca supabase-js não carregou (sem internet, CDN fora do ar ou verificação de integridade falhou).');
    avisarFalhaDeCarga();
    return null;
  }

  const opcoes = semSessao ? { auth: { persistSession: false, autoRefreshToken: false } } : {};
  return window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, opcoes);

  function avisarFalhaDeCarga() {
    function mostrar() {
      if (document.getElementById('avisoFalhaCarga')) return;
      const aviso = document.createElement('div');
      aviso.id = 'avisoFalhaCarga';
      aviso.setAttribute('role', 'alert');
      aviso.style.cssText = 'position:fixed;left:0;right:0;top:0;z-index:10000;padding:14px 16px;' +
        'background:#b91c1c;color:#fff;font:600 16px/1.4 system-ui,sans-serif;text-align:center;';
      aviso.textContent = 'Não foi possível carregar o sistema. Verifique a internet e recarregue a página.';
      document.body.appendChild(aviso);
    }
    if (document.body) mostrar();
    else document.addEventListener('DOMContentLoaded', mostrar);
  }
})();

// Botão "Sair" do menu (js/menu.js chama window.sair).
// Se o servidor não responder, apaga ao menos a sessão deste aparelho:
// sem isso o login via a sessão ainda salva e mandava de volta para dentro.
async function sair() {
  if (client) {
    try {
      const { error } = await client.auth.signOut();
      if (error) {
        console.error('Falha ao sair no servidor:', error);
        await client.auth.signOut({ scope: 'local' });
      }
    } catch (e) {
      console.error('Falha ao sair:', e);
      try { await client.auth.signOut({ scope: 'local' }); } catch (e2) { /* segue para o login */ }
    }
  }
  window.location.href = 'login.html';
}
