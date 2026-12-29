import Link from "next/link";
import { Suspense } from "react";
import { ActionForm } from "@/components/action-form";
import { ConfirmForm } from "@/components/confirm";
import { Alert, Card, Select, Skeleton } from "@/components/ui";
import { CATEGORY_LABELS, monthFrom, requireFinance, type Expense } from "@/lib/finance";
import { sp } from "@/lib/form";
import { formatCents } from "@/lib/money";
import { formatDateBR, todayInTz } from "@/lib/time";
import { saveExpense, setExpensePaid } from "../actions";
import { Empty, FinanceHeader, Messages, MonthNav } from "../parts";
import { ExpenseFields } from "./fields";

export const metadata = { title: "Despesas · Agenda do Dente" };

export default function DespesasPage(props: PageProps<"/app/financeiro/despesas">) {
  return (
    <Suspense fallback={<Skeleton className="h-96" />}>
      <List {...props} />
    </Suspense>
  );
}

async function List({ searchParams }: PageProps<"/app/financeiro/despesas">) {
  const params = await searchParams;
  const { supabase, active, manager } = await requireFinance(true);
  const today = todayInTz(active.timezone);
  const m = monthFrom(sp(params.mes), today);
  const all = () => supabase.from("expenses").select("*").eq("clinic_id", active.clinicId).order("due_on").order("id").limit(1000);
  const [{ data, error }, { data: lateData }] = await Promise.all([
    all().gte("due_on", m.first).lt("due_on", m.next),
    // Vencidas de meses anteriores aparecem no mês atual, para não ficarem esquecidas.
    m.first === m.current ? all().lt("due_on", m.first).is("paid_on", null) : Promise.resolve({ data: [] }),
  ]);
  const expenses = (data ?? []) as Expense[];
  const late = (lateData ?? []) as Expense[];
  const sum = (list: Expense[]) => list.reduce((s, e) => s + e.amount_cents, 0);
  const mes = m.first.slice(0, 7);
  const row = (e: Expense) => <Row key={e.id} expense={e} today={today} mes={mes} />;

  return (
    <div className="space-y-6">
      <FinanceHeader current="despesas" manager={manager} />
      <Messages params={params} />
      {error ? <Alert>Não foi possível carregar as despesas. Recarregue a página.</Alert> : null}
      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="min-w-0 space-y-4">
          <MonthNav base="/app/financeiro/despesas" title={m.title} previous={m.previous} next={m.next} />
          {late.length ? (
            <Card className="p-0!">
              <h3 className="border-b border-slate-100 px-4 py-3 text-sm font-semibold text-red-700 sm:px-6">
                Vencidas de meses anteriores: {formatCents(sum(late))}
              </h3>
              <ul className="divide-y divide-slate-100 text-sm">{late.map(row)}</ul>
            </Card>
          ) : null}
          <Card className="p-0!">
            <p className="border-b border-slate-100 px-4 py-3 text-sm text-slate-600 sm:px-6">
              Com vencimento no mês: <strong className="text-slate-900">{formatCents(sum(expenses))}</strong> · pagas:{" "}
              {formatCents(sum(expenses.filter((e) => e.paid_on)))} · a pagar: {formatCents(sum(expenses.filter((e) => !e.paid_on)))}
            </p>
            {expenses.length ? <ul className="divide-y divide-slate-100 text-sm">{expenses.map(row)}</ul> : <Empty>Nenhuma despesa com vencimento neste mês.</Empty>}
          </Card>
        </div>
        <Card className="h-fit space-y-4">
          <h2 className="font-semibold">Nova despesa</h2>
          <ActionForm
            action={saveExpense}
            confirm={{
              title: "Lançar esta despesa?",
              details: [
                { label: "Descrição", name: "descricao" },
                { label: "Valor", name: "valor" },
                { label: "Vencimento", name: "vencimento" },
                { label: "Repetir", name: "repetir" },
              ],
            }}
            submitLabel="Lançar despesa"
          >
            <ExpenseFields today={today} />
            <Select label="Repetir" name="repetir" defaultValue="1">
              <option value="1">Só desta vez</option>
              {[2, 3, 6, 12, 24].map((n) => (
                <option key={n} value={n}>
                  Todo mês, por {n} meses
                </option>
              ))}
            </Select>
          </ActionForm>
        </Card>
      </div>
    </div>
  );
}

function Row({ expense: e, today, mes }: { expense: Expense; today: string; mes: string }) {
  const late = !e.paid_on && e.due_on < today;
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 sm:px-6">
      <div className="min-w-0 flex-1 basis-52">
        <Link href={`/app/financeiro/despesas/${e.id}`} className="font-medium break-words hover:underline">
          {e.description}
        </Link>
        <p className="text-slate-500">
          {CATEGORY_LABELS[e.category]} ·{" "}
          {e.paid_on ? (
            `paga em ${formatDateBR(e.paid_on)}`
          ) : (
            <span className={late ? "text-red-700" : ""}>
              {late ? "venceu" : "vence"} em {formatDateBR(e.due_on)}
            </span>
          )}
        </p>
      </div>
      <span className="font-semibold tabular-nums">{formatCents(e.amount_cents)}</span>
      <ConfirmForm
        action={setExpensePaid}
        className="ml-auto"
        confirm={
          e.paid_on
            ? { title: `Desfazer o pagamento de ${e.description}?`, message: "Ela volta para “a pagar”." }
            : { title: `Marcar ${e.description} como paga?`, message: `${formatCents(e.amount_cents)}, com a data de hoje. Para usar outra data, abra a despesa.` }
        }
      >
        <input type="hidden" name="id" value={e.id} />
        <input type="hidden" name="mes" value={mes} />
        <input type="hidden" name="paga" value={e.paid_on ? "0" : "1"} />
        <button className={`w-28 rounded px-2 py-1.5 text-right text-sm font-medium hover:underline ${e.paid_on ? "text-slate-500" : "text-brand"}`}>
          {e.paid_on ? "Desfazer" : "Marcar paga"}
        </button>
      </ConfirmForm>
    </li>
  );
}
