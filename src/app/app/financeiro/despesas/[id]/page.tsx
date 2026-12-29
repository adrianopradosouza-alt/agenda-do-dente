import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ActionForm } from "@/components/action-form";
import { ConfirmForm } from "@/components/confirm";
import { Button, Card, Skeleton } from "@/components/ui";
import { requireFinance, requireUuid, type Expense } from "@/lib/finance";
import { todayInTz } from "@/lib/time";
import { deleteExpense, saveExpense } from "../../actions";
import { ExpenseFields } from "../fields";

export const metadata = { title: "Despesa · Agenda do Dente" };

export default function DespesaPage(props: PageProps<"/app/financeiro/despesas/[id]">) {
  return (
    <Suspense fallback={<Skeleton className="h-96" />}>
      <Edit {...props} />
    </Suspense>
  );
}

async function Edit({ params }: PageProps<"/app/financeiro/despesas/[id]">) {
  const { id } = await params;
  requireUuid(id);
  const { supabase, active } = await requireFinance(true);
  const { data } = await supabase.from("expenses").select("*").eq("id", id).eq("clinic_id", active.clinicId).maybeSingle();
  if (!data) notFound();
  const expense = data as Expense;
  const mes = expense.due_on.slice(0, 7);
  return (
    <div className="max-w-xl space-y-6">
      <div>
        <Link href={`/app/financeiro/despesas?mes=${mes}`} className="text-sm text-brand hover:underline">
          ‹ Despesas
        </Link>
        <h1 className="mt-1 text-2xl font-bold">Alterar despesa</h1>
      </div>
      <Card className="space-y-4">
        <ActionForm
          action={saveExpense}
          confirm={{ title: "Salvar as alterações da despesa?", message: "Vale só para esta, não para as repetições dos outros meses.", details: [{ label: "Descrição", name: "descricao" }, { label: "Valor", name: "valor" }, { label: "Vencimento", name: "vencimento" }, { label: "Paga em", name: "pago_em" }] }}
          submitLabel="Salvar"
        >
          <ExpenseFields expense={expense} today={todayInTz(active.timezone)} />
        </ActionForm>
      </Card>
      <ConfirmForm action={deleteExpense} confirm={{ title: `Excluir ${expense.description}?`, message: "Exclui só esta, não as repetições dos outros meses. Não dá para desfazer.", danger: true }}>
        <input type="hidden" name="id" value={expense.id} />
        <input type="hidden" name="mes" value={mes} />
        <Button variant="danger">Excluir despesa</Button>
      </ConfirmForm>
    </div>
  );
}
