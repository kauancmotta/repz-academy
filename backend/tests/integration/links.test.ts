import { beforeEach, describe, expect, it } from "vitest";
import { api, auth, createUser, linkStudent } from "../helpers/api.js";
import { prisma, resetDatabase } from "../helpers/db.js";

beforeEach(resetDatabase);

describe("vínculo personal-aluno", () => {
  it("fluxo completo: convite, resgate, listagem e /auth/me do aluno", async () => {
    const personal = await createUser("PERSONAL", "Carlos");
    const student = await createUser("STUDENT", "Maria");
    await linkStudent(personal, student);

    const students = await api().get("/api/students").set(auth(personal));
    expect(students.status).toBe(200);
    expect(students.body).toHaveLength(1);
    expect(students.body[0]).toMatchObject({ id: student.id, name: "Maria" });

    const me = await api().get("/api/auth/me").set(auth(student));
    expect(me.body.personal).toMatchObject({ id: personal.id, name: "Carlos" });
  });

  it("convite só pode ser usado uma vez (422)", async () => {
    const personal = await createUser("PERSONAL");
    const first = await createUser("STUDENT");
    const second = await createUser("STUDENT");
    const invite = await api().post("/api/invites").set(auth(personal));

    await api().post("/api/invites/redeem").set(auth(first)).send({ code: invite.body.code }).expect(200);
    const again = await api().post("/api/invites/redeem").set(auth(second)).send({ code: invite.body.code });
    expect(again.status).toBe(422);
    expect(again.body.error.code).toBe("INVITE_ALREADY_USED");
  });

  it("aceita o código em minúsculas e rejeita código inexistente (404)", async () => {
    const personal = await createUser("PERSONAL");
    const student = await createUser("STUDENT");
    const invite = await api().post("/api/invites").set(auth(personal));

    const unknown = await api().post("/api/invites/redeem").set(auth(student)).send({ code: "NAOEXISTE" });
    expect(unknown.status).toBe(404);

    const lower = await api().post("/api/invites/redeem").set(auth(student)).send({ code: ` ${String(invite.body.code).toLowerCase()} ` });
    expect(lower.status).toBe(200);
  });

  it("convite expirado é recusado (422)", async () => {
    const personal = await createUser("PERSONAL");
    const student = await createUser("STUDENT");
    const invite = await api().post("/api/invites").set(auth(personal));
    await prisma.invite.update({ where: { id: invite.body.id }, data: { expiresAt: new Date(Date.now() - 1000) } });

    const res = await api().post("/api/invites/redeem").set(auth(student)).send({ code: invite.body.code });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe("INVITE_EXPIRED");
  });

  it("restringe os perfis: aluno não cria convite e personal não resgata (403)", async () => {
    const personal = await createUser("PERSONAL");
    const student = await createUser("STUDENT");
    expect((await api().post("/api/invites").set(auth(student))).status).toBe(403);
    expect((await api().post("/api/invites/redeem").set(auth(personal)).send({ code: "X" })).status).toBe(403);
    expect((await api().get("/api/students").set(auth(student))).status).toBe(403);
  });

  it("aluno pode sair do vínculo e o personal deixa de vê-lo", async () => {
    const personal = await createUser("PERSONAL");
    const student = await createUser("STUDENT");
    await linkStudent(personal, student);

    await api().delete("/api/link").set(auth(student)).expect(204);
    const students = await api().get("/api/students").set(auth(personal));
    expect(students.body).toHaveLength(0);
  });

  it("personal remove o aluno; remover aluno de outro personal retorna 404", async () => {
    const personal = await createUser("PERSONAL");
    const other = await createUser("PERSONAL");
    const student = await createUser("STUDENT");
    await linkStudent(personal, student);

    expect((await api().delete(`/api/students/${student.id}`).set(auth(other))).status).toBe(404);
    expect((await api().delete(`/api/students/${student.id}`).set(auth(personal))).status).toBe(204);
  });
});
