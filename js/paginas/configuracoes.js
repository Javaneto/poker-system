// Código da página configuracoes.html (fora do HTML por causa da política de segurança CSP).
  // Configurações > Usuários (sql/033 + função "usuarios").
  // Listar e salvar o cadastro (nome, papel, ativo) vão pelo banco
  // (listar_usuarios / salvar_usuario). Criar conta, trocar senha, trocar o
  // login e excluir conta vão pela função "usuarios" (Edge Function), que
  // mexe no servidor de login.

  const NOMES_PAPEL = { administrador: 'Administrador', colaborador: 'Colaborador', visitante: 'Visitante' };
  const RE_USUARIO = /^[a-z0-9]+([._-][a-z0-9]+)*$/;
  const RE_EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

  let usuarios = [];
  let editando = null;      // conta aberta no modal (null = novo usuário)
  let salvando = false;

  // ---------- função "usuarios" ----------

  // Devolve { ok, ... } ou { ok: false, erro, mensagem }.
  async function chamarFuncaoUsuarios(corpo) {
    try {
      const { data, error } = await client.functions.invoke('usuarios', { body: corpo });
      if (!error) return data || { ok: false, erro: 'ERRO', mensagem: 'Resposta vazia do servidor.' };

      let detalhe = null;
      try {
        if (error.context && typeof error.context.json === 'function') detalhe = await error.context.json();
      } catch (e) { /* sem corpo JSON */ }
      if (detalhe && detalhe.erro) return { ok: false, ...detalhe };

      console.error('Função usuarios:', error);
      return {
        ok: false,
        erro: 'FUNCAO_AUSENTE',
        mensagem: 'Não foi possível falar com a função de usuários. Ela já foi instalada no Supabase (Edge Functions → usuarios)? Se já foi, verifique a internet e tente de novo.'
      };
    } catch (e) {
      console.error('Função usuarios:', e);
      return { ok: false, erro: 'ERRO', mensagem: 'Sem conexão com o servidor. Verifique a internet e tente de novo.' };
    }
  }

  function mensagemFuncao(r, padrao) {
    if (r && r.erro && MENSAGENS_ERRO_BANCO[r.erro] && typeof MENSAGENS_ERRO_BANCO[r.erro] === 'string') {
      return r.mensagem || MENSAGENS_ERRO_BANCO[r.erro];
    }
    return (r && r.mensagem) || padrao;
  }

  // ---------- lista ----------

  function situacao(u) {
    if (!u.tem_acesso) return '<span class="cfg-situacao sem-acesso">Sem acesso</span>';
    return u.ativo ? '<span class="cfg-situacao ativo">Ativo</span>' : '<span class="cfg-situacao desativado">Desativado</span>';
  }

  function papel(u) {
    return u.tem_acesso ? `<span class="cfg-papel ${escapeHtml(u.papel)}">${escapeHtml(NOMES_PAPEL[u.papel] || u.papel)}</span>` : '-';
  }

  function entraCom(u) {
    if (u.entra_com_usuario) return escapeHtml(u.nome_usuario || String(u.login).split('@')[0]);
    return escapeHtml(u.login || '-');
  }

  function nomeExibido(u) {
    return escapeHtml(u.nome || (u.tem_acesso ? '-' : 'Conta sem cadastro'));
  }

  function botoes(u) {
    const id = escapeHtml(u.user_id);
    return u.tem_acesso
      ? `<button type="button" class="btn-gray" data-editar="${id}">Editar</button>`
      : `<button type="button" class="btn-dark" data-liberar="${id}">Liberar acesso</button>
         <button type="button" class="btn-gray" data-excluir="${id}">Excluir</button>`;
  }

  function renderizar() {
    const semAcesso = usuarios.filter(u => !u.tem_acesso);
    const aviso = document.getElementById('avisoContasSemAcesso');
    aviso.classList.toggle('oculto', semAcesso.length === 0);
    aviso.textContent = semAcesso.length === 1
      ? 'Há 1 conta antiga sem acesso. Se for de alguém do clube, toque em "Liberar acesso"; se não reconhecer, exclua.'
      : `Há ${semAcesso.length} contas antigas sem acesso. Se forem de alguém do clube, toque em "Liberar acesso"; se não reconhecer, exclua.`;

    if (usuarios.length === 0) {
      document.getElementById('tabelaUsuarios').innerHTML = '<tr><td colspan="5" style="color:var(--apagado);">Nenhuma conta.</td></tr>';
      document.getElementById('tabelaUsuariosMobile').innerHTML = '<p style="color:var(--apagado);">Nenhuma conta.</p>';
      return;
    }

    document.getElementById('tabelaUsuarios').innerHTML = usuarios.map(u => `
      <tr>
        <td class="cfg-nome">
          <strong>${nomeExibido(u)}</strong>
          <div class="cfg-login">Entra com: ${entraCom(u)}</div>
          ${u.email && u.email !== u.login ? `<div class="cfg-login">Contato: ${escapeHtml(u.email)}</div>` : ''}
        </td>
        <td>${papel(u)}</td>
        <td>${situacao(u)}</td>
        <td class="cfg-login">${u.ultimo_acesso ? formatarDataHora(u.ultimo_acesso) : 'nunca'}</td>
        <td class="col-acoes"><div class="cfg-acoes">${botoes(u)}</div></td>
      </tr>
    `).join('');

    document.getElementById('tabelaUsuariosMobile').innerHTML = usuarios.map(u => `
      <div class="linha-desfazer">
        <div class="linha-desfazer-info">
          <strong>${nomeExibido(u)}</strong>
          <span class="cfg-login">Entra com: ${entraCom(u)}</span><br>
          ${papel(u)} ${situacao(u)}
        </div>
        <div class="cfg-acoes">${botoes(u)}</div>
      </div>
    `).join('');
  }

  function mostrarMensagem(html) {
    document.getElementById('tabelaUsuarios').innerHTML = `<tr><td colspan="5" style="color:var(--apagado);">${html}</td></tr>`;
    document.getElementById('tabelaUsuariosMobile').innerHTML = `<p style="color:var(--apagado);">${html}</p>`;
  }

  async function carregarUsuarios() {
    const { data, error } = await client.rpc('listar_usuarios');
    if (error) {
      console.error(error);
      mostrarMensagem(funcaoAusente(error)
        ? 'O banco ainda não foi atualizado: rode o arquivo <strong>sql/033_usuarios_e_permissoes.sql</strong> no Supabase.'
        : escapeHtml(mensagemErroBanco(error, 'Não foi possível carregar os usuários.')) + ' <button type="button" class="btn-gray" data-recarregar>Tentar de novo</button>');
      return;
    }
    usuarios = data || [];
    renderizar();
  }

  // ---------- modal ----------

  function abrirModal(conta, modo) {
    editando = conta ? { ...conta, modo } : null;
    const novo = !conta;
    const liberar = modo === 'liberar';

    document.getElementById('usuTitulo').textContent = novo ? 'Novo usuário' : liberar ? 'Liberar acesso' : 'Editar usuário';
    const resumo = document.getElementById('usuResumo');
    resumo.classList.toggle('oculto', novo);
    resumo.textContent = novo ? '' : liberar
      ? `Conta antiga ${conta.login}. Ela continua entrando com esse e-mail e a senha de hoje (ou marque para passar a entrar com o nome de usuário).`
      : (conta.entra_com_usuario ? `Entra com o usuário "${conta.nome_usuario}".` : `Entra com o e-mail ${conta.login}.`);

    document.getElementById('usuNome').value = conta?.nome || '';
    document.getElementById('usuLogin').value = conta?.nome_usuario || (liberar ? String(conta.login).split('@')[0].toLowerCase().replace(/[^a-z0-9]+/g, '.').replace(/^\.+|\.+$/g, '') : '');
    document.getElementById('usuEmail').value = conta?.email || (liberar && conta.login && !conta.entra_com_usuario ? conta.login : '');
    document.getElementById('usuSenha').value = '';
    document.getElementById('usuPapel').value = conta?.papel || 'colaborador';
    document.getElementById('usuAtivo').checked = conta ? conta.ativo !== false || liberar : true;

    const contaAntiga = !!conta && !conta.entra_com_usuario;
    document.getElementById('usuEntrarComUsuarioLinha').classList.toggle('oculto', !contaAntiga);
    document.getElementById('usuEntrarComUsuario').checked = false;
    document.getElementById('usuEntrarComUsuarioTexto').textContent = contaAntiga
      ? `Passar a entrar com o nome de usuário (hoje entra com ${conta.login})`
      : '';

    document.getElementById('usuSenhaRotulo').textContent = novo ? 'Senha' : 'Nova senha (opcional)';
    document.getElementById('usuSenhaDica').textContent = novo ? 'Pelo menos 6 caracteres.' : 'Deixe em branco para manter a senha de hoje.';
    document.getElementById('usuAtivoLinha').classList.toggle('oculto', novo || liberar);
    document.getElementById('btnExcluirUsuario').classList.toggle('oculto', novo || liberar);
    document.getElementById('usuErro').classList.add('oculto');

    document.getElementById('modalUsuario').classList.add('aberto');
    setTimeout(() => document.getElementById('usuNome').focus(), 50);
  }

  function fecharModal() {
    document.getElementById('modalUsuario').classList.remove('aberto');
    editando = null;
  }

  function erroNoModal(texto, campo) {
    const el = document.getElementById('usuErro');
    el.textContent = texto;
    el.classList.remove('oculto');
    if (campo) document.getElementById(campo).focus();
  }

  function lerFormulario() {
    return {
      nome: document.getElementById('usuNome').value.trim(),
      nome_usuario: document.getElementById('usuLogin').value.trim().toLowerCase(),
      email: document.getElementById('usuEmail').value.trim().toLowerCase(),
      senha: document.getElementById('usuSenha').value,
      papel: document.getElementById('usuPapel').value,
      ativo: document.getElementById('usuAtivo').checked,
      entrar_com_usuario: document.getElementById('usuEntrarComUsuario').checked
    };
  }

  function validar(d, novo) {
    if (!d.nome) return ['Informe o nome da pessoa.', 'usuNome'];
    if (d.nome_usuario.length < 2 || d.nome_usuario.length > 30 || !RE_USUARIO.test(d.nome_usuario)) {
      return ['Nome de usuário: 2 a 30 letras minúsculas ou números, sem espaço (pode separar com ponto, hífen ou sublinhado).', 'usuLogin'];
    }
    if (d.email && !RE_EMAIL.test(d.email)) return ['E-mail inválido.', 'usuEmail'];
    if ((novo || d.senha) && (d.senha.length < 6 || d.senha.length > 72)) return ['A senha precisa ter de 6 a 72 caracteres.', 'usuSenha'];
    return null;
  }

  async function salvar() {
    if (salvando) return;
    const d = lerFormulario();
    const novo = !editando;
    const invalido = validar(d, novo);
    if (invalido) {
      erroNoModal(invalido[0], invalido[1]);
      return;
    }

    const btn = document.getElementById('btnSalvarUsuario');
    salvando = true;
    btn.disabled = true;
    btn.classList.add('disabled');

    try {
      let erro = null;

      // Precisa do servidor de login: conta nova, senha nova, login novo.
      const mudaLogin = !novo && ((editando.entra_com_usuario && d.nome_usuario !== editando.nome_usuario) || d.entrar_com_usuario);
      if (novo || d.senha || mudaLogin) {
        const r = await chamarFuncaoUsuarios(novo
          ? { acao: 'criar', nome: d.nome, nome_usuario: d.nome_usuario, email: d.email, senha: d.senha, papel: d.papel }
          : { acao: 'atualizar', user_id: editando.user_id, nome: d.nome, nome_usuario: d.nome_usuario, email: d.email,
              senha: d.senha || undefined, papel: d.papel, ativo: editando.modo === 'liberar' ? true : d.ativo,
              entrar_com_usuario: d.entrar_com_usuario });
        if (!r.ok) erro = mensagemFuncao(r, 'Não foi possível salvar.');
      } else {
        const { error } = await client.rpc('salvar_usuario', {
          p_user_id: editando.user_id,
          p_nome: d.nome,
          p_nome_usuario: d.nome_usuario,
          p_email: d.email || null,
          p_papel: d.papel,
          p_ativo: editando.modo === 'liberar' ? true : d.ativo
        });
        if (error) {
          console.error(error);
          erro = mensagemErroBanco(error, 'Não foi possível salvar o cadastro. Tente de novo.');
        }
      }

      if (erro) {
        erroNoModal(erro);
        return;
      }

      const aviso = novo
        ? `Usuário criado. ${d.nome} entra com o usuário "${d.nome_usuario}" e a senha cadastrada.`
        : mudaLogin ? `Salvo. A partir de agora ${d.nome} entra com o usuário "${d.nome_usuario}".` : '';
      fecharModal();
      await carregarUsuarios();
      if (aviso) await mostrarAlerta(aviso);
    } finally {
      salvando = false;
      btn.disabled = false;
      btn.classList.remove('disabled');
    }
  }

  async function excluir(conta) {
    if (!conta) return;
    const quem = conta.nome ? `${conta.nome} (${conta.entra_com_usuario ? conta.nome_usuario : conta.login})` : conta.login;
    if (!await mostrarConfirm(`Excluir a conta de ${quem}? Ela não consegue mais entrar e isso não pode ser desfeito. O que ela lançou continua no sistema e no Log.`)) return;

    const r = await chamarFuncaoUsuarios({ acao: 'excluir', user_id: conta.user_id });
    if (!r.ok) {
      await mostrarAlerta(mensagemFuncao(r, 'Não foi possível excluir a conta.'));
      return;
    }
    fecharModal();
    await carregarUsuarios();
  }

  // ---------- eventos ----------

  document.getElementById('btnNovoUsuario').addEventListener('click', () => abrirModal(null));
  document.getElementById('btnCancelarUsuario').addEventListener('click', fecharModal);
  document.getElementById('formUsuario').addEventListener('submit', e => {
    e.preventDefault();
    salvar();
  });
  document.getElementById('btnExcluirUsuario').addEventListener('click', () => excluir(editando));

  function tratarCliqueLista(e) {
    const alvo = e.target.closest('[data-editar], [data-liberar], [data-excluir], [data-recarregar]');
    if (!alvo) return;
    if (alvo.hasAttribute('data-recarregar')) {
      carregarUsuarios();
      return;
    }
    const id = alvo.dataset.editar || alvo.dataset.liberar || alvo.dataset.excluir;
    const conta = usuarios.find(u => String(u.user_id) === id);
    if (!conta) return;
    if (alvo.hasAttribute('data-excluir')) excluir(conta);
    else abrirModal(conta, alvo.hasAttribute('data-liberar') ? 'liberar' : 'editar');
  }

  document.getElementById('tabelaUsuarios').addEventListener('click', tratarCliqueLista);
  document.getElementById('tabelaUsuariosMobile').addEventListener('click', tratarCliqueLista);

  // ---------- início ----------

  client.auth.onAuthStateChange((event, session) => {
    if (!session && event === 'SIGNED_OUT') {
      window.location.href = 'login.html?redirect=' + encodeURIComponent('configuracoes.html');
    }
  });

  function semPermissao(texto) {
    document.getElementById('cfgSemPermissaoTexto').innerHTML = texto;
    document.getElementById('cfgSemPermissao').classList.remove('oculto');
    document.getElementById('abaUsuarios').classList.add('oculto');
  }

  (async function inicializar() {
    try {
      const { data, error } = await client.auth.getSession();
      if (error) throw error;
      if (!data.session) {
        window.location.href = 'login.html?redirect=' + encodeURIComponent('configuracoes.html');
        return;
      }
    } catch (e) {
      console.error(e);
      semPermissao('Não foi possível conferir o login. Verifique a internet e recarregue a página.');
      return;
    }

    const eu = await usuarioAtualPronto;

    if (!eu) {
      // Banco sem o sql/033 (ou falha ao ler o usuário).
      const { error } = await client.rpc('meu_usuario');
      semPermissao(funcaoAusente(error)
        ? 'O banco ainda não foi atualizado: rode o arquivo <strong>sql/033_usuarios_e_permissoes.sql</strong> no Supabase.'
        : 'Não foi possível conferir o seu usuário. Verifique a internet e recarregue a página.');
      return;
    }

    if (eu.papel !== 'administrador') {
      semPermissao('Só o administrador acessa as Configurações.');
      return;
    }

    document.getElementById('abaUsuarios').classList.remove('oculto');
    mostrarMensagem('Carregando...');
    await carregarUsuarios();
  })();
