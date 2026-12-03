async function requisicao(url, opcoes = {}) {
  let resposta;

  try {
    resposta = await fetch(url, {
      headers: { 'Content-Type': 'application/json' },
      ...opcoes
    });
  } catch {
    throw new Error('Falha de conexão com o servidor.');
  }

  const dados = await resposta.json().catch(() => ({}));

  if (!resposta.ok) throw new Error(dados.erro || `Erro ${resposta.status}`);
  return dados;
}

const post = (url, corpo = {}) =>
  requisicao(url, { method: 'POST', body: JSON.stringify(corpo) });

export const api = {
  config: () => requisicao('/api/config'),
  produtos: () => requisicao('/api/produtos'),
  cupom: codigo => requisicao(`/api/cupons/${encodeURIComponent(codigo)}`),
  criarPedido: dados => post('/api/pedidos', dados),
  pix: pedido => requisicao(`/api/pagamentos/${pedido}/pix`),
  confirmarPix: pedido => post(`/api/pagamentos/${pedido}/pix/confirmar`)
};
