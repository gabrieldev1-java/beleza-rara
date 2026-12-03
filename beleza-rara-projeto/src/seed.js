const { query } = require('./db');

const CATEGORIAS = ['Shampoo', 'Condicionador', 'Máscara', 'Finalizador', 'Kits'];

const PRODUTOS = [
  {
    categoria: 'Shampoo',
    nome: 'Shampoo Cachos Vivos',
    descricao: 'Limpeza suave para cabelos cacheados',
    imagem: '/imagens/shampoo.jpg',
    variacoes: [
      { tamanho: '300ml', preco: 39.9, estoque: 30 },
      { tamanho: '500ml', preco: 59.9, estoque: 20 }
    ]
  },
  {
    categoria: 'Máscara',
    nome: 'Máscara Hidratação Profunda',
    descricao: 'Hidratação intensa',
    imagem: '/imagens/mascara.jpg',
    variacoes: [{ tamanho: '250g', preco: 64.9, estoque: 15 }]
  },
  {
    categoria: 'Finalizador',
    nome: 'Leave-in Definição',
    descricao: 'Define e controla o frizz',
    imagem: '/imagens/finalizador.jpg',
    variacoes: [{ tamanho: '200ml', preco: 44.9, estoque: 25 }]
  }
];

async function garantirProduto(p) {
  const [[existente]] = await query('SELECT id FROM produto WHERE nome = ?', [p.nome]);
  if (existente) return existente.id;

  const [novo] = await query(
    `INSERT INTO produto (categoria_id, nome, descricao)
     SELECT id, ?, ? FROM categoria WHERE nome = ?`,
    [p.nome, p.descricao, p.categoria]
  );
  return novo.insertId;
}

async function garantirVariacao(produtoId, v) {
  const [[existente]] = await query(
    'SELECT id FROM variacao WHERE produto_id = ? AND tamanho = ?',
    [produtoId, v.tamanho]
  );
  if (existente) return;

  await query(
    'INSERT INTO variacao (produto_id, tamanho, preco, estoque) VALUES (?, ?, ?, ?)',
    [produtoId, v.tamanho, v.preco, v.estoque]
  );
}

// Garante categorias, produtos e cupom de exemplo (idempotente).
async function semear() {
  for (const nome of CATEGORIAS) {
    await query('INSERT IGNORE INTO categoria (nome) VALUES (?)', [nome]);
  }

  for (const p of PRODUTOS) {
    const produtoId = await garantirProduto(p);

    await query(
      'UPDATE produto SET imagem_url = ? WHERE id = ? AND imagem_url IS NULL',
      [p.imagem, produtoId]
    );

    for (const v of p.variacoes) {
      await garantirVariacao(produtoId, v);
    }
  }

  await query(
    `INSERT IGNORE INTO cupom (codigo, percentual, validade, limite_usos)
     VALUES ('BELA10', 10, '2026-12-31', 100)`
  );
}

module.exports = { semear };
