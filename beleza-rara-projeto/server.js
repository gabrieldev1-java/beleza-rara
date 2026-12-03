const express = require('express');
const path = require('path');
const helmet = require('helmet');

const config = require('./src/config');
const db = require('./src/db');
const { semear } = require('./src/seed');
const { tratarErros, ErroNegocio } = require('./src/utils/erros');

const app = express();

app.disable('x-powered-by');
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      baseUri: ["'self'"],
      connectSrc: ["'self'", 'https://viacep.com.br'],
      fontSrc: ["'self'"],
      formAction: ["'self'"],
      frameAncestors: ["'none'"],
      imgSrc: ["'self'", 'data:'],
      objectSrc: ["'none'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'"],
      upgradeInsecureRequests: null
    }
  },
  frameguard: { action: 'deny' },
  hsts: config.emProducao ? { maxAge: 31536000 } : false,
  referrerPolicy: { policy: 'strict-origin-when-cross-origin' }
}));
app.use((_req, res, next) => {
  res.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  next();
});
app.use(express.json({ limit: '16kb', strict: true }));
app.use(express.static(path.join(__dirname, 'public')));

app.use('/api', (_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

app.use('/api', (req, res, next) => {
  if (['POST', 'PUT', 'PATCH'].includes(req.method) && !req.is('application/json')) {
    return res.status(415).json({ erro: 'Envie o conteúdo como application/json.' });
  }
  next();
});

app.use('/api', require('./src/routes/publico'));
app.use('/api/pedidos', require('./src/routes/pedidos'));
app.use('/api/pagamentos', require('./src/routes/pagamentos'));
app.use('/api/admin', require('./src/routes/admin'));
app.use('/api', (req, res, next) => next(new ErroNegocio('Rota não encontrada.', 404)));

app.use(tratarErros);

async function iniciar() {
  try {
    await db.iniciar();
    await semear();

    app.listen(config.porta, () => {
      console.log(`Loja:  http://localhost:${config.porta}`);
      console.log(`Admin: http://localhost:${config.porta}/admin.html`);
      if (config.tokenAdmin === 'admin123') {
        console.warn('⚠ ADMIN_TOKEN padrão em uso. Defina um token próprio no .env.');
      }
      if (config.pagamentoSimulado) {
        console.warn('⚠ Pagamentos em modo SIMULADO (PAGAMENTO_SIMULADO=true).');
      }
    });
  } catch (e) {
    console.error('Erro ao iniciar servidor:', e.message);
    process.exit(1);
  }
}

module.exports = app;

if (require.main === module) {
  iniciar();
}
