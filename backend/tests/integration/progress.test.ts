import { beforeEach, describe, expect, it } from "vitest";
import { api, auth, createGlobalExercises, createUser, linkStudent, workoutItem } from "../helpers/api.js";
import { prisma, resetDatabase } from "../helpers/db.js";

beforeEach(resetDatabase);

/** Cria sessões finalizadas direto no banco, com datas controladas, para conferir os cálculos de evolução. */
async function setup() {
  const personal = await createUser("PERSONAL", "Carlos");
  const student = await createUser("STUDENT", "Maria");
  await linkStudent(personal, student);
  const [supino] = (await createGlobalExercises(["Supino reto"])) as [string];
  const workout = await api().post("/api/workouts").set(auth(personal)).send({ name: "Treino A", studentId: student.id, items: [workoutItem(supino)] });
  const workoutId = workout.body.id as string;
  const itemId = workout.body.days[0].items[0].id as string;

  const recent = (daysAgo: number) => new Date(Date.now() - daysAgo * 24 * 60 * 60 * 1000);
  const sessions = [
    { daysAgo: 14, weightKg: 60, reps: 10 },
    { daysAgo: 7, weightKg: 60, reps: 12 },
    { daysAgo: 1, weightKg: 65, reps: 8 },
  ];
  for (const { daysAgo, weightKg, reps } of sessions) {
    const finishedAt = recent(daysAgo);
    const session = await prisma.workoutSession.create({
      data: { studentId: student.id, workoutId, weekday: "MONDAY", startedAt: new Date(finishedAt.getTime() - 3_600_000), finishedAt },
    });
    await prisma.setLog.create({ data: { sessionId: session.id, workoutItemId: itemId, exerciseId: supino, setNumber: 1, weightKg, reps, completedAt: finishedAt } });
  }
  return { personal, student, supino };
}

describe("evolução do aluno (006)", () => {
  it("série temporal por exercício marca recorde e variação (RN-15)", async () => {
    const { student, supino } = await setup();
    const res = await api().get(`/api/progress/exercises/${supino}`).set(auth(student));
    expect(res.status).toBe(200);
    const points = res.body.points as { isPersonalRecord: boolean; maxWeightKg: number; volumeKg: number }[];
    expect(points.map((p) => p.maxWeightKg)).toEqual([60, 60, 65]);
    expect(points.map((p) => p.isPersonalRecord)).toEqual([false, false, true]);
    expect(points[2]?.volumeKg).toBe(65 * 8);
  });

  it("lista exercícios com histórico e frequência semanal com a janela completa (RN-17)", async () => {
    const { student, supino } = await setup();
    const list = await api().get("/api/progress/exercises").set(auth(student));
    expect(list.status).toBe(200);
    expect(JSON.stringify(list.body)).toContain(supino);

    const freq = await api().get("/api/progress/frequency").set(auth(student));
    expect(freq.status).toBe(200);
    const weeks = freq.body as { weekStart: string; sessions: number }[];
    expect(weeks).toHaveLength(8);
    expect(weeks.reduce((total, week) => total + week.sessions, 0)).toBe(3);
  });

  it("histórico de sessões é paginado e detalhável", async () => {
    const { student } = await setup();
    const history = await api().get("/api/progress/sessions").set(auth(student));
    expect(history.status).toBe(200);
    expect(history.body.total).toBe(3);
    const items = history.body.items as { id: string }[];
    expect(items).toHaveLength(3);

    const detail = await api().get(`/api/progress/sessions/${items[0]!.id}`).set(auth(student));
    expect(detail.status).toBe(200);
  });

  it("personal vê a visão geral do aluno vinculado; de aluno alheio recebe 404; aluno recebe 403", async () => {
    const { personal, student } = await setup();
    const stranger = await createUser("STUDENT");
    expect((await api().get(`/api/students/${student.id}/overview`).set(auth(personal))).status).toBe(200);
    expect((await api().get(`/api/students/${stranger.id}/overview`).set(auth(personal))).status).toBe(404);
    expect((await api().get(`/api/students/${student.id}/overview`).set(auth(student))).status).toBe(403);
  });
});
