import { prisma } from "../../src/lib/prisma.js";

/** Esvazia todas as tabelas de dados (mantém o schema). Chamado antes de cada teste de integração. */
export async function resetDatabase() {
  await prisma.$executeRawUnsafe(
    'TRUNCATE TABLE "SetLog", "WorkoutSession", "WorkoutItem", "Workout", "Invite", "Exercise", "User" RESTART IDENTITY CASCADE',
  );
}

export { prisma };
