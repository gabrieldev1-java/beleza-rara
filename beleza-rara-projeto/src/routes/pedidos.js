const router = require('express').Router();
const { rota } = require('../utils/erros');
const { criarPedido } = require('../services/pedidos');

router.post('/', rota(async (req, res) => {
  res.status(201).json(await criarPedido(req.body));
}));

module.exports = router;
