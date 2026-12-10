/*
 * Funções compartilhadas entre as páginas (cash game, diretor, jogadores).
 *
 * Usa o client de js/supabase.js. Traz versões únicas de escapeHtml,
 * mostrarAlerta e mostrarConfirm (a página pode declarar a sua, que vale
 * no lugar desta).
 *
 * Dinheiro: some sempre em centavos inteiros (paraCentavos / deCentavos).
 * Somar valores em reais direto no JavaScript acumula erro (0,1 + 0,2 =
 * 0,30000000000000004) e arredondar com Math.round(x * 100) / 100 erra
 * meio centavo (1,005 vira 1,00).
 */

// ---------------------------------------------------------------------------
// Texto seguro e janelas de aviso
// ---------------------------------------------------------------------------
// Versão única para todas as páginas. As páginas que ainda declaram a sua
// (próximos blocos da auditoria) continuam com a própria: a declaração da
// página vem depois e substitui esta.
// Janelas: #modalAlerta / #alertaMensagem e #modalConfirm / #confirmMensagem.

function escapeHtml(valor) {
  return String(valor ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}

const dialogosPendentes = { alerta: null, confirm: null };

function mostrarAlerta(mensagem) {
  // Aviso novo por cima de outro: o anterior conta como lido. Sem isso, quem
  // esperava pelo primeiro ficava parado para sempre.
  confirmarAlerta();
  return new Promise(resolve => {
    document.getElementById('alertaMensagem').textContent = mensagem;
    document.getElementById('modalAlerta').classList.add('aberto');
    dialogosPendentes.alerta = resolve;
  });
}

function confirmarAlerta() {
  document.getElementById('modalAlerta')?.classList.remove('aberto');
  const resolver = dialogosPendentes.alerta;
  dialogosPendentes.alerta = null;
  if (resolver) resolver();
}

function mostrarConfirm(mensagem) {
  // Pergunta nova por cima de outra: a anterior conta como "Cancelar".
  responderConfirm(false);
  return new Promise(resolve => {
    document.getElementById('confirmMensagem').textContent = mensagem;
    document.getElementById('modalConfirm').classList.add('aberto');
    dialogosPendentes.confirm = resolve;
  });
}

function responderConfirm(valor) {
  document.getElementById('modalConfirm')?.classList.remove('aberto');
  const resolver = dialogosPendentes.confirm;
  dialogosPendentes.confirm = null;
  if (resolver) resolver(valor);
}

// ---------------------------------------------------------------------------
// Ações dos botões sem código no HTML (permite a política de segurança CSP)
// ---------------------------------------------------------------------------
// Em vez do atributo onclick com código, o HTML usa data-click com o mesmo texto; também
// data-input, data-change e data-enter (tecla Enter). O texto não é executado
// como código: só aceita chamadas de função da página, separadas por ";", com
// números, textos entre aspas, true/false/null, this, this.value,
// this.checked e event. Como no onclick, vale do elemento clicado para fora.

const cacheAcoesHtml = new Map();

function interpretarAcaoHtml(texto) {
  if (cacheAcoesHtml.has(texto)) return cacheAcoesHtml.get(texto);

  const chamadas = [];
  let i = 0;
  const espacos = () => { while (i < texto.length && /\s/.test(texto[i])) i++; };
  const falhar = () => { throw new Error(`Ação inválida no HTML: ${texto}`); };

  function lerArgumento() {
    espacos();
    const c = texto[i];
    if (c === "'" || c === '"') {
      let valor = '';
      i++;
      while (i < texto.length && texto[i] !== c) {
        if (texto[i] === '\\') i++;
        valor += texto[i++];
      }
      if (texto[i] !== c) falhar();
      i++;
      return { valor };
    }
    const numero = /^-?\d+(\.\d+)?/.exec(texto.slice(i));
    if (numero) { i += numero[0].length; return { valor: Number(numero[0]) }; }
    const palavra = /^[A-Za-z_$][\w$]*(\.(value|checked))?/.exec(texto.slice(i));
    if (!palavra) falhar();
    i += palavra[0].length;
    const fixos = { true: true, false: false, null: null, undefined };
    if (palavra[0] in fixos) return { valor: fixos[palavra[0]] };
    if (['this', 'this.value', 'this.checked', 'event'].includes(palavra[0])) return { especial: palavra[0] };
    return falhar();
  }

  while (true) {
    espacos();
    if (i >= texto.length) break;
    const nome = /^[A-Za-z_$][\w$]*/.exec(texto.slice(i));
    if (!nome) falhar();
    i += nome[0].length;
    espacos();
    if (texto[i++] !== '(') falhar();
    const argumentos = [];
    espacos();
    if (texto[i] === ')') i++;
    else {
      while (true) {
        argumentos.push(lerArgumento());
        espacos();
        const sep = texto[i++];
        if (sep === ')') break;
        if (sep !== ',') falhar();
      }
    }
    chamadas.push({ nome: nome[0], argumentos });
    espacos();
    if (texto[i] === ';') i++;
  }

  cacheAcoesHtml.set(texto, chamadas);
  return chamadas;
}

function executarAcaoHtml(texto, el, evento) {
  let chamadas;
  try {
    chamadas = interpretarAcaoHtml(texto);
  } catch (erro) {
    console.error(erro);
    return;
  }
  for (const { nome, argumentos } of chamadas) {
    const fn = window[nome];
    if (typeof fn !== 'function') {
      console.error(`Ação do HTML sem função: ${nome}`);
      return;
    }
    const valores = argumentos.map(a => {
      if (!a.especial) return a.valor;
      if (a.especial === 'this') return el;
      if (a.especial === 'this.value') return el.value;
      if (a.especial === 'this.checked') return el.checked;
      return evento;
    });
    const r = fn(...valores);
    if (r && typeof r.catch === 'function') r.catch(erro => console.error(erro));
  }
}

function despacharAcaoHtml(evento, atributo) {
  let el = evento.target instanceof Element ? evento.target : evento.target?.parentElement;
  while (el && el !== document.documentElement) {
    const texto = el.getAttribute(atributo);
    if (texto) {
      executarAcaoHtml(texto, el, evento);
      if (evento.cancelBubble) return;
    }
    el = el.parentElement;
  }
}

document.addEventListener('click', e => despacharAcaoHtml(e, 'data-click'));
document.addEventListener('input', e => despacharAcaoHtml(e, 'data-input'));
document.addEventListener('change', e => despacharAcaoHtml(e, 'data-change'));
document.addEventListener('keydown', e => { if (e.key === 'Enter') despacharAcaoHtml(e, 'data-enter'); });

// Ajudantes para ações que antes eram código solto no HTML.
function selecionarConteudo(el) { el.select(); }
function irParaPagina(endereco) { location.href = endereco; }
function fecharModalPorId(id) { document.getElementById(id)?.classList.remove('aberto'); }
function abrirCentralHistoricoComRecarga() { abrirCentralHistorico({ aoAlterar: carregarDados }); }

// ---------------------------------------------------------------------------
// Erros do banco
// ---------------------------------------------------------------------------

// A função (RPC) ainda não existe no banco: o arquivo sql/ que a cria ainda
// não foi rodado. A tela usa o caminho antigo enquanto isso.
function funcaoAusente(error) {
  return !!error && (error.code === 'PGRST202' || error.code === '42883');
}

// Recusas das funções e gatilhos do Cash Game (sql/024) em português.
const MENSAGENS_ERRO_BANCO = {
  MESA_ENCERRADA: 'Esta mesa de cash já foi encerrada. Para alterar, reabra a mesa.',
  MESA_NAO_ENCONTRADA: 'Esta mesa não existe mais.',
  MESA_ATIVA: 'Encerre a mesa antes de excluir.',
  NAO_SENTADO: 'Este jogador não está mais sentado na mesa (mudou em outro aparelho).',
  FICHAS_INSUFICIENTES: 'O valor é maior que as fichas na mesa (mudou em outro aparelho).',
  JOGADORES_SENTADOS: 'Ainda há jogadores sentados. Levante todos antes de encerrar.',
  FICHAS_NA_MESA: 'As fichas da mesa não estão zeradas. Confira os lançamentos antes de encerrar.',
  TEM_MOVIMENTACOES: 'Esta mesa tem movimentações e não pode ser excluída.',
  // Conta do jogador (sql/025)
  VALOR_INVALIDO: 'Valor inválido: maior que zero, até R$ 1.000.000,00, com no máximo 2 casas.',
  MOTIVO_OBRIGATORIO: 'Informe a descrição / motivo do débito.',
  JOGADOR_NAO_ENCONTRADO: 'Este jogador não existe mais no cadastro (foi excluído em outro aparelho).',
  // Torneios (sql/026)
  NOME_OBRIGATORIO: 'Informe o nome do torneio.',
  VALORES_OBRIGATORIOS: 'Informe ao menos um tipo de entrada com valor.',
  VALOR_TORNEIO_INVALIDO: 'Confira os valores: de R$ 0 a R$ 1.000.000,00, no máximo 2 casas, rake não maior que o valor, fichas e limites sem número negativo.',
  TORNEIO_NAO_ENCONTRADO: 'Este torneio não existe mais (foi excluído em outro aparelho).',
  // Diretor (sql/027)
  TORNEIO_ENCERRADO: 'Este torneio já foi encerrado. Não dá mais para registrar pagamentos nem mudar a premiação.',
  JA_INSCRITO: 'Este jogador já está registrado neste torneio (registrado em outro aparelho).',
  NAO_INSCRITO: 'Este jogador ainda não fez o registro (buy-in) neste torneio.',
  LIMITE_REBUY: 'Este jogador já atingiu o limite de rebuy do torneio.',
  LIMITE_ADDON: 'Este jogador já atingiu o limite de add-on do torneio.',
  TIPO_ENTRADA_INVALIDO: 'Esta opção não está mais configurada no torneio (mudou em outro aparelho).',
  VALOR_RELOGIO_INVALIDO: 'Valor inválido para o relógio: confira o nível e os minutos.',
  NIVEIS_INVALIDOS: 'Confira os níveis: duração de 1 a 600 minutos, números sem sinal negativo e big blind não menor que o small.',
  ESTRUTURA_EM_USO: 'Esta estrutura de blinds está em uso por um torneio aberto e não pode ser excluída.',
  ESTRUTURA_NAO_ENCONTRADA: 'Esta estrutura de blinds não existe mais (foi excluída em outro aparelho).',
  // Timechip (sql/037)
  TIMECHIP_INVALIDO: 'Confira o Timechip: bônus de 0 a 100.000.000 fichas e o nível limite entre o primeiro e o último nível da estrutura.',
  // Encerramento, classificação e premiação (sql/028)
  ENCERRAMENTO_MUDOU: 'A classificação, as entradas ou a premiação mudaram enquanto a confirmação estava aberta. Nada foi gravado: confira os valores e encerre de novo.',
  PREMIACAO_MAIOR_QUE_TOTAL: 'A premiação por posição soma mais que o prêmio total. Corrija em Ajustar Prêmio.',
  POSICAO_REPETIDA: 'Há colocação repetida: cada posição deve ter um jogador só. Confira em Classificação.',
  POSICAO_INVALIDA: 'Colocação inválida: use números inteiros a partir de 1.',
  COLOCACAO_PREMIADA: 'Esta colocação recebeu prêmio e o torneio já foi encerrado: ela não pode ser alterada.',
  SEM_COLOCACAO_LIVRE: 'Todas as colocações já foram preenchidas. Confira em Classificação.',
  CLASSIFICACAO_MUDOU: 'A classificação mudou em outro aparelho. Nada foi gravado: feche e abra a Classificação de novo.',
  PREMIACAO_MUDOU: 'A premiação mudou em outro aparelho. Nada foi gravado: confira os valores e tente de novo.',
  VALOR_AJUSTE_INVALIDO: 'Valor inválido: até R$ 1.000.000,00, com no máximo 2 casas.',
  OBSERVACAO_OBRIGATORIA: 'A observação é obrigatória.',
  PREMIO_NEGATIVO: 'O prêmio total ficaria negativo.',
  RAKE_INSUFICIENTE: 'O valor passa do rake disponível do torneio.',
  SEM_ESTRUTURA_PREMIACAO: 'O torneio não tem estrutura de premiação para recalcular as posições.',
  SUBTRACAO_JA_EXISTE: 'Já existe uma subtração para a próxima posição. Para mudar o valor, desfaça a anterior no Histórico.',
  VALOR_MAIOR_QUE_PREMIO: 'O valor tem que ser menor que o prêmio total.',
  AJUSTE_NAO_ENCONTRADO: 'Este ajuste já foi desfeito (em outro aparelho).',
  ESTRUTURA_PREMIACAO_EM_USO: 'Esta estrutura de premiação está em uso por um torneio aberto e não pode ser excluída.',
  PERCENTUAIS_INVALIDOS: 'Confira os percentuais: cada um maior que zero e a soma igual a 100%.',
  // Ranking (sql/029)
  RANKING_NAO_ENCONTRADO: 'Este ranking não existe mais (foi excluído em outro aparelho).',
  VINCULOS_MUDOU: 'Os torneios deste ranking mudaram em outro aparelho. Nada foi gravado: feche e abra "Torneios" de novo.',
  VINCULOS_INVALIDOS: 'Lista de torneios inválida. Feche e abra "Torneios" de novo.',
  AJUSTE_PONTOS_INVALIDO: 'Ajuste do torneio inválido: use um número inteiro de -1.000.000 a 1.000.000.',
  PONTOS_AJUSTE_INVALIDOS: 'Pontos inválidos: use um número inteiro diferente de zero, de -100.000 a 100.000.',
  // Prêmio pago na eliminação (sql/031). As funções usam o detalhe do banco
  // (quem já recebeu, em que posição).
  PAGAMENTO_MUDOU: 'Os prêmios a pagar mudaram (outro aparelho eliminou alguém ou mudou a premiação). Nada foi gravado: confira e tente de novo.',
  PREMIACAO_INICIADA: 'O torneio já começou a pagar prêmios: não aceita mais registro, rebuy nem add-on, e as entradas não podem ser desfeitas. Para corrigir, desfaça antes as eliminações premiadas.',
  PREMIO_TOTAL_FIXO: 'O torneio já começou a pagar prêmios: o prêmio total não muda mais. Dá para mudar só a divisão das posições que ainda não receberam.',
  PREMIO_JA_PAGO: error => error?.hint || 'Essa mudança altera o prêmio de quem já recebeu.',
  COLOCACAO_PAGA: error => error?.hint || 'Esta colocação já recebeu o prêmio. Para mudar, desfaça a eliminação antes.',
  DESFAZER_FORA_DE_ORDEM: error => error?.hint || 'Desfaça antes a eliminação de quem saiu depois e já recebeu o prêmio.',
  PREMIO_JA_FECHADO: error => error?.hint || 'Este prêmio já entrou num fechamento. Reabra a sessão do jogador antes de desfazer.',
  PREMIO_PAGO_NA_ELIMINACAO: error => error?.hint || 'Este prêmio foi pago na eliminação: desfaça pela eliminação no Diretor.',
  PREMIO_PAGO_DIFERENTE: error => error?.hint || 'Um prêmio pago na eliminação não confere com a classificação. Confira em Classificação.',
  NAO_E_PREMIO: 'Esta movimentação não é um prêmio de torneio.',
  // Usuários e permissões (sql/033)
  SOMENTE_LEITURA: 'Seu usuário só pode visualizar. Peça a um administrador ou colaborador.',
  SEM_ACESSO: 'Seu usuário não tem acesso ao sistema. Fale com o administrador.',
  SEM_PERMISSAO: 'Só o administrador pode fazer isso.',
  ULTIMO_ADMINISTRADOR: 'Precisa ficar pelo menos um administrador ativo.',
  PROPRIO_USUARIO: error => error?.hint || 'Você não pode tirar o seu próprio acesso de administrador.',
  NOME_USUARIO_EM_USO: 'Este nome de usuário já está em uso.',
  NOME_USUARIO_INVALIDO: 'Nome de usuário: 2 a 30 letras minúsculas ou números, podendo separar com ponto, hífen ou sublinhado.',
  NOME_INVALIDO: 'Informe o nome da pessoa (até 80 letras).',
  EMAIL_INVALIDO: 'E-mail inválido.',
  PAPEL_INVALIDO: 'Escolha Administrador, Colaborador ou Visitante.',
  SENHA_INVALIDA: 'A senha precisa ter de 6 a 72 caracteres.',
  LOGIN_DIFERENTE: 'O nome de usuário é o login desta conta: para mudar, a função de usuários precisa estar instalada.',
  USUARIO_NAO_ENCONTRADO: 'Esta conta não existe mais.',
  // Estorno (sql/034)
  JUSTIFICATIVA_OBRIGATORIA: 'Informe a justificativa do estorno.',
  SESSAO_FECHADA: 'Este lançamento já entrou num fechamento. Reabra a sessão em "Sessões finalizadas" antes de estornar.',
  USE_ESTORNO: 'Lançamentos não são apagados nem têm o valor mudado: use Estornar no Histórico.',
  MOVIMENTACAO_NAO_ENCONTRADA: 'Este lançamento não existe mais (estornado em outro aparelho).',
  ESTORNO_NAO_ENCONTRADO: 'Este estorno não existe mais.'
};

// Mensagem para o operador: recusa conhecida do banco ou a padrão.
function mensagemErroBanco(error, padrao) {
  const texto = String(error?.message || '');
  const codigo = Object.keys(MENSAGENS_ERRO_BANCO).find(c => texto.startsWith(c));
  if (!codigo) {
    // Regra de acesso do banco (sql/033): conta sem permissão para a ação.
    if (error?.code === '42501' || /row-level security/i.test(texto)) return 'Seu usuário não tem permissão para esta ação.';
    return padrao;
  }
  const mensagem = MENSAGENS_ERRO_BANCO[codigo];
  return typeof mensagem === 'function' ? mensagem(error) : mensagem;
}

// ---------------------------------------------------------------------------
// Consultas sem o limite de 1000 linhas do Supabase
// ---------------------------------------------------------------------------

// montarConsulta: () => client.from(...).select(...)... (sem .range)
// Busca página por página até acabar. Sempre ordene a consulta por um
// campo único (ex.: id) para a paginação não pular nem repetir linhas.
async function buscarTodas(montarConsulta, tamanhoPagina = 1000) {

  const todas = [];
  let inicio = 0;

  while (true) {

    const { data, error } = await montarConsulta().range(inicio, inicio + tamanhoPagina - 1);

    if (error) throw error;

    todas.push(...(data || []));

    if (!data || data.length < tamanhoPagina) break;

    inicio += tamanhoPagina;
  }

  return todas;
}

// Igual a buscarTodas, mas pagina pelo id ("depois do último id visto") em
// vez de pular N linhas. Assim uma linha gravada durante a busca não faz a
// página seguinte repetir ou pular registros. A consulta NÃO deve ter .order.
async function buscarTodasPorId(montarConsulta, { decrescente = false, tamanhoPagina = 1000 } = {}) {

  const todas = [];
  let ultimoId = null;

  while (true) {

    let consulta = montarConsulta();
    if (ultimoId !== null) consulta = decrescente ? consulta.lt('id', ultimoId) : consulta.gt('id', ultimoId);

    const { data, error } = await consulta.order('id', { ascending: !decrescente }).limit(tamanhoPagina);

    if (error) throw error;

    const pagina = data || [];
    todas.push(...pagina);

    if (pagina.length < tamanhoPagina) break;

    ultimoId = pagina[pagina.length - 1].id;
  }

  return todas;
}

// Gera uma chave única para uma operação (lançamento, fechamento). Enviada
// junto com a gravação: repetir o mesmo pedido depois de uma queda de rede
// não grava de novo (sql/023).
function gerarChaveOperacao() {
  if (window.crypto && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, x => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

// Falha de rede (sem resposta do servidor): o pedido pode ou não ter sido
// gravado. Erros do banco trazem um código; os de rede não.
function erroDeRede(error) {
  if (!error) return false;
  if (error.code) return false;
  return /fetch|network|rede|timeout|load failed/i.test(String(error.message || error.details || ''));
}

// Colunas de movimentacoes que as telas usam (economia de tráfego).
// CPF e telefone ficam só no cadastro do jogador (sql/020 removeu as cópias).
const COLUNAS_MOV = 'id,jogador,jogador_id,tipo,tipo_registro,modalidade,valor,valor_prize,valor_rake,pago,data,sessao_finalizada_em,torneio_id,mesa_id,observacao';

// ---------------------------------------------------------------------------
// Recarga serializada: nunca duas cargas ao mesmo tempo
// ---------------------------------------------------------------------------
// Sem isso, duas cargas disparadas quase juntas (ex.: Realtime + clique)
// podem terminar fora de ordem e a mais antiga sobrescreve a mais nova,
// deixando a tela com valores velhos. Aqui, se chegar um pedido durante
// uma carga, roda mais uma vez no fim: a última carga é sempre a mais nova.

const estadoCargasSeriais = {};

function executarSerial(chave, funcao) {

  const estado = estadoCargasSeriais[chave] || (estadoCargasSeriais[chave] = {
    emAndamento: null,
    pendente: false
  });

  if (estado.emAndamento) {
    estado.pendente = true;
    return estado.emAndamento;
  }

  estado.emAndamento = (async () => {
    try {
      do {
        estado.pendente = false;
        try {
          await funcao();
          // Carga deu certo: tira o "Erro ao atualizar" de uma falha anterior.
          if (document.getElementById('indicadorAoVivo')?.dataset.estado === 'erro') atualizarIndicadorAoVivo('ok');
        } catch (erro) {
          console.error('Erro ao carregar dados:', erro);
          atualizarIndicadorAoVivo('erro');
        }
      } while (estado.pendente);
    } finally {
      estado.emAndamento = null;
    }
  })();

  return estado.emAndamento;
}

// ---------------------------------------------------------------------------
// Realtime robusto
// ---------------------------------------------------------------------------
// - reconecta sozinho se o canal cair (erro, timeout, fechado);
// - recarrega ao voltar para a aba e ao reconectar a internet;
// - com a aba escondida não recarrega nada: guarda que houve mudança e
//   recarrega uma vez só quando a aba voltar (economia de tráfego);
// - garantia (aviso do Realtime perdido): recarga a cada 5 min, só com a aba
//   visível. Antes era a cada 30 s e gastava a maior parte do plano gratuito;
// - mostra um indicador "Ao vivo" / "Reconectando..." no canto da tela;
// - reconexão com espera crescente (3, 6, 12, 30, 60 s): com Wi-Fi instável
//   não fica recarregando tudo a cada 3 s.

// Devolve { primeiraCarga, parar }: primeiraCarga é resolvida quando a carga
// completa da primeira conexão termina. A página pode esperar por ela em vez
// de fazer a sua própria carga inicial (senão busca tudo duas vezes ao abrir);
// veja iniciarRealtimeComCarga. parar() desliga tudo.
const ESPERAS_RECONEXAO = [3000, 6000, 12000, 30000, 60000];

// Pedido recusado pelo servidor: o canal avisa SUBSCRIBED, mas logo depois o
// Supabase manda uma mensagem "system" com status "error" e NENHUMA tabela do
// canal avisa mais nada. Acontece quando uma das tabelas não está na
// publicação supabase_realtime (era o caso de estruturas_blinds e
// premiacao_estruturas: a TV e o Diretor em outro aparelho ficavam parados).
// A tabela recusada fica de fora até a página recarregar; as outras voltam a
// avisar. sql/030 coloca as duas na publicação.
const tabelasRecusadasRealtime = new Set();

function tabelaForaDaPublicacao(mensagem) {
  const texto = String(mensagem || '');
  if (!/Realtime is enabled/i.test(texto)) return null; // outro erro: não é falta de publicação
  const achou = /table:\s*([A-Za-z0-9_]+)/.exec(texto);
  return achou ? achou[1] : null;
}

function iniciarRealtimeRobusto({ nome, tabelas, aoMudar, intervaloSeguranca = 300000 }) {

  let avisarPrimeiraCarga = null;
  const primeiraCarga = new Promise(resolve => { avisarPrimeiraCarga = resolve; });

  let canal = null;
  let conectado = false;
  let falhasSeguidas = 0;
  let recusasSeguidas = 0; // só zera quando o servidor confirma as assinaturas
  let parado = false;
  let tentativaReconexao = null;
  let debounce = null;
  let mudouEscondida = false;
  let tabelasMudadas = new Set();

  // aoMudar(tabelas): tabelas = Set com o que mudou (aviso do Realtime);
  // sem argumento = recarregar tudo (conexão, volta à aba, garantia).
  function avisarMudanca(evento) {
    if (document.visibilityState !== 'visible') {
      mudouEscondida = true;
      return;
    }
    if (evento?.table) tabelasMudadas.add(evento.table);
    clearTimeout(debounce);
    debounce = setTimeout(() => {
      console.log('Recarregando dados via Realtime');
      const tabelas = tabelasMudadas;
      tabelasMudadas = new Set();
      aoMudar(tabelas.size ? tabelas : undefined);
    }, 250);
  }

  function conectar() {

    if (parado) return;

    clearTimeout(tentativaReconexao);
    conectado = false;

    // O canal novo vira o atual ANTES de remover o antigo: removeChannel avisa
    // CLOSED na hora, e se o antigo ainda fosse o atual esse aviso parecia uma
    // queda e agendava outra reconexão — um ciclo sem fim que recarregava
    // tudo a cada 3 s.
    const anterior = canal;
    const este = client.channel(`${nome}-${Date.now()}`);
    canal = este;

    if (anterior) client.removeChannel(anterior);

    // Tabela: nome ('jogadores') ou { tabela, filtro } (ex.: 'mesa_id=eq.<id>')
    // para só ouvir as linhas de interesse. O Supabase não filtra exclusões:
    // elas são ouvidas sem filtro (são raras, ex.: Desfazer).
    tabelas.forEach(item => {
      const tabela = typeof item === 'string' ? item : item.tabela;
      const filtro = typeof item === 'string' ? null : item.filtro;
      if (tabelasRecusadasRealtime.has(tabela)) return;
      if (!filtro) {
        canal.on('postgres_changes', { event: '*', schema: 'public', table: tabela }, avisarMudanca);
        return;
      }
      canal.on('postgres_changes', { event: 'INSERT', schema: 'public', table: tabela, filter: filtro }, avisarMudanca);
      canal.on('postgres_changes', { event: 'UPDATE', schema: 'public', table: tabela, filter: filtro }, avisarMudanca);
      canal.on('postgres_changes', { event: 'DELETE', schema: 'public', table: tabela }, avisarMudanca);
    });

    // Resposta do servidor às assinaturas (chega logo depois do SUBSCRIBED).
    canal.on('system', {}, mensagem => {

      if (este !== canal || parado) return;
      if (mensagem?.extension !== 'postgres_changes') return;

      if (mensagem.status === 'ok') {
        recusasSeguidas = 0;
        return;
      }

      if (mensagem.status !== 'error') return;

      console.error('O Realtime recusou as assinaturas:', mensagem.message);
      conectado = false;

      const tabela = tabelaForaDaPublicacao(mensagem.message);
      const pedida = tabelas.some(item => (typeof item === 'string' ? item : item.tabela) === tabela);

      if (tabela && pedida && !tabelasRecusadasRealtime.has(tabela)) {
        // Pede de novo, já sem ela. A garantia de 5 min cobre as mudanças dela.
        tabelasRecusadasRealtime.add(tabela);
        console.warn(`Tabela ${tabela} sem aviso ao vivo (fora da publicação supabase_realtime; veja sql/030).`);
        conectar();
        return;
      }

      // Outro motivo (ex.: banco ocupado): tenta de novo com espera crescente.
      // Contador próprio: o SUBSCRIBED de cada tentativa não o zera, então
      // não vira um ciclo de recargas a cada 3 s.
      atualizarIndicadorAoVivo('reconectando');
      clearTimeout(tentativaReconexao);
      const espera = ESPERAS_RECONEXAO[Math.min(recusasSeguidas, ESPERAS_RECONEXAO.length - 1)];
      recusasSeguidas += 1;
      tentativaReconexao = setTimeout(conectar, espera);
    });

    canal.subscribe(status => {

      // Canal antigo (removido ao reconectar) avisa CLOSED: ignorar,
      // senão cada reconexão agenda outra e entra em ciclo.
      if (este !== canal) return;

      console.log('Status do canal Realtime:', status);

      if (status === 'SUBSCRIBED') {
        conectado = true;
        falhasSeguidas = 0;
        atualizarIndicadorAoVivo('ok');
        // Recarrega ao (re)conectar: pega o que mudou enquanto estava fora.
        const carga = aoMudar();
        if (avisarPrimeiraCarga) {
          const avisar = avisarPrimeiraCarga;
          avisarPrimeiraCarga = null;
          Promise.resolve(carga).then(() => avisar(true), () => avisar(true));
        }
        return;
      }

      if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
        conectado = false;
        if (parado) return;
        atualizarIndicadorAoVivo('reconectando');
        clearTimeout(tentativaReconexao);
        const espera = ESPERAS_RECONEXAO[Math.min(falhasSeguidas, ESPERAS_RECONEXAO.length - 1)];
        falhasSeguidas += 1;
        tentativaReconexao = setTimeout(conectar, espera);
      }
    });
  }

  conectar();

  let escondidaDesde = 0;

  function aoTrocarVisibilidade() {
    if (document.visibilityState !== 'visible') {
      escondidaDesde = Date.now();
      return;
    }
    // Recarrega se algo mudou enquanto escondida ou se ficou fora mais de
    // 1 min (o Realtime pode ter caído sem avisar). Troca rápida de aba não.
    if (mudouEscondida || Date.now() - escondidaDesde > 60000) {
      mudouEscondida = false;
      aoMudar();
    }
  }

  // A internet voltou: só abre um canal novo se o atual não estiver
  // funcionando (o navegador avisa "online" até em troca de rede Wi-Fi).
  function aoFicarOnline() {
    if (conectado) return;
    atualizarIndicadorAoVivo('reconectando');
    falhasSeguidas = 0;
    conectar();
  }

  function aoFicarOffline() {
    atualizarIndicadorAoVivo('offline');
  }

  document.addEventListener('visibilitychange', aoTrocarVisibilidade);
  window.addEventListener('online', aoFicarOnline);
  window.addEventListener('offline', aoFicarOffline);

  const garantia = setInterval(() => {
    if (document.visibilityState === 'visible') aoMudar();
  }, intervaloSeguranca);

  function parar() {
    parado = true;
    clearTimeout(tentativaReconexao);
    clearTimeout(debounce);
    clearInterval(garantia);
    document.removeEventListener('visibilitychange', aoTrocarVisibilidade);
    window.removeEventListener('online', aoFicarOnline);
    window.removeEventListener('offline', aoFicarOffline);
    if (canal) client.removeChannel(canal);
    canal = null;
  }

  return { primeiraCarga, parar };
}

// Liga o Realtime e faz a primeira carga da página uma vez só: usa a carga
// que o Realtime faz ao conectar; se ele não conectar em `espera` ms, chama
// cargaInicial(). Antes as páginas carregavam e o Realtime, ao conectar,
// carregava tudo de novo.
async function iniciarRealtimeComCarga({ cargaInicial, espera = 3000, ...opcoes }) {

  const realtime = iniciarRealtimeRobusto(opcoes);

  const conectou = await Promise.race([
    realtime.primeiraCarga,
    new Promise(resolve => setTimeout(() => resolve(false), espera))
  ]);

  if (!conectou) await cargaInicial();

  return realtime;
}

function atualizarIndicadorAoVivo(estado) {

  let el = document.getElementById('indicadorAoVivo');

  if (!el) {
    el = document.createElement('div');
    el.id = 'indicadorAoVivo';
    el.className = 'indicador-ao-vivo';
    document.body.appendChild(el);
  }

  const textos = {
    ok: 'Ao vivo',
    reconectando: 'Reconectando...',
    offline: 'Sem internet',
    erro: 'Erro ao atualizar'
  };

  el.dataset.estado = estado;
  el.textContent = textos[estado] || estado;
  el.title = estado === 'ok'
    ? 'Os dados desta página atualizam sozinhos'
    : 'Os dados podem estar desatualizados até reconectar';
}

// ---------------------------------------------------------------------------
// Formatação
// ---------------------------------------------------------------------------

// Horário sempre no fuso do clube, mesmo num aparelho configurado em outro fuso.
const FUSO_CLUBE = 'America/Sao_Paulo';

function formatarDataHora(valor) {

  if (!valor) return '-';

  return new Date(valor).toLocaleString('pt-BR', {
    timeZone: FUSO_CLUBE,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

function formatarMoeda(valor) {
  return Number(valor || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

// ---------------------------------------------------------------------------
// Dinheiro em centavos inteiros
// ---------------------------------------------------------------------------

// Tipos de movimentação que são entrada do jogador (mesma lista das visões
// do banco, sql/016 e sql/017).
const TIPOS_ENTRADA = ['Entrada', 'Registro', 'Rebuy', 'Add-on'];

// Reais (número ou texto do banco) → centavos inteiros, arredondando meio
// centavo para longe do zero, como o round() do Postgres (1,005 → 101).
function paraCentavos(valor) {
  const n = Number(valor);
  if (!Number.isFinite(n)) return 0;
  return (Math.sign(n) * Math.round(Math.abs(n) * 100 + 1e-6)) || 0;
}

function deCentavos(c) {
  return c / 100;
}

// Reais arredondados a centavos (para comparar e mostrar).
function arredondarReais(valor) {
  return deCentavos(paraCentavos(valor));
}

// Saldo com sinal: "+ R$ 10,00", "- R$ 5,00" ou "R$ 0,00".
function textoSaldo(valor) {
  const c = paraCentavos(valor);
  if (c === 0) return formatarMoeda(0);
  return `${c > 0 ? '+' : '-'} ${formatarMoeda(Math.abs(deCentavos(c)))}`;
}

// Mesmo texto, com a cor (positivo / negativo / zero).
function htmlValorSaldo(valor) {
  const c = paraCentavos(valor);
  const classe = c > 0 ? 'positivo' : c < 0 ? 'negativo' : 'hj-zero';
  return `<span class="${classe}">${textoSaldo(valor)}</span>`;
}

// Texto para busca: minúsculo e sem acentos/til/cedilha ("Caião" → "caiao").
function normalizarBusca(texto) {
  return String(texto ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

// Busca por CPF / telefone no banco (sql/025). As telas não baixam CPF nem
// telefone: com 3 dígitos ou mais, o banco devolve só o código de quem combina.
// criarBuscaPorDigitos(aoChegar) devolve uma função idsPorDigitos(termo):
//   null  = ainda não sabe (a resposta chega depois e chama aoChegar());
//   Set   = códigos dos jogadores cujo CPF ou telefone contém esses dígitos.
const cacheBuscaPorDigitos = new Map(); // dígitos → Set de ids

function limparCacheBuscaPorDigitos() {
  cacheBuscaPorDigitos.clear();
}

function criarBuscaPorDigitos(aoChegar) {
  let espera = null;
  return function idsPorDigitos(termo) {
    const d = String(termo ?? '').replace(/[^0-9]/g, '');
    if (d.length < 3) return null;
    if (cacheBuscaPorDigitos.has(d)) return cacheBuscaPorDigitos.get(d);
    clearTimeout(espera);
    espera = setTimeout(async () => {
      const { data, error } = await client.rpc('buscar_jogadores_por_digitos', { p_digitos: d });
      if (error) {
        console.error(error);
        return; // falha de rede: a próxima letra tenta de novo
      }
      cacheBuscaPorDigitos.set(d, new Set((data || []).map(r => String(r.id))));
      aoChegar();
    }, 300);
    return null;
  };
}

// Busca de jogador usada no Cash Game, Diretor e Jogadores: nome, apelido, CPF ou
// telefone (CPF/telefone comparam só os dígitos, a partir de 3 dígitos).
// Ignora acentos e til: "Caiao" encontra "Caião".
function jogadorCombinaBusca(jogador, termo) {
  const t = normalizarBusca(termo).trim();
  if (!t) return true;
  if (normalizarBusca(jogador.nome).includes(t)) return true;
  if (normalizarBusca(jogador.apelido).includes(t)) return true;
  const digitos = t.replace(/\D/g, '');
  if (digitos.length < 3) return false;
  return String(jogador.cpf || '').replace(/\D/g, '').includes(digitos)
    || String(jogador.telefone || '').replace(/\D/g, '').includes(digitos);
}

// Ordem da busca: quem começa com o termo (nome ou apelido) vem primeiro.
function compararBuscaJogador(a, b, termo) {
  const t = normalizarBusca(termo).trim();
  const comeca = j => normalizarBusca(j.nome).startsWith(t) || normalizarBusca(j.apelido).startsWith(t);
  if (t && comeca(a) !== comeca(b)) return comeca(a) ? -1 : 1;
  return String(a.nome).localeCompare(String(b.nome));
}

// Mesmo cálculo de resultado usado nas páginas de cash game e diretor:
//   resultado = Saídas − entradas não pagas + Pagamentos
// Soma em centavos inteiros; devolve em reais.
function calcularResultadoMovimentacoes(movs) {

  let entrada = 0;
  let entradaParaSaldo = 0;
  let saida = 0;
  let temPagamento = false;

  movs.forEach(mov => {

    const c = paraCentavos(mov.valor);

    if (TIPOS_ENTRADA.includes(mov.tipo)) {
      entrada += c;
      if (!mov.pago) entradaParaSaldo += c;
    }

    if (mov.tipo === 'Saída') saida += c;

    if (mov.tipo === 'Pagamento') {
      entradaParaSaldo -= c;
      temPagamento = true;
    }
  });

  return {
    entrada: deCentavos(entrada),
    saida: deCentavos(saida),
    temPagamento,
    resultado: deCentavos(saida - entradaParaSaldo)
  };
}

// Pontos do Ranking (calcularPontosTorneio, montarClassificacaoRanking):
// js/ranking-calculo.js.

// ---------------------------------------------------------------------------
// Central de Histórico / Log (Desfazer completo)
// ---------------------------------------------------------------------------
// Abas:
//   Em aberto  — desfazer qualquer movimentação ainda em aberto
//   Sessões    — sessões finalizadas: ver itens, reabrir sessão, desfazer item
//   Log        — tudo que foi incluído/alterado/desfeito, com quem e quando;
//                o que foi desfeito pode ser restaurado
//
// opcoes:
//   torneioId  — se informado, a aba "Em aberto" começa filtrada no torneio
//   mesaId     — idem para uma mesa de Cash Game ("Só este Cash")
//   aoAlterar  — chamada depois de qualquer alteração (para recarregar a página)

// Economia de tráfego: o Log abre só com o período escolhido (padrão: 7 dias)
// e em páginas de 30; "Ver mais" busca só a página seguinte. A busca filtra o
// que já veio, sem baixar de novo.
const TAMANHO_PAGINA_LOG = 30;
const PERIODOS_LOG = [['hoje', 'Hoje'], ['7', '7 dias'], ['30', '30 dias'], ['tudo', 'Tudo']];

const centralHistorico = {
  aba: 'abertas',
  opcoes: {},
  limiteSessoes: 30,
  periodoLog: '7',
  log: null,          // { itens, fim } do período atual; null = buscar de novo
  jogadores: null,    // id/nome para a busca nas sessões
  abertas: null,      // movimentações em aberto já baixadas; null = buscar de novo
  estornos: null,     // { itens, fim } da lista de estornos; null = buscar de novo
  render: 0,          // nº do último desenho pedido (descarta respostas antigas)
  sessoes: []
};

// Meia-noite (no fuso do clube) de hoje ou de N-1 dias atrás.
// O Brasil não tem horário de verão desde 2019: o fuso é sempre -03:00.
function inicioPeriodoLog(periodo) {
  if (periodo === 'tudo') return null;
  const dias = periodo === 'hoje' ? 0 : Number(periodo) - 1;
  const hojeNoClube = new Intl.DateTimeFormat('en-CA', { timeZone: FUSO_CLUBE }).format(new Date());
  const inicio = new Date(`${hojeNoClube}T00:00:00-03:00`);
  inicio.setUTCDate(inicio.getUTCDate() - dias);
  return inicio;
}

function abrirCentralHistorico(opcoes = {}) {

  centralHistorico.opcoes = opcoes;
  centralHistorico.limiteSessoes = 30;
  centralHistorico.log = null;
  centralHistorico.jogadores = null;
  centralHistorico.abertas = null;

  garantirModalCentralHistorico();

  const temFiltro = !!(opcoes.torneioId || opcoes.mesaId);
  definirFiltroCentral(temFiltro);
  document.getElementById('chFiltroTorneioTexto').textContent = opcoes.mesaId ? 'Só este Cash' : 'Só este torneio';
  document.getElementById('chFiltroTorneio').classList.toggle('oculto', !temFiltro);
  document.getElementById('chBusca').value = '';

  document.getElementById('modalCentralHistorico').classList.add('aberto');

  trocarAbaCentralHistorico('abertas');
}

function fecharCentralHistorico() {
  document.getElementById('modalCentralHistorico')?.classList.remove('aberto');
}

// Interruptor "Só este torneio / Só este Cash" (role="switch").
function filtroCentralLigado() {
  const chave = document.getElementById('chFiltroTorneio');
  return !!chave && !chave.classList.contains('oculto') && chave.getAttribute('aria-checked') === 'true';
}

function definirFiltroCentral(ligado) {
  document.getElementById('chFiltroTorneio')?.setAttribute('aria-checked', ligado ? 'true' : 'false');
}

// Coluna e valor do filtro ligado (torneio ou mesa), ou null.
function filtroAtivoCentral() {
  if (!filtroCentralLigado()) return null;
  const { mesaId, torneioId } = centralHistorico.opcoes;
  if (mesaId) return { coluna: 'mesa_id', valor: mesaId };
  if (torneioId) return { coluna: 'torneio_id', valor: torneioId };
  return null;
}

const ICONE_CH = {
  historico: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7v5l3 2"/></svg>',
  fechar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M18 6L6 18M6 6l12 12"/></svg>',
  busca: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>',
  relogio: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
  vazio: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.5 5.1L2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.5-6.9A2 2 0 0 0 16.8 4H7.2a2 2 0 0 0-1.7 1.1z"/></svg>',
  erro: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 8v5M12 16h.01"/></svg>'
};

function htmlVazioCentral(texto, erro = false) {
  return `<div class="ch-vazio${erro ? ' negativo' : ''}"><span class="ch-vazio-ico">${erro ? ICONE_CH.erro : ICONE_CH.vazio}</span><p>${texto}</p></div>`;
}

function htmlCarregandoCentral(qtd = 3) {
  return `<div class="ch-carregando" role="status" aria-label="Carregando">${'<div class="ch-esqueleto"><span></span><span></span><span></span></div>'.repeat(qtd)}</div>`;
}

function htmlDataCentral(texto) {
  return `<span class="ch-data">${ICONE_CH.relogio}<span>${texto}</span></span>`;
}

// Cartão padrão do modal (movimentação, sessão ou registro do Log).
function htmlItemCentral({ topo = '', titulo = '', detalhe = '', data = '', valor = '', classeValor = '', acoes = '' }) {
  return `
    <div class="ch-item">
      <div class="ch-item-info">
        ${topo}
        ${titulo ? `<strong class="ch-item-titulo">${titulo}</strong>` : ''}
        ${detalhe ? `<div class="ch-item-detalhe">${detalhe}</div>` : ''}
        ${data ? htmlDataCentral(data) : ''}
      </div>
      ${valor || acoes ? `
        <div class="ch-item-lado">
          ${valor ? `<strong class="ch-valor ${classeValor}">${valor}</strong>` : ''}
          ${acoes ? `<div class="ch-acoes">${acoes}</div>` : ''}
        </div>` : ''}
    </div>
  `;
}

function htmlVerMaisCentral(acao) {
  return `<div class="ch-mais"><button type="button" class="ch-btn" data-click="${acao}">Ver mais</button></div>`;
}

function verMaisSessoesCentral() {
  centralHistorico.limiteSessoes += 30;
  renderizarAbaCentralHistorico();
}

function garantirModalCentralHistorico() {

  if (document.getElementById('modalCentralHistorico')) return;

  const div = document.createElement('div');

  div.id = 'modalCentralHistorico';
  div.className = 'modal-overlay';
  div.innerHTML = `
    <div class="modal-box modal-grande ch-modal" role="dialog" aria-modal="true" aria-labelledby="chTitulo">
      <div class="ch-cabecalho">
        <span class="ch-cabecalho-ico">${ICONE_CH.historico}</span>
        <div class="ch-cabecalho-texto">
          <h2 id="chTitulo">Histórico / Log</h2>
          <p>Estornar, reabrir sessões e restaurar</p>
        </div>
        <!-- O X automático do menu.js fica escondido: este é o X do cabeçalho; o Esc continua pelo menu.js. -->
        <button type="button" class="ch-fechar" title="Fechar" aria-label="Fechar" data-click="fecharCentralHistorico()">${ICONE_CH.fechar}</button>
      </div>

      <div class="ch-filtros">
        <div class="ch-abas" role="tablist" aria-label="Seções do histórico">
          <button type="button" class="ch-aba" role="tab" data-aba="abertas" data-click="trocarAbaCentralHistorico('abertas')">Em aberto</button>
          <button type="button" class="ch-aba" role="tab" data-aba="sessoes" data-click="trocarAbaCentralHistorico('sessoes')">Sessões finalizadas</button>
          <button type="button" class="ch-aba" role="tab" data-aba="estornos" data-click="trocarAbaCentralHistorico('estornos')">Estornos</button>
          <button type="button" class="ch-aba" role="tab" data-aba="log" data-click="trocarAbaCentralHistorico('log')">Log</button>
        </div>
        <label class="ch-busca">
          <span class="ch-busca-ico">${ICONE_CH.busca}</span>
          <input type="search" id="chBusca" placeholder="Buscar jogador, tipo, obs." autocomplete="off" aria-label="Filtrar">
        </label>
        <button type="button" id="chFiltroTorneio" class="ch-switch" role="switch" aria-checked="false">
          <span class="ch-switch-trilho" aria-hidden="true"><span class="ch-switch-bolinha"></span></span>
          <span id="chFiltroTorneioTexto">Só este torneio</span>
        </button>
      </div>

      <div id="chConteudo" class="ch-conteudo"></div>
    </div>
  `;

  document.body.appendChild(div);

  let debounceBusca = null;

  document.getElementById('chBusca').addEventListener('input', () => {
    clearTimeout(debounceBusca);
    debounceBusca = setTimeout(renderizarAbaCentralHistorico, 200);
  });

  document.getElementById('chFiltroTorneio').addEventListener('click', () => {
    definirFiltroCentral(!filtroCentralLigado());
    centralHistorico.limiteSessoes = 30;
    renderizarAbaCentralHistorico();
  });

  div.addEventListener('click', e => {
    if (e.target === div) fecharCentralHistorico();
  });
}

function trocarAbaCentralHistorico(aba) {

  centralHistorico.aba = aba;

  // Ao tocar numa aba os dados vêm atualizados (Log: só a primeira página do
  // período). A busca e o filtro, depois, só filtram o que já veio.
  if (aba === 'log') centralHistorico.log = null;
  if (aba === 'abertas') centralHistorico.abertas = null;
  if (aba === 'estornos') centralHistorico.estornos = null;

  document.querySelectorAll('#modalCentralHistorico .ch-aba').forEach(b => {
    b.classList.toggle('ativa', b.dataset.aba === aba);
    b.setAttribute('aria-selected', b.dataset.aba === aba ? 'true' : 'false');
  });

  // O filtro vale para "Em aberto" e "Sessões finalizadas" (Estornos e Log são gerais).
  document.getElementById('chFiltroTorneio').classList.toggle(
    'oculto',
    aba === 'log' || aba === 'estornos' || !(centralHistorico.opcoes.torneioId || centralHistorico.opcoes.mesaId)
  );

  renderizarAbaCentralHistorico();
}

function textoBuscaCentral() {
  return normalizarBusca(document.getElementById('chBusca')?.value || '').trim();
}

function movCombinaBusca(mov, termo) {

  if (!termo) return true;

  return [mov.jogador, mov.tipo, mov.tipo_registro, mov.modalidade, mov.observacao]
    .filter(Boolean)
    .some(t => normalizarBusca(t).includes(termo));
}

// Cada aba devolve o HTML; só o pedido mais recente é desenhado. Sem isso,
// uma aba lenta que respondesse depois apareceria por cima da aba escolhida.
async function renderizarAbaCentralHistorico() {

  const conteudo = document.getElementById('chConteudo');

  if (!conteudo) return;

  const pedido = ++centralHistorico.render;
  const aba = centralHistorico.aba;

  conteudo.innerHTML = htmlCarregandoCentral();
  conteudo.setAttribute('aria-busy', 'true');

  let html;

  try {
    if (aba === 'abertas') html = await renderizarAbertasCentral();
    if (aba === 'sessoes') html = await renderizarSessoesCentral();
    if (aba === 'log') html = await renderizarLogCentral();
    if (aba === 'estornos') html = await renderizarEstornosCentral();
  } catch (erro) {
    console.error(erro);
    html = htmlVazioCentral(`Erro ao carregar: ${escapeHtml(erro.message || String(erro))}`, true);
  }

  if (pedido !== centralHistorico.render) return;

  if (html && typeof html === 'object') {
    html.aoDesenhar?.();
    html = html.html;
  }

  conteudo.innerHTML = html || '';
  conteudo.removeAttribute('aria-busy');
}

function htmlDetalhesMov(mov) {

  const partes = [escapeHtml(mov.tipo)];

  if (mov.tipo_registro && mov.tipo_registro !== mov.tipo) partes.push(escapeHtml(mov.tipo_registro));
  if (mov.modalidade) partes.push(escapeHtml(mov.modalidade));
  if (mov.pago) partes.push('<span class="positivo">pago</span>');

  let html = partes.join(' · ');

  if (Number(mov.valor_rake) > 0) html += ` · rake ${formatarMoeda(mov.valor_rake)}`;
  if (mov.observacao) html += `<br><em class="ch-obs">Obs: ${escapeHtml(mov.observacao)}</em>`;

  return html;
}

async function renderizarAbertasCentral() {

  const filtroMarcado = filtroCentralLigado();
  const somenteTorneio = filtroMarcado && !centralHistorico.opcoes.mesaId && centralHistorico.opcoes.torneioId;
  const somenteMesa = filtroMarcado && centralHistorico.opcoes.mesaId;
  const termo = textoBuscaCentral();

  // Economia de tráfego: baixa uma vez ao abrir a aba; a busca e o filtro
  // só filtram a lista guardada (antes baixava tudo a cada letra digitada).
  if (!centralHistorico.abertas) {
    centralHistorico.abertas = await buscarTodasPorId(
      () => client.from('movimentacoes').select(COLUNAS_MOV).is('sessao_finalizada_em', null),
      { decrescente: true }
    );
  }

  let abertas = centralHistorico.abertas;

  if (somenteMesa) {
    const mesaId = String(centralHistorico.opcoes.mesaId);
    abertas = abertas.filter(m => m.mesa_id != null && String(m.mesa_id) === mesaId);
  }

  if (somenteTorneio) {
    // Pagamentos feitos no Diretor passam a levar torneio_id. Os antigos
    // foram gravados sem vínculo: mostramos os pagamentos sem torneio dos
    // jogadores deste torneio, marcados como "sem vínculo" para conferência.
    const torneioId = String(centralHistorico.opcoes.torneioId);
    const doTorneio = m => m.torneio_id != null && String(m.torneio_id) === torneioId;
    const jogadoresTorneio = new Set(abertas.filter(doTorneio).map(m => m.jogador));

    abertas = abertas.filter(m =>
      doTorneio(m)
      || (m.tipo === 'Pagamento' && m.torneio_id == null && jogadoresTorneio.has(m.jogador))
    );
  }

  abertas = abertas.filter(m => movCombinaBusca(m, termo));

  if (abertas.length === 0) {
    return htmlVazioCentral('Nenhuma movimentação em aberto.');
  }

  return `
    <p class="ch-dica"><strong>${abertas.length}</strong> movimentação(ões) em aberto. Estornar tira o lançamento das contas; ele fica na aba Estornos, com a justificativa, e pode ser restaurado.</p>
    <div class="ch-lista">
      ${abertas.map(mov => htmlItemCentral({
        titulo: escapeHtml(mov.jogador),
        detalhe: htmlDetalhesMov(mov) + (somenteTorneio && mov.torneio_id == null ? ' · <em class="ch-obs">sem vínculo com o torneio (pode ser do cash)</em>' : ''),
        data: formatarDataHora(mov.data),
        valor: formatarMoeda(mov.valor),
        acoes: `<button type="button" class="ch-btn ch-btn-perigo" data-click="desfazerMovCentral(${mov.id})">Estornar</button>`
      })).join('')}
    </div>
  `;
}

// Filtro "Só este torneio / Só este Cash" nas sessões finalizadas: busca só
// jogador + horário das sessões que têm movimentação do torneio (torneio_id)
// ou da mesa (mesa_id) — consulta pequena, sem baixar as movimentações.
// Devolve null sem filtro; senão { chaves (ordem da mais recente), temMais }.
async function sessoesFiltradasCentral() {

  const filtro = filtroAtivoCentral();

  if (!filtro) return null;

  const linhas = await buscarTodas(() =>
    client
      .from('movimentacoes')
      .select('jogador,sessao_finalizada_em')
      .eq(filtro.coluna, filtro.valor)
      .not('sessao_finalizada_em', 'is', null)
      .order('id', { ascending: false })
  );

  const chaves = [];
  const vistas = new Set();

  linhas.forEach(m => {
    const chave = `${m.jogador}||${m.sessao_finalizada_em}`;
    if (vistas.has(chave)) return;
    vistas.add(chave);
    chaves.push({ chave, jogador: m.jogador, sessao_finalizada_em: m.sessao_finalizada_em });
  });

  return {
    chaves: chaves.slice(0, centralHistorico.limiteSessoes),
    temMais: chaves.length > centralHistorico.limiteSessoes
  };
}

// Itens de sessão já fechada: só leitura. Para corrigir um item, reabre-se a
// sessão (ele volta para "Em aberto", onde pode ser desfeito). Assim o saldo
// de um fechamento já acertado não muda sem a sessão voltar a ser conferida.
function htmlItensSessaoCentral(movs) {
  if (movs.length === 0) return htmlVazioCentral('Sessão sem itens.');
  return movs.map(mov => htmlItemCentral({
    detalhe: htmlDetalhesMov(mov),
    data: formatarDataHora(mov.data),
    valor: formatarMoeda(mov.valor)
  })).join('') + '<p class="ch-dica">Para corrigir um item, toque em <strong>Reabrir</strong>: a sessão volta para "Em aberto" e o item pode ser desfeito lá.</p>';
}

function htmlSessaoCentral({ i, jogador, entrada, saida, itens, finalizada, resultado, acaoItens, acaoReabrir }) {
  const c = paraCentavos(resultado);
  const classe = c > 0 ? 'positivo' : c < 0 ? 'negativo' : '';

  return `
    <div class="ch-sessao">
      ${htmlItemCentral({
        titulo: escapeHtml(jogador),
        detalhe: `Entrou ${formatarMoeda(entrada)} · Saiu ${formatarMoeda(saida)} · ${itens} item(ns)`,
        data: `Finalizada em ${formatarDataHora(finalizada)}`,
        valor: textoSaldo(resultado),
        classeValor: classe,
        acoes: `
          <button type="button" class="ch-btn" aria-expanded="false" aria-controls="chItens${i}" data-click="${acaoItens}">Itens</button>
          <button type="button" class="ch-btn ch-btn-azul" data-click="${acaoReabrir}">Reabrir</button>
        `
      })}
      <div id="chItens${i}" class="ch-itens oculto"></div>
    </div>
  `;
}

function alternarExpansaoItensCentral(i) {
  const div = document.getElementById('chItens' + i);
  if (!div) return false;
  const abrir = div.classList.contains('oculto');
  div.classList.toggle('oculto', !abrir);
  document.querySelector(`[aria-controls="chItens${i}"]`)?.setAttribute('aria-expanded', abrir ? 'true' : 'false');
  return abrir;
}

// Uma linha pronta por sessão (visão relatorio_sessoes, sql/017); os itens
// só são buscados ao tocar em "Itens" ou "Reabrir".
async function renderizarSessoesDaVisao(termo, filtradas) {

  const VAZIO = htmlVazioCentral('Nenhuma sessão finalizada encontrada.');

  let consulta = client
    .from('relatorio_sessoes')
    .select('jogador,jogador_id,sessao_finalizada_em,entrada,saida,resultado,itens');

  if (filtradas) {
    if (filtradas.chaves.length === 0) return VAZIO;
    const tempos = Array.from(new Set(filtradas.chaves.map(c => c.sessao_finalizada_em)));
    consulta = consulta.in('sessao_finalizada_em', tempos);
  }

  if (termo) {
    if (!centralHistorico.jogadores) {
      // Todos os jogadores (sem o limite de 1000 linhas).
      centralHistorico.jogadores = await buscarTodasPorId(() => client.from('jogadores').select('id,nome'));
    }
    const ids = centralHistorico.jogadores.filter(j => normalizarBusca(j.nome).includes(termo)).map(j => j.id);
    if (ids.length === 0) return VAZIO;
    consulta = consulta.in('jogador_id', ids);
  }

  const { data, error } = await consulta
    .order('ultimo_id', { ascending: false })
    .range(0, filtradas ? 999 : centralHistorico.limiteSessoes);

  if (error) throw error;

  let sessoes;
  let temMais;

  if (filtradas) {
    // O "in" por horário pode trazer sessões de outros jogadores fechadas no
    // mesmo instante: fica só o par jogador + horário do torneio/mesa.
    const validas = new Set(filtradas.chaves.map(c => c.chave));
    sessoes = (data || []).filter(s => validas.has(`${s.jogador}||${s.sessao_finalizada_em}`));
    temMais = filtradas.temMais;
  } else {
    temMais = (data || []).length > centralHistorico.limiteSessoes;
    sessoes = (data || []).slice(0, centralHistorico.limiteSessoes);
  }

  // A lista de sessões (usada por "Itens" e "Reabrir") só é trocada se este
  // desenho for o mais recente.
  const aoDesenhar = () => { centralHistorico.sessoes = sessoes; };

  if (sessoes.length === 0) return { html: VAZIO, aoDesenhar };

  const html = `
    <p class="ch-dica">Reabrir devolve a sessão para "Movimentações em Aberto" para corrigir o fechamento.</p>
    <div class="ch-lista">
      ${sessoes.map((s, i) => htmlSessaoCentral({
        i,
        jogador: s.jogador,
        entrada: s.entrada,
        saida: s.saida,
        itens: Number(s.itens),
        finalizada: s.sessao_finalizada_em,
        resultado: Number(s.resultado),
        acaoItens: `alternarItensSessaoCentral(${i})`,
        acaoReabrir: `reabrirSessaoDaVisaoCentral(${i})`
      })).join('')}
    </div>
    ${temMais ? htmlVerMaisCentral('verMaisSessoesCentral()') : ''}
  `;

  return { html, aoDesenhar };
}

async function buscarItensSessaoCentral(sessao) {

  let consulta = client
    .from('movimentacoes')
    .select(COLUNAS_MOV)
    .eq('sessao_finalizada_em', sessao.sessao_finalizada_em);

  consulta = sessao.jogador_id != null
    ? consulta.eq('jogador_id', sessao.jogador_id)
    : consulta.eq('jogador', sessao.jogador);

  const { data, error } = await consulta.order('id', { ascending: false });

  if (error) throw error;

  return data || [];
}

async function alternarItensSessaoCentral(i) {

  const div = document.getElementById('chItens' + i);
  const sessao = centralHistorico.sessoes[i];

  if (!div || !sessao) return;

  if (!alternarExpansaoItensCentral(i)) return;

  div.innerHTML = htmlCarregandoCentral(1);

  try {
    const movs = await buscarItensSessaoCentral(sessao);
    div.innerHTML = htmlItensSessaoCentral(movs);
  } catch (erro) {
    console.error(erro);
    div.innerHTML = htmlVazioCentral('Erro ao carregar os itens. Tente de novo.', true);
  }
}

async function reabrirSessaoDaVisaoCentral(i) {

  const sessao = centralHistorico.sessoes[i];

  if (!sessao) return;

  let movs;
  try {
    movs = await buscarItensSessaoCentral(sessao);
  } catch (erro) {
    console.error(erro);
    await mostrarAlerta('Erro ao carregar a sessão. Tente de novo.');
    return;
  }

  if (movs.length === 0) return;

  await reabrirSessaoCentral(movs.map(m => m.id).join(','));
}

async function renderizarSessoesCentral() {
  const filtradas = await sessoesFiltradasCentral();
  return renderizarSessoesDaVisao(textoBuscaCentral(), filtradas);
}

const NOMES_OPERACAO_LOG = {
  INSERT: 'Incluída',
  UPDATE: 'Alterada',
  DELETE: 'Desfeita / excluída'
};

function descreverAlteracaoLog(item) {

  const antes = item.dados_antes || {};
  const depois = item.dados_depois || {};

  if (item.operacao !== 'UPDATE') return '';

  if (!antes.sessao_finalizada_em && depois.sessao_finalizada_em) return 'Sessão finalizada';
  if (antes.sessao_finalizada_em && !depois.sessao_finalizada_em) return 'Sessão reaberta';
  if (!antes.pago && depois.pago) return 'Marcada como paga';

  const mudou = Object.keys(depois).filter(k => JSON.stringify(antes[k]) !== JSON.stringify(depois[k]));

  return mudou.length ? `Campos: ${mudou.map(escapeHtml).join(', ')}` : '';
}

// Título no Log para tabelas que não são movimentações (sql/014 passou a
// registrar torneios, classificação, ranking, estruturas e configurações).
function tituloLogOutraTabela(tabela, dados) {
  const e = v => escapeHtml(v ?? '-');
  switch (tabela) {
    case 'cash_mesas': return `Mesa: ${e(dados.nome)}`;
    case 'jogadores': return `Jogador: ${e(dados.nome)}`;
    case 'torneios': return `Torneio: ${e(dados.nome)}`;
    case 'torneio_valores': return `Valor do torneio: ${e(dados.tipo)}`;
    case 'torneio_resultados': return `Classificação: ${e(dados.jogador)}${dados.posicao ? ` (${Number(dados.posicao)}º)` : ''}`;
    case 'torneio_premiacao_ajustes': return `Ajuste de prêmio: ${formatarMoeda(dados.valor)}${dados.observacao ? ` (${e(dados.observacao)})` : ''}`;
    case 'rankings': return `Ranking: ${e(dados.nome)}`;
    case 'ranking_torneios': return 'Torneio no ranking';
    case 'ranking_ajustes': return `Ajuste de ranking: ${e(dados.jogador)} (${Number(dados.pontos) > 0 ? '+' : ''}${Number(dados.pontos) || 0} pts)`;
    case 'premiacao_estruturas': return `Estrutura de premiação: ${e(dados.nome)}`;
    case 'estruturas_blinds': return `Estrutura de blinds: ${e(dados.nome)}`;
    case 'configuracoes': return 'Configurações';
    default: return e(tabela);
  }
}

// Busca a próxima página do Log no período escolhido (só o que falta).
async function buscarPaginaLogCentral() {

  const estado = centralHistorico.log || (centralHistorico.log = { itens: [], fim: false });
  const inicio = inicioPeriodoLog(centralHistorico.periodoLog);
  const de = estado.itens.length;

  let consulta = client
    .from('log_alteracoes')
    .select('id,tabela,operacao,dados_antes,dados_depois,usuario_email,criado_em');

  if (inicio) consulta = consulta.gte('criado_em', inicio.toISOString());

  const { data, error } = await consulta
    .order('id', { ascending: false })
    .range(de, de + TAMANHO_PAGINA_LOG - 1);

  if (error) {
    centralHistorico.log = null;
    throw error;
  }

  estado.itens.push(...(data || []));
  estado.fim = (data || []).length < TAMANHO_PAGINA_LOG;
}

function trocarPeriodoLogCentral(periodo) {
  centralHistorico.periodoLog = periodo;
  centralHistorico.log = null;
  renderizarAbaCentralHistorico();
}

async function verMaisLogCentral(botao) {
  if (botao) {
    botao.disabled = true;
    botao.textContent = 'Carregando...';
  }
  try {
    await buscarPaginaLogCentral();
  } catch (erro) {
    console.error(erro);
    await mostrarAlerta('Erro ao carregar mais registros do Log. Tente de novo.');
  }
  renderizarAbaCentralHistorico();
}

async function renderizarLogCentral() {

  const termo = textoBuscaCentral();

  if (!centralHistorico.log) {
    try {
      await buscarPaginaLogCentral();
    } catch (error) {
      if (/log_alteracoes/.test(error.message || '')) {
        return htmlVazioCentral('O Log ainda não foi ativado. Rode o arquivo <strong>sql/002_log_movimentacoes.sql</strong> no Supabase.');
      }
      throw error;
    }
  }

  const estado = centralHistorico.log;

  const itens = estado.itens.filter(item => {
    const mov = item.dados_depois || item.dados_antes || {};
    return !termo
      || movCombinaBusca(mov, termo)
      || (mov.nome && normalizarBusca(mov.nome).includes(termo))
      || normalizarBusca(item.usuario_email).includes(termo);
  });

  const periodos = `
    <div class="ch-periodos" role="group" aria-label="Período do Log">
      ${PERIODOS_LOG.map(([valor, rotulo]) => `<button type="button" class="ch-chip${centralHistorico.periodoLog === valor ? ' ativa' : ''}" aria-pressed="${centralHistorico.periodoLog === valor}" data-click="trocarPeriodoLogCentral('${valor}')">${rotulo}</button>`).join('')}
    </div>
  `;

  const botaoMais = !estado.fim
    ? htmlVerMaisCentral('verMaisLogCentral(this)')
    : centralHistorico.periodoLog !== 'tudo'
      ? '<p class="ch-dica ch-dica-centro">Para ver registros mais antigos, escolha um período maior.</p>'
      : '';

  if (itens.length === 0) {
    return `${periodos}${htmlVazioCentral(termo && !estado.fim ? 'Nada encontrado nos registros já carregados. Toque em "Ver mais" para procurar nos mais antigos.' : 'Nenhum registro no Log neste período.')}${botaoMais}`;
  }

  return `
    ${periodos}
    <p class="ch-dica"><strong>${itens.length}</strong> registro(s)${estado.fim ? '' : ' (os mais recentes)'}. Itens desfeitos podem ser restaurados.</p>
    <div class="ch-lista">
    ${itens.map(item => {
      const dados = item.dados_depois || item.dados_antes || {};
      const ehMov = item.tabela === 'movimentacoes';
      const ehRecolhimento = item.tabela === 'cash_mesa_recolhimentos';
      const titulo = ehMov
        ? escapeHtml(dados.jogador || '-')
        : ehRecolhimento
          ? ({ rake: 'Rake', caixinha: 'Caixinha', jackpot: 'Jackpot' }[dados.tipo] || 'Retirada') + ' do Cash'
          : tituloLogOutraTabela(item.tabela, dados);
      const detalhe = ehMov
        ? htmlDetalhesMov(dados)
        : ehRecolhimento
          ? [dados.dealer ? `Dealer: ${escapeHtml(dados.dealer)}` : '', dados.observacao ? `<em class="ch-obs">Obs: ${escapeHtml(dados.observacao)}</em>` : ''].filter(Boolean).join(' · ')
          : '';
      const alteracao = descreverAlteracaoLog(item);
      const podeRestaurar = item.operacao === 'DELETE' && ehMov;
      const operacao = String(item.operacao || '');

      return htmlItemCentral({
        topo: `<span class="ch-badge ch-badge-${escapeHtml(operacao.toLowerCase())}">${escapeHtml(NOMES_OPERACAO_LOG[operacao] || operacao)}</span>`,
        titulo,
        detalhe: detalhe + (alteracao ? `${detalhe ? '<br>' : ''}${alteracao}` : ''),
        data: formatarDataHora(item.criado_em) + (item.usuario_email ? ' · ' + escapeHtml(item.usuario_email) : ''),
        valor: ehMov || ehRecolhimento ? formatarMoeda(dados.valor) : '',
        acoes: podeRestaurar ? `<button type="button" class="ch-btn ch-btn-verde" data-click="restaurarMovCentral(${Number(item.id)})">Restaurar</button>` : ''
      });
    }).join('')}
    </div>
    ${botaoMais}
  `;
}

async function aposAlteracaoCentral() {

  centralHistorico.log = null;
  centralHistorico.abertas = null;
  centralHistorico.estornos = null;

  await renderizarAbaCentralHistorico();

  if (typeof centralHistorico.opcoes.aoAlterar === 'function') {
    await centralHistorico.opcoes.aoAlterar();
  }
}

// Só movimentações em aberto (itens de sessão fechada: reabrir primeiro).
// Estornar (sql/034) tira o lançamento das contas e o guarda na aba Estornos,
// com a justificativa: obrigatória para o Colaborador, opcional para o
// Administrador. Prêmio pago na eliminação (torneio em andamento) desfaz a
// eliminação, como antes.
async function desfazerMovCentral(id) {

  const mov = (centralHistorico.abertas || []).find(m => Number(m.id) === Number(id)) || { id };

  if (mov.tipo_registro === 'Prêmio' && mov.torneio_id != null) {
    await desfazerPremioCentral(mov);
    return;
  }

  await estornarMovCentral(mov);
}

async function estornarMovCentral(mov) {

  const papel = window.usuarioAtual?.papel || null;
  const obrigatoria = papel === 'colaborador';
  const descricao = mov.jogador
    ? `${mov.tipo || 'Lançamento'}${mov.tipo_registro && mov.tipo_registro !== mov.tipo ? ' (' + mov.tipo_registro + ')' : ''} de ${formatarMoeda(mov.valor)} de ${mov.jogador}`
    : 'este lançamento';

  const motivo = await pedirJustificativaEstorno({
    mensagem: `Estornar ${descricao}? Ele sai das contas e fica na aba Estornos, de onde pode ser restaurado.`,
    obrigatoria
  });

  if (motivo === null) return;

  const { data, error } = await client.rpc('estornar_movimentacao', { p_id: Number(mov.id), p_motivo: motivo || null });

  if (error) {
    console.error(error);
    await mostrarAlerta(mensagemErroBanco(error, 'Erro ao estornar o lançamento. Tente de novo.'));
    await aposAlteracaoCentral();
    return;
  }

  if (data?.repetido) await mostrarAlerta('Este lançamento já tinha sido estornado (em outro aparelho).');

  await aposAlteracaoCentral();
}

// Pergunta a justificativa do estorno. Devolve o texto ('' = sem
// justificativa) ou null se cancelou.
function pedirJustificativaEstorno({ mensagem, obrigatoria }) {

  let modal = document.getElementById('modalJustificativaEstorno');

  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'modalJustificativaEstorno';
    modal.className = 'modal-overlay';
    modal.innerHTML = `
      <div class="modal-box largura-420" role="dialog" aria-modal="true" aria-labelledby="justEstornoTitulo">
        <h2 id="justEstornoTitulo">Estornar lançamento</h2>
        <p id="justEstornoMensagem" class="modal-resumo"></p>
        <label class="rotulo-campo" for="justEstornoTexto">Justificativa <span id="justEstornoOpcional">(opcional)</span></label>
        <textarea id="justEstornoTexto" rows="3" maxlength="300" placeholder="Ex.: lançado no jogador errado"></textarea>
        <p id="justEstornoErro" class="negativo oculto" role="alert">Informe a justificativa do estorno.</p>
        <div class="modal-acoes">
          <button type="button" class="btn-gray" id="justEstornoCancelar" data-fechar-modal>Cancelar</button>
          <button type="button" class="btn-red" id="justEstornoConfirmar">Estornar</button>
        </div>
      </div>`;
    document.body.appendChild(modal);
  }

  const texto = document.getElementById('justEstornoTexto');
  const erro = document.getElementById('justEstornoErro');

  document.getElementById('justEstornoMensagem').textContent = mensagem;
  document.getElementById('justEstornoOpcional').textContent = obrigatoria ? '(obrigatória)' : '(opcional)';
  texto.value = '';
  erro.classList.add('oculto');
  modal.classList.add('aberto');
  setTimeout(() => texto.focus(), 50);

  return new Promise(resolve => {
    const cancelar = document.getElementById('justEstornoCancelar');
    const confirmar = document.getElementById('justEstornoConfirmar');

    function terminar(valor) {
      modal.classList.remove('aberto');
      cancelar.onclick = null;
      confirmar.onclick = null;
      resolve(valor);
    }

    cancelar.onclick = () => terminar(null);
    confirmar.onclick = () => {
      const motivo = texto.value.trim();
      if (obrigatoria && !motivo) {
        erro.classList.remove('oculto');
        texto.focus();
        return;
      }
      terminar(motivo);
    };
  });
}

// Prêmio de torneio (sql/031). Pago na eliminação com o torneio em
// andamento: desfazer tira o jogador da colocação e ele volta ao torneio
// (desfazer o 2º também desfaz o campeão). Torneio encerrado: só apaga o
// lançamento, como antes.
async function desfazerPremioCentral(mov) {

  const { data: torneio, error: erroTorneio } = await client
    .from('torneios')
    .select('nome,status')
    .eq('id', mov.torneio_id)
    .maybeSingle();

  // Torneio encerrado: o prêmio é estornado como qualquer lançamento.
  if (!erroTorneio && torneio && torneio.status !== 'aberto') {
    await estornarMovCentral(mov);
    return;
  }

  const posicao = Number((String(mov.observacao || '').match(/Prêmio (\d+)º lugar/) || [])[1]) || 0;
  const colocacao = posicao ? `da ${posicao}ª colocação` : 'da colocação';
  let pergunta = `Desfazer o prêmio de ${mov.jogador} (${formatarMoeda(mov.valor)})?`;

  if (erroTorneio || !torneio) {
    pergunta += `\n\nSe o torneio ainda estiver em andamento, ${mov.jogador} sai ${colocacao} e volta ao torneio.`;
  } else if (torneio.status === 'aberto') {
    pergunta += `\n\nO torneio "${torneio.nome}" ainda está em andamento: ${mov.jogador} sai ${colocacao} e volta ao torneio.`;
    if (posicao === 2) pergunta += ' O campeão também volta ao torneio e o prêmio dele é desfeito.';
  } else {
    pergunta += ' O lançamento fica guardado no Log e pode ser restaurado.';
  }

  if (!await mostrarConfirm(pergunta)) return;

  const { data, error } = await client.rpc('desfazer_premio_torneio', { p_movimentacao_id: Number(mov.id) });

  // Prêmio que não foi pago na eliminação (sql/034): vai para o estorno.
  if (error && String(error.message || '').startsWith('USE_ESTORNO')) {
    await estornarMovCentral(mov);
    return;
  }

  if (error) {
    console.error(error);
    await mostrarAlerta(mensagemErroBanco(error, 'Erro ao desfazer o prêmio. Tente de novo.'));
    await aposAlteracaoCentral();
    return;
  }

  if (data?.desfez_eliminacao) {
    const campeao = (data.premios_cancelados || []).some(p => Number(p.jogador_id) !== Number(mov.jogador_id));
    await mostrarAlerta(`${mov.jogador} saiu da ${Number(data.posicao) || posicao}ª colocação e voltou ao torneio. O prêmio foi desfeito.`
      + (campeao ? ' O campeão também voltou ao torneio e o prêmio dele foi desfeito.' : ''));
  } else if (data?.repetido) {
    await mostrarAlerta('Nada foi desfeito: este prêmio já foi desfeito em outro aparelho.');
  }

  await aposAlteracaoCentral();
}

async function reabrirSessaoCentral(idsTexto) {

  const ids = idsTexto.split(',').map(Number);

  if (!await mostrarConfirm(`Reabrir esta sessão? ${ids.length} movimentação(ões) voltam para "Movimentações em Aberto".`)) return;

  const { error } = await client
    .from('movimentacoes')
    .update({ sessao_finalizada_em: null })
    .in('id', ids);

  if (error) {
    await mostrarAlerta('Erro ao reabrir sessão');
    console.error(error);
    return;
  }

  console.log('Sessão reaberta:', ids);

  await aposAlteracaoCentral();
}

// Aba Estornos (sql/034): o que foi estornado, com a justificativa, quem
// estornou e quando. O estorno ativo pode ser restaurado.
const COLUNAS_ESTORNO = 'id,movimentacao_id,jogador,tipo,tipo_registro,modalidade,valor,data,motivo,estornado_em,estornado_por,restaurado_em,restaurado_por';

async function buscarPaginaEstornosCentral() {

  const estado = centralHistorico.estornos || (centralHistorico.estornos = { itens: [], fim: false });
  const de = estado.itens.length;

  const { data, error } = await client
    .from('movimentacoes_estornadas')
    .select(COLUNAS_ESTORNO)
    .order('id', { ascending: false })
    .range(de, de + TAMANHO_PAGINA_LOG - 1);

  if (error) {
    centralHistorico.estornos = null;
    throw error;
  }

  estado.itens.push(...(data || []));
  estado.fim = (data || []).length < TAMANHO_PAGINA_LOG;
}

async function verMaisEstornosCentral(botao) {
  if (botao) {
    botao.disabled = true;
    botao.textContent = 'Carregando...';
  }
  try {
    await buscarPaginaEstornosCentral();
  } catch (erro) {
    console.error(erro);
    await mostrarAlerta('Erro ao carregar mais estornos. Tente de novo.');
  }
  renderizarAbaCentralHistorico();
}

async function renderizarEstornosCentral() {

  if (!centralHistorico.estornos) {
    try {
      await buscarPaginaEstornosCentral();
    } catch (error) {
      if (error.code === 'PGRST205' || error.code === '42P01' || /movimentacoes_estornadas/.test(error.message || '')) {
        return htmlVazioCentral('A lista de estornos ainda não foi ativada. Rode o arquivo <strong>sql/034_estorno.sql</strong> no Supabase.');
      }
      throw error;
    }
  }

  const termo = textoBuscaCentral();
  const estado = centralHistorico.estornos;
  const itens = estado.itens.filter(e => !termo
    || movCombinaBusca(e, termo)
    || normalizarBusca(e.motivo || '').includes(termo)
    || normalizarBusca(e.estornado_por || '').includes(termo));

  const botaoMais = estado.fim ? '' : htmlVerMaisCentral('verMaisEstornosCentral(this)');

  if (itens.length === 0) {
    return htmlVazioCentral(termo && !estado.fim ? 'Nada encontrado nos estornos já carregados. Toque em "Ver mais" para procurar nos mais antigos.' : 'Nenhum estorno.') + botaoMais;
  }

  return `
    <p class="ch-dica"><strong>${itens.length}</strong> estorno(s)${estado.fim ? '' : ' (os mais recentes)'}. O estorno tira o lançamento das contas; Restaurar devolve o lançamento.</p>
    <div class="ch-lista">
    ${itens.map(e => {
      const restaurado = !!e.restaurado_em;
      const partes = [escapeHtml(e.tipo || '-')];
      if (e.tipo_registro && e.tipo_registro !== e.tipo) partes.push(escapeHtml(e.tipo_registro));
      if (e.modalidade) partes.push(escapeHtml(e.modalidade));
      if (e.data) partes.push('lançado em ' + formatarDataHora(e.data));
      const justificativa = e.motivo
        ? `<br><em class="ch-obs">Justificativa: ${escapeHtml(e.motivo)}</em>`
        : '<br><em class="ch-obs">Sem justificativa</em>';
      const restauradoTexto = restaurado
        ? `<br>Restaurado em ${formatarDataHora(e.restaurado_em)}${e.restaurado_por ? ' · ' + escapeHtml(e.restaurado_por) : ''}`
        : '';

      return htmlItemCentral({
        topo: `<span class="ch-badge ch-badge-${restaurado ? 'insert' : 'delete'}">${restaurado ? 'Restaurado' : 'Estornado'}</span>`,
        titulo: escapeHtml(e.jogador || '-'),
        detalhe: partes.join(' · ') + justificativa + restauradoTexto,
        data: formatarDataHora(e.estornado_em) + (e.estornado_por ? ' · ' + escapeHtml(e.estornado_por) : ''),
        valor: formatarMoeda(e.valor),
        acoes: restaurado ? '' : `<button type="button" class="ch-btn ch-btn-verde" data-click="restaurarEstornoCentral(${Number(e.id)})">Restaurar</button>`
      });
    }).join('')}
    </div>
    ${botaoMais}
  `;
}

async function restaurarEstornoCentral(idEstorno) {

  const e = (centralHistorico.estornos?.itens || []).find(x => Number(x.id) === Number(idEstorno));
  const pergunta = e
    ? `Restaurar ${e.tipo || 'o lançamento'} de ${formatarMoeda(e.valor)} de ${e.jogador}? Ele volta para as contas e para "Em aberto".`
    : 'Restaurar este lançamento? Ele volta para as contas e para "Em aberto".';

  if (!await mostrarConfirm(pergunta)) return;

  const { data, error } = await client.rpc('restaurar_estorno', { p_estorno_id: Number(idEstorno) });

  if (error) {
    console.error(error);
    await mostrarAlerta(mensagemErroBanco(error, 'Erro ao restaurar o lançamento. Tente de novo.'));
    await aposAlteracaoCentral();
    return;
  }

  if (data?.repetido) await mostrarAlerta('Este lançamento já tinha sido restaurado (em outro aparelho).');

  await aposAlteracaoCentral();
}

async function restaurarMovCentral(idLog) {

  const { data: item, error: erroLog } = await client
    .from('log_alteracoes')
    .select('*')
    .eq('id', idLog)
    .single();

  if (erroLog || !item?.dados_antes) {
    await mostrarAlerta('Registro do Log não encontrado');
    return;
  }

  const dados = { ...item.dados_antes };

  // Registros antigos do Log trazem colunas que não existem mais
  // (removidas no sql/020); sem isso o Restaurar daria erro.
  ['nome', 'cpf', 'telefone'].forEach(coluna => delete dados[coluna]);

  if (!await mostrarConfirm(`Restaurar ${dados.tipo} de ${formatarMoeda(dados.valor)} de ${dados.jogador}?`)) return;

  if (dados.id != null) {
    const { data: existente, error: erroExistente } = await client.from('movimentacoes').select('id').eq('id', dados.id).maybeSingle();
    if (erroExistente) {
      console.error(erroExistente);
      await mostrarAlerta('Não foi possível conferir a movimentação. Verifique a internet e tente de novo.');
      return;
    }
    if (existente) {
      await mostrarAlerta('Esta movimentação já foi restaurada.');
      return;
    }
  }

  // Volta com o mesmo id, para manter o histórico ligado. Se o id já
  // existir (restaurada por outro aparelho), não grava de novo.
  let { error } = await client.from('movimentacoes').insert([dados]);

  if (error && error.code === '23505') {
    await mostrarAlerta('Esta movimentação já foi restaurada.');
    await aposAlteracaoCentral();
    return;
  }

  // Só tenta sem o id se o banco não aceitar id escolhido (coluna de id
  // gerada sempre pelo banco). Em outros erros (ex.: queda de rede depois de
  // gravar), gravar de novo sem id poderia duplicar.
  if (error && error.code === '428C9' && dados.id != null) {
    delete dados.id;
    ({ error } = await client.from('movimentacoes').insert([dados]));
  }

  if (error) {
    await mostrarAlerta(mensagemErroBanco(error, 'Erro ao restaurar movimentação'));
    console.error(error);
    return;
  }

  console.log('Movimentação restaurada do log:', idLog);

  await aposAlteracaoCentral();
}
