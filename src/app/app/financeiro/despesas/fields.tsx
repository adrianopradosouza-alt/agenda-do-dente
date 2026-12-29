import { Field, Select } from "@/components/ui";
import { CATEGORY_LABELS, type Expense } from "@/lib/finance";
import { centsToInput } from "@/lib/money";

export function ExpenseFields({ expense, today }: { expense?: Expense; today: string }) {
  return (
    <>
      {expense ? <input type="hidden" name="id" value={expense.id} /> : null}
      <Field label="Descrição" name="descricao" defaultValue={expense?.description} maxLength={160} required placeholder="Ex.: Aluguel da sala" />
      <Select label="Categoria" name="categoria" defaultValue={expense?.category ?? ""} required>
        <option value="" disabled>
          Escolha
        </option>
        {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
          <option key={k} value={k}>
            {label}
          </option>
        ))}
      </Select>
      <Field label="Valor (R$)" name="valor" inputMode="decimal" defaultValue={centsToInput(expense?.amount_cents)} placeholder="0,00" required />
      <Field label="Vencimento" name="vencimento" type="date" defaultValue={expense?.due_on ?? today} required />
      <Field label="Paga em" name="pago_em" type="date" max={today} defaultValue={expense?.paid_on ?? ""} hint="Deixe em branco se ainda não pagou." />
    </>
  );
}
