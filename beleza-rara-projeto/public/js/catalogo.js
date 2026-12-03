import { $, brl, esc } from './utils.js';
import { estado } from './estado.js';

export function renderCategorias() {
  const categorias = ['Todos', ...new Set(estado.produtos.map(p => p.categoria).filter(Boolean))];

  $('#categorias').innerHTML = categorias.map(c => `
    <button class="chip ${c === estado.categoria ? 'on' : ''}"
            data-acao="categoria" data-categoria="${esc(c)}">${esc(c)}</button>
  `).join('');
}

export function selecionarCategoria(categoria) {
  estado.categoria = categoria;
  renderCategorias();
  renderGrade();
}

function textoEstoque(estoque) {
  if (estoque === 0) return 'Esgotado';
  if (estoque < 5) return `Restam ${estoque} unidades`;
  return 'Em estoque';
}

export function renderGrade() {
  const produtos = estado.produtos.filter(
    p => estado.categoria === 'Todos' || p.categoria === estado.categoria
  );

  $('#grade').innerHTML = produtos.length
    ? produtos.map(p => `
        <article class="produto">
          <div class="produto-img">
            ${p.imagem ? `<img src="${esc(p.imagem)}" alt="${esc(p.nome)}">` : '🌿'}
          </div>
          <div class="produto-info">
            <h3>${esc(p.nome)}</h3>
            <span class="preco">${brl(p.preco)}</span>
            <span class="small">${textoEstoque(p.estoque)}</span>
            <button class="btn" data-acao="adicionar" data-id="${p.id}"
                    ${p.estoque === 0 ? 'disabled' : ''}>Adicionar</button>
          </div>
        </article>
      `).join('')
    : '<p class="vazio">Nenhum produto encontrado.</p>';
}

// Imagem que não carregar vira um emoji, sem quebrar o layout.
export function tratarImagensQuebradas() {
  $('#grade').addEventListener('error', e => {
    if (e.target.tagName === 'IMG') e.target.replaceWith('🌿');
  }, true);
}
