"use client";

import { useState } from "react";
import { Field, Select } from "@/components/ui";
import { centsToInput } from "@/lib/money";
import type { Procedure } from "@/lib/plans";

/** Descrição e valor. Escolher um procedimento da tabela preenche os dois, e ainda dá para mudar. */
export function ValueFields({ procedures, description }: { procedures: Procedure[]; description: string }) {
  const match = procedures.find((p) => p.name === description);
  const [text, setText] = useState(description);
  const [price, setPrice] = useState(centsToInput(match?.price_cents));
  return (
    <>
      {procedures.length ? (
        <Select
          label="Procedimento da tabela (opcional)"
          defaultValue={match?.id ?? ""}
          onChange={(e) => {
            const p = procedures.find((x) => x.id === e.target.value);
            if (!p) return;
            setText(p.name);
            setPrice(centsToInput(p.price_cents));
          }}
        >
          <option value="">Outro</option>
          {procedures.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </Select>
      ) : null}
      <Field label="Descrição" name="descricao" value={text} onChange={(e) => setText(e.target.value)} maxLength={160} required placeholder="Ex.: Avaliação" />
      <Field label="Valor (R$)" name="valor" value={price} onChange={(e) => setPrice(e.target.value)} inputMode="decimal" placeholder="0,00" required />
    </>
  );
}
