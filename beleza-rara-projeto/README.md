# 🌿 Beleza Rara — Loja Virtual

Loja virtual de cosméticos capilares com catálogo, carrinho, cupom de desconto, checkout em etapas, pagamento por **Pix** (QR Code e copia e cola) e **cartão de crédito** (até 3x sem juros), além de um painel administrativo para pedidos, estoque e relatório de vendas.

> ⚠️ **Os pagamentos estão em modo simulado.** A aprovação do cartão e a confirmação do Pix são de mentira, para desenvolvimento e testes. Veja [Antes de vender de verdade](#antes-de-vender-de-verdade).

## Funcionalidades

**Loja (cliente)**
- Catálogo com filtro por categoria e indicação de estoque (em estoque, restam N, esgotado)
- Carrinho com controle de quantidade limitado ao estoque
- Cupom de desconto validado no servidor
- Checkout em 3 etapas: **Carrinho → Entrega → Pagamento**
- Preenchimento do endereço pelo CEP (ViaCEP)
- Pix com QR Code e código copia e cola (padrão BR Code do Banco Central)
- Cartão com validação de número, validade e CVV e escolha de parcelas
- Compra sem cadastro (cliente identificado pelo e-mail)
- Modo claro e escuro automáticos, layout responsivo

**Painel admin (`/admin.html`)**
- Pedidos: lista, forma de pagamento e mudança de status (cancelar devolve o estoque)
- Estoque: edição das quantidades, com destaque para estoque baixo (menos de 5)
- Relatório: pedidos e faturamento por dia

## Tecnologias

Node.js · Express 4 · MySQL 8 (`mysql2`) · Helmet · `qrcode` · `dotenv` · front-end em HTML, CSS e JavaScript puro (módulos ES, sem framework)

## Segurança

- Em produção, a aplicação exige `ADMIN_TOKEN` com pelo menos 32 caracteres, uma conta MySQL própria e `DB_SSL=true`. Não use a conta `root` nem compartilhe credenciais do banco.
- O usuário MySQL da aplicação deve ter somente permissões de leitura, inserção e atualização na base da loja. Importe o SQL com uma conta de administração antes de publicar.
- A aprovação simulada fica desativada em produção. O checkout e a geração de Pix permanecem bloqueados até a integração de um gateway real; os dados de cartão não são enviados nessa condição.
- A API aplica limite de 16 KB por corpo JSON, valida os campos recebidos e não armazena respostas em cache. Helmet e o Netlify configuram CSP, HSTS e outros cabeçalhos de proteção.
- No Netlify, os limites por IP são 120 chamadas de API por minuto, 20 chamadas administrativas por minuto e 5 tentativas de pedido por minuto.
- Rode `npm test` e `npm audit --omit=dev` antes de publicar.

## Requisitos

- [Node.js](https://nodejs.org) 18 ou superior
- [MySQL](https://dev.mysql.com/downloads/mysql/) 8 rodando na sua máquina (ou XAMPP/MariaDB com o módulo MySQL ligado)

## Como rodar

```bash
# 1. Instale as dependências
npm install

# 2. Crie o arquivo de configuração
cp .env.example .env        # no Windows (CMD): copy .env.example .env

# 3. Edite o .env com a senha do seu MySQL, o token do admin e a chave Pix

# 4. Inicie
npm start
```

O servidor cria o banco `beleza_rara`, as tabelas e os produtos de exemplo na primeira execução. Depois é só abrir:

- **Loja:** http://localhost:3000
- **Painel admin:** http://localhost:3000/admin.html (informe o `ADMIN_TOKEN` do `.env`)

Para reiniciar automaticamente ao salvar arquivos durante o desenvolvimento: `npm run dev`.

## Publicar no Netlify

O site é publicado como conteúdo estático e a API roda em uma Netlify Function. Como as funções não acessam o MySQL da sua máquina, use um banco MySQL hospedado e acessível pela internet.

1. Crie uma base de dados chamada `beleza_rara` no seu provedor MySQL e importe `database/beleza_rara.sql` com essa base selecionada. O arquivo cria as tabelas e insere os produtos de exemplo.
2. Envie este projeto para um repositório Git e conecte-o ao Netlify. O arquivo `netlify.toml` já define `public` como pasta publicada, `netlify/functions` como pasta das funções e encaminha `/api/*` para a API.
3. No Netlify, cadastre para o escopo **Functions** `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASS`, `DB_NAME`, `DB_SSL=true` e um `ADMIN_TOKEN` aleatório com pelo menos 32 caracteres. Use uma conta MySQL exclusiva para a loja, sem privilégios de administrador. Use também `PIX_CHAVE`, `PIX_NOME` e `PIX_CIDADE` se for configurar o Pix.
4. Em produção, o checkout fica bloqueado por padrão. Para uma demonstração temporária, cadastre PAGAMENTO_TESTE_EM_PRODUCAO=true na Netlify e publique novamente. Pix e cartão serão apenas simulados: o QR usa uma chave fictícia, não ocorre cobrança e o estoque não é reduzido. Os pedidos de teste ficam salvos no painel como pagos; remova a variável depois do teste. Não use dados reais de cartão nem pague o QR.
5. Faça o deploy. O Netlify não executa a criação das tabelas nem os dados de exemplo automaticamente; importe o SQL antes de publicar.

Não envie o arquivo `.env` ao repositório. No Netlify, configure os mesmos valores pela área de variáveis de ambiente e faça um novo deploy após alterá-los.

## Configuração (`.env`)

| Variável | Descrição | Padrão |
|---|---|---|
| `DB_HOST` | Endereço do MySQL | `localhost` |
| `DB_PORT` | Porta do MySQL | `3306` |
| `DB_USER` | Usuário do MySQL | `root` |
| `DB_PASS` | Senha do MySQL | (vazia) |
| `DB_NAME` | Nome da base de dados | `beleza_rara` |
| `DB_SSL` | `true` ativa TLS se o provedor exigir conexão criptografada | `false` |
| `ADMIN_TOKEN` | Token de acesso ao painel admin. Em produção, use um valor aleatório com 32 caracteres ou mais. | `admin123` apenas local |
| `PIX_CHAVE` | Sua chave Pix (e-mail, CPF/CNPJ, telefone ou chave aleatória). Também aceita o código "copia e cola" completo, do qual o sistema extrai chave, nome e cidade. | (vazia = QR de demonstração) |
| `PIX_NOME` | Nome do recebedor no Pix | `Beleza Rara Cosmeticos` |
| `PIX_CIDADE` | Cidade do recebedor no Pix | `Recife` |
| `PAGAMENTO_SIMULADO` | Ativa simulação apenas fora de produção | `true` local |
| `PAGAMENTO_TESTE_EM_PRODUCAO` | Libera temporariamente o checkout simulado em produção; não processa pagamentos reais | `false` |
| `PORT` | Porta do servidor | `3000` |

Depois de alterar o `.env`, reinicie o servidor.

## Como testar

| O que testar | Como |
|---|---|
| Cupom | Use `BELA10` (10% de desconto, válido até 31/12/2026) |
| Frete grátis | Chegue a R$ 150,00 ou mais em produtos |
| Pix | Escolha Pix, finalize e use o botão **Já paguei (simulação)** |
| Cartão aprovado | `4111 1111 1111 1111`, validade futura (ex.: `12/30`), CVV `123` |
| Cartão recusado | `4111 1111 0002 0000` (final `0000` é recusado de propósito) |

## Estrutura do projeto

```
├── server.js                 # Inicia o servidor e monta as rotas
├── netlify.toml              # Publicação estática, função e encaminhamento da API
├── netlify/functions/api.js  # Adaptador da API Express para Netlify
├── database/
│   └── beleza_rara.sql       # Tabelas e dados de exemplo
├── src/
│   ├── config.js             # Variáveis de ambiente e regras comerciais
│   ├── db.js                 # Conexão MySQL e helper de transação
│   ├── seed.js               # Produtos e cupom de exemplo
│   ├── routes/               # publico, pedidos, pagamentos, admin
│   ├── services/             # Regras: pedidos, pagamentos (Pix/cartão), cupons
│   └── utils/                # Erros e gerador de Pix (BR Code)
└── public/
    ├── index.html            # Loja
    ├── admin.html            # Painel admin
    ├── css/                  # base (compartilhado), loja, admin
    ├── js/                   # catalogo, carrinho, checkout, estado, api, admin...
    └── imagens/              # Fotos dos produtos
```

## Regras comerciais

Ficam em `src/config.js` (chave `loja`) e o front-end lê de `/api/config`:

- **Frete:** R$ 20,00. Grátis com R$ 150,00 ou mais em produtos (antes dos descontos)
- **Pix:** 5% de desconto sobre o valor dos produtos já com cupom (não incide no frete)
- **Cartão:** até 3x sem juros
- **Estoque:** baixado quando o pedido é criado e devolvido ao cancelar
- **Preços:** o servidor sempre recalcula tudo, e os valores da tela são só informativos

## API

| Método e rota | Função | Acesso |
|---|---|---|
| `GET /api/config` | Regras comerciais | Público |
| `GET /api/produtos` | Produtos e variações | Público |
| `GET /api/cupons/:codigo` | Valida um cupom | Público |
| `POST /api/pedidos` | Cria o pedido (Pix ou cartão) | Público |
| `GET /api/pagamentos/:pedido/pix` | QR Code e copia e cola | Público |
| `POST /api/pagamentos/:pedido/pix/confirmar` | Confirmação simulada | Só com `PAGAMENTO_SIMULADO=true` |
| `GET /api/admin/pedidos` | Lista pedidos | Admin |
| `PATCH /api/admin/pedidos/:id/status` | Altera status | Admin |
| `GET /api/admin/estoque` | Lista estoque | Admin |
| `PATCH /api/admin/estoque/:id` | Altera estoque | Admin |
| `POST /api/admin/produtos` | Cadastra produto | Admin |
| `GET /api/admin/relatorio` | Vendas por dia | Admin |

As rotas de admin exigem o cabeçalho `x-token` com o valor de `ADMIN_TOKEN` (o painel envia isso sozinho).

## Antes de vender de verdade

1. **Integre um gateway de pagamento** (Mercado Pago, Pagar.me, Stripe...). Troque a autorização simulada em `src/services/pagamentos.js` e confirme o Pix por webhook. Depois defina `PAGAMENTO_SIMULADO=false`.
2. **Cartão:** com gateway, use um token gerado no navegador para o número do cartão não passar pelo seu servidor.
3. **Troque o `ADMIN_TOKEN`** por um valor longo e aleatório.
4. **Defina `PIX_CHAVE`** com a sua chave real e teste um pagamento de valor baixo.
5. **Publique com HTTPS.**
6. **Pedidos Pix não pagos** mantêm o estoque reservado até serem cancelados no painel. Ainda não há expiração automática.
7. **Cupom `BELA10`** vence em 31/12/2026. Ajuste em `src/seed.js` (ou direto no banco).
8. **LGPD:** publique política de privacidade e faça backup do banco.

## Solução de problemas

| Sintoma | Causa provável |
|---|---|
| `Erro ao iniciar servidor: ECONNREFUSED` (ou mensagem vazia) | O MySQL não está rodando. Inicie o serviço (`services.msc` → MySQL). Se persistir, tente `DB_HOST=127.0.0.1`. |
| `ER_ACCESS_DENIED_ERROR` | Usuário ou senha do MySQL errados no `.env` (`DB_USER`, `DB_PASS`). |
| App do banco diz que o QR não é Pix | `PIX_CHAVE` incorreta ou servidor não reiniciado após editar o `.env`. Confira a linha `Pix: chave ...` no terminal ao iniciar. |
| Painel admin mostra "Não autorizado" | Token digitado diferente do `ADMIN_TOKEN` do `.env`. |
| Produto sem foto | Falta o arquivo em `public/imagens/` ou o campo `imagem_url` do produto. A loja mostra 🌿 no lugar. |

## Banco de dados

Tabelas: `cliente`, `endereco`, `categoria`, `produto`, `variacao` (tamanho, preço, estoque), `cupom`, `pedido`, `item_pedido` (preço congelado na compra) e `pagamento`. Localmente, o servidor cria a base e carrega `database/beleza_rara.sql` se a tabela `produto` ainda não existir. No Netlify, selecione a base remota e importe o arquivo SQL antes do primeiro deploy.
