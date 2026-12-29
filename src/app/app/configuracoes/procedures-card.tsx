"use client";

import { useState } from "react";
import { ActionForm } from "@/components/action-form";
import { Alert, Button, Card } from "@/components/ui";
import { centsToInput } from "@/lib/money";
import { TREATMENTS } from "@/lib/odontogram";
import type { Procedure } from "@/lib/plans";
import { saveProcedures } from "./actions";

type Row = { id: string; name: string; price: string; treatment: string };

const input =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-brand focus:ring-2 focus:ring-brand/20";

/** Tabela de procedimentos e valores, usada no plano de tratamento e como sugestão ao agendar. */
export function ProceduresCard({ procedures, ok }: { procedures: Procedure[]; ok: string | null }) {
  const [rows, setRows] = useState<Row[]>(() =>
    procedures.map((p) => ({ id: p.id, name: p.name, price: centsToInput(p.price_cents), treatment: p.treatment ?? "" })),
  );
  const [removed, setRemoved] = useState<string[]>([]);
  const change = (id: string, patch: Partial<Row>) =>
    setRows((all) => all.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  const missing = rows.filter((r) => !r.price.trim()).length;

  return (
    <Card className="space-y-5">
      <div id="procedimentos-e-valores" className="scroll-mt-6">
        <h2 className="font-semibold">Procedimentos e valores</h2>
        <p className="text-sm text-slate-600">
          Ao montar um plano de tratamento, o dentista escolhe nesta tabela e os valores são somados. Mudar um valor aqui
          não altera os planos já montados. Os nomes também aparecem como sugestão ao marcar uma consulta.
        </p>
      </div>
      {ok ? <Alert kind="success">{ok}</Alert> : null}
      {missing ? (
        <p className="rounded-lg bg-amber-50 px-4 py-2.5 text-sm text-amber-900">
          {missing === 1 ? "1 procedimento ainda está sem valor." : `${missing} procedimentos ainda estão sem valor.`} Sem
          valor na tabela, o dentista digita o preço em cada plano.
        </p>
      ) : null}
      <ActionForm
        action={saveProcedures}
        confirm={{
          title: "Salvar a tabela de procedimentos?",
          message: "Vale para os próximos planos. Os planos já montados não mudam.",
          details: [{ label: "Excluídos", name: "excluidos_nomes" }],
        }}
        submitLabel="Salvar tabela"
      >
        <input type="hidden" name="linhas" value={JSON.stringify(rows)} />
        <input type="hidden" name="excluidos" value={JSON.stringify(removed)} />
        <input
          type="hidden"
          name="excluidos_nomes"
          value={procedures.filter((p) => removed.includes(p.id)).map((p) => p.name).join(", ")}
        />
        <div className="hidden gap-3 text-xs font-medium text-slate-500 sm:grid sm:grid-cols-[1fr_8rem_11rem_4.5rem]">
          <span>Procedimento</span>
          <span>Valor (R$)</span>
          <span>No odontograma</span>
        </div>
        <ul className="space-y-4 sm:space-y-2">
          {rows.map((r) => (
            <li key={r.id} className="grid grid-cols-2 gap-2 sm:grid-cols-[1fr_8rem_11rem_4.5rem] sm:gap-3">
              <input
                aria-label="Procedimento"
                value={r.name}
                onChange={(e) => change(r.id, { name: e.target.value })}
                maxLength={120}
                required
                placeholder="Ex.: Restauração em resina"
                className={`${input} col-span-2 sm:col-span-1`}
              />
              <input
                aria-label={`Valor de ${r.name || "novo procedimento"}`}
                value={r.price}
                onChange={(e) => change(r.id, { price: e.target.value })}
                inputMode="decimal"
                placeholder="0,00"
                className={`${input} text-right tabular-nums`}
              />
              <select
                aria-label={`${r.name || "Novo procedimento"} no odontograma`}
                value={r.treatment}
                onChange={(e) => change(r.id, { treatment: e.target.value })}
                className={input}
              >
                <option value="">Não marca dente</option>
                {Object.entries(TREATMENTS).map(([k, t]) => (
                  <option key={k} value={k}>
                    {t.label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                aria-label={`Excluir ${r.name || "novo procedimento"}`}
                onClick={() => {
                  setRows((all) => all.filter((x) => x.id !== r.id));
                  if (procedures.some((p) => p.id === r.id)) setRemoved((all) => [...all, r.id]);
                }}
                className="col-span-2 justify-self-end rounded px-2 py-1 text-sm font-medium text-red-700 hover:bg-red-50 sm:col-span-1"
              >
                Excluir
              </button>
            </li>
          ))}
        </ul>
        <Button
          type="button"
          variant="secondary"
          onClick={() => setRows((all) => [...all, { id: crypto.randomUUID(), name: "", price: "", treatment: "" }])}
        >
          Adicionar procedimento
        </Button>
        <p className="text-xs text-slate-500">
          “No odontograma” define como o dente é marcado quando a etapa entra no plano e quando é concluída.
        </p>
      </ActionForm>
    </Card>
  );
}
