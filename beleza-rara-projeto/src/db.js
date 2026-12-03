const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const { banco } = require('./config');

const ARQUIVO_SQL = path.join(__dirname, '..', 'database', 'beleza_rara.sql');
const { database, ...conexao } = banco;

if (!/^[a-zA-Z0-9_]+$/.test(database)) {
  throw new Error('DB_NAME deve conter apenas letras, números e sublinhado.');
}

let pool;

// Prepara o banco localmente quando solicitado e abre o pool de conexões.
async function iniciar({ configurarEstrutura = true } = {}) {
  if (configurarEstrutura) {
    const con = await mysql.createConnection({ ...conexao, multipleStatements: true });

    try {
      await con.query(`CREATE DATABASE IF NOT EXISTS \`${database}\` CHARACTER SET utf8mb4`);
      await con.query(`USE \`${database}\``);

      const [tabelas] = await con.query("SHOW TABLES LIKE 'produto'");

      if (tabelas.length === 0) {
        if (!fs.existsSync(ARQUIVO_SQL)) {
          throw new Error('Arquivo database/beleza_rara.sql não encontrado.');
        }
        await con.query(fs.readFileSync(ARQUIVO_SQL, 'utf8'));
      }
    } finally {
      await con.end();
    }
  }

  pool = mysql.createPool({
    ...conexao,
    database,
    waitForConnections: true,
    connectionLimit: process.env.NETLIFY?.toLowerCase() === 'true' ? 2 : 10,
    queueLimit: 100,
    connectTimeout: 10000,
    enableKeepAlive: true
  });
}

const query = (...args) => pool.query(...args);

// Executa `fn(con)` dentro de uma transação (commit automático, rollback em erro).
async function transacao(fn) {
  const con = await pool.getConnection();

  try {
    await con.beginTransaction();
    const resultado = await fn(con);
    await con.commit();
    return resultado;
  } catch (e) {
    await con.rollback();
    throw e;
  } finally {
    con.release();
  }
}

module.exports = { iniciar, query, transacao };
