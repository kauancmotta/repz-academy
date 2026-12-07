/** URL do banco exclusivo de testes (usada pelo vitest.config.ts e pelo global-setup). */
export const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ?? "postgresql://repz:repz@localhost:5432/repz_test?schema=public";
