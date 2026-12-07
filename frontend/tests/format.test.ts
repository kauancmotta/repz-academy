import { afterEach, describe, expect, it, vi } from "vitest";
import {
  daysSince,
  firstName,
  formatDuration,
  formatKg,
  formatPct,
  parseDecimal,
  suggestCopyName,
  timeAgo,
  MUSCLE_GROUPS,
  MUSCLE_LABEL,
  WEEKDAYS,
  WEEKDAY_LABEL,
} from "../src/lib/format";

afterEach(() => vi.useRealTimers());

describe("parseDecimal (RN-13: carga aceita decimais)", () => {
  it.each([
    ["57,5", 57.5],
    ["57.5", 57.5],
    [" 80 ", 80],
    ["0,25", 0.25],
  ])("converte %s", (input, expected) => {
    expect(parseDecimal(input)).toBe(expected);
  });

  it.each([[""], ["abc"], ["-5"], ["7,555"], ["1,2,3"], ["1e3"]])("rejeita %j", (input) => {
    expect(parseDecimal(input)).toBeNull();
  });
});

describe("formatação", () => {
  it("formatKg usa vírgula decimal e até 2 casas", () => {
    expect(formatKg(57.5)).toBe("57,5 kg");
    expect(formatKg(80)).toBe("80 kg");
    expect(formatKg(1250.25)).toBe("1.250,25 kg");
  });

  it("formatDuration arredonda para minutos e passa para horas", () => {
    expect(formatDuration(10)).toBe("1 min");
    expect(formatDuration(45 * 60)).toBe("45 min");
    expect(formatDuration(60 * 60)).toBe("1 h");
    expect(formatDuration(75 * 60)).toBe("1 h 15 min");
  });

  it("formatPct mostra sinal e trata nulo", () => {
    expect(formatPct(10)).toBe("+10%");
    expect(formatPct(-2.5)).toBe("-2,5%");
    expect(formatPct(0)).toBe("0%");
    expect(formatPct(null)).toBeNull();
  });

  it("firstName pega o primeiro nome", () => {
    expect(firstName("  Maria Silva ")).toBe("Maria");
    expect(firstName("Ana")).toBe("Ana");
  });
});

describe("tempo relativo", () => {
  const now = new Date("2026-11-20T12:00:00Z");
  const ago = (days: number) => new Date(now.getTime() - days * 86_400_000).toISOString();

  it("timeAgo descreve a distância em linguagem natural", () => {
    vi.useFakeTimers();
    vi.setSystemTime(now);
    expect(timeAgo(null)).toBe("nunca treinou");
    expect(timeAgo(ago(0))).toBe("hoje");
    expect(timeAgo(ago(1))).toBe("ontem");
    expect(timeAgo(ago(5))).toBe("há 5 dias");
    expect(timeAgo(ago(21))).toBe("há 3 semanas");
    expect(timeAgo(ago(90))).toBe("há 3 meses");
  });

  it("daysSince conta dias inteiros e aceita nulo", () => {
    vi.useFakeTimers();
    vi.setSystemTime(now);
    expect(daysSince(ago(4))).toBe(4);
    expect(daysSince(null)).toBeNull();
  });
});

describe("duplicar treino (007)", () => {
  it("sugere '<nome> (cópia)'", () => {
    expect(suggestCopyName("Treino A")).toBe("Treino A (cópia)");
  });

  it("respeita o limite de 100 caracteres do backend", () => {
    const suggestion = suggestCopyName("N".repeat(100));
    expect(suggestion).toHaveLength(100);
    expect(suggestion.endsWith(" (cópia)")).toBe(true);
  });
});

describe("tabelas de rótulos", () => {
  it("cobrem todos os dias e grupos musculares", () => {
    expect(WEEKDAYS).toHaveLength(7);
    for (const day of WEEKDAYS) expect(WEEKDAY_LABEL[day]).toBeTruthy();
    for (const group of MUSCLE_GROUPS) expect(MUSCLE_LABEL[group]).toBeTruthy();
    expect(MUSCLE_GROUPS).toHaveLength(10);
  });
});
