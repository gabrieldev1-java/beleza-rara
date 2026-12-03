// `db` pode ser o pool ou uma conexão de transação (qualquer objeto com .query).
async function buscarValido(db, codigo, travar = false) {
  const [[cupom]] = await db.query(
    `SELECT id, codigo, percentual
       FROM cupom
      WHERE codigo = ? AND validade >= CURDATE() AND usos < limite_usos
      ${travar ? 'FOR UPDATE' : ''}`,
    [String(codigo || '').trim().toUpperCase()]
  );

  return cupom || null;
}

module.exports = { buscarValido };
