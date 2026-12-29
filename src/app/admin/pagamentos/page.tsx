import { Suspense } from "react";
import { ButtonLink, Card, Skeleton } from "@/components/ui";
import { ADMIN_TZ, formatCents, listPayments, requirePlatformAdmin } from "@/lib/admin";
import { sp } from "@/lib/form";
import { addDays, addMonths, isDateStr, todayInTz } from "@/lib/time";
import { Messages } from "../messages";
import { Empty, PaymentList } from "../parts";

export default function PagamentosPage({ searchParams }: PageProps<"/admin/pagamentos">) {
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Pagamentos</h1>
      <Suspense fallback={<Skeleton className="h-96" />}>
        <Month searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Month({ searchParams }: { searchParams: PageProps<"/admin/pagamentos">["searchParams"] }) {
  const params = await searchParams;
  const { supabase } = await requirePlatformAdmin();
  const current = `${todayInTz(ADMIN_TZ).slice(0, 7)}-01`;
  const asked = `${sp(params.mes) ?? ""}-01`;
  const first = isDateStr(asked) ? asked : current;
  const next = addMonths(first, 1);
  const payments = await listPayments(supabase, first, addDays(next, -1));
  const valid = payments.filter((p) => !p.voided);
  const total = valid.reduce((sum, p) => sum + p.amount_cents, 0);
  const title = new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" }).format(
    new Date(`${first}T12:00:00Z`),
  );
  const link = (day: string) => `/admin/pagamentos?mes=${day.slice(0, 7)}`;

  return (
    <>
      <Messages params={params} />
      <Card className="p-0!">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 px-4 py-4 sm:px-6">
          <div>
            <h2 className="font-semibold first-letter:uppercase">{title}</h2>
            <p className="text-sm text-slate-600">
              {formatCents(total)} em {valid.length} {valid.length === 1 ? "pagamento" : "pagamentos"}
            </p>
          </div>
          <div className="flex gap-2">
            <ButtonLink variant="secondary" href={link(addMonths(first, -1))}>
              Mês anterior
            </ButtonLink>
            {first < current ? (
              <ButtonLink variant="secondary" href={link(next)}>
                Mês seguinte
              </ButtonLink>
            ) : null}
          </div>
        </div>
        {payments.length ? (
          <PaymentList payments={payments} back={link(first)} showClinic />
        ) : (
          <Empty>Nenhum pagamento neste mês. Para registrar um, abra a ficha do consultório.</Empty>
        )}
      </Card>
    </>
  );
}
