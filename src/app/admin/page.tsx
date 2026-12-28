import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ConfirmForm, ConfirmProvider } from "@/components/confirm";
import { Alert, Button, Card, Logo, Skeleton } from "@/components/ui";
import { PLAN_LABELS, accessFor, type PlanStatus } from "@/lib/billing";
import { sp } from "@/lib/form";
import { messageFor } from "@/lib/messages";
import { requireUser } from "@/lib/session";
import { formatDateBR, todayInTz } from "@/lib/time";
import { saveBilling } from "./actions";

type Row = {
  id: string;
  name: string;
  created_at: string;
  plan_status: PlanStatus;
  trial_ends_on: string;
  paid_until: string | null;
  billing_notes: string | null;
  owner_name: string | null;
  owner_email: string | null;
  members: number;
  patients: number;
  appointments_30d: number;
};

const input = "rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm";

export default function AdminPage({ searchParams }: PageProps<"/admin">) {
  return (
    <main className="mx-auto max-w-6xl space-y-6 px-6 py-8">
      <div className="flex items-center justify-between">
        <Logo />
        <Link href="/app" className="text-sm text-slate-600 hover:underline">
          Voltar para a agenda
        </Link>
      </div>
      <h1 className="text-2xl font-bold">Consultórios clientes</h1>
      <Suspense fallback={<Skeleton className="h-64" />}>
        <ConfirmProvider>
          <Clinics searchParams={searchParams} />
        </ConfirmProvider>
      </Suspense>
    </main>
  );
}

async function Clinics({ searchParams }: { searchParams: PageProps<"/admin">["searchParams"] }) {
  const params = await searchParams;
  const { supabase } = await requireUser();
  const { data: isAdmin } = await supabase.rpc("is_platform_admin");
  if (!isAdmin) redirect("/app");
  const { data } = await supabase.rpc("admin_list_clinics");
  const rows = (data ?? []) as Row[];
  const today = todayInTz("America/Sao_Paulo");
  const erro = messageFor(sp(params.erro));

  const counts = { ok: 0, warn: 0, off: 0 };
  for (const r of rows) {
    const a = accessFor({ status: r.plan_status, trialEndsOn: r.trial_ends_on, paidUntil: r.paid_until }, today);
    if (!a.ok) counts.off++;
    else if (a.warning) counts.warn++;
    else counts.ok++;
  }

  return (
    <>
      {erro ? <Alert>{erro}</Alert> : null}
      {sp(params.ok) ? <Alert kind="success">Salvo.</Alert> : null}
      <p className="text-sm text-slate-600">
        {rows.length} consultórios · {counts.ok} em dia · {counts.warn} com aviso (teste ou vencimento próximo) ·{" "}
        {counts.off} sem acesso
      </p>
      <div className="space-y-3">
        {rows.map((r) => {
          const a = accessFor({ status: r.plan_status, trialEndsOn: r.trial_ends_on, paidUntil: r.paid_until }, today);
          return (
            <Card key={r.id} className="space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="font-semibold">{r.name}</div>
                  <div className="text-sm text-slate-600">
                    {r.owner_name} · {r.owner_email} · desde {formatDateBR(r.created_at.slice(0, 10))}
                  </div>
                  <div className="text-xs text-slate-500">
                    {r.members} na equipe · {r.patients} pacientes · {r.appointments_30d} consultas marcadas em 30 dias
                  </div>
                </div>
                <span
                  className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                    !a.ok ? "bg-red-100 text-red-700" : a.warning ? "bg-amber-100 text-amber-800" : "bg-emerald-100 text-emerald-800"
                  }`}
                >
                  {PLAN_LABELS[r.plan_status]} · {!a.ok ? "sem acesso" : a.warning ? "aviso" : "em dia"}
                </span>
              </div>
              <ConfirmForm action={saveBilling} confirm={{ title: `Alterar a cobrança de ${r.name}?`, message: "O acesso do consultório muda na hora." }} className="flex flex-wrap items-end gap-3">
                <input type="hidden" name="clinic_id" value={r.id} />
                <label className="space-y-1 text-xs text-slate-600">
                  <span className="block">Situação</span>
                  <select name="plan_status" defaultValue={r.plan_status} className={input}>
                    <option value="trial">Teste</option>
                    <option value="active">Ativo (pagante)</option>
                    <option value="blocked">Bloqueado</option>
                  </select>
                </label>
                <label className="space-y-1 text-xs text-slate-600">
                  <span className="block">Teste até</span>
                  <input type="date" name="trial_ends_on" defaultValue={r.trial_ends_on} className={input} />
                </label>
                <label className="space-y-1 text-xs text-slate-600">
                  <span className="block">Pago até</span>
                  <input type="date" name="paid_until" defaultValue={r.paid_until ?? ""} className={input} />
                </label>
                <label className="flex-1 space-y-1 text-xs text-slate-600">
                  <span className="block">Anotações</span>
                  <input name="billing_notes" defaultValue={r.billing_notes ?? ""} placeholder="Ex.: Pix dia 10, R$ 99" className={`${input} w-full min-w-48`} />
                </label>
                <Button variant="secondary">Salvar</Button>
                <Button name="extend" value="30">
                  Recebi: +30 dias
                </Button>
              </ConfirmForm>
            </Card>
          );
        })}
      </div>
    </>
  );
}
