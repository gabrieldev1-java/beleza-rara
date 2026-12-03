import { arredondar } from './utils.js';

// Estado único da loja.
export const estado = {
  produtos: [],
  categoria: 'Todos',
  carrinho: {},   // { [variacaoId]: quantidade }
  cupom: null,    // { codigo, percentual } depois de validado
  config: {
    freteFixo: 20,
    freteGratisAcima: 150,
    descontoPix: 0.05,
    maxParcelas: 3,
    pagamentoSimulado: false,
    checkoutDisponivel: false
  }
};

export const produtoPorId = id => estado.produtos.find(p => p.id === Number(id));

export const quantidadeTotal = () =>
  Object.values(estado.carrinho).reduce((soma, q) => soma + q, 0);

// Mesmas regras do servidor (src/services/pedidos.js). O servidor sempre recalcula.
// `forma`: 'PIX' | 'CARTAO' | null (ainda não escolhida)
export function calcularTotais(forma = null) {
  const { config, cupom, carrinho } = estado;

  const subtotal = arredondar(
    Object.entries(carrinho).reduce(
      (soma, [id, qtd]) => soma + (produtoPorId(id)?.preco ?? 0) * qtd,
      0
    )
  );

  const descontoCupom = cupom ? arredondar((subtotal * cupom.percentual) / 100) : 0;
  const aposCupom = subtotal - descontoCupom;
  const descontoPix = forma === 'PIX' ? arredondar(aposCupom * config.descontoPix) : 0;
  const frete = subtotal === 0 || subtotal >= config.freteGratisAcima ? 0 : config.freteFixo;

  return {
    subtotal,
    descontoCupom,
    descontoPix,
    frete,
    total: arredondar(aposCupom - descontoPix + frete)
  };
}
