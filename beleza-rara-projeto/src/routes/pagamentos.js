const router = require('express').Router();
const { ErroNegocio, rota } = require('../utils/erros');
const { gerarPix, confirmarPixSimulado } = require('../services/pagamentos');

function numeroPedido(req) {
  const id = Number(req.params.pedido);
  if (!Number.isSafeInteger(id) || id <= 0) throw new ErroNegocio('Número de pedido inválido.');
  return id;
}

// Código "copia e cola" + QR Code do Pix
router.get('/:pedido/pix', rota(async (req, res) => {
  res.json(await gerarPix(numeroPedido(req)));
}));

// Confirmação simulada (só funciona com PAGAMENTO_SIMULADO=true)
router.post('/:pedido/pix/confirmar', rota(async (req, res) => {
  res.json(await confirmarPixSimulado(numeroPedido(req)));
}));

module.exports = router;
