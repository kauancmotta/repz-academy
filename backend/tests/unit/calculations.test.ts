import { describe, expect, it } from "vitest";
import {
  addDaysToKey,
  bestPoint,
  buildExercisePoints,
  frequencyWindowStart,
  lastChange,
  localDateKey,
  percentChange,
  toCents,
  volumeKg,
  weekStartKey,
  weeklyFrequency,
} from "../../src/modules/progress/calculations.js";

describe("volumeKg (RN-16)", () => {
  it("soma carga x repetições das séries", () => {
    expect(volumeKg([{ weightKg: 80, reps: 10 }, { weightKg: 82.5, reps: 8 }])).toBe(1460);
  });

  it("não sofre erro de ponto flutuante com decimais", () => {
    // 0.1 + 0.2 em ponto flutuante daria 0.30000000000000004
    expect(volumeKg([{ weightKg: 0.1, reps: 1 }, { weightKg: 0.2, reps: 1 }])).toBe(0.3);
  });

  it("retorna zero sem séries", () => {
    expect(volumeKg([])).toBe(0);
  });
});

describe("toCents", () => {
  it("converte kg em centésimos inteiros", () => {
    expect(toCents(7.5)).toBe(750);
    expect(toCents(0.07)).toBe(7);
  });
});

describe("buildExercisePoints e recordes (RN-15)", () => {
  const session = (sessionId: string, day: number, sets: { weightKg: number; reps: number }[]) => ({
    sessionId,
    finishedAt: new Date(Date.UTC(2026, 9, day, 12)),
    sets,
  });

  it("a primeira sessão nunca é recorde", () => {
    const [first] = buildExercisePoints([session("a", 1, [{ weightKg: 60, reps: 10 }])]);
    expect(first?.isPersonalRecord).toBe(false);
    expect(first?.previousBestKg).toBeNull();
  });

  it("marca recorde só quando a carga supera o máximo anterior", () => {
    const points = buildExercisePoints([
      session("a", 1, [{ weightKg: 60, reps: 10 }]),
      session("b", 8, [{ weightKg: 60, reps: 12 }]), // empate: não é recorde
      session("c", 15, [{ weightKg: 62.5, reps: 8 }]), // supera
      session("d", 22, [{ weightKg: 55, reps: 12 }]), // abaixo
    ]);
    expect(points.map((point) => point.isPersonalRecord)).toEqual([false, false, true, false]);
    expect(points[2]?.previousBestKg).toBe(60);
  });

  it("ordena por data mesmo com a entrada fora de ordem", () => {
    const points = buildExercisePoints([session("b", 8, [{ weightKg: 70, reps: 5 }]), session("a", 1, [{ weightKg: 60, reps: 5 }])]);
    expect(points.map((point) => point.sessionId)).toEqual(["a", "b"]);
    expect(points[1]?.isPersonalRecord).toBe(true);
  });

  it("usa as repetições da carga máxima e ignora sessões sem séries", () => {
    const points = buildExercisePoints([
      session("a", 1, [{ weightKg: 80, reps: 6 }, { weightKg: 80, reps: 8 }, { weightKg: 70, reps: 12 }]),
      session("vazia", 2, []),
    ]);
    expect(points).toHaveLength(1);
    expect(points[0]).toMatchObject({ maxWeightKg: 80, repsAtMax: 8, setsCount: 3, volumeKg: 80 * 6 + 80 * 8 + 70 * 12 });
  });

  it("bestPoint devolve a primeira ocorrência da maior carga", () => {
    const points = buildExercisePoints([
      session("a", 1, [{ weightKg: 70, reps: 5 }]),
      session("b", 8, [{ weightKg: 70, reps: 9 }]),
      session("c", 15, [{ weightKg: 60, reps: 9 }]),
    ]);
    expect(bestPoint(points)?.sessionId).toBe("a");
    expect(bestPoint([])).toBeNull();
  });
});

describe("variação percentual", () => {
  it("calcula com uma casa decimal", () => {
    expect(percentChange(66, 60)).toBe(10);
    expect(percentChange(61, 60)).toBe(1.7);
    expect(percentChange(54, 60)).toBe(-10);
  });

  it("retorna nulo sem base de comparação", () => {
    expect(percentChange(10, undefined)).toBeNull();
    expect(percentChange(10, 0)).toBeNull();
  });

  it("lastChange compara a última sessão com a anterior", () => {
    const points = buildExercisePoints([
      { sessionId: "a", finishedAt: new Date("2026-10-01T12:00:00Z"), sets: [{ weightKg: 60, reps: 10 }] },
      { sessionId: "b", finishedAt: new Date("2026-10-08T12:00:00Z"), sets: [{ weightKg: 66, reps: 10 }] },
    ]);
    expect(lastChange(points)).toEqual({ weightChangePct: 10, volumeChangePct: 10 });
    expect(lastChange(points.slice(0, 1))).toEqual({ weightChangePct: null, volumeChangePct: null });
  });
});

describe("datas e frequência semanal (RN-17)", () => {
  it("localDateKey usa o fuso de São Paulo", () => {
    // 01:00 UTC ainda é o dia anterior em São Paulo (UTC-3)
    expect(localDateKey(new Date("2026-10-12T01:00:00Z"))).toBe("2026-10-11");
  });

  it("a semana começa na segunda-feira", () => {
    expect(weekStartKey("2026-10-12")).toBe("2026-10-12"); // segunda
    expect(weekStartKey("2026-10-18")).toBe("2026-10-12"); // domingo
    expect(weekStartKey("2026-10-14")).toBe("2026-10-12"); // quarta
  });

  it("addDaysToKey atravessa mês e ano", () => {
    expect(addDaysToKey("2026-12-30", 3)).toBe("2027-01-02");
    expect(addDaysToKey("2026-03-01", -1)).toBe("2026-02-28");
  });

  it("weeklyFrequency devolve a janela completa, com zeros, da mais antiga para a mais recente", () => {
    const now = new Date("2026-10-14T15:00:00Z"); // quarta; semana atual começa em 2026-10-12
    const result = weeklyFrequency(
      [new Date("2026-10-13T12:00:00Z"), new Date("2026-10-12T12:00:00Z"), new Date("2026-10-01T12:00:00Z")],
      4,
      now,
    );
    expect(result).toEqual([
      { weekStart: "2026-09-21", sessions: 0 },
      { weekStart: "2026-09-28", sessions: 1 },
      { weekStart: "2026-10-05", sessions: 0 },
      { weekStart: "2026-10-12", sessions: 2 },
    ]);
  });

  it("ignora sessões fora da janela", () => {
    const now = new Date("2026-10-14T15:00:00Z");
    const result = weeklyFrequency([new Date("2026-01-01T12:00:00Z")], 2, now);
    expect(result.every((week) => week.sessions === 0)).toBe(true);
  });

  it("frequencyWindowStart começa antes da primeira semana da janela", () => {
    const start = frequencyWindowStart(8, new Date("2026-10-14T15:00:00Z"));
    expect(start.getTime()).toBeLessThan(Date.parse("2026-08-24T00:00:00Z"));
  });
});
