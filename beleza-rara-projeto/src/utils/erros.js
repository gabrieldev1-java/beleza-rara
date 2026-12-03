// Erro previsível (validação, regra de negócio): vira resposta JSON com o status indicado.
class ErroNegocio extends Error {
  constructor(mensagem, status = 400) {
    super(mensagem);
    this.status = status;
  }
}

// Encapsula handlers async para que erros cheguem ao middleware de erros.
const rota = fn => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);

function tratarErros(err, req, res, _next) {
  if (err instanceof ErroNegocio) {
    return res.status(err.status).json({ erro: err.message });
  }

  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ erro: 'JSON inválido.' });
  }

  if (err.type === 'entity.too.large') {
    return res.status(413).json({ erro: 'A requisição excede o tamanho permitido.' });
  }

  console.error('Erro interno da API:', {
    nome: err.name,
    codigo: err.code,
    metodo: req.method,
    rota: req.path
  });
  res.status(500).json({ erro: 'Erro interno do servidor.' });
}

module.exports = { ErroNegocio, rota, tratarErros };
