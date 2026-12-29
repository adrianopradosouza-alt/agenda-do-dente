import Link from "next/link";
import { Suspense } from "react";
import { Alert, Card, Skeleton } from "@/components/ui";
import { fetchAll } from "@/lib/export";
import { METHOD_LABELS, monthFrom, requireFinance, type Payment } from "@/lib/finance";
import { sp } from "@/lib/form";
import { formatCents } from "@/lib/money";
import { formatDateBR, todayInTz } from "@/lib/time";
import { Empty, FinanceHeader, Messages, MonthNav } from "../parts";

export const metadata = { title: "Recebimentos · Agenda do Dente" };

export default function RecebimentosPage(props: PageProps<"/app/financeiro/recebimentos">) {
  return (
    <Suspense fallback={<Skeleton className="h-96" />}>
      <List {...props} />
    </Suspense>
  );
}

type Row = Payment & { charges: { description: string; patients: { full_name: string } } };

async function List({ searchParams }: PageProps<"/app/financeiro/recebimentos">) {
  const params = await searchParams;
  const { supabase, active, manager } = await requireFinance();
  const today = todayInTz(active.timezone);
  const m = monthFrom(sp(params.mes), today);
  // A recepção confere o dia; o mês inteiro é do resumo, que ela não vê.
  const [from, to] = manager ? [m.first, m.next] : [today, "9999-12-31"];
  const rows = await fetchAll<Row>((a, b) =>
    supabase
      .from("charge_payments")
      .select("*, charges(description, patients(full_name))")
      .eq("clinic_id", active.clinicId)
      .gte("paid_on", from)
      .lt("paid_on", to)
      .order("paid_on", { ascending: false })
      .order("created_at", { ascending: false })
      .order("id")
      .range(a, b),
  ).catch(() => null);
  const total = (rows ?? []).reduce((s, p) => s + (p.voided_at ? 0 : p.kind === "refund" ? -p.amount_cents : p.amount_cents), 0);

  return (
    <div className="space-y-6">
      <FinanceHeader current="recebimentos" manager={manager} />
      <Messages params={params} />
      {manager ? (
        <>
          <MonthNav base="/app/financeiro/recebimentos" title={m.title} previous={m.previous} next={m.first < m.current ? m.next : null} />
          {rows ? <p className="text-sm text-slate-600">Total recebido: <strong className="text-slate-900">{formatCents(total)}</strong></p> : null}
        </>
      ) : (
        <h2 className="text-lg font-semibold">Recebidos hoje, {formatDateBR(today)}</h2>
      )}
      {!rows ? <Alert>Não foi possível carregar os recebimentos. Recarregue a página.</Alert> : null}
      <Card className="p-0!">
        {rows?.length ? (
          <ul className="divide-y divide-slate-100 text-sm">
            {rows.map((p) => (
              <li key={p.id}>
                <Link href={`/app/financeiro/cobrancas/${p.charge_id}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 hover:bg-slate-50 sm:px-6">
                  <span className="w-24 text-slate-500">{formatDateBR(p.paid_on)}</span>
                  <span className="min-w-0 flex-1 basis-48">
                    <span className="block font-medium break-words">{p.charges.patients.full_name}</span>
                    <span className="block text-slate-500">
                      {[p.charges.description, METHOD_LABELS[p.method], p.voided_at ? "estornado" : p.kind === "refund" ? "devolução" : null].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                  <span className={`ml-auto font-semibold tabular-nums ${p.voided_at ? "text-slate-400 line-through" : p.kind === "refund" ? "text-red-700" : ""}`}>
                    {p.kind === "refund" ? "- " : ""}
                    {formatCents(p.amount_cents)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <Empty>{manager ? "Nenhum recebimento neste mês." : "Nenhum recebimento hoje."}</Empty>
        )}
      </Card>
    </div>
  );
}
