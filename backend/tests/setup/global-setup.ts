import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import pg from "pg";
import { TEST_DATABASE_URL } from "./test-env.js";

/** Cria o banco de testes se ainda não existir (usa o banco administrativo "postgres" do mesmo servidor). */
async function ensureDatabase(url: string, database: string) {
  const adminUrl = new URL(url);
  adminUrl.pathname = "/postgres";
  const admin = new pg.Client({ connectionString: adminUrl.toString() });
  await admin.connect();
  try {
    const { rowCount } = await admin.query("SELECT 1 FROM pg_database WHERE datname = $1", [database]);
    if (!rowCount) await admin.query(`CREATE DATABASE "${database}"`);
  } finally {
    await admin.end();
  }
}

/**
 * Prepara o banco de testes uma vez por execução: recria o schema `public` e aplica as migrations
 * (arquivos SQL de prisma/migrations, em ordem). Assim os testes rodam no mesmo schema real,
 * sem depender do `prisma migrate` nem de Docker.
 */
export default async function setup() {
  const url = TEST_DATABASE_URL;

  // Trava de segurança: nunca apagar um banco que não seja de testes.
  const database = new URL(url).pathname.replace("/", "");
  if (!database.endsWith("_test")) {
    throw new Error(`Recusando preparar o banco "${database}": o nome de um banco de testes deve terminar em _test.`);
  }

  await ensureDatabase(url, database);

  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    await client.query("DROP SCHEMA IF EXISTS public CASCADE");
    await client.query("CREATE SCHEMA public");

    const migrationsDir = join(process.cwd(), "prisma", "migrations");
    const folders = readdirSync(migrationsDir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort();

    for (const folder of folders) {
      await client.query(readFileSync(join(migrationsDir, folder, "migration.sql"), "utf8"));
    }
  } finally {
    await client.end();
  }
}
