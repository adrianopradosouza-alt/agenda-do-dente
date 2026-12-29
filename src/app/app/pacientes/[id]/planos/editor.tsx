"use client";

import { useState } from "react";
import { ActionForm } from "@/components/action-form";
import { DentistPicker, Textarea } from "@/components/clinical";
import { Arches, OdontogramDefs, Tooth, lookOf } from "@/components/odontogram/tooth";
import { DentitionTabs, describeState } from "@/components/odontogram/view";
import { Button, Card, Field, Select } from "@/components/ui";
import type { OwnDentist } from "@/lib/clinical-access";
import { centsToInput, formatCents, parseCents } from "@/lib/money";
import { POINTS, TREATMENTS, mouthState, pointName, pointsFor, toothName, type Point, type ToothMark } from "@/lib/odontogram";
import { itemLabel, type PlanItem, type Procedure } from "@/lib/plans";
import { savePlan } from "./actions";

type Row = Pick<PlanItem, "name" | "treatment" | "tooth" | "points" | "sessions_done"> & {
  key: string;
  id: string | null;
  procedure_id: string | null;
  dentist_id: string;
  sessions: string;
  price: string;
  completed: boolean;
};

const input =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-brand focus:ring-2 focus:ring-brand/20 disabled:bg-slate-100";

/** Montagem do plano: escolhe o procedimento da tabela e os dentes, e o total soma sozinho. */
export function PlanEditor({
  patientId,
  patientName,
  planId,
  accepted = false,
  items = [],
  discountCents = 0,
  notes,
  procedures,
  writers,
  dentists,
  before,
  startDeciduous,
}: {
  patientId: string;
  patientName: string;
  planId?: string;
  /** O paciente já aceitou alguma versão. */
  accepted?: boolean;
  items?: PlanItem[];
  discountCents?: number;
  notes?: string | null;
  procedures: Procedure[];
  /** Cadastros ligados ao login: em nome de quem o plano é montado. */
  writers: OwnDentist[];
  /** Dentistas do consultório, para dizer quem faz cada etapa. */
  dentists: { id: string; full_name: string }[];
  /** Marcações já guardadas no odontograma, mostradas como fundo. */
  before: ToothMark[];
  startDeciduous: boolean;
}) {
  const [rows, setRows] = useState<Row[]>(() =>
    items.map((i) => ({
      ...i,
      key: i.id,
      dentist_id: i.dentist_id ?? "",
      sessions: String(i.sessions),
      price: centsToInput(i.price_cents),
      completed: Boolean(i.completed_at),
    })),
  );
  const [discount, setDiscount] = useState(discountCents ? centsToInput(discountCents) : "");
  const [procedureId, setProcedureId] = useState("");
  const [teeth, setTeeth] = useState<number[]>([]);
  const [points, setPoints] = useState<Point[]>([]);
  const [sessions, setSessions] = useState("1");
  const [deciduous, setDeciduous] = useState(startDeciduous);

  const procedure = procedures.find((p) => p.id === procedureId);
  const scope = procedure?.treatment ? TREATMENTS[procedure.treatment].scope : null;
  const needsPoints = scope === "points" && teeth.length > 0;
  const planned: ToothMark[] = rows
    .filter((r) => !r.completed && r.tooth && r.treatment)
    .map((r) => ({ tooth: r.tooth!, points: r.points, treatment: r.treatment!, status: "todo" }));
  const mouth = mouthState([...before, ...planned]);

  const cents = (raw: string) => (raw.trim() ? parseCents(raw) : null);
  const subtotal = rows.reduce((sum, r) => sum + (cents(r.price) ?? 0), 0);
  const discountValue = discount.trim() ? parseCents(discount) : 0;
  const discountBad = discountValue === null || discountValue > subtotal;
  const total = subtotal - (discountBad ? 0 : discountValue);
  const change = (key: string, patch: Partial<Row>) =>
    setRows((all) => all.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const move = (index: number, by: number) =>
    setRows((all) => {
      const next = [...all];
      [next[index], next[index + by]] = [next[index + by], next[index]];
      return next;
    });

  function add() {
    if (!procedure) return;
    const base = {
      id: null,
      procedure_id: procedure.id,
      name: procedure.name,
      treatment: procedure.treatment,
      dentist_id: "",
      sessions: Number(sessions) >= 1 ? String(Math.floor(Number(sessions))) : "1",
      sessions_done: 0,
      price: centsToInput(procedure.price_cents),
      completed: false,
    };
    const chosen: (number | null)[] = teeth.length ? [...teeth].sort((a, b) => a - b) : [null];
    setRows((all) => [
      ...all,
      ...chosen.map((tooth) => ({
        ...base,
        key: crypto.randomUUID(),
        tooth,
        points: tooth && procedure.treatment ? pointsFor(procedure.treatment, points) : [],
      })),
    ]);
    setProcedureId("");
    setTeeth([]);
    setPoints([]);
    setSessions("1");
  }

  return (
    <div className="space-y-6">
      <Card className="space-y-5">
        <h2 className="font-semibold">Incluir etapa</h2>
        <OdontogramDefs />
        <div className="grid gap-4 sm:grid-cols-[1fr_8rem]">
          <Select
            label="Procedimento"
            value={procedureId}
            onChange={(e) => {
              setProcedureId(e.target.value);
              setTeeth([]);
              setPoints([]);
            }}
          >
            <option value="">Selecione</option>
            {procedures.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.price_cents === null ? "sem valor na tabela" : formatCents(p.price_cents)})
              </option>
            ))}
          </Select>
          <Field label="Sessões" type="number" min={1} max={60} value={sessions} onChange={(e) => setSessions(e.target.value)} />
        </div>

        {procedure?.treatment ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-medium text-slate-700">Clique em um ou mais dentes</span>
              <DentitionTabs
                deciduous={deciduous}
                onChange={(v) => {
                  setDeciduous(v);
                  setTeeth([]);
                }}
              />
            </div>
            <Arches deciduous={deciduous}>
              {(t) => {
                const on = teeth.includes(t);
                return (
                  <button
                    type="button"
                    aria-pressed={on}
                    aria-label={`Dente ${t}, ${toothName(t)}: ${describeState(mouth[t])}`}
                    onClick={() => setTeeth((all) => (on ? all.filter((x) => x !== t) : [...all, t]))}
                    className={`block w-full rounded-md p-0.5 hover:bg-brand-soft ${on ? "bg-brand-soft ring-2 ring-brand" : ""}`}
                  >
                    <Tooth tooth={t} look={lookOf(mouth[t])} className="mx-auto w-full max-w-12" />
                    <span className={`mx-auto block w-fit rounded px-1 text-xs font-semibold tabular-nums ${on ? "bg-brand text-white" : ""}`}>
                      {t}
                    </span>
                  </button>
                );
              }}
            </Arches>
            {needsPoints ? (
              <div className="space-y-2">
                <span className="text-sm font-medium text-slate-700">
                  Pontos {teeth.length === 1 ? `do dente ${teeth[0]}` : `dos ${teeth.length} dentes`}
                </span>
                <div className="flex flex-wrap gap-2">
                  {POINTS.map((p) => {
                    const on = points.includes(p);
                    const names = [...new Set(teeth.map((t) => pointName(t, p)))];
                    return (
                      <button
                        key={p}
                        type="button"
                        aria-pressed={on}
                        onClick={() => setPoints((all) => (on ? all.filter((x) => x !== p) : [...all, p]))}
                        className={`rounded-lg border px-3 py-2 text-sm font-medium ${on ? "border-brand bg-brand text-white" : "border-slate-300 bg-white hover:bg-slate-100"}`}
                      >
                        {names.join("/")}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : null}
          </div>
        ) : null}

        <div className="flex flex-wrap items-center gap-3">
          <Button type="button" onClick={add} disabled={!procedure || (needsPoints && points.length === 0)}>
            {teeth.length > 1 ? `Incluir ${teeth.length} etapas, uma por dente` : teeth.length === 1 ? `Incluir no dente ${teeth[0]}` : procedure?.treatment ? "Incluir sem dente específico" : "Incluir no plano"}
          </Button>
          {needsPoints && points.length === 0 ? <span className="text-sm text-amber-800">Marque pelo menos um ponto.</span> : null}
        </div>
      </Card>

      <Card>
        <ActionForm
          action={savePlan}
          confirm={{
            title: planId ? `Salvar as alterações no plano de ${patientName}?` : `Salvar o plano de ${patientName}?`,
            message: accepted
              ? "Se mudar etapas, dentes ou valores, o paciente precisa aceitar de novo. A versão aceita continua guardada."
              : "Depois de salvar, dá para imprimir, apresentar ao paciente e registrar o aceite.",
            details: [
              { label: "Etapas", name: "resumo_etapas" },
              { label: "Total", name: "resumo_total" },
            ],
          }}
          submitLabel="Salvar plano"
          className="space-y-5"
        >
          <h2 className="font-semibold">Etapas do plano, na ordem do tratamento</h2>
          <input type="hidden" name="patient_id" value={patientId} />
          {planId ? <input type="hidden" name="plan_id" value={planId} /> : null}
          <input type="hidden" name="resumo_etapas" value={rows.length} />
          <input type="hidden" name="resumo_total" value={formatCents(total)} />
          <input
            type="hidden"
            name="itens"
            value={JSON.stringify(
              rows.map((r) => ({
                id: r.id,
                procedure_id: r.procedure_id,
                tooth: r.tooth,
                points: r.points,
                dentist_id: r.dentist_id || null,
                sessions: r.sessions,
                price: r.price,
              })),
            )}
          />

          {rows.length === 0 ? (
            <p className="rounded-lg bg-slate-50 px-4 py-6 text-center text-sm text-slate-500">
              Nenhuma etapa ainda. Escolha um procedimento acima.
            </p>
          ) : (
            <ol className="divide-y divide-slate-100 rounded-lg border border-slate-200">
              {rows.map((r, i) => {
                const label = itemLabel(r);
                return (
                  <li key={r.key} className="space-y-3 px-4 py-3">
                    <div className="flex items-start gap-3">
                      <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-brand-soft text-xs font-bold text-brand-dark">
                        {i + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="font-medium break-words">{label}</p>
                        {r.completed ? (
                          <p className="text-xs text-emerald-700">Concluída: não muda mais.</p>
                        ) : r.sessions_done ? (
                          <p className="text-xs text-slate-500">{r.sessions_done} {r.sessions_done === 1 ? "sessão já feita" : "sessões já feitas"}</p>
                        ) : null}
                      </div>
                      <div className="flex shrink-0 items-center gap-1 text-slate-600">
                        <button type="button" aria-label={`Subir ${label}`} disabled={i === 0} onClick={() => move(i, -1)} className="rounded px-2 py-1 hover:bg-slate-100 disabled:opacity-30">
                          ↑
                        </button>
                        <button type="button" aria-label={`Descer ${label}`} disabled={i === rows.length - 1} onClick={() => move(i, 1)} className="rounded px-2 py-1 hover:bg-slate-100 disabled:opacity-30">
                          ↓
                        </button>
                        {r.completed || r.sessions_done ? null : (
                          <button type="button" aria-label={`Retirar ${label}`} onClick={() => setRows((all) => all.filter((x) => x.key !== r.key))} className="rounded px-2 py-1 text-sm font-medium text-red-700 hover:bg-red-50">
                            Retirar
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-3 pl-9 sm:grid-cols-[8rem_6rem_1fr]">
                      <label className="space-y-1 text-xs text-slate-500">
                        Valor (R$)
                        <input value={r.price} onChange={(e) => change(r.key, { price: e.target.value })} disabled={r.completed} required inputMode="decimal" placeholder="0,00" className={`${input} text-right tabular-nums`} />
                      </label>
                      <label className="space-y-1 text-xs text-slate-500">
                        Sessões
                        <input type="number" min={r.sessions_done + 1} max={60} value={r.sessions} onChange={(e) => change(r.key, { sessions: e.target.value })} disabled={r.completed} required className={input} />
                      </label>
                      {dentists.length > 1 ? (
                        <label className="col-span-2 space-y-1 text-xs text-slate-500 sm:col-span-1">
                          Quem faz
                          <select value={r.dentist_id} onChange={(e) => change(r.key, { dentist_id: e.target.value })} disabled={r.completed} className={input}>
                            <option value="">Qualquer dentista</option>
                            {dentists.map((d) => (
                              <option key={d.id} value={d.id}>
                                {d.full_name}
                              </option>
                            ))}
                          </select>
                        </label>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ol>
          )}

          <div className="ml-auto max-w-sm space-y-3 rounded-lg bg-slate-50 p-4">
            <div className="flex justify-between text-sm text-slate-600">
              <span>Soma das etapas</span>
              <span className="tabular-nums">{formatCents(subtotal)}</span>
            </div>
            <label className="flex items-center justify-between gap-4 text-sm text-slate-600">
              Desconto (R$)
              <input name="desconto" value={discount} onChange={(e) => setDiscount(e.target.value)} inputMode="decimal" placeholder="0,00" className={`${input} max-w-32 text-right tabular-nums`} />
            </label>
            {discountBad ? <p role="alert" className="text-sm text-red-700">O desconto precisa ser menor que a soma das etapas.</p> : null}
            <div className="flex items-baseline justify-between border-t border-slate-200 pt-3" aria-live="polite">
              <span className="font-semibold">Valor total</span>
              <span className="text-2xl font-bold tabular-nums">{formatCents(total)}</span>
            </div>
            <p className="text-xs text-slate-500">O paciente vê só o valor total no documento impresso.</p>
          </div>

          <Textarea label="Observações para o paciente (opcional)" name="notes" rows={3} maxLength={2000} defaultValue={notes ?? ""} hint="Saem no documento impresso. Ex.: forma de pagamento combinada, orientações." />
          <DentistPicker dentists={writers} />
        </ActionForm>
      </Card>
    </div>
  );
}
