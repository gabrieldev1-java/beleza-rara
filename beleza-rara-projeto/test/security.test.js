const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const http = require('node:http');
const { after, before, test } = require('node:test');

process.env.NODE_ENV = 'test';
process.env.APP_ENV = 'test';
process.env.NETLIFY = 'false';
process.env.CONTEXT = 'dev';
process.env.PAGAMENTO_SIMULADO = 'false';
process.env.ADMIN_TOKEN = 'security-test-token-0123456789abcdef';

const app = require('../server');
const { validarPedido } = require('../src/services/pedidos');
const { validarCartao } = require('../src/services/pagamentos');

const servidor = http.createServer(app);
let origem;

before(async () => {
  await new Promise(resolve => servidor.listen(0, '127.0.0.1', resolve));
  origem = `http://127.0.0.1:${servidor.address().port}`;
});

after(async () => {
  await new Promise((resolve, reject) => servidor.close(erro => erro ? reject(erro) : resolve()));
});

test('respostas da API incluem cabeçalhos seguros e não são armazenadas em cache', async () => {
  const resposta = await fetch(`${origem}/api/config`);
  assert.equal(resposta.status, 200);
  assert.equal(resposta.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(resposta.headers.get('x-frame-options'), 'DENY');
  assert.match(resposta.headers.get('content-security-policy'), /frame-ancestors 'none'/);
  assert.equal(resposta.headers.get('permissions-policy'), 'camera=(), microphone=(), geolocation=()');
  assert.equal(resposta.headers.get('cache-control'), 'no-store');
  assert.equal(resposta.headers.get('x-powered-by'), null);

  const config = await resposta.json();
  assert.equal(config.checkoutDisponivel, false);
  assert.equal(config.pagamentoSimulado, false);
  assert.equal(JSON.stringify(config).includes('tokenAdmin'), false);
});

test('páginas estáticas usam a política CSP e não dependem de script inline', async () => {
  const resposta = await fetch(`${origem}/admin.html`);
  const html = await resposta.text();
  assert.equal(resposta.status, 200);
  assert.match(resposta.headers.get('content-security-policy'), /script-src 'self'/);
  assert.match(html, /<script type="module" src="js\/admin\.js"><\/script>/);
  const scripts = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)];
  assert.equal(scripts.length, 1);
  assert.equal(scripts[0][1].trim(), '');
});

test('a API rejeita conteúdo que não seja JSON em operações de escrita', async () => {
  const resposta = await fetch(`${origem}/api/pedidos`, {
    method: 'POST',
    headers: { 'content-type': 'text/plain' },
    body: 'pedido'
  });
  assert.equal(resposta.status, 415);
});

test('a API limita o tamanho de corpos JSON', async () => {
  const resposta = await fetch(`${origem}/api/pedidos`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ dado: 'x'.repeat(18000) })
  });
  assert.equal(resposta.status, 413);
});

test('pedidos e links Pix não podem ser iniciados sem pagamento integrado', async () => {
  const pedido = await fetch(`${origem}/api/pedidos`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({})
  });
  assert.equal(pedido.status, 503);

  const pix = await fetch(`${origem}/api/pagamentos/1/pix`);
  assert.equal(pix.status, 503);
});

test('rotas administrativas exigem token válido', async () => {
  const resposta = await fetch(`${origem}/api/admin/pedidos`);
  assert.equal(resposta.status, 401);

  const tokenIncorreto = await fetch(`${origem}/api/admin/pedidos`, {
    headers: { 'x-token': 'token-invalido' }
  });
  assert.equal(tokenIncorreto.status, 401);
});

test('códigos de cupom malformados são rejeitados antes do acesso ao banco', async () => {
  const resposta = await fetch(`${origem}/api/cupons/%3Cscript%3E`);
  assert.equal(resposta.status, 400);
  assert.equal((await resposta.json()).erro, 'Cupom inválido.');
});

test('validação de pedidos limita campos, quantidades e formato de cupom', () => {
  const base = {
    cliente: { nome: 'Ana Silva', email: 'ANA@EXEMPLO.COM' },
    endereco: {
      cep: '12345678', rua: 'Rua Um', numero: '10', bairro: 'Centro', cidade: 'Recife', uf: 'pe'
    },
    itens: [{ variacao_id: 1, quantidade: 1 }],
    forma: 'PIX'
  };

  const validado = validarPedido(base);
  assert.equal(validado.cliente.email, 'ana@exemplo.com');
  assert.equal(validado.endereco.uf, 'PE');

  assert.throws(() => validarPedido({ ...base, cliente: { ...base.cliente, nome: 'x'.repeat(101) } }));
  assert.throws(() => validarPedido({ ...base, itens: [{ variacao_id: 1, quantidade: 101 }] }));
  assert.throws(() => validarPedido({ ...base, cupom: '<script>' }));
});

test('dados de cartão com validade malformada são rejeitados', () => {
  assert.throws(() => validarCartao({
    numero: '4111111111111111', nome: 'Ana Silva', validade: '1/30', cvv: '123'
  }));
});

test('configuração de produção rejeita token administrativo fraco e ignora simulação', () => {
  const baseEnv = {
    ...process.env,
    NODE_ENV: 'test',
    APP_ENV: 'production',
    DB_HOST: 'mysql.exemplo.net',
    DB_USER: 'beleza_rara_app',
    DB_PASS: 'teste-local',
    DB_SSL: 'true',
    PAGAMENTO_SIMULADO: 'true'
  };

  const fraco = spawnSync(process.execPath, ['-e', "require('./src/config')"], {
    cwd: process.cwd(),
    env: { ...baseEnv, ADMIN_TOKEN: 'curto' },
    encoding: 'utf8'
  });
  assert.notEqual(fraco.status, 0);
  assert.match(fraco.stderr, /ADMIN_TOKEN/);

  const seguro = spawnSync(process.execPath, [
    '-e',
    "const c=require('./src/config'); console.log(JSON.stringify({sim:c.pagamentoSimulado,checkout:c.checkoutDisponivel}))"
  ], {
    cwd: process.cwd(),
    env: { ...baseEnv, ADMIN_TOKEN: '0123456789abcdef0123456789abcdef' },
    encoding: 'utf8'
  });
  assert.equal(seguro.status, 0, seguro.stderr);
  assert.match(seguro.stdout, /\{"sim":false,"checkout":false\}/);
});

test('a função Netlify força os controles de produção mesmo sem NODE_ENV', () => {
  const resultado = spawnSync(process.execPath, [
    '-e',
    "const f=require('./netlify/functions/api'); const c=require('./src/config'); console.log(JSON.stringify({handler:typeof f.handler,prod:c.emProducao,checkout:c.checkoutDisponivel}))"
  ], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      NODE_ENV: 'test',
      APP_ENV: 'development',
      ADMIN_TOKEN: '0123456789abcdef0123456789abcdef',
      DB_HOST: 'mysql.exemplo.net',
      DB_USER: 'beleza_rara_app',
      DB_PASS: 'teste-local',
      DB_SSL: 'true',
      PAGAMENTO_SIMULADO: 'true'
    },
    encoding: 'utf8'
  });
  assert.equal(resultado.status, 0, resultado.stderr);
  assert.match(resultado.stdout, /\{"handler":"function","prod":true,"checkout":false\}/);
});
