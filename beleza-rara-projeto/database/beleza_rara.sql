-- Beleza Rara Cosméticos | MySQL 8

CREATE TABLE cliente (
  id INT AUTO_INCREMENT PRIMARY KEY,
  nome VARCHAR(100) NOT NULL,
  email VARCHAR(120) NOT NULL UNIQUE,
  senha_hash VARCHAR(255),            -- NULL = compra como visitante
  telefone VARCHAR(20),
  criado_em DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE endereco (
  id INT AUTO_INCREMENT PRIMARY KEY,
  cliente_id INT NOT NULL,
  cep CHAR(8) NOT NULL,
  rua VARCHAR(120) NOT NULL,
  numero VARCHAR(10) NOT NULL,
  complemento VARCHAR(60),
  bairro VARCHAR(60) NOT NULL,
  cidade VARCHAR(60) NOT NULL,
  uf CHAR(2) NOT NULL,
  FOREIGN KEY (cliente_id) REFERENCES cliente(id)
);

CREATE TABLE categoria (
  id INT AUTO_INCREMENT PRIMARY KEY,
  nome VARCHAR(60) NOT NULL UNIQUE
);

CREATE TABLE produto (
  id INT AUTO_INCREMENT PRIMARY KEY,
  categoria_id INT NOT NULL,
  nome VARCHAR(120) NOT NULL,
  descricao TEXT,
  imagem_url VARCHAR(255),
  ativo BOOLEAN DEFAULT TRUE,
  FOREIGN KEY (categoria_id) REFERENCES categoria(id)
);

CREATE TABLE variacao (
  id INT AUTO_INCREMENT PRIMARY KEY,
  produto_id INT NOT NULL,
  tamanho VARCHAR(20) NOT NULL,       -- ex.: 300ml
  preco DECIMAL(10,2) NOT NULL CHECK (preco > 0),
  estoque INT NOT NULL DEFAULT 0 CHECK (estoque >= 0),  -- RN01
  FOREIGN KEY (produto_id) REFERENCES produto(id)
);

CREATE TABLE cupom (
  id INT AUTO_INCREMENT PRIMARY KEY,
  codigo VARCHAR(20) NOT NULL UNIQUE,
  percentual DECIMAL(5,2) NOT NULL,
  validade DATE NOT NULL,
  limite_usos INT NOT NULL,
  usos INT NOT NULL DEFAULT 0
);

CREATE TABLE pedido (
  id INT AUTO_INCREMENT PRIMARY KEY,
  cliente_id INT NOT NULL,
  endereco_id INT NOT NULL,
  cupom_id INT NULL,
  status ENUM('AGUARDANDO_PAGAMENTO','PAGO','SEPARANDO','ENVIADO','ENTREGUE','CANCELADO')
         NOT NULL DEFAULT 'AGUARDANDO_PAGAMENTO',   -- RN05
  subtotal DECIMAL(10,2) NOT NULL,
  desconto DECIMAL(10,2) NOT NULL DEFAULT 0,
  frete DECIMAL(10,2) NOT NULL DEFAULT 0,
  total DECIMAL(10,2) NOT NULL,
  criado_em DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (cliente_id) REFERENCES cliente(id),
  FOREIGN KEY (endereco_id) REFERENCES endereco(id),
  FOREIGN KEY (cupom_id) REFERENCES cupom(id)
);

CREATE TABLE item_pedido (
  pedido_id INT NOT NULL,
  variacao_id INT NOT NULL,
  quantidade INT NOT NULL CHECK (quantidade > 0),
  preco_unitario DECIMAL(10,2) NOT NULL,   -- preço congelado na compra
  PRIMARY KEY (pedido_id, variacao_id),
  FOREIGN KEY (pedido_id) REFERENCES pedido(id),
  FOREIGN KEY (variacao_id) REFERENCES variacao(id)
);

CREATE TABLE pagamento (
  id INT AUTO_INCREMENT PRIMARY KEY,
  pedido_id INT NOT NULL UNIQUE,
  forma ENUM('PIX','CARTAO','BOLETO') NOT NULL,
  parcelas TINYINT NOT NULL DEFAULT 1,
  valor DECIMAL(10,2) NOT NULL,
  pago_em DATETIME NULL,
  FOREIGN KEY (pedido_id) REFERENCES pedido(id)
);

-- Dados de exemplo
INSERT INTO categoria (nome) VALUES ('Shampoo'),('Condicionador'),('Máscara'),('Finalizador'),('Kits');
INSERT INTO produto (categoria_id,nome,descricao) VALUES
 (1,'Shampoo Cachos Vivos','Limpeza suave para cabelos cacheados'),
 (3,'Máscara Hidratação Profunda','Hidratação intensa'),
 (4,'Leave-in Definição','Define e controla o frizz');
INSERT INTO variacao (produto_id,tamanho,preco,estoque) VALUES
 (1,'300ml',39.90,30),(1,'500ml',59.90,20),(2,'250g',64.90,15),(3,'200ml',44.90,25);
INSERT INTO cupom (codigo,percentual,validade,limite_usos) VALUES ('BELA10',10,'2026-12-31',100);

-- Consulta: vendas por dia (RF13)
SELECT DATE(criado_em) dia, COUNT(*) pedidos, SUM(total) faturamento
FROM pedido WHERE status <> 'CANCELADO' GROUP BY DATE(criado_em);

-- Consulta: estoque baixo (RF11)
SELECT p.nome, v.tamanho, v.estoque FROM variacao v
JOIN produto p ON p.id = v.produto_id WHERE v.estoque < 5;
