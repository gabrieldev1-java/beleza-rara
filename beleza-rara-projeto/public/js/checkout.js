import { $, $$, brl, soDigitos } from './utils.js';
import { api } from './api.js';
import { estado, calcularTotais, quantidadeTotal } from './estado.js';
import { renderCarrinho, renderResumo } from './carrinho.js';

const TITULOS = {
  carrinho: 'Seu carrinho',
  entrega: 'Entrega',
  pagamento: 'Pagamento',
  pix: 'Pague com Pix',
  sucesso: 'Pedido confirmado'
};
const ETAPAS_NUMERADAS = ['carrinho', 'entrega', 'pagamento'];

let etapa = 'carrinho';
let pedidoPix = null;
let aoConcluir = async () => {};

export const configurarCheckout = ({ aoConcluir: callback }) => { aoConcluir = callback; };

// ---------- Gaveta e etapas ----------

export function abrirGaveta() {
  // Ao reabrir depois de um pedido concluído, volta para o carrinho.
  if (etapa === 'sucesso' || (etapa === 'pix' && quantidadeTotal() > 0)) irPara('carrinho');

  $('#overlay').hidden = false;
  $('#gaveta').inert = false;
  $('#gaveta').classList.add('aberta');
}

export function fecharGaveta() {
  $('#overlay').hidden = true;
  $('#gaveta').inert = true;
  $('#gaveta').classList.remove('aberta');
}

export function voltarLoja() {
  irPara('carrinho');
  fecharGaveta();
}

export function irPara(novaEtapa) {
  etapa = novaEtapa;

  $$('[data-painel]').forEach(p => { p.hidden = p.dataset.painel !== novaEtapa; });
  $('#titulo-etapa').textContent = TITULOS[novaEtapa];
  $('#etapas').hidden = !ETAPAS_NUMERADAS.includes(novaEtapa);

  const atual = ETAPAS_NUMERADAS.indexOf(novaEtapa);
  $$('#etapas li').forEach(li => {
    const i = ETAPAS_NUMERADAS.indexOf(li.dataset.etapa);
    li.classList.toggle('ativa', i === atual);
    li.classList.toggle('feita', i < atual);
  });

  if (novaEtapa === 'pagamento') atualizarPagamento();
  $('#gaveta').scrollTop = 0;
}

export function irParaEntrega() {
  if (!quantidadeTotal()) {
    $('#msg-carrinho').textContent = 'Adicione itens ao carrinho.';
    return;
  }
  irPara('entrega');
}

// ---------- Pagamento ----------

const formaSelecionada = () => $('input[name="forma"]:checked', $('#form-pagamento')).value;

function renderParcelas(total) {
  const select = $('#parcelas');
  const anterior = select.value;

  select.innerHTML = Array.from({ length: estado.config.maxParcelas }, (_, i) => {
    const n = i + 1;
    return `<option value="${n}">${n}x de ${brl(total / n)} sem juros</option>`;
  }).join('');

  if (anterior) select.value = anterior;
}

function atualizarPagamento() {
  const { descontoPix, maxParcelas } = estado.config;
  const checkoutDisponivel = estado.config.checkoutDisponivel;
  const forma = formaSelecionada();
  const cartao = forma === 'CARTAO';
  const campos = $('#campos-cartao');

  $('#aviso-checkout').hidden = checkoutDisponivel;
  $('#metodos-pagamento').hidden = !checkoutDisponivel;
  campos.hidden = !checkoutDisponivel;
  $('#btn-pagar').disabled = !checkoutDisponivel;

  if (!checkoutDisponivel) {
    $('#btn-pagar').textContent = 'Pagamento indisponível';
    return;
  }

  $('#legenda-pix').textContent = `${Math.round(descontoPix * 100)}% de desconto · aprovação na hora`;
  $('#legenda-cartao').textContent = `até ${maxParcelas}x sem juros`;

  campos.disabled = !cartao;   // fieldset desabilitado não é validado
  renderResumo($('#resumo-pagamento'), forma);

  const { total } = calcularTotais(forma);
  $('#btn-pagar').textContent = cartao ? `Pagar ${brl(total)}` : 'Gerar código Pix';
  if (cartao) renderParcelas(total);
}

function montarPedido(forma) {
  const f = Object.fromEntries(new FormData($('#form-entrega')));
  const pagamento = Object.fromEntries(new FormData($('#form-pagamento')));

  const pedido = {
    cliente: { nome: f.nome.trim(), email: f.email.trim(), telefone: f.telefone.trim() },
    endereco: {
      cep: soDigitos(f.cep),
      rua: f.rua.trim(),
      numero: f.numero.trim(),
      complemento: f.complemento.trim(),
      bairro: f.bairro.trim(),
      cidade: f.cidade.trim(),
      uf: f.uf.toUpperCase()
    },
    itens: Object.entries(estado.carrinho).map(([id, qtd]) => ({
      variacao_id: Number(id),
      quantidade: qtd
    })),
    cupom: estado.cupom?.codigo ?? '',
    forma
  };

  if (forma === 'CARTAO') {
    pedido.parcelas = Number(pagamento.parcelas);
    pedido.cartao = {
      numero: soDigitos(pagamento['cartao-numero']),
      nome: pagamento['cartao-nome'].trim(),
      validade: pagamento['cartao-validade'],
      cvv: pagamento['cartao-cvv']
    };
  }

  return pedido;
}

function limparCarrinho() {
  estado.carrinho = {};
  estado.cupom = null;
  $('#cupom').value = '';
  $('#msg-cupom').textContent = '';
  renderCarrinho();
}

export async function pagar(evento) {
  evento.preventDefault();
  if (!estado.config.checkoutDisponivel) return;

  const form = evento.currentTarget;
  if (!form.reportValidity()) return;

  const forma = formaSelecionada();
  const botao = $('#btn-pagar');
  const msg = $('#msg-pagamento');
  const textoBotao = botao.textContent;

  botao.disabled = true;
  botao.textContent = 'Processando...';
  msg.textContent = '';

  try {
    // Cartão: o servidor cobra e só grava o pedido se aprovado.
    // Pix: o pedido é criado aguardando pagamento.
    const pedido = await api.criarPedido(montarPedido(forma));

    limparCarrinho();
    form.reset();      // apaga os dados do cartão da tela
    atualizarPagamento();

    if (forma === 'PIX') {
      await mostrarPix(pedido);
    } else {
      mostrarSucesso(pedido);
    }

    aoConcluir().catch(console.error);
  } catch (e) {
    msg.textContent = e.message;
  } finally {
    botao.disabled = false;
    botao.textContent = textoBotao;
  }
}

// ---------- Pix ----------

async function mostrarPix(pedido) {
  let pix;

  try {
    pix = await api.pix(pedido.pedido);
  } catch (e) {
    throw new Error(`Pedido #${pedido.pedido} criado, mas não foi possível gerar o Pix (${e.message}). Fale com a loja.`);
  }

  pedidoPix = pedido.pedido;

  $('#pix-pedido').textContent = pedido.pedido;
  $('#pix-valor').textContent = brl(pix.valor);
  $('#pix-qr').innerHTML = pix.qrSvg;
  $('#pix-codigo').value = pix.codigo;
  $('#msg-pix').textContent = '';
  $('#btn-simular-pix').hidden = !estado.config.pagamentoSimulado;
  $('#pix-aviso').textContent = pix.chaveConfigurada
    ? 'Assim que o pagamento for identificado, seu pedido segue para separação.'
    : 'Modo demonstração: este código não usa uma chave Pix real (defina PIX_CHAVE no .env).';

  irPara('pix');
}

export async function copiarPix() {
  const campo = $('#pix-codigo');

  try {
    await navigator.clipboard.writeText(campo.value);
  } catch {
    campo.select();
    document.execCommand('copy');
  }

  const botao = $('#btn-copiar');
  botao.textContent = 'Copiado!';
  setTimeout(() => { botao.textContent = 'Copiar código Pix'; }, 2000);
}

export async function simularPix() {
  try {
    await api.confirmarPix(pedidoPix);
    mostrarSucesso({ pedido: pedidoPix });
  } catch (e) {
    $('#msg-pix').textContent = e.message;
  }
}

function mostrarSucesso({ pedido }) {
  $('#sucesso-texto').textContent = `Pedido #${pedido} confirmado. Obrigada pela compra!`;
  irPara('sucesso');
}

// ---------- Máscaras de campo e CEP ----------

const MASCARAS = {
  cep: v => {
    const d = soDigitos(v).slice(0, 8);
    return d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d;
  },
  uf: v => v.replace(/[^a-z]/gi, '').toUpperCase().slice(0, 2),
  cartao: v => soDigitos(v).slice(0, 19).replace(/(\d{4})(?=\d)/g, '$1 '),
  validade: v => {
    const d = soDigitos(v).slice(0, 4);
    return d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d;
  },
  cvv: v => soDigitos(v).slice(0, 4)
};

// Preenche rua/bairro/cidade/UF pelo CEP (ViaCEP). Se falhar, o cliente digita.
async function preencherPeloCep(cep) {
  try {
    const dados = await (await fetch(`https://viacep.com.br/ws/${cep}/json/`)).json();
    if (dados.erro) return;

    const campos = $('#form-entrega').elements;
    const preencher = (nome, valor) => {
      if (valor && !campos[nome].value) campos[nome].value = valor;
    };

    preencher('rua', dados.logradouro);
    preencher('bairro', dados.bairro);
    preencher('cidade', dados.localidade);
    preencher('uf', dados.uf);
  } catch { /* sem internet ou CEP desconhecido: segue manual */ }
}

export function iniciarCheckout() {
  $('#form-pagamento').addEventListener('submit', pagar);
  $('#form-pagamento').addEventListener('change', atualizarPagamento);
  $('#form-entrega').addEventListener('submit', e => { e.preventDefault(); irPara('pagamento'); });

  document.addEventListener('input', e => {
    const mascara = MASCARAS[e.target.dataset?.mascara];
    if (!mascara) return;

    e.target.value = mascara(e.target.value);

    if (e.target.dataset.mascara === 'cep' && soDigitos(e.target.value).length === 8) {
      preencherPeloCep(soDigitos(e.target.value));
    }
  });

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') fecharGaveta();
  });
}
