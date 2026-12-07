import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError, api, errorMessage, fieldErrorsFrom, setToken, setUnauthorizedHandler } from "../src/lib/api";

function memoryStorage() {
  const data = new Map<string, string>();
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
  };
}

const jsonResponse = (status: number, body?: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  vi.stubGlobal("window", { localStorage: memoryStorage() });
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  setUnauthorizedHandler(null);
  vi.unstubAllGlobals();
});

describe("request", () => {
  it("envia o token no cabeçalho Authorization e monta a query sem valores vazios", async () => {
    setToken("abc123");
    fetchMock.mockResolvedValue(jsonResponse(200, [{ id: "1" }]));

    const result = await api.get<{ id: string }[]>("/workouts", { studentId: "s1", archived: false, vazio: "", nulo: null });

    expect(result).toEqual([{ id: "1" }]);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(String(url)).toMatch(/\/workouts\?studentId=s1&archived=false$/);
    expect(init.headers.Authorization).toBe("Bearer abc123");
  });

  it("não envia Authorization sem token e serializa o corpo em JSON", async () => {
    fetchMock.mockResolvedValue(jsonResponse(201, { id: "novo" }));
    await api.post("/workouts/1/duplicate", { name: "Cópia" });

    const [url, init] = fetchMock.mock.calls[0]!;
    expect(String(url)).toMatch(/\/workouts\/1\/duplicate$/);
    expect(init.method).toBe("POST");
    expect(init.headers.Authorization).toBeUndefined();
    expect(init.headers["Content-Type"]).toBe("application/json");
    expect(init.body).toBe(JSON.stringify({ name: "Cópia" }));
  });

  it("não envia corpo nem Content-Type quando não há payload (duplicar sem corpo)", async () => {
    fetchMock.mockResolvedValue(jsonResponse(201, {}));
    await api.post("/workouts/1/duplicate");
    const [, init] = fetchMock.mock.calls[0]!;
    expect(init.body).toBeUndefined();
    expect(init.headers["Content-Type"]).toBeUndefined();
  });

  it("devolve undefined em 204", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));
    await expect(api.del("/workouts/1")).resolves.toBeUndefined();
  });

  it("converte erro da API em ApiError com código, mensagem e detalhes", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(403, { error: { code: "STUDENT_HAS_PERSONAL", message: "Peça ao seu personal.", details: { x: 1 } } }),
    );
    const error = await api.get("/workouts/1").catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 403, code: "STUDENT_HAS_PERSONAL", message: "Peça ao seu personal.", details: { x: 1 } });
  });

  it("usa mensagem padrão quando o corpo do erro não é JSON", async () => {
    fetchMock.mockResolvedValue(new Response("<html>502</html>", { status: 502 }));
    const error = (await api.get("/x").catch((e: unknown) => e)) as ApiError;
    expect(error.status).toBe(502);
    expect(error.code).toBe("UNKNOWN_ERROR");
    expect(error.message).toMatch(/erro inesperado/i);
  });

  it("falha de rede vira ApiError NETWORK_ERROR (status 0)", async () => {
    fetchMock.mockRejectedValue(new TypeError("fetch failed"));
    const error = (await api.get("/x").catch((e: unknown) => e)) as ApiError;
    expect(error).toMatchObject({ status: 0, code: "NETWORK_ERROR" });
  });

  it("401 aciona o handler de sessão expirada, exceto em login/cadastro", async () => {
    const handler = vi.fn();
    setUnauthorizedHandler(handler);
    fetchMock.mockResolvedValue(jsonResponse(401, { error: { code: "UNAUTHORIZED", message: "Faça login." } }));

    await api.get("/auth/me").catch(() => undefined);
    expect(handler).toHaveBeenCalledTimes(1);

    await api.post("/auth/login", {}, { skipAuthRedirect: true }).catch(() => undefined);
    expect(handler).toHaveBeenCalledTimes(1);
  });
});

describe("mensagens de erro", () => {
  it("errorMessage trata ApiError, Error comum e valores desconhecidos", () => {
    expect(errorMessage(new ApiError(400, "X", "Mensagem da API"))).toBe("Mensagem da API");
    expect(errorMessage(new Error("falhou"))).toBe("falhou");
    expect(errorMessage("texto")).toBe("Ocorreu um erro inesperado.");
  });

  it("fieldErrorsFrom mapeia VALIDATION_ERROR por campo, mantendo a primeira mensagem", () => {
    const error = new ApiError(400, "VALIDATION_ERROR", "Dados inválidos.", [
      { field: "name", message: "Nome curto." },
      { field: "name", message: "Outra." },
      { field: "email", message: "E-mail inválido." },
    ]);
    expect(fieldErrorsFrom(error)).toEqual({ name: "Nome curto.", email: "E-mail inválido." });
    expect(fieldErrorsFrom(new ApiError(409, "EMAIL_ALREADY_USED", "x"))).toEqual({});
    expect(fieldErrorsFrom(new Error("x"))).toEqual({});
  });
});
