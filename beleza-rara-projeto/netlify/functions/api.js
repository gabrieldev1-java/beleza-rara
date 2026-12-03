process.env.APP_ENV = 'production';

const serverless = require('serverless-http');
const app = require('../../server');
const db = require('../../src/db');

let inicializacao;
const executar = serverless(app);

exports.handler = async (event, context) => {
  if (!inicializacao) {
    inicializacao = db.iniciar({ configurarEstrutura: false }).catch(erro => {
      inicializacao = undefined;
      throw erro;
    });
  }

  await inicializacao;
  return executar(event, context);
};
