# 008 · Testes automatizados e CI — Plano

## Ferramentas

| Camada | Ferramenta | Motivo |
|---|---|---|
| Backend | Vitest + Supertest | Roda TypeScript ESM sem configuração extra; Supertest chama o `app` Express sem abrir porta (`app.ts` já exporta o app sem `listen`). |
| Banco | PostgreSQL real (`repz_test`) | As regras dependem de consultas, chaves estrangeiras e transações; mock de banco esconderia defeitos. |
| Frontend | Vitest (ambiente Node) | Testa funções puras e o cliente HTTP, sem custo de montar o navegador. |
| CI | GitHub Actions | O repositório já está no GitHub; serviço `postgres:16`. |

## Estrutura (backend)

```
backend/
├── vitest.config.ts          env de teste, global-setup, um arquivo por vez
├── tsconfig.test.json        tipos dos testes (npm run typecheck inclui)
└── tests/
    ├── setup/                global-setup (cria/recria o schema e aplica as migrations)
    ├── helpers/              api (usuários, vínculo, exercícios), db (limpeza)
    ├── unit/                 calculations, youtube, workouts.rules
    └── integration/          auth, links, workouts, duplicate, sessions, progress
```

## Decisões de implementação

- **Migrations por SQL**: o global-setup aplica `prisma/migrations/*/migration.sql` em ordem, em vez de chamar `prisma migrate`. Resultado: o mesmo schema real, sem depender dos binários do Prisma no CI e mais rápido.
- **Trava de segurança**: o setup só roda em banco cujo nome termina em `_test`, para nunca apagar o banco de desenvolvimento.
- **Isolamento**: `TRUNCATE ... CASCADE` antes de cada teste e `fileParallelism: false`, pois todos os arquivos compartilham um banco.
- **Dados pela API**: usuários, convites e treinos são criados pelas rotas reais (`/auth/register`, `/invites`, `/workouts`), de modo que os testes também exercitam o fluxo; só estados difíceis de produzir (sessões antigas, convite expirado) vão direto ao banco.
- **Variáveis de ambiente**: definidas em `vitest.config.ts` (`test.env`), sobrepondo o `.env` de desenvolvimento.
- **Sem meta de cobertura**: a cobertura é medida para análise, não é gate.
- **Execução no CI**: `TEST_DATABASE_URL` aponta para o serviço Postgres; o global-setup cria o banco `repz_test`.

## Como rodar localmente

```bash
docker compose up -d          # Postgres (o banco repz_test é criado automaticamente)
cd backend && npm test        # ou npm run test:coverage
cd ../frontend && npm test
```

Para usar outro servidor: `TEST_DATABASE_URL=postgresql://usuario:senha@host:5432/repz_test npm test`.
