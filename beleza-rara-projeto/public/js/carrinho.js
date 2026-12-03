import { $, brl, esc } from './utils.js';
import { api } from './api.js';
import { estado, produtoPorId, quantidadeTotal, calcularTotais } from './estado.js';

export function alterarQuantidade(id, delta) {
  const produto = produtoPorId(id);
  if (!produto) return;

  const nova = (estado.carrinho[id] || 0) + delta;

  if (nova <= 0) delete estado.carrinho[id];
  else if (nova <= produto.estoque) estado.carrinho[id] = nova;

  $('#msg-carrinho').textContent = '';
  renderCarrinho();
}

// Linhas de valores (subtotal, descontos, frete, total).
export function renderResumo(elemento, forma = null) {
  const t = calcularTotais(forma);

  const linha = (rotulo, valor, classe = '') =>
    `<div class="${classe}"><dt>${rotulo}</dt><dd>${valor}</dd></div>`;

  elemento.innerHTML = [
    linha('Subtotal', brl(t.subtotal)),
    t.descontoCupom ? linha(`Cupom ${esc(estado.cupom.codigo)}`, `−${brl(t.descontoCupom)}`, 'desc') : '',
    t.descontoPix ? linha('Desconto Pix', `−${brl(t.descontoPix)}`, 'desc') : '',
    linha('Frete', t.frete ? brl(t.frete) : 'Grátis'),
    linha('Total', brl(t.total), 'total')
  ].join('');

  // Incentivo ao Pix antes de a forma de pagamento ser escolhida.
  if (forma === null && t.subtotal > 0) {
    const noPix = calcularTotais('PIX').total;
    elemento.insertAdjacentHTML(
      'afterend',
      `<p class="dica" data-dica>No Pix você paga ${brl(noPix)}.</p>`
    );
  }
}

export function renderCarrinho() {
  const ids = Object.keys(estado.carrinho);

  $('#contador').textContent = quantidadeTotal();

  $('#itens').innerHTML = ids.length
    ? ids.map(id => {
        const p = produtoPorId(id);
        if (!p) return '';

        return `
          <div class="linha">
            <span>${esc(p.nome)}<br><span class="small">${brl(p.preco)}</span></span>
            <span class="qtd">
              <button data-acao="menos" data-id="${id}" aria-label="Diminuir">−</button>
              ${estado.carrinho[id]}
              <button data-acao="mais" data-id="${id}" aria-label="Aumentar">+</button>
            </span>
          </div>`;
      }).join('')
    : '<p class="small">Carrinho vazio.</p>';

  document.querySelectorAll('[data-dica]').forEach(el => el.remove());
  renderResumo($('#resumo-carrinho'));
}

// ---------- Cupom ----------

export async function aplicarCupom() {
  const codigo = $('#cupom').value.trim();
  const msg = $('#msg-cupom');

  if (!codigo) return;

  try {
    estado.cupom = await api.cupom(codigo);
    msg.className = 'small ok msg';
    msg.textContent = `Cupom aplicado: ${estado.cupom.percentual}% de desconto.`;
  } catch (e) {
    estado.cupom = null;
    msg.className = 'small erro msg';
    msg.textContent = e.message;
  }

  renderCarrinho();
}

// Se o cliente editar o código, o cupom aplicado deixa de valer até clicar em "Aplicar".
export function iniciarCupom() {
  $('#cupom').addEventListener('input', () => {
    estado.cupom = null;
    $('#msg-cupom').textContent = '';
    renderCarrinho();
  });
}
