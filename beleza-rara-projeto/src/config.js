require('dotenv').config();

const emProducao = process.env.APP_ENV === 'production' || process.env.NODE_ENV === 'production';
const tokenAdmin = String(process.env.ADMIN_TOKEN || '').trim();
const hostBanco = process.env.DB_HOST || 'localhost';

if (emProducao) {
  if (tokenAdmin.length < 32) {
    throw new Error('Configure ADMIN_TOKEN com pelo menos 32 caracteres no ambiente de produção.');
  }
  if (!process.env.DB_USER || !process.env.DB_PASS || process.env.DB_USER.toLowerCase() === 'root') {
    throw new Error('Configure DB_USER e DB_PASS com uma conta MySQL exclusiva para a loja.');
  }
  if (!process.env.DB_SSL || process.env.DB_SSL.toLowerCase() !== 'true') {
    throw new Error('Configure DB_SSL=true para criptografar a conexão MySQL de produção.');
  }
  if (/^(localhost|127\.0\.0\.1|::1)$/i.test(hostBanco)) {
    throw new Error('DB_HOST precisa apontar para um MySQL remoto acessível pelo Netlify.');
  }
}

// Produção permanece bloqueada por padrão. A simulação só fica pública quando
// habilitada explicitamente para um teste temporário no ambiente da Netlify.
const pagamentoSimulado = emProducao
  ? process.env.PAGAMENTO_TESTE_EM_PRODUCAO === 'true'
  : process.env.PAGAMENTO_SIMULADO !== 'false';

module.exports = {
  porta: Number(process.env.PORT) || 3000,
  tokenAdmin: tokenAdmin || (emProducao ? '' : 'admin123'),
  pagamentoSimulado,
  checkoutDisponivel: pagamentoSimulado,
  emProducao,

  banco: {
    host: hostBanco,
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASS || '',
    database: process.env.DB_NAME || 'beleza_rara',
    ssl: process.env.DB_SSL === 'true' ? {} : undefined
  },

  // Regras comerciais (usadas pelo servidor e enviadas ao front em /api/config)
  loja: {
    freteFixo: 20,
    freteGratisAcima: 150,
    descontoPix: 0.05,
    maxParcelas: 3
  },

  pix: {
    chave: process.env.PIX_CHAVE || '',
    nome: process.env.PIX_NOME || 'Beleza Rara Cosmeticos',
    cidade: process.env.PIX_CIDADE || 'Recife'
  }
};
