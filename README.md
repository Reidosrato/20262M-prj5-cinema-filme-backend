# API de Cinema

Backend para cadastro e consulta de filmes, salas e sessões. A API foi feita com NestJS, Prisma e MySQL. O Redis é usado no cache e na fila de relatórios.

## O que você precisa

- Node.js 22 ou mais novo e npm
- Acesso a um MySQL com as tabelas deste projeto
- Redis
- Postman para testar as rotas
- Docker Desktop com Docker Compose, se for usar Redis ou executar tudo em containers

## 1. Confira o MySQL

Este projeto espera encontrar as tabelas `filme`, `sala` e `sessao`, com a estrutura descrita em [`prisma/schema.prisma`](./prisma/schema.prisma). Use o banco já preparado para o projeto. **A inicialização abaixo não cria nem altera tabelas**: não rode `prisma db push` ou migrations nesse banco.

Se estiver usando MySQL Workbench, conecte ao servidor e confira os nomes das tabelas:

```sql
USE nome_do_banco;
SHOW TABLES;
DESCRIBE filme;
DESCRIBE sala;
DESCRIBE sessao;
```

Se as tabelas não existirem ou tiverem outra estrutura, pare e confirme com a pessoa responsável pelo banco antes de fazer qualquer alteração.

## 2. Configure e inicie a API

Na pasta do projeto, instale as dependências e crie seu `.env`:

```powershell
npm ci
Copy-Item .env.example .env
```

Edite o `.env` com os dados do MySQL:

```env
DATABASE_URL="mysql://usuario:senha@localhost:3306/nome_do_banco"
PORT=3000
REDIS_URL="redis://localhost:6379"
```

Se a senha do MySQL tiver caracteres como `@`, `:`, `/`, `#` ou `?`, codifique-os para URL antes de colocá-la em `DATABASE_URL`. Não compartilhe nem envie o `.env` ao Git: ele contém credenciais.

Gere o Prisma Client e confira o schema local:

```powershell
npm run prisma:generate
npx prisma validate
```

Esses comandos não alteram o MySQL. Para iniciar um Redis local pelo Docker:

```powershell
docker compose up -d redis
```

Com MySQL e Redis acessíveis, inicie a API:

```powershell
npm run start:dev
```

Por padrão, a API fica em `http://localhost:3000`.

## Executar API e Redis com Docker

O MySQL continua sendo o banco existente, fora do Compose. Se ele estiver instalado no mesmo computador, use `host.docker.internal` como host para que o container da API consiga acessá-lo.

No PowerShell:

```powershell
$env:DATABASE_URL = "mysql://usuario:senha@host.docker.internal:3306/nome_do_banco"
docker compose up --build -d
docker compose ps
```

O Compose sobe a API e o Redis. Aguarde os dois serviços ficarem saudáveis. Para acompanhar os logs:

```powershell
docker compose logs -f
```

Para parar os serviços:

```powershell
docker compose down
```

O volume do Redis é mantido ao parar os containers. O Compose não cria, migra nem atualiza as tabelas do MySQL.

## 3. Confira se a aplicação está pronta

No Postman, crie uma requisição:

```text
GET http://localhost:3000/health
```

Com as duas dependências disponíveis, a resposta inclui:

```json
{
  "status": "ok",
  "database": "up",
  "redis": "up"
}
```

Se o healthcheck falhar, confira a URL do MySQL e do Redis e veja os logs com `docker compose logs -f`.

## 4. Prepare o Postman

Crie um Environment no Postman com a variável:

| Variável | Valor inicial |
|---|---|
| `baseUrl` | `http://localhost:3000` |

Nas requisições com corpo, selecione **Body → raw → JSON**. Não é necessário configurar autenticação para as rotas atuais: autenticação JWT ainda não faz parte deste serviço.

Crie os registros nesta ordem: **filme, sala e sessão**. A sessão precisa referenciar IDs existentes de filme e sala.

### Filmes

**Cadastrar — `POST {{baseUrl}}/filmes`**

```json
{
  "titulo": "Meu filme",
  "sinopse": "Uma sinopse",
  "classificacao": "Livre",
  "duracaoMinutos": 110,
  "genero": "Drama",
  "idioma": "Português",
  "dataLancamento": "2026-01-15T00:00:00.000Z",
  "trailer": "https://example.com/trailer",
  "status": 1
}
```

Depois, use:

- `GET {{baseUrl}}/filmes` — listar filmes
- `GET {{baseUrl}}/filmes/{{filmeId}}` — consultar um filme
- `PATCH {{baseUrl}}/filmes/{{filmeId}}` — atualizar; envie apenas os campos que quer mudar
- `DELETE {{baseUrl}}/filmes/{{filmeId}}` — excluir

Para as rotas com `{{filmeId}}`, crie essa variável no Environment usando o `idFilme` retornado no cadastro.

### Salas

**Cadastrar — `POST {{baseUrl}}/salas`**

```json
{
  "nome": "Sala 1",
  "capacidade": 120,
  "tipoSala": "2D",
  "status": 1
}
```

`tipoSala` aceita `2D`, `3D` ou `IMAX`. As rotas de consulta, atualização e exclusão são:

- `GET {{baseUrl}}/salas`
- `GET {{baseUrl}}/salas/{{salaId}}`
- `PATCH {{baseUrl}}/salas/{{salaId}}`
- `DELETE {{baseUrl}}/salas/{{salaId}}`

Use o `idSala` retornado no cadastro para criar a variável `salaId`.

### Sessões

**Cadastrar — `POST {{baseUrl}}/sessoes`**

```json
{
  "filmeId": 1,
  "salaId": 1,
  "dataHoraInicio": "2026-01-15T19:00:00.000Z",
  "dataHoraFim": "2026-01-15T20:50:00.000Z",
  "status": 1
}
```

Troque `filmeId` e `salaId` pelos IDs cadastrados acima. As demais rotas são:

- `GET {{baseUrl}}/sessoes`
- `GET {{baseUrl}}/sessoes/{{sessaoId}}`
- `PATCH {{baseUrl}}/sessoes/{{sessaoId}}`
- `DELETE {{baseUrl}}/sessoes/{{sessaoId}}`

Guarde o `idSessao` retornado como `sessaoId`. Não é possível excluir um filme ou uma sala enquanto houver sessões vinculadas; exclua as sessões primeiro.

Os campos `status` devem ser números inteiros. As datas devem ser enviadas em formato de data/hora ISO, como nos exemplos.

## Cache e fila

### Cache

As respostas destas consultas são armazenadas no Redis por até 60 segundos:

- `GET /filmes` e `GET /filmes/:id`
- `GET /salas` e `GET /salas/:id`

Ao criar, editar ou excluir um filme ou uma sala, as chaves correspondentes são invalidadas. Para conferir no Redis depois de consultar os filmes:

```powershell
docker compose exec redis redis-cli --scan --pattern "catalogo:filmes:*"
docker compose exec redis redis-cli TTL catalogo:filmes:list
```

O TTL mostra quantos segundos faltam para a chave expirar.

### Fila de relatórios

**Enfileirar — `POST {{baseUrl}}/relatorios/sessoes`**

A resposta é `202 Accepted` e contém o `jobId`. Depois consulte o trabalho:

```text
GET {{baseUrl}}/relatorios/sessoes/{{jobId}}
```

Enquanto o relatório é processado, o estado pode ser `waiting` ou `active`. Quando estiver `completed`, a resposta traz o total de sessões e a quantidade por status. A fila tenta cada trabalho até três vezes; resultados concluídos ficam disponíveis por até uma hora.

O relatório consulta os dados que já estão no MySQL; não cria tabelas nem altera registros.

## Todas as rotas

| Método | Rota | O que faz |
|---|---|---|
| `GET` | `/health` | Verifica MySQL e Redis |
| `GET`, `POST` | `/filmes` | Listar ou cadastrar filmes |
| `GET`, `PATCH`, `DELETE` | `/filmes/:id` | Consultar, atualizar ou excluir filme |
| `GET`, `POST` | `/salas` | Listar ou cadastrar salas |
| `GET`, `PATCH`, `DELETE` | `/salas/:id` | Consultar, atualizar ou excluir sala |
| `GET`, `POST` | `/sessoes` | Listar ou cadastrar sessões |
| `GET`, `PATCH`, `DELETE` | `/sessoes/:id` | Consultar, atualizar ou excluir sessão |
| `POST` | `/relatorios/sessoes` | Enfileirar um resumo de sessões |
| `GET` | `/relatorios/sessoes/:jobId` | Consultar o trabalho e seu resultado |

## Testes e verificações

```powershell
npm test
npm run lint
npm run build
```

## Jenkins

O Jenkinsfile valida o projeto e constrói a imagem. O deploy é feito quando a pipeline roda na branch `main`. No Jenkins, configure uma credencial do tipo **Secret text** com o ID `cinema-database-url` e a URL completa do MySQL.
