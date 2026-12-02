import { beforeEach, describe, expect, it } from "vitest";
import { api, auth, createGlobalExercises, createUser, linkStudent, workoutItem, type TestUser } from "../helpers/api.js";
import { prisma, resetDatabase } from "../helpers/db.js";

beforeEach(resetDatabase);

async function setup() {
  const personal = await createUser("PERSONAL", "Carlos");
  const maria = await createUser("STUDENT", "Maria");
  const joao = await createUser("STUDENT", "João");
  await linkStudent(personal, maria);
  await linkStudent(personal, joao);
  const [supino, agachamento] = (await createGlobalExercises()) as [string, string, string];

  const original = await api()
    .post("/api/workouts")
    .set(auth(personal))
    .send({
      name: "Treino A",
      studentId: maria.id,
      items: [
        workoutItem(supino, { weekday: "MONDAY", order: 1, sets: 4, targetReps: 8, restSeconds: 90, notes: "Controlar a descida" }),
        workoutItem(agachamento, { weekday: "THURSDAY", order: 1 }),
      ],
    });
  return { personal, maria, joao, supino, original: original.body as { id: string } };
}

const duplicate = (user: TestUser, id: string, body?: object) =>
  api().post(`/api/workouts/${id}/duplicate`).set(auth(user)).send(body);

describe("POST /workouts/:id/duplicate (007, RN-19)", () => {
  it("sem corpo: cria '<nome> (cópia)' para o mesmo aluno, com todos os campos dos itens", async () => {
    const { personal, maria, original } = await setup();
    const res = await api().post(`/api/workouts/${original.id}/duplicate`).set(auth(personal));

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ name: "Treino A (cópia)", studentId: maria.id, authorId: personal.id, archived: false, readOnly: false });
    expect(res.body.id).not.toBe(original.id);

    const monday = res.body.days.find((d: { weekday: string }) => d.weekday === "MONDAY");
    expect(monday.items[0]).toMatchObject({ sets: 4, targetReps: 8, restSeconds: 90, notes: "Controlar a descida" });
    expect(res.body.days.map((d: { weekday: string }) => d.weekday)).toEqual(["MONDAY", "THURSDAY"]);
  });

  it("não altera o original e gera itens novos (ids diferentes)", async () => {
    const { personal, original } = await setup();
    const before = await api().get(`/api/workouts/${original.id}`).set(auth(personal));
    const copy = await duplicate(personal, original.id);
    const after = await api().get(`/api/workouts/${original.id}`).set(auth(personal));

    expect(after.body).toEqual(before.body);
    const originalItemIds = before.body.days.flatMap((d: { items: { id: string }[] }) => d.items.map((i) => i.id));
    const copyItemIds = copy.body.days.flatMap((d: { items: { id: string }[] }) => d.items.map((i) => i.id));
    expect(copyItemIds).toHaveLength(originalItemIds.length);
    expect(copyItemIds.some((id: string) => originalItemIds.includes(id))).toBe(false);
  });

  it("aceita nome personalizado", async () => {
    const { personal, original } = await setup();
    const res = await duplicate(personal, original.id, { name: "  Fase 2  " });
    expect(res.status).toBe(201);
    expect(res.body.name).toBe("Fase 2");
  });

  it("personal reaproveita o modelo para outro aluno vinculado", async () => {
    const { personal, joao, original } = await setup();
    const res = await duplicate(personal, original.id, { studentId: joao.id });
    expect(res.status).toBe(201);
    expect(res.body.studentId).toBe(joao.id);

    const list = await api().get("/api/workouts").query({ studentId: joao.id }).set(auth(personal));
    expect(list.body.map((w: { id: string }) => w.id)).toEqual([res.body.id]);
    const asJoao = await api().get(`/api/workouts/${res.body.id}`).set(auth(joao));
    expect(asJoao.status).toBe(200);
  });

  it("recusa destino que não seja aluno vinculado (404)", async () => {
    const { personal, original } = await setup();
    const stranger = await createUser("STUDENT");
    const res = await duplicate(personal, original.id, { studentId: stranger.id });
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe("STUDENT_NOT_FOUND");
  });

  it("limita o nome padrão a 100 caracteres", async () => {
    const { personal, maria, supino } = await setup();
    const longName = "N".repeat(100);
    const source = await api().post("/api/workouts").set(auth(personal)).send({ name: longName, studentId: maria.id, items: [workoutItem(supino)] });
    const res = await duplicate(personal, source.body.id);
    expect(res.status).toBe(201);
    expect(res.body.name).toHaveLength(100);
    expect(res.body.name.endsWith(" (cópia)")).toBe(true);
  });

  it("copia a partir de treino arquivado e a cópia nasce ativa", async () => {
    const { personal, original } = await setup();
    await api().patch(`/api/workouts/${original.id}/archive`).set(auth(personal)).expect(200);
    const res = await duplicate(personal, original.id);
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ archived: false, archivedAt: null });
  });

  it("não copia sessões nem histórico do original", async () => {
    const { personal, maria, original } = await setup();
    await prisma.workoutSession.create({ data: { studentId: maria.id, workoutId: original.id, weekday: "MONDAY", finishedAt: new Date() } });
    const copy = await duplicate(personal, original.id);
    expect(await prisma.workoutSession.count({ where: { workoutId: copy.body.id } })).toBe(0);
  });

  it("aluno com personal não duplica (403)", async () => {
    const { maria, original } = await setup();
    const res = await duplicate(maria, original.id);
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe("STUDENT_HAS_PERSONAL");
  });

  it("aluno sem personal duplica o próprio treino, mesmo arquivado, ignorando studentId", async () => {
    const free = await createUser("STUDENT", "Livre");
    const other = await createUser("STUDENT");
    const [supino] = await createGlobalExercises(["Supino"]);
    const own = await api().post("/api/workouts").set(auth(free)).send({ name: "Meu treino", items: [workoutItem(supino!)] });
    await api().patch(`/api/workouts/${own.body.id}/archive`).set(auth(free)).expect(200);

    const res = await duplicate(free, own.body.id, { studentId: other.id });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ studentId: free.id, authorId: free.id, name: "Meu treino (cópia)", archived: false });
  });

  it("outro personal e outro aluno recebem 404; sem token recebe 401", async () => {
    const { original } = await setup();
    const otherPersonal = await createUser("PERSONAL");
    const otherStudent = await createUser("STUDENT");
    for (const user of [otherPersonal, otherStudent]) {
      const res = await duplicate(user, original.id);
      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe("WORKOUT_NOT_FOUND");
    }
    expect((await api().post(`/api/workouts/${original.id}/duplicate`)).status).toBe(401);
  });

  it("valida o corpo e o identificador (400)", async () => {
    const { personal, original } = await setup();
    expect((await duplicate(personal, original.id, { name: "A" })).status).toBe(400);
    expect((await duplicate(personal, original.id, { studentId: "xyz" })).status).toBe(400);
    expect((await duplicate(personal, "nao-e-uuid")).status).toBe(400);
  });

  it("treino próprio do aluno (autoria do aluno) não é visível ao personal, então não pode ser duplicado por ele (404)", async () => {
    const { personal, maria } = await setup();
    const custom = await prisma.exercise.create({ data: { name: "Exercício do aluno", muscleGroup: "CHEST", createdById: maria.id } });
    const workout = await prisma.workout.create({
      data: { name: "Do aluno", studentId: maria.id, authorId: maria.id, items: { create: [{ exerciseId: custom.id, weekday: "FRIDAY", order: 1, sets: 3, targetReps: 10 }] } },
    });
    const res = await duplicate(personal, workout.id);
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe("WORKOUT_NOT_FOUND");
  });
});
