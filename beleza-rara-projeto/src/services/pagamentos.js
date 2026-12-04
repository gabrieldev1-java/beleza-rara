const QRCode = require('qrcode');
const { query, transacao } = require('../db');
const config = require('../config');
const { ErroNegocio } = require('../utils/erros');
const { gerarBrCode } = require('../utils/pix');

const CHAVE_DEMONSTRACAO = 'pix@exemplo.com';

function exigirSimulacao() {
  if (!config.pagamentoSimulado) {
    throw new ErroNegocio(
      'Confirmação automática não configurada. Integre um gateway de pagamento.',
      501
    );
  }
}

async function marcarComoPago(con, pedidoId) {
  await con.query('UPDATE pagamento SET pago_em = NOW() WHERE pedido_id = ?', [pedidoId]);
  await con.query("UPDATE pedido SET status = 'PAGO' WHERE id = ?", [pedidoId]);
}

// ---------- Cartão ----------

function luhnValido(numero) {
  let soma = 0;
  let dobrar = false;

  for (let i = numero.length - 1; i >= 0; i--) {
    let d = Number(numero[i]);
    if (dobrar) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    soma += d;
    dobrar = !dobrar;
  }

  return soma % 10 === 0;
}

// Valida o formato dos dados. Os dados do cartão NUNCA são gravados nem logados.
function validarCartao(cartao) {
  if (!cartao || typeof cartao !== 'object' || Array.isArray(cartao)) {
    throw new ErroNegocio('Dados do cartão inválidos.');
  }
  const numero = String(cartao?.numero ?? '').replace(/\D/g, '');
  const cvv = String(cartao?.cvv ?? '').replace(/\D/g, '');
  const nome = String(cartao?.nome ?? '').trim();
  const validade = String(cartao?.validade ?? '');

  if (!/^\d{2}\/\d{2}$/.test(validade)) {
    throw new ErroNegocio('Validade do cartão inválida.');
  }
  const [mes, ano] = validade.split('/').map(Number);

  if (numero.length < 13 || numero.length > 19 || !luhnValido(numero)) {
    throw new ErroNegocio('Número do cartão inválido.');
  }
  if (nome.length < 3 || nome.length > 80 || /[\u0000-\u001f\u007f]/.test(nome)) {
    throw new ErroNegocio('Informe o nome impresso no cartão.');
  }
  if (!(mes >= 1 && mes <= 12)) {
    throw new ErroNegocio('Validade do cartão inválida.');
  }
  if (new Date(2000 + ano, mes, 1) <= new Date()) {
    throw new ErroNegocio('Cartão vencido.');
  }
  if (!/^\d{3,4}$/.test(cvv)) {
    throw new ErroNegocio('Código de segurança (CVV) inválido.');
  }

  return { numero };
}

// SIMULAÇÃO de autorização. Troque pela chamada ao seu gateway (Mercado Pago, Stripe,
// Pagar.me...), idealmente usando um token do cartão gerado no navegador.
// Regra de teste: cartões terminados em 0000 são recusados.
function autorizarCartao({ numero }) {
  exigirSimulacao();

  if (numero.endsWith('0000')) {
    throw new ErroNegocio('Pagamento recusado pela operadora. Tente outro cartão.', 402);
  }
}

// ---------- Pix ----------

async function buscarPedidoPix(db, pedidoId, travar = false) {
  const [[pedido]] = await db.query(
    `SELECT p.id, p.status, p.total, pg.forma
       FROM pedido p
       JOIN pagamento pg ON pg.pedido_id = p.id
      WHERE p.id = ?
      ${travar ? 'FOR UPDATE' : ''}`,
    [pedidoId]
  );

  if (!pedido) throw new ErroNegocio('Pedido não encontrado.', 404);
  if (pedido.forma !== 'PIX') throw new ErroNegocio('Este pedido não foi feito para pagamento via Pix.');

  return pedido;
}

async function gerarPix(pedidoId) {
  if (!config.checkoutDisponivel) {
    throw new ErroNegocio('Pagamento indisponível até a integração de um pagamento real.', 503);
  }

  const pedido = await buscarPedidoPix({ query }, pedidoId);

  if (pedido.status !== 'AGUARDANDO_PAGAMENTO') {
    throw new ErroNegocio('Este pedido não está aguardando pagamento.');
  }

  const valor = Number(pedido.total);

  const codigo = gerarBrCode({
    ...config.pix,
    chave: config.pagamentoSimulado
      ? CHAVE_DEMONSTRACAO
      : config.pix.chave || CHAVE_DEMONSTRACAO,
    valor,
    txid: `BR${pedido.id}`
  });

  return {
    codigo,
    valor,
    qrSvg: await QRCode.toString(codigo, { type: 'svg', margin: 1 }),
    chaveConfigurada: !config.pagamentoSimulado && Boolean(config.pix.chave)
  };
}

// SIMULAÇÃO: em produção o pagamento é confirmado pelo webhook do banco/gateway.
async function confirmarPixSimulado(pedidoId) {
  exigirSimulacao();

  return transacao(async con => {
    const pedido = await buscarPedidoPix(con, pedidoId, true);

    if (pedido.status === 'AGUARDANDO_PAGAMENTO') {
      await marcarComoPago(con, pedidoId);
    } else if (pedido.status !== 'PAGO') {
      throw new ErroNegocio('Este pedido não está aguardando pagamento.');
    }

    return { pedido: pedidoId, status: 'PAGO' };
  });
}

module.exports = {
  validarCartao,
  autorizarCartao,
  marcarComoPago,
  gerarPix,
  confirmarPixSimulado
};
