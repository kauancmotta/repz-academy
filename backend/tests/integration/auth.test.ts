import { beforeEach, describe, expect, it } from "vitest";
import { api, auth, createUser } from "../helpers/api.js";
import { resetDatabase } from "../helpers/db.js";

beforeEach(resetDatabase);

const valid = { name: "Maria Silva", email: "maria@teste.repz.app", password: "senha12345", role: "STUDENT" };

describe("POST /auth/register", () => {
  it("cadastra e devolve token sem expor o hash da senha", async () => {
    const res = await api().post("/api/auth/register").send(valid);
    expect(res.status).toBe(201);
    expect(res.body.token).toEqual(expect.any(String));
    expect(res.body.user).toMatchObject({ name: "Maria Silva", email: valid.email, role: "STUDENT" });
    expect(JSON.stringify(res.body)).not.toMatch(/passwordHash|senha12345/);
  });

  it("normaliza o e-mail e recusa duplicidade (409)", async () => {
    await api().post("/api/auth/register").send(valid).expect(201);
    const res = await api().post("/api/auth/register").send({ ...valid, email: "  MARIA@teste.repz.app " });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("EMAIL_ALREADY_USED");
  });

  it("valida os campos (400 com detalhes)", async () => {
    const res = await api().post("/api/auth/register").send({ name: "A", email: "x", password: "123", role: "ADMIN" });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
    expect(res.body.error.details.map((d: { field: string }) => d.field).sort()).toEqual(["email", "name", "password", "role"]);
  });
});

describe("POST /auth/login e /auth/me", () => {
  it("autentica e permite acessar /auth/me", async () => {
    await api().post("/api/auth/register").send(valid).expect(201);
    const login = await api().post("/api/auth/login").send({ email: valid.email, password: valid.password });
    expect(login.status).toBe(200);
    const me = await api().get("/api/auth/me").set("Authorization", `Bearer ${login.body.token}`);
    expect(me.status).toBe(200);
    expect(me.body).toMatchObject({ email: valid.email, role: "STUDENT", personal: null });
  });

  it("recusa senha errada e e-mail inexistente com a mesma resposta (401)", async () => {
    await api().post("/api/auth/register").send(valid).expect(201);
    const wrongPassword = await api().post("/api/auth/login").send({ email: valid.email, password: "errada1234" });
    const unknown = await api().post("/api/auth/login").send({ email: "ninguem@teste.repz.app", password: "senha12345" });
    expect(wrongPassword.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(wrongPassword.body.error.code).toBe(unknown.body.error.code);
  });

  it("rotas protegidas exigem token válido (401)", async () => {
    expect((await api().get("/api/auth/me")).status).toBe(401);
    expect((await api().get("/api/auth/me").set("Authorization", "Bearer invalido")).status).toBe(401);
    const user = await createUser("STUDENT");
    expect((await api().get("/api/auth/me").set(auth(user))).status).toBe(200);
  });
});

describe("infraestrutura da API", () => {
  it("responde 404 no formato padrão para rota inexistente", async () => {
    const res = await api().get("/api/nao-existe");
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe("ROUTE_NOT_FOUND");
  });

  it("responde 400 INVALID_JSON para JSON malformado", async () => {
    const res = await api().post("/api/auth/login").set("Content-Type", "application/json").send("{ruim");
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("INVALID_JSON");
  });

  it("publica o contrato OpenAPI com a rota de duplicar", async () => {
    const res = await api().get("/api/openapi.json");
    expect(res.status).toBe(200);
    expect(res.body.paths["/workouts/{id}/duplicate"].post).toBeDefined();
  });
});
