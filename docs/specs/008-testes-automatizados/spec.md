# 008 · Testes automatizados e CI

## Objetivo

Substituir a conferência apenas manual por uma suíte automatizada que proteja as regras de negócio contra regressões, executada localmente (`npm test`) e a cada push/pull request (GitHub Actions).

## User stories

- Como desenvolvedor, quero rodar um comando e saber se as regras de negócio continuam valendo depois de uma mudança.
- Como dupla, queremos que o GitHub recuse (sinalize) um pull request que quebre os testes ou os tipos.
- Como avaliador, quero ver quais regras (RN) estão cobertas e como os testes foram escritos.

## Regras de negócio cobertas

RN-01 a RN-19, em especial: RN-06 a RN-09 e RN-18 (visibilidade e permissões de treino), RN-12 (YouTube), RN-13 a RN-17 (execução, recorde, volume, frequência) e RN-19 (duplicação).

## Requisitos funcionais

- RF-01: Testes unitários das funções puras: cálculos de evolução, links do YouTube, regras de acesso a treinos, validação (Zod) e dia da semana no fuso de São Paulo.
- RF-02: Testes de integração das rotas com Supertest e PostgreSQL real de testes (`repz_test`): autenticação, vínculo, treinos, duplicação, execução e evolução.
- RF-03: O banco de testes é criado e migrado automaticamente (sem Docker obrigatório além do Postgres) e recusa rodar em banco cujo nome não termine em `_test`.
- RF-04: Cada teste de integração começa com o banco vazio e cria seus próprios dados pela API (isolamento).
- RF-05: Testes do frontend (Vitest) para `lib/format.ts` e `lib/api.ts`.
- RF-06: Workflow do GitHub Actions: backend (typecheck + testes com Postgres 16) e frontend (typecheck + testes + build).
- RF-07: Scripts `test`, `test:watch` e `test:coverage` em backend e frontend.

## Critérios de aceitação

- `npm test` no backend e no frontend termina com todos os testes passando.
- Quebrar de propósito uma regra (ex.: remover a checagem de aluno vinculado na duplicação) faz ao menos um teste falhar.
- O workflow roda em pull request e sinaliza falha em tipos, testes ou build.
- A cobertura do backend é medida (`npm run test:coverage`) e registrada na documentação, sem meta mínima.

## Fora de escopo

- Testes de ponta a ponta no navegador e testes de componentes React.
- Meta mínima de cobertura e bloqueio de merge por cobertura.
- Testes de carga e de segurança.
