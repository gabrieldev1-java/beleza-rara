import { $, $$, brl, esc } from './utils.js';

const STATUS = ['AGUARDANDO_PAGAMENTO', 'PAGO', 'SEPARANDO', 'ENVIADO', 'ENTREGUE', 'CANCELADO'];
const ESTOQUE_BAIXO = 5;

const saida = $('#saida');
const campoToken = $('#token');
let abaAtual = null;

try { campoToken.value = sessionStorage.getItem('token-admin') || ''; } catch { /* ignora */ }

async function api(url, opcoes = {}) {
  const resposta = await fetch(url, {
    headers: { 'Content-Type': 'application/json', 'x-token': campoToken.value },
    ...opcoes
  });
  const dados = await resposta.json().catch(() => ({}));

  if (!resposta.ok) throw new Error(dados.erro || `Erro ${resposta.status}`);
  return dados;
}

const tabela = (colunas, linhas) =>
  `<table><tr>${colunas.map(c => `<th>${c}</th>`).join('')}</tr>${linhas.join('')}</table>`;

const formaPagamento = p =>
  !p.forma ? '—' : p.forma === 'CARTAO' ? `Cartão ${p.parcelas}x` : 'Pix';

const ABAS = {
  async pedidos() {
    const pedidos = await api('/api/admin/pedidos');

    return tabela(['#', 'Cliente', 'Total', 'Pagamento', 'Status'], pedidos.map(p => `
      <tr>
        <td>${p.id}</td>
        <td>${esc(p.cliente)}</td>
        <td>${brl(p.total)}</td>
        <td>${formaPagamento(p)}</td>
        <td>
          <select data-pedido="${p.id}">
            ${STATUS.map(s => `<option ${s === p.status ? 'selected' : ''}>${s}</option>`).join('')}
          </select>
        </td>
      </tr>`));
  },

  async estoque() {
    const itens = await api('/api/admin/estoque');

    return tabela(['Produto', 'Tam.', 'Estoque'], itens.map(v => `
      <tr>
        <td>${esc(v.nome)}</td>
        <td>${esc(v.tamanho)}</td>
        <td>
          <input type="number" min="0" value="${v.estoque}" class="input-estoque"
                 class="${v.estoque < ESTOQUE_BAIXO ? 'baixo' : ''}" data-variacao="${v.id}">
        </td>
      </tr>`))
      + `<p>Em vermelho: estoque baixo (menos de ${ESTOQUE_BAIXO}).</p>`;
  },

  async relatorio() {
    const dias = await api('/api/admin/relatorio');

    return tabela(['Dia', 'Pedidos', 'Faturamento'], dias.map(r => `
      <tr>
        <td>${esc(String(r.dia).slice(0, 10))}</td>
        <td>${r.pedidos}</td>
        <td>${brl(r.faturamento)}</td>
      </tr>`));
  }
};

async function abrirAba(nome) {
  abaAtual = nome;
  $$('header button').forEach(b => b.classList.toggle('on', b.dataset.aba === nome));

  try {
    saida.innerHTML = await ABAS[nome]();
  } catch (e) {
    saida.textContent = `Erro: ${e.message}`;
  }
}

const atualizar = (url, corpo) =>
  api(url, { method: 'PATCH', body: JSON.stringify(corpo) })
    .catch(e => { alert(e.message); });

$('header').addEventListener('click', e => {
  const aba = e.target.dataset?.aba;
  if (!aba) return;

  try { sessionStorage.setItem('token-admin', campoToken.value); } catch { /* ignora */ }
  abrirAba(aba);
});

saida.addEventListener('change', async e => {
  const { pedido, variacao } = e.target.dataset;

  if (pedido) {
    await atualizar(`/api/admin/pedidos/${pedido}/status`, { status: e.target.value });
  } else if (variacao) {
    await atualizar(`/api/admin/estoque/${variacao}`, { estoque: Number(e.target.value) });
  } else {
    return;
  }

  abrirAba(abaAtual);   // recarrega para refletir o valor real do servidor
});
