/*
 * Contas do Relatório, sem tela e sem banco (testáveis à parte).
 * Precisa do js/comum.js (FUSO_CLUBE, TIPOS_ENTRADA, paraCentavos).
 *
 * Dia do clube: vira às 06:00 de Brasília. Um jogo que vai das 20h às 4h
 * conta inteiro no dia em que começou (antes, à meia-noite, a madrugada ia
 * para o dia seguinte). O Brasil não tem horário de verão desde 2019: o fuso
 * é sempre -03:00, independente do fuso configurado no aparelho.
 */

const HORA_VIRADA_DIA_CLUBE = 6;

const formatoDiaClube = new Intl.DateTimeFormat('en-CA', { timeZone: FUSO_CLUBE });

// 'AAAA-MM-DD' do dia do clube em que o instante cai (05:59 do dia 4 = dia 3).
function diaDoClube(instante = new Date()) {
  return formatoDiaClube.format(new Date(instante.getTime() - HORA_VIRADA_DIA_CLUBE * 3600000));
}

function diaClubeValido(dia) {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(dia)) && !Number.isNaN(new Date(`${dia}T12:00:00Z`).getTime());
}

// Instante em que o dia do clube começa (06:00 de Brasília).
function inicioDiaClube(dia) {
  return new Date(`${dia}T${String(HORA_VIRADA_DIA_CLUBE).padStart(2, '0')}:00:00-03:00`);
}

function somarDiasClube(dia, n) {
  const d = new Date(`${dia}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

// Período do relatório → { inicio, fim } (Date ou null; o fim não entra).
//   'hoje'          dia do clube atual, até agora
//   'ontem'         dia do clube anterior, inteiro
//   '7' / '30'      os últimos N dias do clube (contando hoje), até agora
//   'dia:AAAA-MM-DD' um dia do clube escolhido, inteiro
//   'tudo'          sem limite
function intervaloPeriodoClube(periodo, agora = new Date()) {

  const hoje = diaDoClube(agora);

  if (periodo === 'ontem') {
    return { inicio: inicioDiaClube(somarDiasClube(hoje, -1)), fim: inicioDiaClube(hoje) };
  }

  if (typeof periodo === 'string' && periodo.startsWith('dia:') && diaClubeValido(periodo.slice(4))) {
    const dia = periodo.slice(4);
    return { inicio: inicioDiaClube(dia), fim: inicioDiaClube(somarDiasClube(dia, 1)) };
  }

  if (periodo === 'hoje' || periodo === '7' || periodo === '30') {
    const dias = periodo === 'hoje' ? 1 : Number(periodo);
    return { inicio: inicioDiaClube(somarDiasClube(hoje, -(dias - 1))), fim: null };
  }

  return { inicio: null, fim: null };
}

// Uma sessão finalizada (linha de relatorio_sessoes), em centavos:
//   jogo     = Saiu − Entrou (quanto o jogador ganhou ou perdeu jogando)
//   soAcerto = sessão sem jogo, só pagamento/cobrança (ex.: acerto de saldo)
//   acerto   = nesse caso, o valor do acerto (o "resultado" da visão)
function resumoLinhaSessao(s) {
  const entrada = paraCentavos(s.entrada);
  const saida = paraCentavos(s.saida);
  const soAcerto = entrada === 0 && saida === 0;
  return { entrada, saida, jogo: saida - entrada, soAcerto, acerto: soAcerto ? paraCentavos(s.resultado) : 0 };
}

// Itens de uma sessão (detalhe), em centavos.
//   pagoNaHora  = entradas pagas na hora da compra
//   recebido    = pagamentos do jogador (+); pagoJogador = pagos pelo clube
//   cobranca    = dívidas lançadas (modalidade Cobrança/Dívida)
//   cortesia    = valor dado pela casa (modalidade Cortesia; não é dinheiro)
//   ficouNoSaldo = Saiu − entradas não pagas + Pagamentos (o que a sessão
//                  deixou na conta do jogador; mesma conta do Fechamento)
function resumoItensSessao(movs) {

  const r = { entrada: 0, pagoNaHora: 0, saida: 0, recebido: 0, pagoJogador: 0, cobranca: 0, cortesia: 0, jogo: 0, ficouNoSaldo: 0 };
  let entradaNaoPaga = 0;
  let pagamentos = 0;

  movs.forEach(m => {
    const c = paraCentavos(m.valor);
    if (TIPOS_ENTRADA.includes(m.tipo)) {
      r.entrada += c;
      if (m.pago) r.pagoNaHora += c; else entradaNaoPaga += c;
    } else if (m.tipo === 'Saída') {
      r.saida += c;
    } else if (m.tipo === 'Pagamento') {
      pagamentos += c;
      if (['Cobrança', 'Dívida'].includes(m.modalidade)) r.cobranca -= c;
      else if (m.modalidade === 'Cortesia') r.cortesia += c;
      else if (c > 0) r.recebido += c;
      else r.pagoJogador -= c;
    }
  });

  r.jogo = r.saida - r.entrada;
  r.ficouNoSaldo = r.saida - entradaNaoPaga + pagamentos;
  return r;
}
