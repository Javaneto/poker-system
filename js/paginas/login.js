// Código da página login.html (fora do HTML por causa da política de segurança CSP).

  // Para onde ir depois do login (?redirect=...).
  // Só aceita endereços deste mesmo site: bloqueia "javascript:..." (rodaria
  // código na página e poderia roubar a sessão) e links para sites de fora.
  function obterDestinoRedirecionamento() {
    const bruto = new URLSearchParams(window.location.search).get('redirect');
    if (!bruto) return 'index.html';
    try {
      const url = new URL(bruto, window.location.href);
      const protocoloOk = url.protocol === 'https:' || url.protocol === 'http:';
      if (!protocoloOk || url.origin !== window.location.origin) return 'index.html';
      return url.pathname + url.search + url.hash;
    } catch (e) {
      return 'index.html';
    }
  }

  function mostrarErroLogin(mensagem) {
    const erroEl = document.getElementById('loginErro');
    erroEl.textContent = mensagem;
    erroEl.classList.remove('oculto');
  }

  function mensagemDoErroLogin(error) {
    const codigo = error.code || '';
    const texto = String(error.message || '').toLowerCase();
    if (error.status === 429 || codigo === 'over_request_rate_limit') {
      return 'Muitas tentativas. Aguarde um minuto e tente de novo.';
    }
    if (codigo === 'email_not_confirmed') {
      return 'Esta conta ainda não foi confirmada. Fale com o administrador.';
    }
    if (error.name === 'AuthRetryableFetchError' || !error.status || texto.includes('fetch')) {
      return 'Sem conexão com o servidor. Verifique a internet e tente de novo.';
    }
    return 'Usuário ou senha incorretos';
  }

  async function verificarSessaoExistente() {
    if (!client) return;
    try {
      const { data, error } = await client.auth.getSession();
      if (error) {
        console.error('Falha ao ler a sessão:', error);
        return;
      }
      if (data.session) window.location.href = obterDestinoRedirecionamento();
    } catch (e) {
      console.error('Falha ao ler a sessão:', e);
    }
  }

  let enviandoLogin = false;

  async function confirmarLogin() {

    if (enviandoLogin) return;

    const login = document.getElementById('loginEmail').value.trim();
    const senha = document.getElementById('loginSenha').value;

    document.getElementById('loginErro').classList.add('oculto');

    if (!login || !senha) {
      mostrarErroLogin('Informe usuário e senha');
      return;
    }

    // Nome de usuário (contas de Configurações > Usuários) ou e-mail (contas antigas).
    const email = login.includes('@') ? login : login.toLowerCase() + '@' + DOMINIO_LOGIN;

    if (!client) {
      mostrarErroLogin('Não foi possível carregar o sistema. Recarregue a página.');
      return;
    }

    const btn = document.getElementById('btnEntrar');
    enviandoLogin = true;
    btn.disabled = true;
    btn.classList.add('disabled');

    try {
      const { error } = await client.auth.signInWithPassword({ email, password: senha });

      if (error) {
        console.error('Falha no login:', error);
        mostrarErroLogin(mensagemDoErroLogin(error));
        return;
      }

      window.location.href = obterDestinoRedirecionamento();
    } catch (e) {
      console.error('Falha no login:', e);
      mostrarErroLogin('Sem conexão com o servidor. Verifique a internet e tente de novo.');
    } finally {
      enviandoLogin = false;
      btn.disabled = false;
      btn.classList.remove('disabled');
    }
  }

  // Enter no e-mail vai para a senha; Enter na senha (ou o botão) envia.
  document.getElementById('loginEmail').addEventListener('keydown', function (e) {
    if (e.key === 'Enter') {
      e.preventDefault();
      document.getElementById('loginSenha').focus();
    }
  });

  document.getElementById('formLogin').addEventListener('submit', function (e) {
    e.preventDefault();
    confirmarLogin();
  });

  // Conta sem cadastro ou desativada (js/supabase.js trouxe de volta).
  if (new URLSearchParams(window.location.search).has('sem_acesso')) {
    mostrarErroLogin('Seu usuário não tem acesso ao sistema. Fale com o administrador.');
  }

  verificarSessaoExistente();

