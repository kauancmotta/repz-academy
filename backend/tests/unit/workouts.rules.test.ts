import { describe, expect, it } from "vitest";
import { AppError } from "../../src/errors/app-error.js";
import {
  assertStudentCanManage,
  isArchivedForStudent,
  isReadOnlyForStudent,
  visibleToPersonal,
  visibleToStudent,
} from "../../src/modules/workouts/workouts.access.js";
import { currentWeekday } from "../../src/modules/workouts/workouts.service.js";
import {
  createWorkoutSchema,
  duplicateWorkoutSchema,
  updateWorkoutSchema,
} from "../../src/modules/workouts/workouts.schemas.js";

const EX = "11111111-1111-4111-8111-111111111111";
const STUDENT = "22222222-2222-4222-8222-222222222222";
const PERSONAL = "33333333-3333-4333-8333-333333333333";

const item = (overrides = {}) => ({ exerciseId: EX, weekday: "MONDAY", order: 1, sets: 3, targetReps: 10, ...overrides });

describe("regras de acesso a treinos (RN-06 a RN-09)", () => {
  it("aluno sem personal vê apenas os próprios treinos", () => {
    expect(visibleToStudent({ id: STUDENT, personalId: null })).toEqual({ studentId: STUDENT, authorId: { in: [STUDENT] } });
  });

  it("aluno com personal vê os do personal atual e os próprios", () => {
    expect(visibleToStudent({ id: STUDENT, personalId: PERSONAL })).toEqual({
      studentId: STUDENT,
      authorId: { in: [PERSONAL, STUDENT] },
    });
  });

  it("personal só enxerga alunos atualmente vinculados a ele (RN-18)", () => {
    expect(visibleToPersonal(PERSONAL)).toMatchObject({ student: { personalId: PERSONAL } });
  });

  it("aluno com personal não pode criar nem alterar treinos (RN-07)", () => {
    expect(() => assertStudentCanManage({ id: STUDENT, personalId: PERSONAL })).toThrowError(AppError);
    try {
      assertStudentCanManage({ id: STUDENT, personalId: PERSONAL });
    } catch (error) {
      expect(error).toMatchObject({ status: 403, code: "STUDENT_HAS_PERSONAL" });
    }
  });

  it("aluno sem personal pode gerenciar (RN-08)", () => {
    expect(() => assertStudentCanManage({ id: STUDENT, personalId: null })).not.toThrow();
  });

  it("treino próprio fica arquivado e somente leitura enquanto o aluno tem personal (RN-09)", () => {
    const own = { authorId: STUDENT, archivedAt: null };
    expect(isArchivedForStudent({ id: STUDENT, personalId: PERSONAL }, own)).toBe(true);
    expect(isArchivedForStudent({ id: STUDENT, personalId: null }, own)).toBe(false);
    expect(isReadOnlyForStudent({ id: STUDENT, personalId: PERSONAL }, own)).toBe(true);
  });

  it("treino do personal é somente leitura para o aluno, mas não arquivado", () => {
    const fromPersonal = { authorId: PERSONAL, archivedAt: null };
    expect(isArchivedForStudent({ id: STUDENT, personalId: PERSONAL }, fromPersonal)).toBe(false);
    expect(isReadOnlyForStudent({ id: STUDENT, personalId: PERSONAL }, fromPersonal)).toBe(true);
  });
});

describe("currentWeekday", () => {
  it("usa o fuso de São Paulo", () => {
    // 02:00 UTC de segunda ainda é domingo à noite em São Paulo
    expect(currentWeekday(new Date("2026-10-12T02:00:00Z"))).toBe("SUNDAY");
    expect(currentWeekday(new Date("2026-10-12T15:00:00Z"))).toBe("MONDAY");
  });
});

describe("validação de treino", () => {
  it("aceita um treino válido e apara o nome", () => {
    const parsed = createWorkoutSchema.parse({ name: "  Treino A  ", studentId: STUDENT, items: [item()] });
    expect(parsed.name).toBe("Treino A");
  });

  it("rejeita nome curto, sem itens e valores fora dos limites", () => {
    expect(createWorkoutSchema.safeParse({ name: "A", items: [item()] }).success).toBe(false);
    expect(createWorkoutSchema.safeParse({ name: "Treino", items: [] }).success).toBe(false);
    expect(createWorkoutSchema.safeParse({ name: "Treino", items: [item({ sets: 21 })] }).success).toBe(false);
    expect(createWorkoutSchema.safeParse({ name: "Treino", items: [item({ restSeconds: 3601 })] }).success).toBe(false);
    expect(createWorkoutSchema.safeParse({ name: "Treino", items: [item({ weekday: "FUNDAY" })] }).success).toBe(false);
  });

  it("rejeita ordem repetida no mesmo dia, mas aceita a mesma ordem em dias diferentes", () => {
    expect(updateWorkoutSchema.safeParse({ name: "Treino", items: [item(), item()] }).success).toBe(false);
    expect(updateWorkoutSchema.safeParse({ name: "Treino", items: [item(), item({ weekday: "TUESDAY" })] }).success).toBe(true);
  });
});

describe("validação da duplicação (007)", () => {
  it("aceita corpo vazio ou indefinido (corpo opcional)", () => {
    expect(duplicateWorkoutSchema.parse(undefined)).toEqual({});
    expect(duplicateWorkoutSchema.parse({})).toEqual({});
  });

  it("valida o nome e o aluno de destino", () => {
    expect(duplicateWorkoutSchema.parse({ name: "  Cópia  ", studentId: STUDENT })).toEqual({ name: "Cópia", studentId: STUDENT });
    expect(duplicateWorkoutSchema.safeParse({ name: "A" }).success).toBe(false);
    expect(duplicateWorkoutSchema.safeParse({ studentId: "não-é-uuid" }).success).toBe(false);
  });
});
