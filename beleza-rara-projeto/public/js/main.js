import { $ } from './utils.js';
import { api } from './api.js';
import { estado } from './estado.js';
import { renderCategorias, renderGrade, selecionarCategoria, tratarImagensQuebradas } from './catalogo.js';
import { alterarQuantidade, aplicarCupom, iniciarCupom, renderCarrinho } from './carrinho.js';
import {
  abrirGaveta, fecharGaveta, voltarLoja, irPara, irParaEntrega,
  copiarPix, simularPix, configurarCheckout, iniciarCheckout
} from './checkout.js';

// Remove do carrinho o que acabou ou passou do estoque atual.
function ajustarCarrinhoAoEstoque() {
  for (const [id, qtd] of Object.entries(estado.carrinho)) {
    const produto = estado.produtos.find(p => p.id === Number(id));

    if (!produto || produto.estoque === 0) delete estado.carrinho[id];
    else if (qtd > produto.estoque) estado.carrinho[id] = produto.estoque;
  }
}

async function carregarProdutos() {
  const dados = await api.produtos();

  estado.produtos = dados.map(v => ({
    id: Number(v.id),
    nome: `${v.nome} ${v.tamanho}`,
    categoria: v.categoria,
    preco: Number(v.preco),
    estoque: Number(v.estoque),
    imagem: v.imagem_url
  }));

  if (estado.categoria !== 'Todos' && !estado.produtos.some(p => p.categoria === estado.categoria)) {
    estado.categoria = 'Todos';
  }

  ajustarCarrinhoAoEstoque();
  renderCategorias();
  renderGrade();
  renderCarrinho();
}

// Cliques: cada elemento com data-acao chama uma função desta tabela.
const ACOES = {
  'abrir-carrinho': abrirGaveta,
  'fechar-carrinho': fecharGaveta,
  'voltar-loja': voltarLoja,
  categoria: el => selecionarCategoria(el.dataset.categoria),
  adicionar: el => alterarQuantidade(el.dataset.id, 1),
  mais: el => alterarQuantidade(el.dataset.id, 1),
  menos: el => alterarQuantidade(el.dataset.id, -1),
  'aplicar-cupom': aplicarCupom,
  'ir-carrinho': () => irPara('carrinho'),
  'ir-entrega': irParaEntrega,
  'copiar-pix': copiarPix,
  'simular-pix': simularPix
};

document.addEventListener('click', e => {
  const el = e.target.closest('[data-acao]');
  if (el) ACOES[el.dataset.acao]?.(el);
});

async function iniciar() {
  configurarCheckout({ aoConcluir: carregarProdutos });
  iniciarCheckout();
  iniciarCupom();
  tratarImagensQuebradas();

  try {
    Object.assign(estado.config, await api.config());
  } catch (e) {
    console.error('Usando configurações padrão:', e);
  }

  try {
    await carregarProdutos();
  } catch (e) {
    console.error(e);
    $('#grade').innerHTML =
      '<p class="vazio">Não foi possível carregar os produtos. Verifique o servidor.</p>';
  }
}

iniciar();
