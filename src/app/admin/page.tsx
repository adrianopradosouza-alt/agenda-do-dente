import Link from "next/link";
import { Suspense } from "react";
import { Card, Skeleton } from "@/components/ui";
import {
  ADMIN_TZ,
  formatCents,
  listClinics,
  listPayments,
  monthlyCents,
  needsAttention,
  requirePlatformAdmin,
  situationOf,
} from "@/lib/admin";
import { dateInTz, formatDateBR, todayInTz } from "@/lib/time";
import { ClinicRow, Empty } from "./parts";

export default function AdminPage() {
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Visão geral</h1>
      <Suspense fallback={<Skeleton className="h-96" />}>
        <Overview />
      </Suspense>
    </div>
  );
}

async function Overview() {
  const { supabase } = await requirePlatformAdmin();
  const today = todayInTz(ADMIN_TZ);
  const month = today.slice(0, 7);
  const [clinics, payments] = await Promise.all([listClinics(supabase), listPayments(supabase, `${month}-01`, today)]);
  const rows = clinics.map((clinic) => ({ clinic, situation: situationOf(clinic, today) }));
  const inGroup = (g: string) => rows.filter((r) => r.situation.group === g);

  const paying = inGroup("pagantes");
  const recurring = paying.reduce((sum, r) => sum + monthlyCents(r.clinic), 0);
  const withoutPayment = paying.filter((r) => !r.clinic.last_payment).length;
  const received = payments.filter((p) => !p.voided).reduce((sum, p) => sum + p.amount_cents, 0);
  const attention = rows
    .filter((r) => needsAttention(r.situation))
    .sort((a, b) => Math.abs(a.situation.daysLeft!) - Math.abs(b.situation.daysLeft!));

  return (
    <>
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Tile label="Pagantes" value={String(paying.length)} href="/admin/consultorios?situacao=pagantes" note={`de ${rows.length} ${rows.length === 1 ? "consultório" : "consultórios"}`} />
        <Tile label="Em teste" value={String(inGroup("teste").length)} href="/admin/consultorios?situacao=teste" note="usando o período grátis" />
        <Tile
          label="Receita mensal"
          value={formatCents(recurring)}
          href="/admin/consultorios?situacao=pagantes"
          note={
            withoutPayment
              ? `${withoutPayment} ${withoutPayment === 1 ? "pagante" : "pagantes"} sem pagamento registrado`
              : "estimada, com o anual dividido por 12"
          }
        />
        <Tile label="Recebido neste mês" value={formatCents(received)} href="/admin/pagamentos" note={`até ${formatDateBR(today)}`} />
      </div>

      <Card className="p-0!">
        <div className="border-b border-slate-100 px-4 py-4 sm:px-6">
          <h2 className="font-semibold">Precisam de atenção</h2>
          <p className="text-sm text-slate-600">Teste ou mensalidade perto do fim, ou encerrados há até 30 dias.</p>
        </div>
        {attention.length ? (
          <ul className="divide-y divide-slate-100">
            {attention.map((r) => (
              <ClinicRow key={r.clinic.id} {...r} />
            ))}
          </ul>
        ) : (
          <Empty>Ninguém precisa de atenção agora.</Empty>
        )}
      </Card>

      <Card className="p-0!">
        <div className="flex items-center justify-between gap-4 border-b border-slate-100 px-4 py-4 sm:px-6">
          <h2 className="font-semibold">Cadastros mais recentes</h2>
          <Link href="/admin/consultorios" className="text-sm text-brand hover:underline">
            Ver todos
          </Link>
        </div>
        {rows.length ? (
          <ul className="divide-y divide-slate-100">
            {rows.slice(0, 5).map((r) => (
              <ClinicRow key={r.clinic.id} {...r}>
                <span className="text-xs text-slate-500 sm:w-32">
                  Desde {formatDateBR(dateInTz(new Date(r.clinic.created_at), ADMIN_TZ))}
                </span>
              </ClinicRow>
            ))}
          </ul>
        ) : (
          <Empty>Nenhum consultório cadastrado ainda.</Empty>
        )}
      </Card>
    </>
  );
}

function Tile({ label, value, note, href }: { label: string; value: string; note: string; href: string }) {
  return (
    <Link href={href} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5 transition-colors hover:border-slate-300">
      <div className="text-sm text-slate-600">{label}</div>
      <div className="mt-1 text-xl font-bold sm:text-2xl">{value}</div>
      <div className="mt-1 text-xs text-slate-500">{note}</div>
    </Link>
  );
}
