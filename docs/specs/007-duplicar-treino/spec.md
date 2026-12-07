# 007 · Duplicar treino (reaproveitar modelo)

## Objetivo

Evitar a remontagem manual de treinos parecidos: o usuário cria um treino novo a partir de um treino existente, copiando todos os itens. O personal também pode usar um treino como modelo para outro aluno vinculado.

## User stories

- Como personal, quero duplicar um treino de um aluno para outro aluno meu, para reaproveitar o modelo sem refazer tudo.
- Como personal, quero duplicar um treino do mesmo aluno para criar uma variação (ex.: "Treino A" → "Treino A - fase 2").
- Como aluno sem personal, quero duplicar um treino meu, inclusive arquivado, para repetir um ciclo antigo.
- Como aluno com personal, não posso criar treinos (RN-07), portanto não posso duplicar.

## Regras de negócio

- RN-07, RN-08, RN-09, RN-18 (já existentes).
- **RN-19** (nova): duplicar cria um treino novo, ativo, com os mesmos itens (exercício, dia, ordem, séries, repetições, descanso, observações). O autor da cópia é quem duplicou. Sessões e histórico do original não são copiados. O original não é alterado.

## Requisitos funcionais

- RF-01: `POST /workouts/:id/duplicate` com corpo opcional `{ name?, studentId? }`; responde 201 com o detalhe do novo treino.
- RF-02: Sem `name`, o nome é `"<nome original> (cópia)"`, limitado a 100 caracteres.
- RF-03: Personal: `studentId` opcional (padrão: o aluno do treino original); o destino deve ser aluno vinculado (404 `STUDENT_NOT_FOUND` caso contrário).
- RF-04: Aluno sem personal duplica para si; `studentId` é ignorado. Aluno com personal recebe 403 `STUDENT_HAS_PERSONAL`.
- RF-05: Treino que o usuário não enxerga retorna 404 `WORKOUT_NOT_FOUND`.
- RF-06: Duplicar a partir de treino arquivado é permitido; a cópia nasce ativa.
- RF-07: Os exercícios copiados precisam estar disponíveis ao autor da cópia (globais ou criados por ele); senão 400 `INVALID_EXERCISE`.

## Critérios de aceitação

- Duplicar sem corpo gera "<nome> (cópia)" com o mesmo número de itens e sem alterar o original.
- Personal duplica para outro aluno vinculado e o treino aparece na lista desse aluno.
- Personal com `studentId` de aluno não vinculado recebe 404.
- Aluno com personal recebe 403; aluno de outro vínculo recebe 404.
- Nome inválido (menos de 2 caracteres) retorna 400 com detalhes.
- No frontend, o botão "Duplicar" abre um modal com o nome sugerido (e a escolha do aluno, para o personal) e leva ao novo treino.

## Fora de escopo

- Duplicar vários treinos de uma vez.
- Copiar sessões, cargas ou histórico.
- Biblioteca de modelos separada dos treinos dos alunos.
