/*
 * Ranking público (sem login): ranking-publico.html.
 *
 * Só chama as funções ranking_publico_versao e ranking_publico (sql/029),
 * que devolvem o placar de UM ranking, e só se o código do link for válido.
 * O banco já manda o nome público (apelido ou "Primeiro S."): o nome
 * completo, CPF, telefone e valores nunca chegam aqui.
 *
 * Endereço: ranking-publico.html#t=<código>[&tv=1]
 *   O código vai depois do "#": o navegador não manda essa parte para o
 *   servidor do site. Links antigos (?t=<código>) continuam valendo.
 *   tv=1: abre já no modo TV (letras grandes, tela sempre acesa). Só os
 *   links antigos usam: o sistema agora dá um link só, e na TV basta tocar
 *   em "Tela cheia" (que também mantém a tela acesa).
 *
 * Sem código na página (nada de onclick no HTML): permite a política de
 * segurança (Content-Security-Policy) que só aceita scripts de arquivos.
 */
(function () {
  'use strict';

  const FUSO_CLUBE = 'America/Sao_Paulo';
  const INTERVALO_CONFERENCIA = 60000;
  const FORMATO_TOKEN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  const doHash = new URLSearchParams(location.hash.slice(1));
  const daBusca = new URLSearchParams(location.search);
  const token = (doHash.get('t') || daBusca.get('t') || '').trim();
  const modoTV = doHash.get('tv') === '1' || daBusca.get('tv') === '1';

  // Link antigo (?t=): passa o código para depois do "#" no endereço, para
  // não ir mais ao servidor ao recarregar nem ficar assim nos favoritos.
  if (!doHash.get('t') && daBusca.get('t') && FORMATO_TOKEN.test(token)) {
    history.replaceState(null, '', location.pathname + '#t=' + token + (modoTV ? '&tv=1' : ''));
  }

  let dados = null;
  let versao = null;
  let classificacao = [];
  let posicoes = [];
  let nomesTorneios = new Map();
  let ultimaConferencia = null;

  const $ = id => document.getElementById(id);

  function escapeHtml(texto) {
    return String(texto ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function funcaoAusente(error) {
    return !!error && (error.code === 'PGRST202' || error.code === '42883');
  }

  function hora(data) {
    return data.toLocaleTimeString('pt-BR', { timeZone: FUSO_CLUBE, hour: '2-digit', minute: '2-digit' });
  }

  function mostrarMensagem(texto) {
    $('pubArea').classList.add('oculto');
    const el = $('pubMensagem');
    el.classList.remove('oculto');
    el.textContent = texto;
  }

  function linkDesativado() {
    dados = null;
    versao = null;
    fecharDetalhe();
    mostrarMensagem('Este link de ranking não existe ou foi desativado.');
  }

  function falhaDeConexao(error) {
    console.error(error);
    if (!dados) {
      mostrarMensagem('Não foi possível carregar o ranking agora. Tentando de novo a cada minuto.');
      return;
    }
    // Mantém o placar na tela e avisa no rodapé.
    const rodape = $('pubAtualizado');
    rodape.classList.add('pub-rodape-erro');
    rodape.textContent = `Sem conexão${ultimaConferencia ? ` desde ${hora(ultimaConferencia)}` : ''} · tentando de novo a cada minuto`;
  }

  function marcarConferido() {
    ultimaConferencia = new Date();
    const rodape = $('pubAtualizado');
    rodape.classList.remove('pub-rodape-erro');
    rodape.textContent = `Atualizado às ${hora(ultimaConferencia)} · atualiza sozinho a cada minuto`;
  }

  // ---------- carga (uma de cada vez) ----------

  let emAndamento = null;
  let pendente = false;

  function carregar() {
    if (emAndamento) {
      pendente = true;
      return emAndamento;
    }
    emAndamento = (async () => {
      try {
        do {
          pendente = false;
          try {
            await carregarAgora();
          } catch (erro) {
            falhaDeConexao(erro);
          }
        } while (pendente);
      } finally {
        emAndamento = null;
      }
    })();
    return emAndamento;
  }

  async function carregarAgora() {

    if (!client) return; // js/supabase.js já avisou que a biblioteca não carregou

    if (!FORMATO_TOKEN.test(token)) {
      mostrarMensagem('Link inválido.');
      return;
    }

    // Já tem o placar: confere só a impressão digital (32 letras) e baixa o
    // placar inteiro apenas se algo mudou.
    if (dados && versao) {
      const { data: v, error } = await client.rpc('ranking_publico_versao', { p_token: token });
      if (error && !funcaoAusente(error)) {
        falhaDeConexao(error);
        return;
      }
      if (!error) {
        if (v === null) {
          linkDesativado();
          return;
        }
        if (v === versao) {
          marcarConferido();
          return;
        }
      }
    }

    const { data, error } = await client.rpc('ranking_publico', { p_token: token });

    if (error) {
      falhaDeConexao(error);
      return;
    }

    if (!data) {
      linkDesativado();
      return;
    }

    dados = data;
    versao = typeof data.versao === 'string' ? data.versao : null;
    renderizar();
    marcarConferido();
  }

  // ---------- tela ----------

  function renderizar() {

    const r = dados.ranking;

    // Inscritos de cada torneio; sem eles, conta os classificados.
    const inscritos = new Map((dados.torneios || []).filter(t => t.jogadores != null).map(t => [String(t.id), Number(t.jogadores)]));

    classificacao = montarClassificacaoRanking(r, dados.vinculos || [], dados.resultados || [], dados.ajustes || [], inscritos);
    posicoes = posicoesClassificacao(classificacao);
    nomesTorneios = new Map((dados.torneios || []).map(t => [String(t.id), t.nome]));

    document.title = `${r.nome} — RPG Poker Club`;
    $('pubNome').textContent = r.nome;

    const periodo = [r.data_inicio, r.data_fim]
      .map(d => d ? new Date(d + 'T00:00:00').toLocaleDateString('pt-BR') : '…')
      .join(' a ');

    $('pubSub').textContent = `${r.ativo ? 'Em andamento' : 'Encerrado'} · ${periodo} · ${(dados.vinculos || []).length} torneio(s)`;

    $('pubMensagem').classList.add('oculto');
    $('pubArea').classList.remove('oculto');

    // Pódio: o lugar segue a ordem da lista; a posição e a cor seguem o empate.
    $('podio').innerHTML = classificacao.slice(0, 3).map((l, i) => `
      <div class="podio-item podio-${i + 1} medalha-${posicoes[i]}">
        <span class="podio-pos">${posicoes[i]}º</span>
        <span class="podio-nome" title="${escapeHtml(l.jogador)}">${escapeHtml(l.jogador)}</span>
        <span class="podio-pontos"><strong>${formatarPontos(l.pontos)}</strong> pts</span>
      </div>
    `).join('');

    const tabela = $('tabelaRanking');

    if (classificacao.length === 0) {
      tabela.innerHTML = '<tr><td colspan="7" class="vazio-col">Ainda sem pontos.</td></tr>';
      return;
    }

    tabela.innerHTML = classificacao.map((l, i) => {
      const pos = posicoes[i];
      return `
        <tr class="linha-ranking" data-i="${i}" tabindex="0">
          <td class="pos-col"><span class="pos ${pos <= 3 ? 'pos-' + pos : ''}">${pos}</span></td>
          <td class="nome-col">${escapeHtml(l.jogador)}</td>
          <td class="pontos-col">${formatarPontos(l.pontos)}</td>
          <td class="col-extra">${l.torneios}</td>
          <td>${l.vitorias}</td>
          <td class="col-extra">${l.premiados}</td>
          <td class="col-extra">${l.melhor ? l.melhor + 'º' : '-'}</td>
        </tr>
      `;
    }).join('');
  }

  function abrirDetalhe(i) {

    const l = classificacao[i];

    if (!l) return;

    $('detNome').textContent = `${l.jogador} — ${formatarPontos(l.pontos)} pts`;

    $('detConteudo').innerHTML = (l.detalhes.length ? l.detalhes
      .slice()
      .sort((a, b) => Number(b.torneio_id) - Number(a.torneio_id)) // id cresce com a criação: mais recente primeiro
      .map(d => `
        <div class="linha-desfazer">
          <div class="linha-desfazer-info">
            <strong>${escapeHtml(nomesTorneios.get(String(d.torneio_id)) || 'Torneio')}</strong>
            ${Number(d.posicao)}º de ${Number(d.jogadores)}
          </div>
          <div class="linha-desfazer-valor"><strong>${formatarPontos(d.pontos)} pts</strong></div>
        </div>
      `).join('') : '<p class="ch-vazio">Nenhum torneio.</p>')
      + (l.pontosAjuste ? `<p class="ch-vazio">Inclui ajuste de ${l.pontosAjuste > 0 ? '+' : ''}${formatarPontos(l.pontosAjuste)} pts.</p>` : '');

    $('modalDetalhe').classList.add('aberto');
  }

  function fecharDetalhe() {
    $('modalDetalhe').classList.remove('aberto');
  }

  // ---------- Tela da TV / tela cheia ----------

  let travaTela = null;
  let pedindoTela = false;

  // Tela sempre acesa no modo TV (link antigo com tv=1) e enquanto estiver
  // em tela cheia: na TV do clube basta abrir o link e tocar em Tela cheia.
  function querTelaAcesa() {
    return modoTV || !!document.fullscreenElement;
  }

  async function manterTelaAcesa() {
    if (travaTela || pedindoTela || !querTelaAcesa() || document.visibilityState !== 'visible') return;
    // Navegador sem Wake Lock: só o vídeo segura a tela.
    if (!('wakeLock' in navigator)) { ligarVideoDeReforco(); return; }
    pedindoTela = true;
    try {
      const trava = await navigator.wakeLock.request('screen');
      // Se o navegador soltar a trava sozinho (economia de bateria, aba
      // escondida), pede de novo em 1 s; se não der, entra o vídeo.
      trava.addEventListener('release', () => {
        if (travaTela !== trava) return;
        travaTela = null;
        setTimeout(manterTelaAcesa, 1000);
      });
      travaTela = trava;
      // Saiu da tela cheia enquanto o pedido estava em andamento.
      if (!querTelaAcesa()) soltarTela();
    } catch (e) {
      travaTela = null;
    } finally {
      pedindoTela = false;
    }
    if (!querTelaAcesa()) return;
    if (travaTela) desligarVideoDeReforco();
    else ligarVideoDeReforco();
  }

  // Vídeo mudo de 1 pixel em loop: segura a tela em navegadores sem Wake Lock
  // ou quando o pedido da trava é recusado.
  const VIDEO_ACORDADA = 'data:video/mp4;base64,AAAAIGZ0eXBpc29tAAACAGlzb21pc28yYXZjMW1wNDEAAAMXbW9vdgAAAGxtdmhkAAAAAAAAAAAAAAAAAAAD6AAAA+gAAQAAAQAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgAAAkF0cmFrAAAAXHRraGQAAAADAAAAAAAAAAAAAAABAAAAAAAAA+gAAAAAAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAABAAAAAAAIAAAACAAAAAAAkZWR0cwAAABxlbHN0AAAAAAAAAAEAAAPoAAAAAAABAAAAAAG5bWRpYQAAACBtZGhkAAAAAAAAAAAAAAAAAABAAAAAQABVxAAAAAAALWhkbHIAAAAAAAAAAHZpZGUAAAAAAAAAAAAAAABWaWRlb0hhbmRsZXIAAAABZG1pbmYAAAAUdm1oZAAAAAEAAAAAAAAAAAAAACRkaW5mAAAAHGRyZWYAAAAAAAAAAQAAAAx1cmwgAAAAAQAAASRzdGJsAAAAwHN0c2QAAAAAAAAAAQAAALBhdmMxAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAAAAAIAAgBIAAAASAAAAAAAAAABFUxhdmM2MC4zMS4xMDIgbGlieDI2NAAAAAAAAAAAAAAAGP//AAAANmF2Y0MBZAAK/+EAGWdkAAqs2V+IiMBEAAADAAQAAAMACDxIllgBAAZo6+PLIsD9+PgAAAAAEHBhc3AAAAABAAAAAQAAABRidHJ0AAAAAAAAFigAABYoAAAAGHN0dHMAAAAAAAAAAQAAAAEAAEAAAAAAHHN0c2MAAAAAAAAAAQAAAAEAAAABAAAAAQAAABRzdHN6AAAAAAAAAsUAAAABAAAAFHN0Y28AAAAAAAAAAQAAA0cAAABidWR0YQAAAFptZXRhAAAAAAAAACFoZGxyAAAAAAAAAABtZGlyYXBwbAAAAAAAAAAAAAAAAC1pbHN0AAAAJal0b28AAAAdZGF0YQAAAAEAAAAATGF2ZjYwLjE2LjEwMAAAAAhmcmVlAAACzW1kYXQAAAKtBgX//6ncRem95tlIt5Ys2CDZI+7veDI2NCAtIGNvcmUgMTY0IHIzMTA4IDMxZTE5ZjkgLSBILjI2NC9NUEVHLTQgQVZDIGNvZGVjIC0gQ29weWxlZnQgMjAwMy0yMDIzIC0gaHR0cDovL3d3dy52aWRlb2xhbi5vcmcveDI2NC5odG1sIC0gb3B0aW9uczogY2FiYWM9MSByZWY9MyBkZWJsb2NrPTE6MDowIGFuYWx5c2U9MHgzOjB4MTEzIG1lPWhleCBzdWJtZT03IHBzeT0xIHBzeV9yZD0xLjAwOjAuMDAgbWl4ZWRfcmVmPTEgbWVfcmFuZ2U9MTYgY2hyb21hX21lPTEgdHJlbGxpcz0xIDh4OGRjdD0xIGNxbT0wIGRlYWR6b25lPTIxLDExIGZhc3RfcHNraXA9MSBjaHJvbWFfcXBfb2Zmc2V0PS0yIHRocmVhZHM9MSBsb29rYWhlYWRfdGhyZWFkcz0xIHNsaWNlZF90aHJlYWRzPTAgbnI9MCBkZWNpbWF0ZT0xIGludGVybGFjZWQ9MCBibHVyYXlfY29tcGF0PTAgY29uc3RyYWluZWRfaW50cmE9MCBiZnJhbWVzPTMgYl9weXJhbWlkPTIgYl9hZGFwdD0xIGJfYmlhcz0wIGRpcmVjdD0xIHdlaWdodGI9MSBvcGVuX2dvcD0wIHdlaWdodHA9MiBrZXlpbnQ9MjUwIGtleWludF9taW49MSBzY2VuZWN1dD00MCBpbnRyYV9yZWZyZXNoPTAgcmNfbG9va2FoZWFkPTQwIHJjPWNyZiBtYnRyZWU9MSBjcmY9MjMuMCBxY29tcD0wLjYwIHFwbWluPTAgcXBtYXg9NjkgcXBzdGVwPTQgaXBfcmF0aW89MS40MCBhcT0xOjEuMDAAgAAAABBliIQAFf/+98nvwKbr29+B';

  function ligarVideoDeReforco() {
    let video = document.getElementById('videoTelaAcordada');
    if (!video) {
      video = document.createElement('video');
      video.id = 'videoTelaAcordada';
      video.setAttribute('playsinline', '');
      video.muted = true;
      video.loop = true;
      video.style.cssText = 'position:fixed;bottom:0;right:0;width:1px;height:1px;opacity:0;pointer-events:none;';
      const fonte = document.createElement('source');
      fonte.src = VIDEO_ACORDADA;
      fonte.type = 'video/mp4';
      video.appendChild(fonte);
      document.body.appendChild(video);
    }
    if (video.paused) video.play().catch(() => {});
  }

  function desligarVideoDeReforco() {
    const video = document.getElementById('videoTelaAcordada');
    if (video) video.remove();
  }

  function soltarTela() {
    desligarVideoDeReforco();
    if (!travaTela) return;
    const trava = travaTela;
    travaTela = null;
    trava.release().catch(() => {});
  }

  function alternarTelaCheia() {
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
      return;
    }
    document.body.classList.add('modo-tv');
    document.documentElement.requestFullscreen().catch(() => {
      if (!modoTV) document.body.classList.remove('modo-tv');
    });
  }

  function iniciar() {

    if (modoTV) document.body.classList.add('modo-tv');

    const btnTela = $('btnTelaCheia');
    if (!document.documentElement.requestFullscreen) btnTela.classList.add('oculto');
    btnTela.addEventListener('click', alternarTelaCheia);

    document.addEventListener('fullscreenchange', () => {
      const cheia = !!document.fullscreenElement;
      if (!cheia && !modoTV) document.body.classList.remove('modo-tv');
      btnTela.textContent = cheia ? 'Sair da tela cheia' : '⛶ Tela cheia';
      if (querTelaAcesa()) manterTelaAcesa();
      else soltarTela();
    });

    const tabela = $('tabelaRanking');
    tabela.addEventListener('click', e => {
      const tr = e.target.closest('tr[data-i]');
      if (tr) abrirDetalhe(Number(tr.dataset.i));
    });
    tabela.addEventListener('keydown', e => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const tr = e.target.closest('tr[data-i]');
      if (!tr) return;
      e.preventDefault();
      abrirDetalhe(Number(tr.dataset.i));
    });

    $('btnFecharDetalhe').addEventListener('click', fecharDetalhe);
    $('modalDetalhe').addEventListener('click', e => {
      if (e.target.id === 'modalDetalhe') fecharDetalhe();
    });
    document.addEventListener('keydown', e => { if (e.key === 'Escape') fecharDetalhe(); });

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'visible') return;
      carregar();
      manterTelaAcesa();
    });

    window.addEventListener('online', () => carregar());

    // Alguns navegadores só liberam a trava depois de um toque na tela; e a
    // cada minuto confere se a tela segue segura.
    document.addEventListener('click', manterTelaAcesa);
    setInterval(manterTelaAcesa, 60 * 1000);

    // Trocou o código ou o modo TV no endereço (só a parte depois do "#"):
    // o navegador não recarrega sozinho.
    window.addEventListener('hashchange', () => location.reload());

    manterTelaAcesa();

    setInterval(() => { if (document.visibilityState === 'visible') carregar(); }, INTERVALO_CONFERENCIA);

    carregar();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar);
  else iniciar();
})();
