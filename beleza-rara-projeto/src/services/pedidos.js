const { transacao } = require('../db');
const { loja, checkoutDisponivel, pagamentoSimulado } = require('../config');
const { ErroNegocio } = require('../utils/erros');
const { buscarValido } = require('./cupons');
const { validarCartao, autorizarCartao, marcarComoPago } = require('./pagamentos');

const FORMAS = ['PIX', 'CARTAO'];
const MAX_VARIACOES = 30;
const MAX_UNIDADES = 100;

const arredondar = n => Math.round(n * 100) / 100;

function registro(valor) {
  return valor !== null && typeof valor === 'object' && !Array.isArray(valor);
}

function texto(valor, campo, maximo, obrigatorio = true) {
  if (valor == null && !obrigatorio) return '';
  if (typeof valor !== 'string' || /[\u0000-\u001f\u007f]/.test(valor)) {
    throw new ErroNegocio(`${campo} inválido.`);
  }

  const normalizado = valor.trim();
  if ((obrigatorio && !normalizado) || normalizado.length > maximo) {
    throw new ErroNegocio(`${campo} inválido.`);
  }
  return normalizado;
}

// Regras de preço (o front usa as mesmas em public/js/estado.js).
function calcularTotais({ subtotal, percentualCupom = 0, forma }) {
  const descontoCupom = arredondar((subtotal * percentualCupom) / 100);
  const aposCupom = subtotal - descontoCupom;
  const descontoPix = forma === 'PIX' ? arredondar(aposCupom * loja.descontoPix) : 0;
  const frete = subtotal >= loja.freteGratisAcima ? 0 : loja.freteFixo;

  return {
    descontoCupom,
    descontoPix,
    desconto: arredondar(descontoCupom + descontoPix),
    frete,
    total: arredondar(aposCupom - descontoPix + frete)
  };
}

// Valida o corpo da requisição e devolve os dados normalizados.
function validarPedido(corpo = {}) {
  if (!registro(corpo)) throw new ErroNegocio('Dados do pedido inválidos.');
  const { cliente, endereco, itens, forma } = corpo;

  if (!registro(cliente) || !registro(endereco) || !Array.isArray(itens) || itens.length === 0) {
    throw new ErroNegocio('Dados do pedido incompletos.');
  }

  const nome = texto(cliente.nome, 'Nome', 100);
  const email = texto(cliente.email, 'E-mail', 120).toLowerCase();
  const telefone = texto(cliente.telefone, 'Telefone', 20, false);
  const cep = texto(endereco.cep, 'CEP', 8);
  const rua = texto(endereco.rua, 'Rua', 120);
  const numero = texto(endereco.numero, 'Número', 10);
  const complemento = texto(endereco.complemento, 'Complemento', 60, false);
  const bairro = texto(endereco.bairro, 'Bairro', 60);
  const cidade = texto(endereco.cidade, 'Cidade', 60);
  const uf = texto(endereco.uf, 'UF', 2).toUpperCase();

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new ErroNegocio('E-mail inválido.');
  }
  if (!/^\d{8}$/.test(cep)) {
    throw new ErroNegocio('O CEP deve ter 8 dígitos.');
  }
  if (telefone && (!/^[\d()+. -]+$/.test(telefone) || telefone.length < 8)) {
    throw new ErroNegocio('Telefone inválido.');
  }
  if (!/^[A-Z]{2}$/.test(uf)) throw new ErroNegocio('UF inválida.');
  if (!FORMAS.includes(forma)) {
    throw new ErroNegocio('Forma de pagamento inválida.');
  }

  const parcelas = forma === 'CARTAO' ? Number(corpo.parcelas) || 1 : 1;
  if (!Number.isInteger(parcelas) || parcelas < 1 || parcelas > loja.maxParcelas) {
    throw new ErroNegocio(`Parcelamento permitido: até ${loja.maxParcelas}x.`);
  }

  // Une linhas repetidas da mesma variação.
  if (itens.length > MAX_VARIACOES) {
    throw new ErroNegocio(`O pedido pode conter até ${MAX_VARIACOES} variações.`);
  }

  const quantidades = new Map();
  let totalUnidades = 0;
  for (const item of itens) {
    if (!registro(item)) throw new ErroNegocio('Item inválido.');
    const id = Number(item.variacao_id);
    const qtd = Number(item.quantidade);

    if (!Number.isInteger(id) || id <= 0 || !Number.isInteger(qtd) || qtd <= 0) {
      throw new ErroNegocio('Item ou quantidade inválida.');
    }
    const acumulada = (quantidades.get(id) || 0) + qtd;
    if (acumulada > MAX_UNIDADES) throw new ErroNegocio('Quantidade máxima por variação excedida.');
    quantidades.set(id, acumulada);
    totalUnidades += qtd;
    if (totalUnidades > MAX_UNIDADES) throw new ErroNegocio('Quantidade máxima por pedido excedida.');
  }

  const cartao = forma === 'CARTAO' ? validarCartao(corpo.cartao) : null;
  const cupom = texto(corpo.cupom, 'Cupom', 20, false).toUpperCase();
  if (cupom && !/^[A-Z0-9_-]+$/.test(cupom)) throw new ErroNegocio('Cupom inválido.');

  return {
    cliente: { nome, email, telefone },
    endereco: { cep, rua, numero, complemento, bairro, cidade, uf },
    quantidades,
    forma,
    parcelas,
    cartao,
    cupom
  };
}

async function salvarCliente(con, { nome, email, telefone }) {
  const [[existente]] = await con.query('SELECT id FROM cliente WHERE email = ?', [email]);

  if (existente) return existente.id;

  const [novo] = await con.query(
    'INSERT INTO cliente (nome, email, telefone) VALUES (?, ?, ?)',
    [nome, email, telefone || null]
  );
  return novo.insertId;
}

async function salvarEndereco(con, clienteId, e) {
  const [novo] = await con.query(
    `INSERT INTO endereco (cliente_id, cep, rua, numero, complemento, bairro, cidade, uf)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [clienteId, e.cep, e.rua, e.numero, e.complemento || null, e.bairro, e.cidade, e.uf]
  );
  return novo.insertId;
}

// Trava as variações, confere o estoque e só o debita em pedidos reais.
async function reservarEstoque(con, quantidades) {
  const linhas = [];
  let subtotal = 0;

  for (const [variacaoId, quantidade] of quantidades) {
    const [[v]] = await con.query(
      `SELECT v.preco, v.estoque, p.nome
         FROM variacao v
         JOIN produto p ON p.id = v.produto_id AND p.ativo = 1
        WHERE v.id = ?
        FOR UPDATE`,
      [variacaoId]
    );

    if (!v) throw new ErroNegocio('Produto não encontrado.');
    if (v.estoque < quantidade) throw new ErroNegocio(`Estoque insuficiente para "${v.nome}".`);

    const preco = Number(v.preco);
    subtotal += preco * quantidade;
    linhas.push({ variacaoId, quantidade, preco });

    if (!pagamentoSimulado) {
      await con.query('UPDATE variacao SET estoque = estoque - ? WHERE id = ?', [
        quantidade,
        variacaoId
      ]);
    }
  }

  return { linhas, subtotal: arredondar(subtotal) };
}

async function usarCupom(con, codigo) {
  if (!codigo || !String(codigo).trim()) return { cupomId: null, percentual: 0 };

  const cupom = await buscarValido(con, codigo, true);
  if (!cupom) throw new ErroNegocio('Cupom inválido ou expirado.');

  await con.query('UPDATE cupom SET usos = usos + 1 WHERE id = ?', [cupom.id]);

  return { cupomId: cupom.id, percentual: Number(cupom.percentual) };
}

// Cria o pedido inteiro numa única transação.
// Cartão: a cobrança acontece antes do commit; se for recusada, nada é gravado.
// Pix: o pedido fica AGUARDANDO_PAGAMENTO até a confirmação.
async function criarPedido(corpo) {
  if (!checkoutDisponivel) {
    throw new ErroNegocio('Finalização de pedidos indisponível até a integração de um pagamento real.', 503);
  }

  const dados = validarPedido(corpo);

  return transacao(async con => {
    const clienteId = await salvarCliente(con, dados.cliente);
    const enderecoId = await salvarEndereco(con, clienteId, dados.endereco);
    const { linhas, subtotal } = await reservarEstoque(con, dados.quantidades);
    const { cupomId, percentual } = await usarCupom(con, dados.cupom);

    const totais = calcularTotais({
      subtotal,
      percentualCupom: percentual,
      forma: dados.forma
    });

    const [pedido] = await con.query(
      `INSERT INTO pedido (cliente_id, endereco_id, cupom_id, subtotal, desconto, frete, total)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [clienteId, enderecoId, cupomId, subtotal, totais.desconto, totais.frete, totais.total]
    );
    const pedidoId = pedido.insertId;

    for (const item of linhas) {
      await con.query(
        `INSERT INTO item_pedido (pedido_id, variacao_id, quantidade, preco_unitario)
         VALUES (?, ?, ?, ?)`,
        [pedidoId, item.variacaoId, item.quantidade, item.preco]
      );
    }

    await con.query(
      'INSERT INTO pagamento (pedido_id, forma, parcelas, valor) VALUES (?, ?, ?, ?)',
      [pedidoId, dados.forma, dados.parcelas, totais.total]
    );

    let status = 'AGUARDANDO_PAGAMENTO';

    if (dados.forma === 'CARTAO') {
      autorizarCartao(dados.cartao);
      await marcarComoPago(con, pedidoId);
      status = 'PAGO';
    }

    return {
      pedido: pedidoId,
      total: totais.total,
      forma: dados.forma,
      parcelas: dados.parcelas,
      status
    };
  });
}

module.exports = { criarPedido, calcularTotais, validarPedido };
