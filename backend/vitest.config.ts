import { defineConfig } from "vitest/config";

import { TEST_DATABASE_URL } from "./tests/setup/test-env.ts";

// Banco exclusivo de testes (nunca o de desenvolvimento): o global-setup recria o schema a cada execução.

export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts"],
    globalSetup: ["tests/setup/global-setup.ts"],
    // Os testes de integração compartilham um único banco: um arquivo por vez.
    fileParallelism: false,
    testTimeout: 20_000,
    hookTimeout: 30_000,
    env: {
      NODE_ENV: "test",
      DATABASE_URL: TEST_DATABASE_URL,
      JWT_SECRET: "segredo-somente-para-testes-1234567890",
      JWT_EXPIRES_IN: "1h",
      FRONTEND_URL: "http://localhost:8080",
    },
    coverage: {
      provider: "v8",
      include: ["src/**/*.ts"],
      exclude: ["src/generated/**", "src/server.ts", "src/**/*.docs.ts", "src/docs/**"],
      reporter: ["text-summary", "html"],
    },
  },
});
