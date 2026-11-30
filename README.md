# API de Cinema

Backend do projeto de cinema da disciplina. A API gerencia filmes, salas e sessões usando NestJS, Prisma e MySQL.

## Requisitos

Você vai precisar de:

- Node.js 22 ou mais novo
- npm
- MySQL
- Redis
- Docker e Docker Compose, caso queira executar em containers

## Executando localmente

Instale as dependências:

```bash
npm ci
```

Copie o arquivo de exemplo e configure as URLs do MySQL e do Redis:

```powershell
Copy-Item .env.example .env
```

Exemplo:

```env
DATABASE_URL="mysql://usuario:senha@localhost:3306/cinema"
PORT=3000
REDIS_URL="redis://localhost:6379"
```

Com o arquivo `.env` configurado, inicie o Redis pelo Compose:

```bash
docker compose up -d redis
```

Com o MySQL e o Redis disponíveis, gere o Prisma Client e crie as tabelas:

```bash
npm run prisma:generate
npx prisma db push
```

Depois execute:

```bash
npm run start:dev
```

A aplicação fica disponível em `http://localhost:3000`.

Não envie o arquivo `.env` para o repositório. Ele pode conter a senha do banco.

## Docker

O banco precisa ser acessível pelo container. Para usar MySQL no próprio computador, normalmente o endereço `localhost` não vai funcionar dentro do Docker; use `host.docker.internal`.

```powershell
$env:DATABASE_URL = "mysql://usuario:senha@host-do-mysql:3306/cinema"
docker compose up --build
```

O Compose também inicia o Redis. Ele não cria nem atualiza as tabelas do MySQL.

## Cache e fila

O Redis é usado para cache e para a fila de relatórios. Não foi necessário alterar o schema do MySQL.

As consultas `GET /filmes`, `GET /filmes/:id`, `GET /salas` e `GET /salas/:id` usam cache por 60 segundos. Quando um filme ou sala é criado, atualizado ou excluído, as chaves correspondentes são invalidadas para que a próxima consulta busque os dados atuais no MySQL.

Para gerar um resumo das sessões em segundo plano, envie:

```text
POST /relatorios/sessoes
```

A API responde `202 Accepted` com o identificador do trabalho. Consulte o andamento ou o resultado usando:

```text
GET /relatorios/sessoes/:jobId
```

Quando termina, a consulta retorna o total de sessões e a quantidade por status. A fila usa BullMQ sobre Redis e tenta cada trabalho até três vezes. Resultados concluídos ficam disponíveis por até uma hora; trabalhos com falha, por até um dia.

Se o Redis ficar indisponível, as consultas com cache continuam buscando os dados no MySQL e registram o problema no log. A fila não consegue processar novos relatórios nesse período, e `/health` sinaliza a indisponibilidade.

## Testes e verificações

```bash
npm test
npm run lint
npm run build
```

Há um endpoint de healthcheck em:

```text
GET /health
```

Ele verifica a conexão com o MySQL e o Redis. Responde com HTTP 200 quando ambos estão disponíveis.

## Endpoints

### Filmes

- `GET /filmes`
- `GET /filmes/:id`
- `POST /filmes`
- `PATCH /filmes/:id`
- `DELETE /filmes/:id`

### Salas

- `GET /salas`
- `GET /salas/:id`
- `POST /salas`
- `PATCH /salas/:id`
- `DELETE /salas/:id`

### Sessões

- `GET /sessoes`
- `GET /sessoes/:id`
- `POST /sessoes`
- `PATCH /sessoes/:id`
- `DELETE /sessoes/:id`

### Relatórios

- `POST /relatorios/sessoes` — coloca a geração do resumo na fila e retorna um `jobId`
- `GET /relatorios/sessoes/:jobId` — consulta o status ou o resultado do trabalho

## Exemplos

No cadastro de filme:

```powershell
curl.exe -X POST http://localhost:3000/filmes `
  -H "Content-Type: application/json" `
  -d '{"titulo":"Meu filme","sinopse":"Uma sinopse","classificacao":"Livre","duracaoMinutos":110,"genero":"Drama","idioma":"Português","dataLancamento":"2026-01-15T00:00:00.000Z","trailer":"https://example.com/trailer","status":1}'
```

Para cadastrar uma sala:

```powershell
curl.exe -X POST http://localhost:3000/salas `
  -H "Content-Type: application/json" `
  -d '{"nome":"Sala 1","capacidade":120,"tipoSala":"2D","status":1}'
```

Para cadastrar uma sessão, use os IDs existentes de um filme e de uma sala:

```powershell
curl.exe -X POST http://localhost:3000/sessoes `
  -H "Content-Type: application/json" `
  -d '{"filmeId":1,"salaId":1,"dataHoraInicio":"2026-01-15T19:00:00.000Z","dataHoraFim":"2026-01-15T20:50:00.000Z","status":1}'
```

Os tipos de sala aceitos são `2D`, `3D` e `IMAX`. Não é possível apagar um filme ou uma sala enquanto houver sessões usando esse registro.

## Jenkins

O Jenkinsfile faz a validação do projeto em branches abertas e cria a imagem Docker. O deploy acontece quando a pipeline roda na branch `main`.

No Jenkins, é necessário criar uma credencial do tipo Secret text com o ID `cinema-database-url`. O valor deve ser a URL completa do banco MySQL usada em produção.
