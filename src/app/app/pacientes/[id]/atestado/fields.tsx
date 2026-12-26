"use client";

import { useState } from "react";
import { Field, Select } from "@/components/ui";
import { MAX_LEAVE_DAYS } from "@/lib/clinical";

type Kind = "leave" | "attendance" | "companion";

export function CertificateFields({
  today,
  date,
  start,
  end,
}: {
  today: string;
  date: string;
  start?: string;
  end?: string;
}) {
  const [kind, setKind] = useState<Kind>("leave");
  const [cid, setCid] = useState("");
  return (
    <>
      <Select label="Tipo" name="kind" value={kind} onChange={(e) => setKind(e.target.value as Kind)}>
        <option value="leave">Atestado de afastamento (dias de repouso)</option>
        <option value="attendance">Declaração de comparecimento (só o horário)</option>
        <option value="companion">Declaração de acompanhante</option>
      </Select>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Data do atendimento" name="date" type="date" max={today} defaultValue={date} required />
        {kind === "leave" ? (
          <Field label="Dias de afastamento" name="days" type="number" min={1} max={MAX_LEAVE_DAYS} defaultValue={1} required />
        ) : (
          <>
            <Field label="Chegada" name="start" type="time" defaultValue={start} required />
            <Field label="Saída" name="end" type="time" defaultValue={end} required />
          </>
        )}
      </div>
      {kind === "companion" ? <Field label="Nome do acompanhante" name="companion" maxLength={160} required /> : null}
      <Field
        label="Finalidade (opcional)"
        name="purpose"
        maxLength={160}
        placeholder="Ex.: trabalhistas, escolares"
        hint="Aparece como “para fins ...”."
      />
      {kind === "leave" ? (
        <div className="space-y-2 rounded-lg border border-slate-200 p-4">
          <Field
            label="CID (opcional)"
            name="cid"
            maxLength={5}
            value={cid}
            onChange={(e) => setCid(e.target.value)}
            hint="Revela o diagnóstico. O atestado vale sem ele."
          />
          {cid.trim() ? (
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" name="cid_authorized" required className="mt-0.5 h-4 w-4 shrink-0" />O paciente autorizou
              incluir o CID e vai assinar a autorização no próprio atestado.
            </label>
          ) : null}
        </div>
      ) : null}
    </>
  );
}
