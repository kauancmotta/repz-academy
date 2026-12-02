import { beforeEach, describe, expect, it } from "vitest";
import { api, auth, createGlobalExercises, createUser, linkStudent, workoutItem, type TestUser } from "../helpers/api.js";
import { resetDatabase } from "../helpers/db.js";

beforeEach(resetDatabase);

async function setup() {
  const personal = await createUser("PERSONAL", "Carlos");
  const student = await createUser("STUDENT", "Maria");
  await linkStudent(personal, student);
  const [supino, agachamento] = (await createGlobalExercises()) as [string, string, string];
  const workout = await api()
    .post("/api/workouts")
    .set(auth(personal))
    .send({ name: "Treino A", studentId: student.id, items: [workoutItem(supino, { sets: 3 }), workoutItem(agachamento, { order: 2 })] });
  const itemId = workout.body.days[0].items[0].id as string;
  return { personal, student, supino, workoutId: workout.body.id as string, itemId };
}

const start = (user: TestUser, workoutId: string) => api().post("/api/sessions").set(auth(user)).send({ workoutId, weekday: "MONDAY" });
const logSet = (user: TestUser, sessionId: string, itemId: string, setNumber: number, weightKg: number, reps: number) =>
  api().post(`/api/sessions/${sessionId}/sets`).set(auth(user)).send({ workoutItemId: itemId, setNumber, weightKg, reps });

describe("execução do treino (005)", () => {
  it("fluxo completo: inicia, registra séries, finaliza e devolve resumo com volume (RN-16)", async () => {
    const { student, workoutId, itemId } = await setup();
    const session = await start(student, workoutId);
    expect(session.status).toBe(201);

    await logSet(student, session.body.id, itemId, 1, 80, 10).then((r) => expect(r.status).toBe(201));
    await logSet(student, session.body.id, itemId, 2, 82.5, 8).then((r) => expect(r.status).toBe(201));

    const summary = await api().post(`/api/sessions/${session.body.id}/finish`).set(auth(student));
    expect(summary.status).toBe(200);
    expect(summary.body.totalVolumeKg).toBe(80 * 10 + 82.5 * 8);
    expect(summary.body.setsCount).toBe(2);
    expect(summary.body.personalRecords).toEqual([]); // primeira sessão não tem recorde (RN-15)
  });

  it("só permite uma sessão em andamento por aluno (409)", async () => {
    const { student, workoutId } = await setup();
    await start(student, workoutId).then((r) => expect(r.status).toBe(201));
    const second = await start(student, workoutId);
    expect(second.status).toBe(409);
    expect(second.body.error.code).toBe("SESSION_IN_PROGRESS");
  });

  it("recusa dia sem exercícios (422) e sessão vazia ao finalizar (422)", async () => {
    const { student, workoutId } = await setup();
    const wrongDay = await api().post("/api/sessions").set(auth(student)).send({ workoutId, weekday: "SUNDAY" });
    expect(wrongDay.status).toBe(422);
    expect(wrongDay.body.error.code).toBe("NO_ITEMS_FOR_WEEKDAY");

    const session = await start(student, workoutId);
    const empty = await api().post(`/api/sessions/${session.body.id}/finish`).set(auth(student));
    expect(empty.status).toBe(422);
    expect(empty.body.error.code).toBe("EMPTY_SESSION");
  });

  it("valida a carga (no máximo 2 casas) e aceita decimais (RN-13)", async () => {
    const { student, workoutId, itemId } = await setup();
    const session = await start(student, workoutId);
    expect((await logSet(student, session.body.id, itemId, 1, 7.5, 12)).status).toBe(201);
    expect((await logSet(student, session.body.id, itemId, 2, 7.555, 12)).status).toBe(400);
    expect((await logSet(student, session.body.id, itemId, 3, -1, 12)).status).toBe(400);
  });

  it("não aceita série repetida (mesmo item e número) nem alteração após finalizar", async () => {
    const { student, workoutId, itemId } = await setup();
    const session = await start(student, workoutId);
    const first = await logSet(student, session.body.id, itemId, 1, 50, 10);
    expect(first.status).toBe(201);
    expect((await logSet(student, session.body.id, itemId, 1, 55, 10)).status).toBeGreaterThanOrEqual(400);

    await api().post(`/api/sessions/${session.body.id}/finish`).set(auth(student)).expect(200);
    const late = await logSet(student, session.body.id, itemId, 2, 50, 10);
    expect(late.status).toBe(422);
  });

  it("detecta recorde pessoal na sessão seguinte (RN-15) e mostra 'da última vez' (RN-14)", async () => {
    const { student, supino, workoutId, itemId } = await setup();
    const first = await start(student, workoutId);
    await logSet(student, first.body.id, itemId, 1, 60, 10);
    await api().post(`/api/sessions/${first.body.id}/finish`).set(auth(student)).expect(200);

    const last = await api().get(`/api/exercises/${supino}/last-performance`).set(auth(student));
    expect(last.status).toBe(200);
    expect(JSON.stringify(last.body)).toContain("60");

    const second = await start(student, workoutId);
    await logSet(student, second.body.id, itemId, 1, 65, 8);
    const summary = await api().post(`/api/sessions/${second.body.id}/finish`).set(auth(student));
    expect(summary.body.personalRecords).toHaveLength(1);
    expect(summary.body.personalRecords[0]).toMatchObject({ exerciseId: supino, weightKg: 65, previousBestKg: 60 });
  });

  it("cancelar apaga a sessão em andamento", async () => {
    const { student, workoutId, itemId } = await setup();
    const session = await start(student, workoutId);
    await logSet(student, session.body.id, itemId, 1, 40, 10);
    await api().delete(`/api/sessions/${session.body.id}`).set(auth(student)).expect(204);
    const current = await api().get("/api/sessions/current").set(auth(student));
    expect(current.status).toBe(404);
    expect(current.body.error.code).toBe("NO_ACTIVE_SESSION");
  });

  it("não executa treino arquivado (422), de outro aluno (404) e o personal não executa (403)", async () => {
    const { personal, student, workoutId } = await setup();
    const other = await createUser("STUDENT");
    expect((await start(other, workoutId)).status).toBe(404);
    expect((await start(personal, workoutId)).status).toBe(403);

    await api().patch(`/api/workouts/${workoutId}/archive`).set(auth(personal)).expect(200);
    const res = await start(student, workoutId);
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe("WORKOUT_ARCHIVED");
  });
});
