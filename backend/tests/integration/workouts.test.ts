import { beforeEach, describe, expect, it } from "vitest";
import { api, auth, createGlobalExercises, createUser, linkStudent, workoutItem, type TestUser } from "../helpers/api.js";
import { prisma, resetDatabase } from "../helpers/db.js";

beforeEach(resetDatabase);

async function setup() {
  const personal = await createUser("PERSONAL", "Carlos");
  const student = await createUser("STUDENT", "Maria");
  await linkStudent(personal, student);
  const [supino, agachamento, remada] = (await createGlobalExercises()) as [string, string, string];
  return { personal, student, supino, agachamento, remada };
}

const create = (user: TestUser, body: object) => api().post("/api/workouts").set(auth(user)).send(body);

describe("criação de treino (RN-07, RN-08, RN-18)", () => {
  it("personal cria treino para aluno vinculado e o aluno o enxerga agrupado por dia", async () => {
    const { personal, student, supino, agachamento } = await setup();
    const res = await create(personal, {
      name: "Treino A",
      studentId: student.id,
      items: [
        workoutItem(agachamento, { weekday: "WEDNESDAY" }),
        workoutItem(supino, { weekday: "MONDAY", order: 2 }),
        workoutItem(agachamento, { weekday: "MONDAY", order: 1 }),
      ],
    });
    expect(res.status).toBe(201);

    const detail = await api().get(`/api/workouts/${res.body.id}`).set(auth(student));
    expect(detail.status).toBe(200);
    expect(detail.body.readOnly).toBe(true);
    expect(detail.body.days.map((d: { weekday: string }) => d.weekday)).toEqual(["MONDAY", "WEDNESDAY"]);
    expect(detail.body.days[0].items.map((i: { order: number }) => i.order)).toEqual([1, 2]);
  });

  it("personal precisa informar o aluno (400) e só pode usar aluno vinculado (404)", async () => {
    const { personal, supino } = await setup();
    const stranger = await createUser("STUDENT");
    const items = [workoutItem(supino)];

    const missing = await create(personal, { name: "Treino", items });
    expect(missing.status).toBe(400);
    expect(missing.body.error.code).toBe("STUDENT_ID_REQUIRED");

    const notLinked = await create(personal, { name: "Treino", studentId: stranger.id, items });
    expect(notLinked.status).toBe(404);
    expect(notLinked.body.error.code).toBe("STUDENT_NOT_FOUND");
  });

  it("aluno com personal não cria treino (403); sem personal cria o próprio (RN-07, RN-08)", async () => {
    const { student, supino } = await setup();
    const blocked = await create(student, { name: "Meu treino", items: [workoutItem(supino)] });
    expect(blocked.status).toBe(403);
    expect(blocked.body.error.code).toBe("STUDENT_HAS_PERSONAL");

    const free = await createUser("STUDENT", "Livre");
    const own = await create(free, { name: "Meu treino", items: [workoutItem(supino)] });
    expect(own.status).toBe(201);
    expect(own.body).toMatchObject({ studentId: free.id, authorId: free.id, readOnly: false });
  });

  it("rejeita exercício inexistente (400) e ordem repetida no mesmo dia (400)", async () => {
    const { personal, student, supino } = await setup();
    const unknown = await create(personal, {
      name: "Treino",
      studentId: student.id,
      items: [workoutItem("99999999-9999-4999-8999-999999999999")],
    });
    expect(unknown.status).toBe(400);
    expect(unknown.body.error.code).toBe("INVALID_EXERCISE");

    const dup = await create(personal, { name: "Treino", studentId: student.id, items: [workoutItem(supino), workoutItem(supino)] });
    expect(dup.status).toBe(400);
  });
});

describe("visibilidade e isolamento (RN-06, RN-18)", () => {
  it("outro personal e outro aluno recebem 404 (sem revelar a existência)", async () => {
    const { personal, student, supino } = await setup();
    const workout = await create(personal, { name: "Treino", studentId: student.id, items: [workoutItem(supino)] });
    const otherPersonal = await createUser("PERSONAL");
    const otherStudent = await createUser("STUDENT");

    for (const user of [otherPersonal, otherStudent]) {
      const res = await api().get(`/api/workouts/${workout.body.id}`).set(auth(user));
      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe("WORKOUT_NOT_FOUND");
    }
  });

  it("ao sair do vínculo, o aluno deixa de ver treinos do ex-personal (RN-06)", async () => {
    const { personal, student, supino } = await setup();
    const workout = await create(personal, { name: "Treino", studentId: student.id, items: [workoutItem(supino)] });
    await api().delete("/api/link").set(auth(student)).expect(204);

    expect((await api().get(`/api/workouts/${workout.body.id}`).set(auth(student))).status).toBe(404);
    const list = await api().get("/api/workouts").set(auth(student));
    expect(list.body).toEqual([]);
  });

  it("treino próprio do aluno fica arquivado enquanto ele tem personal (RN-09)", async () => {
    const { personal, student, supino } = await setup();
    const own = await prisma.workout.create({
      data: { name: "Antigo", studentId: student.id, authorId: student.id, items: { create: [{ exerciseId: supino, weekday: "MONDAY", order: 1, sets: 3, targetReps: 10 }] } },
    });

    const active = await api().get("/api/workouts").set(auth(student));
    expect(active.body).toEqual([]);
    const archived = await api().get("/api/workouts").query({ archived: "true" }).set(auth(student));
    expect(archived.body.map((w: { id: string }) => w.id)).toEqual([own.id]);

    const asPersonal = await api().get("/api/workouts").query({ studentId: student.id }).set(auth(personal));
    expect(asPersonal.status).toBe(200);
  });
});

describe("edição, arquivamento e exclusão", () => {
  it("edita (substitui itens), arquiva e bloqueia edição de arquivado (422)", async () => {
    const { personal, student, supino, agachamento } = await setup();
    const workout = await create(personal, { name: "Treino", studentId: student.id, items: [workoutItem(supino)] });
    const id = workout.body.id;

    const edited = await api().put(`/api/workouts/${id}`).set(auth(personal)).send({ name: "Treino B", items: [workoutItem(agachamento), workoutItem(supino, { order: 2 })] });
    expect(edited.status).toBe(200);
    expect(edited.body.name).toBe("Treino B");
    expect(edited.body.days[0].items).toHaveLength(2);

    const archived = await api().patch(`/api/workouts/${id}/archive`).set(auth(personal));
    expect(archived.body.archived).toBe(true);
    const again = await api().patch(`/api/workouts/${id}/archive`).set(auth(personal));
    expect(again.status).toBe(200); // idempotente

    const blocked = await api().put(`/api/workouts/${id}`).set(auth(personal)).send({ name: "X2", items: [workoutItem(supino)] });
    expect(blocked.status).toBe(422);
    expect(blocked.body.error.code).toBe("WORKOUT_ARCHIVED");

    const unarchived = await api().patch(`/api/workouts/${id}/unarchive`).set(auth(personal));
    expect(unarchived.body.archived).toBe(false);
  });

  it("aluno com personal não altera nem remove treinos (403)", async () => {
    const { personal, student, supino } = await setup();
    const workout = await create(personal, { name: "Treino", studentId: student.id, items: [workoutItem(supino)] });
    const id = workout.body.id;
    expect((await api().put(`/api/workouts/${id}`).set(auth(student)).send({ name: "Hack", items: [workoutItem(supino)] })).status).toBe(403);
    expect((await api().patch(`/api/workouts/${id}/archive`).set(auth(student))).status).toBe(403);
    expect((await api().delete(`/api/workouts/${id}`).set(auth(student))).status).toBe(403);
  });

  it("exclui treino sem sessões (204) e recusa se tiver sessões (409)", async () => {
    const { personal, student, supino } = await setup();
    const free = await createUser("STUDENT");
    const clean = await create(personal, { name: "Limpo", studentId: student.id, items: [workoutItem(supino)] });
    expect((await api().delete(`/api/workouts/${clean.body.id}`).set(auth(personal)))).toMatchObject({ status: 204 });

    const used = await create(free, { name: "Usado", items: [workoutItem(supino)] });
    await prisma.workoutSession.create({ data: { studentId: free.id, workoutId: used.body.id, weekday: "MONDAY" } });
    const res = await api().delete(`/api/workouts/${used.body.id}`).set(auth(free));
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("WORKOUT_HAS_SESSIONS");
  });
});

describe("GET /workouts/today", () => {
  it("é exclusivo do aluno (403 para personal) e só lista treinos ativos", async () => {
    const { personal, student, supino } = await setup();
    expect((await api().get("/api/workouts/today").set(auth(personal))).status).toBe(403);
    await create(personal, { name: "Treino", studentId: student.id, items: [workoutItem(supino)] });

    const res = await api().get("/api/workouts/today").set(auth(student));
    expect(res.status).toBe(200);
    expect(res.body.weekday).toEqual(expect.any(String));
    expect(Array.isArray(res.body.workouts)).toBe(true);
  });
});
