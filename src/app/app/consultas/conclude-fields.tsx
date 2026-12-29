"use client";

import { useState } from "react";
import { Textarea } from "@/components/clinical";
import { Field, Select } from "@/components/ui";
import { NO_PLAN_REASONS, STEP_PREFIX, isNoPlanReason, type PlanStep } from "@/lib/plans";

type Result = "" | "continua" | "concluida";
const RESULT: Record<Exclude<Result, "">, string> = { continua: "sessão feita", concluida: "etapa concluída" };

/** O dentista confirma o que fez: cada etapa que avançou e, se nenhuma, o motivo do atendimento. */
export function ConcludeFields({ steps, value, note }: { steps: PlanStep[]; value: string; note?: string | null }) {
  const pending = steps.filter((s) => !s.completed);
  const [results, setResults] = useState<Record<string, Result>>(() => {
    const booked = pending.find((s) => STEP_PREFIX + s.id === value);
    return booked ? { [booked.id]: booked.sessions_done + 1 >= booked.sessions ? "concluida" : "continua" } : {};
  });
  const [reason, setReason] = useState(isNoPlanReason(value) ? value : "");
  const done = pending.filter((s) => results[s.id]);
  // A etapa marcada vem primeiro; as outras ficam à mão para quando se faz mais de uma no mesmo dia.
  const ordered = [...pending].sort((a, b) => Number(STEP_PREFIX + b.id === value) - Number(STEP_PREFIX + a.id === value));

  return (
    <>
      <input type="hidden" name="etapas" value={JSON.stringify(done.map((s) => ({ id: s.id, finished: results[s.id] === "concluida" })))} />
      <input type="hidden" name="resumo" value={done.map((s) => `${s.label}: ${RESULT[results[s.id] as "continua" | "concluida"]}`).join("; ")} />
      {ordered.length ? (
        <fieldset className="space-y-3 text-sm">
          <legend className="mb-2 font-medium text-slate-700">Etapas do plano feitas hoje</legend>
          {ordered.map((s) => (
            <label key={s.id} className={`block space-y-1.5 rounded-lg border px-3 py-2.5 ${results[s.id] ? "border-brand bg-brand-soft" : "border-slate-200"}`}>
              <span className="block font-medium">{s.label}</span>
              {s.sessions > 1 ? (
                <span className="block text-xs text-slate-500">
                  {s.sessions_done} de {s.sessions} sessões feitas antes
                </span>
              ) : null}
              <select
                value={results[s.id] ?? ""}
                onChange={(e) => setResults((all) => ({ ...all, [s.id]: e.target.value as Result }))}
                className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5"
              >
                <option value="">Não foi feita</option>
                <option value="continua">Sessão feita, ainda continua</option>
                <option value="concluida">Etapa concluída</option>
              </select>
            </label>
          ))}
        </fieldset>
      ) : null}
      {done.length === 0 ? (
        <>
          <Select label="Motivo do atendimento sem etapa do plano" name="motivo" value={reason} onChange={(e) => setReason(e.target.value)} required>
            <option value="">Selecione</option>
            {Object.entries(NO_PLAN_REASONS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </Select>
          {reason === "other" ? <Field label="Qual é o motivo?" name="motivo_texto" maxLength={200} defaultValue={note ?? ""} required /> : null}
        </>
      ) : null}
      <Textarea
        label="O que foi feito (opcional)"
        name="descricao"
        rows={3}
        maxLength={7000}
        placeholder="Técnica, materiais, anestésico, orientações"
        hint="Vai para a ficha do paciente junto com a data e as etapas."
      />
    </>
  );
}
