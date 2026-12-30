import Link from "next/link";
import { Suspense } from "react";
import { Card, Skeleton } from "@/components/ui";
import { CATEGORY_LABELS, METHOD_LABELS, monthFrom, requireFinance, type ChargeBalance } from "@/lib/finance";
import { sp } from "@/lib/form";
import { formatCents } from "@/lib/money";
import { todayInTz } from "@/lib/time";
import { RevenueSplit, periodFrom, splitFrom, type Share } from "./revenue-split";
import { ChargeList, Empty, FinanceHeader, Messages, MonthNav } from "./parts";

export const metadata = { title: "Financeiro · Agenda do Dente" };

export default function FinanceiroPage(props: PageProps<"/app/financeiro">) {
  return (
    <Suspense fallback={<Skeleton className="h-96" />}>
      <Summary {...props} />
    </Suspense>
  );
}

type Line = { key: string; cents: number };
type Month = {
  received: Line[];
  spent: Line[];
  to_receive: number;
  to_pay: number;
  overdue: number;
  overdue_expenses: number;
};

async function Summary({ searchParams }: PageProps<"/app/financeiro">) {
  const params = await searchParams;
  const { supabase, active, manager } = await requireFinance(true);
  const m = monthFrom(sp(params.mes), todayInTz(active.timezone));
  const asked = periodFrom(params, m.first);
  const [{ data, error }, { data: late, count }, { data: shares, error: sharesError }] = await Promise.all([
    supabase.rpc("finance_month", { p_clinic: active.clinicId, p_month: m.first }),
    supabase
      .from("charge_balances")
      .select("*", { count: "exact" })
      .eq("clinic_id", active.clinicId)
      .gt("overdue_cents", 0)
      .order("next_due_on")
      .order("id")
      .limit(10),
    supabase.rpc("finance_breakdown", { p_clinic: active.clinicId, p_from: asked.from, p_to: asked.to }),
  ]);
  // Sem os números, melhor a tela de erro do que mostrar zeros que parecem verdade.
  if (error) throw new Error(`finance_month: ${error.message}`);
  // Sem o SQL do gráfico (função inexistente), a divisão mostra só o mês, por forma de pagamento.
  if (sharesError && sharesError.code !== "PGRST202") throw new Error(`finance_breakdown: ${sharesError.message}`);
  const month = data as Month;
  const sum = (lines: Line[]) => lines.reduce((s, l) => s + l.cents, 0);
  const received = sum(month.received);
  const spent = sum(month.spent);
  const balance = received - spent;
  const mes = m.first.slice(0, 7);
  const extra = shares as { procedure: Share[]; dentist: Share[]; method: Share[] } | null;
  const methods = extra?.method ?? month.received.map((l) => ({ label: l.key, cents: l.cents }));
  const splits = {
    ...(extra ? { procedimento: extra.procedure, dentista: extra.dentist } : {}),
    forma: methods.map((l) => ({ label: METHOD_LABELS[l.label as keyof typeof METHOD_LABELS] ?? l.label, cents: l.cents })),
  };
  const view = splitFrom(sp(params.dividir), splits);
  // Trocar de mês mantém a divisão e o período escolhidos no gráfico.
  const keep = extra ? { dividir: view, ...asked.query } : {};

  return (
    <div className="space-y-6">
      <FinanceHeader current="resumo" manager={manager} />
      <Messages params={params} />
      <MonthNav base="/app/financeiro" title={m.title} previous={m.previous} next={m.next} query={keep} />
      <div className="grid gap-4 sm:grid-cols-[repeat(auto-fit,minmax(14rem,1fr))]">
        <Tile label="Entrou" value={received} note={`Ainda a receber no mês: ${formatCents(month.to_receive)}`} href={`/app/financeiro/recebimentos?mes=${mes}`} />
        <Tile label="Saiu" value={spent} note={`Ainda a pagar no mês: ${formatCents(month.to_pay)}`} href={`/app/financeiro/despesas?mes=${mes}`} />
        <Tile label="Saldo" value={balance} note="O que entrou menos o que saiu" negative={balance < 0} />
      </div>
      <div className="grid items-start gap-6 lg:grid-cols-[1.6fr_1fr]">
        <RevenueSplit splits={splits} view={view} month={mes} period={extra ? asked : null} />
        <Breakdown title="Saídas por categoria" lines={month.spent} labels={CATEGORY_LABELS} empty="Nenhuma despesa paga neste mês." />
      </div>
      <Card className="p-0!">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-4 sm:px-6">
          <div>
            <h2 className="font-semibold">Pacientes em atraso hoje</h2>
            {month.overdue ? <p className="text-sm text-red-700">{formatCents(month.overdue)} em parcelas vencidas</p> : null}
          </div>
          {(count ?? 0) > 10 ? (
            <Link href="/app/financeiro/receber?ver=atraso" className="text-sm font-medium text-brand hover:underline">
              Ver todos ({count})
            </Link>
          ) : null}
        </div>
        {late?.length ? <ChargeList charges={late as ChargeBalance[]} /> : <Empty>Ninguém em atraso.</Empty>}
      </Card>
      {month.overdue_expenses ? (
        <p className="text-sm text-slate-600">
          Há {formatCents(month.overdue_expenses)} em despesas vencidas e não pagas.{" "}
          <Link href="/app/financeiro/despesas" className="font-medium text-brand hover:underline">
            Ver despesas
          </Link>
        </p>
      ) : null}
    </div>
  );
}

function Tile({ label, value, note, href, negative }: { label: string; value: number; note: string; href?: string; negative?: boolean }) {
  return (
    <Card className="relative space-y-1">
      <p className="text-sm text-slate-600">
        {href ? (
          <Link href={href} className="after:absolute after:inset-0 hover:underline">
            {label}
          </Link>
        ) : (
          label
        )}
      </p>
      <p className={`text-2xl font-bold ${negative ? "text-red-700" : ""}`}>{formatCents(value)}</p>
      <p className="text-xs text-slate-500">{note}</p>
    </Card>
  );
}

function Breakdown({ title, lines, labels, empty }: { title: string; lines: Line[]; labels: Record<string, string>; empty: string }) {
  return (
    <Card className="space-y-3">
      <h2 className="font-semibold">{title}</h2>
      {lines.length ? (
        <dl className="space-y-2 text-sm">
          {lines.map((l) => (
            <div key={l.key} className="flex justify-between gap-3">
              <dt className="text-slate-600">{labels[l.key] ?? l.key}</dt>
              <dd className="font-medium tabular-nums">{formatCents(l.cents)}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="text-sm text-slate-500">{empty}</p>
      )}
    </Card>
  );
}
