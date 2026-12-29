"use client";

import { useState } from "react";
import { Arches, OdontogramDefs, Tooth, lookOf } from "@/components/odontogram/tooth";
import { DentitionTabs, describeState } from "@/components/odontogram/view";
import { Button, Select } from "@/components/ui";
import {
  POINTS,
  STATUS_LABEL,
  TREATMENTS,
  markText,
  marksSummary,
  mouthState,
  pointName,
  pointsFor,
  toothName,
  type MarkStatus,
  type Point,
  type ToothMark,
  type Treatment,
} from "@/lib/odontogram";

/**
 * Marcação dos dentes dentro do formulário do registro. "before" são as marcações já guardadas,
 * mostradas como fundo; "initial" são as deste registro (na correção).
 */
export function OdontogramField({
  before,
  initial = [],
  startDeciduous,
  collapsed = false,
}: {
  before: ToothMark[];
  initial?: ToothMark[];
  startDeciduous: boolean;
  collapsed?: boolean;
}) {
  const [marks, setMarks] = useState<ToothMark[]>(initial);
  const [open, setOpen] = useState(!collapsed);
  const [deciduous, setDeciduous] = useState(startDeciduous);
  const [treatment, setTreatment] = useState<Treatment | "">("");
  const [status, setStatus] = useState<MarkStatus>("done");
  const [tooth, setTooth] = useState<number | null>(null);

  const mouth = mouthState([...before, ...marks]);
  const plan = tooth === null ? [] : (mouthState(before)[tooth]?.todo ?? []);
  const same = (m: ToothMark, t: number, tr: Treatment, st: MarkStatus) =>
    m.tooth === t && m.treatment === tr && m.status === st;
  const current = treatment && tooth !== null ? marks.find((m) => same(m, tooth, treatment, status)) : undefined;

  /** Grava os pontos de uma marcação; sem pontos, ela sai da lista. */
  function put(t: number, tr: Treatment, st: MarkStatus, points: Point[] | null) {
    setMarks((all) => {
      const next = { tooth: t, treatment: tr, status: st, points: points ? pointsFor(tr, points) : [] };
      const keep = points !== null && (TREATMENTS[tr].scope === "tooth" || next.points.length > 0);
      const index = all.findIndex((m) => same(m, t, tr, st));
      if (index < 0) return keep ? [...all, next] : all;
      return keep ? all.map((m, i) => (i === index ? next : m)) : all.filter((_, i) => i !== index);
    });
  }

  function toggle(p: Point) {
    if (!treatment || tooth === null) return;
    if (TREATMENTS[treatment].scope !== "points") return put(tooth, treatment, status, current ? null : ["R"]);
    const points = current?.points ?? [];
    put(tooth, treatment, status, points.includes(p) ? points.filter((x) => x !== p) : [...points, p]);
  }

  const scope = treatment ? TREATMENTS[treatment].scope : "points";

  return (
    <div className="space-y-4">
      <input type="hidden" name="teeth" value={JSON.stringify(marks)} />
      <input type="hidden" name="teeth_summary" value={marksSummary(marks)} />

      {open ? (
        <fieldset className="space-y-4 rounded-lg border border-slate-200 p-4">
          <legend className="px-1 text-sm font-semibold">Odontograma deste atendimento</legend>
          <OdontogramDefs />
          <div className="grid gap-4 sm:grid-cols-2">
            <Select
              label="1. Escolha o tratamento"
              value={treatment}
              onChange={(e) => setTreatment(e.target.value as Treatment | "")}
            >
              <option value="">Selecione</option>
              {Object.entries(TREATMENTS).map(([k, t]) => (
                <option key={k} value={k}>
                  {t.label}
                </option>
              ))}
            </Select>
            <div className="space-y-1">
              <span className="text-sm font-medium text-slate-700">Situação</span>
              <div role="group" aria-label="Situação" className="grid grid-cols-3 gap-1">
                {(["done", "todo", "existing"] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    aria-pressed={status === s}
                    onClick={() => setStatus(s)}
                    className={`rounded-lg border px-2 py-2 text-sm font-medium ${status === s ? "border-brand bg-brand-soft text-brand-dark" : "border-slate-300 text-slate-600 hover:bg-slate-50"}`}
                  >
                    {STATUS_LABEL[s]}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-medium text-slate-700">2. Clique no dente</span>
              <DentitionTabs
                deciduous={deciduous}
                onChange={(v) => {
                  setDeciduous(v);
                  setTooth(null);
                }}
              />
            </div>
            <Arches deciduous={deciduous}>
              {(t) => {
                const marked = marks.some((m) => m.tooth === t);
                return (
                  <button
                    type="button"
                    aria-pressed={tooth === t}
                    aria-label={`Dente ${t}, ${toothName(t)}: ${describeState(mouth[t])}`}
                    onClick={() => setTooth(t)}
                    className={`block w-full rounded-md p-0.5 hover:bg-brand-soft ${tooth === t ? "bg-brand-soft ring-2 ring-brand" : ""}`}
                  >
                    <Tooth tooth={t} look={lookOf(mouth[t])} className="mx-auto w-full max-w-12" />
                    <span
                      className={`mx-auto block w-fit rounded px-1 text-center text-xs font-semibold tabular-nums ${marked ? "bg-brand text-white" : ""}`}
                    >
                      {t}
                    </span>
                  </button>
                );
              }}
            </Arches>
          </div>

          {tooth !== null ? (
            <div className="space-y-3 rounded-lg bg-slate-50 p-4">
              <p className="text-sm font-medium text-slate-700">
                3. {scope === "points" ? "Marque os pontos do dente" : "Marque o dente"}{" "}
                <strong>
                  {tooth}, {toothName(tooth).toLowerCase()}
                </strong>
              </p>
              <div className="flex flex-wrap items-center gap-5">
                <Tooth tooth={tooth} look={lookOf(mouth[tooth])} onPoint={toggle} className="w-28 shrink-0" />
                <div className="min-w-0 flex-1 space-y-2">
                  {!treatment ? (
                    <p className="text-sm text-amber-800">Escolha primeiro o tratamento, no passo 1.</p>
                  ) : scope === "points" ? (
                    <div className="flex flex-wrap gap-2">
                      {POINTS.map((p) => {
                        const on = current?.points.includes(p) ?? false;
                        return (
                          <button
                            key={p}
                            type="button"
                            aria-pressed={on}
                            onClick={() => toggle(p)}
                            className={`rounded-lg border px-3 py-2 text-sm font-medium ${on ? "border-brand bg-brand text-white" : "border-slate-300 bg-white hover:bg-slate-100"}`}
                          >
                            {pointName(tooth, p)}
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <Button type="button" variant={current ? "secondary" : "primary"} onClick={() => toggle("R")}>
                      {current ? "Desmarcar" : "Marcar"} {TREATMENTS[treatment].label.toLowerCase()} no {tooth}
                    </Button>
                  )}
                </div>
              </div>
              {plan.length ? (
                <ul className="space-y-2 border-t border-slate-200 pt-3 text-sm">
                  {plan.map((m) => {
                    const settled = marks.some(
                      (x) => x.tooth === m.tooth && x.treatment === m.treatment && x.status !== "todo",
                    );
                    return (
                      <li key={m.treatment} className="flex flex-wrap items-center gap-2">
                        <span>
                          A tratar: <strong>{markText(m)}</strong>
                        </span>
                        {settled ? null : (
                          <>
                            <Button type="button" variant="secondary" onClick={() => put(m.tooth, m.treatment, "done", m.points)}>
                              Tratado agora
                            </Button>
                            <Button type="button" variant="secondary" onClick={() => put(m.tooth, m.treatment, "cleared", m.points)}>
                              Retirar do plano
                            </Button>
                          </>
                        )}
                      </li>
                    );
                  })}
                </ul>
              ) : null}
            </div>
          ) : null}
        </fieldset>
      ) : null}

      <div className="space-y-2 text-sm">
        {marks.length ? (
          <>
            <p className="font-medium text-slate-700">Dentes marcados neste registro</p>
            <ul className="space-y-1">
              {marks.map((m) => (
                <li key={`${m.tooth}-${m.treatment}-${m.status}`} className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 px-3 py-1.5">
                  <span>
                    <strong>{m.tooth}</strong> {markText(m)} · {STATUS_LABEL[m.status]}
                  </span>
                  {open ? (
                    <button
                      type="button"
                      onClick={() => put(m.tooth, m.treatment, m.status, null)}
                      aria-label={`Remover ${markText(m)} do dente ${m.tooth}`}
                      className="rounded px-2 py-1 font-medium text-red-700 hover:bg-red-50"
                    >
                      Remover
                    </button>
                  ) : null}
                </li>
              ))}
            </ul>
          </>
        ) : null}
        {open ? null : (
          <Button type="button" variant="secondary" onClick={() => setOpen(true)}>
            {marks.length ? "Alterar dentes marcados" : "Marcar dentes no odontograma"}
          </Button>
        )}
      </div>
    </div>
  );
}
