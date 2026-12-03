const router = require('express').Router();
const { query } = require('../db');
const { loja, pagamentoSimulado, checkoutDisponivel } = require('../config');
const { ErroNegocio, rota } = require('../utils/erros');
const { buscarValido } = require('../services/cupons');

// Regras comerciais para o front calcular o resumo igual ao servidor.
router.get('/config', (req, res) => {
  res.json({ ...loja, pagamentoSimulado, checkoutDisponivel });
});

router.get('/produtos', rota(async (req, res) => {
  const [produtos] = await query(`
    SELECT v.id, p.nome, p.descricao, p.imagem_url, v.tamanho, v.preco, v.estoque,
           c.nome AS categoria
      FROM produto p
      JOIN variacao v ON v.produto_id = p.id
      LEFT JOIN categoria c ON c.id = p.categoria_id
     WHERE p.ativo = 1
     ORDER BY p.nome, v.preco
  `);

  res.json(produtos);
}));

router.get('/cupons/:codigo', rota(async (req, res) => {
  const codigo = String(req.params.codigo || '').trim();
  if (!/^[A-Za-z0-9_-]{1,20}$/.test(codigo)) throw new ErroNegocio('Cupom inválido.');

  const cupom = await buscarValido({ query }, codigo);
  if (!cupom) throw new ErroNegocio('Cupom inválido ou expirado.', 404);

  res.json({ codigo: cupom.codigo, percentual: Number(cupom.percentual) });
}));

module.exports = router;
