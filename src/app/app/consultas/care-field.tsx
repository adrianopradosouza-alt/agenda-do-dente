"use client";

import { useEffect, useRef, useState } from "react";
import { Field, Select } from "@/components/ui";
import { NO_PLAN_REASONS, STEP_PREFIX, isNoPlanReason, type PlanStep } from "@/lib/plans";

function stepText(s: PlanStep): string {
  if (s.completed) return `${s.label} (concluída)`;
  if (!s.available) return `${s.label} (já tem consulta marcada)`;
  return s.sessions > 1 ? `${s.label} (${s.sessions_done} de ${s.sessions} sessões feitas)` : s.label;
}

/**
 * O que será feito na consulta: uma etapa do plano aceito ou um atendimento sem plano, com o motivo.
 * Com etapa, o procedimento vem dela e o campo de texto some.
 */
export function CareField({
  steps,
  value = "",
  note,
  procedure,
  required,
}: {
  steps: PlanStep[];
  /** "etapa:<id>" ou o motivo. */
  value?: string;
  note?: string | null;
  procedure?: string | null;
  required?: boolean;
}) {
  const select = useRef<HTMLSelectElement>(null);
  const [selected, setSelected] = useState(value);
  useEffect(() => {
    const form = select.current?.form;
    // O campo só volta ao valor inicial depois do evento.
    const onReset = () => setTimeout(() => setSelected(select.current?.value ?? ""));
    form?.addEventListener("reset", onReset);
    return () => form?.removeEventListener("reset", onReset);
  }, []);

  return (
    <>
      <div className="space-y-1">
        <Select
          ref={select}
          label="O que será feito"
          name="vinculo"
          defaultValue={value}
          onChange={(e) => setSelected(e.target.value)}
          required={required}
        >
          <option value="">Selecione</option>
          {steps.length ? (
            <optgroup label="Etapas do plano de tratamento">
              {steps.map((s) => (
                <option key={s.id} value={STEP_PREFIX + s.id} disabled={!s.available && value !== STEP_PREFIX + s.id}>
                  {stepText(s)}
                </option>
              ))}
            </optgroup>
          ) : null}
          <optgroup label="Atendimento sem plano">
            {Object.entries(NO_PLAN_REASONS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </optgroup>
        </Select>
        {steps.length ? null : (
          <p className="text-xs text-slate-500">
            Este paciente não tem etapas de um plano aceito para agendar. Escolha o motivo do atendimento.
          </p>
        )}
      </div>
      {selected === "other" ? (
        <Field label="Qual é o motivo?" name="motivo_texto" maxLength={200} defaultValue={note ?? ""} required placeholder="Ex.: tratamento iniciado antes do plano" />
      ) : null}
      {selected.startsWith(STEP_PREFIX) ? null : (
        <Field
          label="Procedimento (opcional)"
          name="procedimento"
          placeholder="Ex.: avaliação, limpeza, canal"
          defaultValue={(isNoPlanReason(value) || !value ? procedure : null) ?? ""}
          list="procedimentos"
          autoComplete="off"
        />
      )}
    </>
  );
}
