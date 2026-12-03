const router = require('express').Router();
const crypto = require('crypto');
const { query, transacao } = require('../db');
const { tokenAdmin } = require('../config');
const { ErroNegocio, rota } = require('../utils/erros');

const STATUS = ['AGUARDANDO_PAGAMENTO', 'PAGO', 'SEPARANDO', 'ENVIADO', 'ENTREGUE', 'CANCELADO'];
const TRANSICOES = {
  AGUARDANDO_PAGAMENTO: ['PAGO', 'CANCELADO'],
  PAGO: ['SEPARANDO', 'CANCELADO'],
  SEPARANDO: ['ENVIADO', 'CANCELADO'],
  ENVIADO: ['ENTREGUE'],
  ENTREGUE: [],
  CANCELADO: []
};

function tokenValido(recebido) {
  if (typeof recebido !== 'string' || !tokenAdmin) return false;
  const candidato = Buffer.from(recebido, 'utf8');
  const esperado = Buffer.from(tokenAdmin, 'utf8');
  return candidato.length === esperado.length && crypto.timingSafeEqual(candidato, esperado);
}

router.use((req, res, next) => {
  if (!tokenValido(req.get('x-token'))) {
    return res.status(401).json({ erro: 'Não autorizado.' });
  }
  next();
});

// ---------- Pedidos ----------

router.get('/pedidos', rota(async (req, res) => {
  const [pedidos] = await query(`
    SELECT p.id, c.nome AS cliente, p.total, p.status, p.criado_em,
           pg.forma, pg.parcelas
      FROM pedido p
      JOIN cliente c ON c.id = p.cliente_id
      LEFT JOIN pagamento pg ON pg.pedido_id = p.id
     ORDER BY p.id DESC
     LIMIT 100
  `);

  res.json(pedidos);
}));

router.patch('/pedidos/:id/status', rota(async (req, res) => {
  const id = Number(req.params.id);
  const { status } = req.body;

  if (!Number.isSafeInteger(id) || id <= 0 || !STATUS.includes(status)) {
    throw new ErroNegocio('Pedido ou status inválido.');
  }

  await transacao(async con => {
    const [[atual]] = await con.query('SELECT status FROM pedido WHERE id = ? FOR UPDATE', [id]);
    if (!atual) throw new ErroNegocio('Pedido não encontrado.', 404);
    if (atual.status !== status && !TRANSICOES[atual.status]?.includes(status)) {
      throw new ErroNegocio('Transição de status inválida.', 409);
    }

    // Cancelar devolve os itens ao estoque (uma única vez).
    if (status === 'CANCELADO' && atual.status !== 'CANCELADO') {
      await con.query(
        `UPDATE variacao v
           JOIN item_pedido i ON i.variacao_id = v.id
            SET v.estoque = v.estoque + i.quantidade
          WHERE i.pedido_id = ?`,
        [id]
      );
    }

    if (status === 'PAGO') {
      await con.query(
        'UPDATE pagamento SET pago_em = COALESCE(pago_em, NOW()) WHERE pedido_id = ?',
        [id]
      );
    }

    await con.query('UPDATE pedido SET status = ? WHERE id = ?', [status, id]);
  });

  res.json({ ok: true });
}));

// ---------- Estoque ----------

router.get('/estoque', rota(async (req, res) => {
  const [estoque] = await query(`
    SELECT v.id, p.nome, v.tamanho, v.estoque
      FROM variacao v
      JOIN produto p ON p.id = v.produto_id
     ORDER BY v.estoque
  `);

  res.json(estoque);
}));

router.patch('/estoque/:id', rota(async (req, res) => {
  const id = Number(req.params.id);
  const estoque = Number(req.body.estoque);

  if (!Number.isSafeInteger(id) || id <= 0 || !Number.isInteger(estoque) || estoque < 0 || estoque > 1000000) {
    throw new ErroNegocio('Quantidade de estoque inválida.');
  }

  const [[variacao]] = await query('SELECT id FROM variacao WHERE id = ?', [id]);
  if (!variacao) throw new ErroNegocio('Variação não encontrada.', 404);
  await query('UPDATE variacao SET estoque = ? WHERE id = ?', [estoque, id]);
  res.json({ ok: true });
}));

// ---------- Produtos ----------

router.post('/produtos', rota(async (req, res) => {
  const { nome, categoria_id, tamanho, preco, estoque } = req.body;
  const categoriaId = Number(categoria_id);
  const valor = Number(preco);
  const quantidade = Number(estoque);
  const nomeNormalizado = typeof nome === 'string' ? nome.trim() : '';
  const tamanhoNormalizado = typeof tamanho === 'string' ? tamanho.trim() : '';

  if (
    !nomeNormalizado || nomeNormalizado.length > 120 || /[\u0000-\u001f\u007f]/.test(nomeNormalizado) ||
    !Number.isSafeInteger(categoriaId) || categoriaId <= 0 ||
    !tamanhoNormalizado || tamanhoNormalizado.length > 20 || /[\u0000-\u001f\u007f]/.test(tamanhoNormalizado) ||
    !Number.isFinite(valor) || valor <= 0 || valor > 99999999.99 ||
    !Number.isSafeInteger(quantidade) || quantidade < 0 || quantidade > 1000000
  ) {
    throw new ErroNegocio('Dados do produto inválidos.');
  }

  const [[categoria]] = await query('SELECT id FROM categoria WHERE id = ?', [categoriaId]);
  if (!categoria) throw new ErroNegocio('Categoria não encontrada.', 404);

  const id = await transacao(async con => {
    const [produto] = await con.query(
      'INSERT INTO produto (categoria_id, nome) VALUES (?, ?)',
      [categoriaId, nomeNormalizado]
    );

    await con.query(
      'INSERT INTO variacao (produto_id, tamanho, preco, estoque) VALUES (?, ?, ?, ?)',
      [produto.insertId, tamanhoNormalizado, valor, quantidade]
    );

    return produto.insertId;
  });

  res.status(201).json({ id });
}));

// ---------- Relatório ----------

router.get('/relatorio', rota(async (req, res) => {
  const [vendas] = await query(`
    SELECT DATE(criado_em) AS dia, COUNT(*) AS pedidos, SUM(total) AS faturamento
      FROM pedido
     WHERE status <> 'CANCELADO'
     GROUP BY DATE(criado_em)
     ORDER BY dia DESC
  `);

  res.json(vendas);
}));

module.exports = router;
