"use client";

import { useState } from "react";
import { Arches, Legend, OdontogramDefs, Tooth, lookOf } from "@/components/odontogram/tooth";
import {
  STATUS_LABEL,
  isDeciduous,
  markText,
  mouthState,
  toothName,
  type ToothMark,
  type ToothState,
} from "@/lib/odontogram";

/** Registro com marcações, do mais antigo ao mais novo. */
export type ToothRecord = { id: string; date: string; dentist: string; teeth: ToothMark[] };

export function describeState(s: ToothState | undefined): string {
  if (!s) return "sem marcações";
  const parts: string[] = [];
  if (s.missing) parts.push("ausente");
  if (s.implant) parts.push("implante");
  if (Object.keys(s.now).length && !s.implant) parts.push("com tratamento");
  if (s.todo.length) parts.push(`a tratar: ${s.todo.map(markText).join(", ")}`);
  return parts.join(", ") || "sem marcações";
}

export function DentitionTabs({ deciduous, onChange }: { deciduous: boolean; onChange: (v: boolean) => void }) {
  return (
    <div role="group" aria-label="Dentição" className="inline-flex rounded-lg border border-slate-300 p-0.5 text-sm">
      {[false, true].map((v) => (
        <button
          key={String(v)}
          type="button"
          aria-pressed={deciduous === v}
          onClick={() => onChange(v)}
          className={`rounded-md px-3 py-1 font-medium ${deciduous === v ? "bg-brand text-white" : "text-slate-600 hover:bg-slate-100"}`}
        >
          {v ? "De leite" : "Permanentes"}
        </button>
      ))}
    </div>
  );
}

/** Estado atual da boca. Clicar num dente mostra tudo o que já foi feito nele. */
export function OdontogramView({ records, startDeciduous }: { records: ToothRecord[]; startDeciduous: boolean }) {
  const [deciduous, setDeciduous] = useState(startDeciduous);
  const [selected, setSelected] = useState<number | null>(null);
  const mouth = mouthState(records.flatMap((r) => r.teeth));
  const history =
    selected === null
      ? []
      : records
          .map((r) => ({ ...r, teeth: r.teeth.filter((m) => m.tooth === selected) }))
          .filter((r) => r.teeth.length)
          .reverse();
  const pending = Object.entries(mouth).filter(([, s]) => s.todo.length);

  return (
    <div className="space-y-4">
      <OdontogramDefs />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <DentitionTabs
          deciduous={deciduous}
          onChange={(v) => {
            setDeciduous(v);
            setSelected(null);
          }}
        />
        <Legend />
      </div>
      <Arches deciduous={deciduous}>
        {(t) => (
          <button
            type="button"
            aria-pressed={selected === t}
            aria-label={`Dente ${t}, ${toothName(t)}: ${describeState(mouth[t])}`}
            onClick={() => setSelected(selected === t ? null : t)}
            className={`block w-full rounded-md p-0.5 hover:bg-brand-soft ${selected === t ? "bg-brand-soft ring-2 ring-brand" : ""}`}
          >
            <Tooth tooth={t} look={lookOf(mouth[t])} className="mx-auto w-full max-w-12" />
            <span className="block text-center text-xs font-semibold tabular-nums">{t}</span>
          </button>
        )}
      </Arches>
      <div aria-live="polite" className="rounded-lg bg-slate-50 px-4 py-3 text-sm">
        {selected === null ? (
          <p className="text-slate-600">Clique num dente para ver o que já foi feito nele.</p>
        ) : (
          <div className="space-y-2">
            <p className="font-semibold">
              {selected} · {toothName(selected)}
            </p>
            {history.length === 0 ? <p className="text-slate-600">Nenhuma marcação neste dente.</p> : null}
            <ul className="space-y-1">
              {history.map((r) => (
                <li key={r.id}>
                  <a href={`#${r.id}`} className="font-medium text-brand hover:underline">
                    {r.date}
                  </a>{" "}
                  {r.teeth.map((m) => `${markText(m)}, ${STATUS_LABEL[m.status].toLowerCase()}`).join("; ")}
                  <span className="text-slate-500"> · {r.dentist}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
      {pending.length ? (
        <div className="text-sm">
          <h3 className="mb-1 font-medium">A tratar</h3>
          <ul className="flex flex-wrap gap-2">
            {pending.map(([t, s]) => (
              <li key={t}>
                <button
                  type="button"
                  onClick={() => {
                    setDeciduous(isDeciduous(Number(t)));
                    setSelected(Number(t));
                  }}
                  className="rounded-full border border-red-200 bg-red-50 px-3 py-1 text-red-800 hover:bg-red-100"
                >
                  <strong>{t}</strong> {s.todo.map(markText).join(", ")}
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
