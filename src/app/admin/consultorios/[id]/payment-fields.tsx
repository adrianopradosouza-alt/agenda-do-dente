"use client";

import { useState } from "react";
import { Field, Select } from "@/components/ui";

type Plan = { value: "monthly" | "yearly"; label: string; amount: string; coversUntil: string };

/** Trocar o plano preenche o valor e o novo vencimento, que continuam editáveis. */
export function PaymentFields({
  plans,
  initial,
  today,
  methods,
}: {
  plans: Plan[];
  initial: Plan["value"];
  today: string;
  methods: { value: string; label: string }[];
}) {
  const [plan, setPlan] = useState(initial);
  const chosen = plans.find((p) => p.value === plan)!;
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Select label="Plano" name="plan" value={plan} onChange={(e) => setPlan(e.target.value as Plan["value"])}>
        {plans.map((p) => (
          <option key={p.value} value={p.value}>
            {p.label}
          </option>
        ))}
      </Select>
      <Field key={`valor-${plan}`} label="Valor recebido (R$)" name="amount" inputMode="decimal" required defaultValue={chosen.amount} />
      <Select label="Forma de pagamento" name="method" defaultValue="pix">
        {methods.map((m) => (
          <option key={m.value} value={m.value}>
            {m.label}
          </option>
        ))}
      </Select>
      <Field label="Data do pagamento" name="paid_on" type="date" required max={today} defaultValue={today} />
      <Field
        key={`ate-${plan}`}
        label="Pago até"
        name="covers_until"
        type="date"
        required
        defaultValue={chosen.coversUntil}
        hint="Conta a partir do fim do período atual."
      />
      <Field label="Observação (opcional)" name="notes" maxLength={500} />
    </div>
  );
}
