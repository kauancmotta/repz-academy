import request from "supertest";
import { app } from "../../src/app.js";
import { prisma } from "./db.js";

export const api = () => request(app);

export type Role = "PERSONAL" | "STUDENT";

export interface TestUser {
  id: string;
  token: string;
  email: string;
}

let counter = 0;

/** Cadastra um usuário pela API (exercita o fluxo real de /auth/register) e devolve id e token. */
export async function createUser(role: Role, name = role === "PERSONAL" ? "Personal Teste" : "Aluno Teste"): Promise<TestUser> {
  counter += 1;
  const email = `${role.toLowerCase()}${counter}@teste.repz.app`;
  const response = await api().post("/api/auth/register").send({ name, email, password: "senha12345", role });
  if (response.status !== 201) throw new Error(`Falha ao criar usuário: ${response.status} ${JSON.stringify(response.body)}`);
  return { id: response.body.user.id, token: response.body.token, email };
}

export const auth = (user: TestUser) => ({ Authorization: `Bearer ${user.token}` });

/** Vincula o aluno ao personal pelo fluxo real: o personal gera o convite e o aluno resgata. */
export async function linkStudent(personal: TestUser, student: TestUser): Promise<void> {
  const invite = await api().post("/api/invites").set(auth(personal));
  if (invite.status !== 201) throw new Error(`Falha ao criar convite: ${JSON.stringify(invite.body)}`);
  const redeem = await api().post("/api/invites/redeem").set(auth(student)).send({ code: invite.body.code });
  if (redeem.status !== 200) throw new Error(`Falha ao resgatar convite: ${JSON.stringify(redeem.body)}`);
}

/** Cria exercícios globais (como o seed) e devolve seus ids. */
export async function createGlobalExercises(names: string[] = ["Supino reto", "Agachamento", "Remada curvada"]) {
  const created = await Promise.all(
    names.map((name, index) =>
      prisma.exercise.create({ data: { name, muscleGroup: (["CHEST", "LEGS", "BACK"] as const)[index % 3]! } }),
    ),
  );
  return created.map((exercise) => exercise.id);
}

export interface ItemOverrides {
  weekday?: string;
  order?: number;
  sets?: number;
  targetReps?: number;
  restSeconds?: number;
  notes?: string;
}

export const workoutItem = (exerciseId: string, overrides: ItemOverrides = {}) => ({
  exerciseId,
  weekday: "MONDAY",
  order: 1,
  sets: 3,
  targetReps: 10,
  ...overrides,
});
