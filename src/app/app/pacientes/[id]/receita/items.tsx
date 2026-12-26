"use client";

import { useState } from "react";
import { Button, Field, Select } from "@/components/ui";
import { MAX_ITEMS, type PrescriptionItem } from "@/lib/clinical";

type Row = PrescriptionItem & { key: number };
const empty = { name: "", quantity: "", directions: "", use: "interno" as const };

export function PrescriptionItems({ initial }: { initial?: PrescriptionItem[] }) {
  const [rows, setRows] = useState<Row[]>(() => (initial?.length ? initial : [empty]).map((it, key) => ({ ...it, key })));
  const [next, setNext] = useState(rows.length);

  return (
    <div className="space-y-4">
      {rows.map((row, i) => (
        <fieldset key={row.key} className="space-y-3 rounded-lg border border-slate-200 p-4">
          <legend className="px-1 text-sm font-semibold">Medicamento {i + 1}</legend>
          <Field
            label="Nome, concentração e forma"
            name="item_name"
            defaultValue={row.name}
            required
            maxLength={300}
            hint="Nome genérico, por extenso. Ex.: Nome 500 mg, comprimido."
          />
          <div className="grid gap-3 sm:grid-cols-[1fr_150px]">
            <Field
              label="Quantidade total"
              name="item_quantity"
              defaultValue={row.quantity}
              required
              maxLength={120}
              hint="Em número e por extenso. Ex.: 12 (doze) comprimidos."
            />
            <Select label="Uso" name="item_use" defaultValue={row.use}>
              <option value="interno">Interno</option>
              <option value="externo">Externo</option>
            </Select>
          </div>
          <Field
            label="Modo de usar"
            name="item_directions"
            defaultValue={row.directions}
            required
            maxLength={600}
            hint="Dose, intervalo e por quantos dias."
          />
          {rows.length > 1 ? (
            <button
              type="button"
              onClick={() => setRows(rows.filter((r) => r.key !== row.key))}
              className="text-sm font-medium text-red-700 hover:underline"
            >
              Remover medicamento {i + 1}
            </button>
          ) : null}
        </fieldset>
      ))}
      {rows.length < MAX_ITEMS ? (
        <Button
          type="button"
          variant="secondary"
          onClick={() => {
            setRows([...rows, { ...empty, key: next }]);
            setNext(next + 1);
          }}
        >
          Adicionar medicamento
        </Button>
      ) : null}
    </div>
  );
}
