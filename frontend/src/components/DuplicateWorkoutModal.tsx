"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, errorMessage } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { suggestCopyName } from "@/lib/format";
import { useFetch } from "@/lib/useFetch";
import type { Student, WorkoutDetail } from "@/lib/types";
import { Button, ErrorBanner, Field, Input, Modal, Select } from "./ui";

/** Modal de duplicação (007): nome da cópia e, para o personal, o aluno de destino. */
export function DuplicateWorkoutModal({ workout, onClose }: { workout: WorkoutDetail; onClose: () => void }) {
  const router = useRouter();
  const { user } = useAuth();
  const isPersonal = user?.role === "PERSONAL";
  const students = useFetch(async () => (isPersonal ? api.get<Student[]>("/students") : []), [isPersonal]);
  const [name, setName] = useState(suggestCopyName(workout.name));
  const [studentId, setStudentId] = useState(workout.studentId);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const body = { name: name.trim(), ...(isPersonal ? { studentId } : {}) };
      const created = await api.post<WorkoutDetail>(`/workouts/${workout.id}/duplicate`, body);
      router.push(`/treinos/${created.id}`);
    } catch (e) {
      setError(errorMessage(e));
      setBusy(false);
    }
  }

  return (
    <Modal title="Duplicar treino" onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <ErrorBanner message={error ?? students.error} />
        <Field label="Nome do novo treino" htmlFor="dup-name">
          <Input id="dup-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={100} required />
        </Field>
        {isPersonal && (
          <Field label="Aluno de destino" htmlFor="dup-student">
            <Select id="dup-student" value={studentId} onChange={(e) => setStudentId(e.target.value)} disabled={students.loading}>
              {(students.data ?? []).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
          </Field>
        )}
        <p className="text-sm text-muted">A cópia nasce ativa, com os mesmos exercícios. O histórico do original não é copiado.</p>
        <Button type="submit" variant="dark" full disabled={busy || name.trim().length < 2}>
          {busy ? "Duplicando..." : "Duplicar"}
        </Button>
      </form>
    </Modal>
  );
}
