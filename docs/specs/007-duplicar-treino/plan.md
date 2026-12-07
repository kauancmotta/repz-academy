# 007 · Duplicar treino — Plano

## Modelo

Sem mudança no banco: a cópia é um `Workout` novo com `WorkoutItem`s novos, usando o schema existente.

## Contrato da API

`POST /api/workouts/:id/duplicate` (autenticado)

Corpo (opcional): `{ "name"?: string (2–100), "studentId"?: uuid }`

| Status | Quando |
|---|---|
| 201 | Treino duplicado (detalhe, mesmo formato de `GET /workouts/:id`) |
| 400 | `VALIDATION_ERROR` ou `INVALID_EXERCISE` |
| 401 | Sem token |
| 403 | `STUDENT_HAS_PERSONAL` |
| 404 | `WORKOUT_NOT_FOUND` ou `STUDENT_NOT_FOUND` |

## Implementação

- `workouts.schemas.ts`: `duplicateWorkoutSchema` (com `.default({})`, pois no Express 5 `req.body` é indefinido sem corpo).
- `workouts.service.ts`: `duplicateWorkout` reutiliza `findVisibleWorkout`, `assertStudentOfPersonal`, `assertStudentCanManage`, `assertExercisesAvailable` e `toItemData`.
- `workouts.routes.ts` / `workouts.controller.ts`: rota `POST /:id/duplicate`.
- `workouts.docs.ts` e `docs/api/openapi.json`: documentação Swagger.

## Decisões de implementação

- Reaproveitar as validações existentes em vez de criar regras paralelas: a cópia segue exatamente as mesmas regras de criação (RN-07, RN-08, RN-18).
- Autor da cópia = quem duplicou. Assim o aluno sem personal continua sendo dono do que copiou, e a RN-09 (arquivamento por vínculo) segue valendo.
- Ver o treino (visibilidade) basta para duplicar; não é preciso ser o autor do original.
- Duplicar a partir de arquivado é permitido, pois é o caso de uso "repetir um ciclo antigo".
- Nome padrão truncado para respeitar o limite de 100 caracteres.
- Sem transação explícita: um único `create` aninhado já é atômico.

## Frontend

- Botão "Duplicar" na tela de detalhe do treino (visível a quem pode criar treinos; também em treinos arquivados).
- Modal com o nome sugerido e, para o personal, seletor do aluno de destino (padrão: o mesmo aluno).
- Após duplicar, navega para o novo treino.
