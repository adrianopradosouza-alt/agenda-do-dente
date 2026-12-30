import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { ButtonLink, Card } from "@/components/ui";
import { chargePlan } from "@/app/app/financeiro/actions";
import { ChargeBadge, InstallmentFields, chargeDetail } from "@/app/app/financeiro/parts";
import { getPatientCharges } from "@/lib/finance";
import { formatCents } from "@/lib/money";
import type { requireClinic } from "@/lib/session";
import { formatDateBR, todayInTz } from "@/lib/time";

type Supabase = Awaited<ReturnType<typeof requireClinic>>["supabase"];

/**
 * Situação financeira na ficha do paciente. O dentista vê só os totais;
 * quem registra pagamentos abre cada cobrança.
 */
export async function PatientFinance({ supabase, patientId, tz, receives }: { supabase: Supabase; patientId: string; tz: string; receives: boolean }) {
  const [charges, { data: plans }] = await Promise.all([
    getPatientCharges(supabase, patientId),
    receives ? supabase.rpc("uncharged_plans", { p_patient: patientId }) : Promise.resolve({ data: [] }),
  ]);
  const uncharged = (plans ?? []) as { plan_id: string; accepted_on: string; total_cents: number }[];
  const sum = (key: "total_cents" | "paid_cents" | "open_cents" | "overdue_cents") => charges.reduce((s, c) => s + c[key], 0);
  const overdue = sum("overdue_cents");

  return (
    <Card className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-semibold">Financeiro</h2>
        {receives ? (
          <ButtonLink href={`/app/financeiro/cobrancas/nova?paciente=${patientId}`} variant="secondary" className="px-3 py-1">
            Nova cobrança
          </ButtonLink>
        ) : null}
      </div>
      {charges.length ? (
        <>
          <dl className="space-y-1 text-sm">
            <Line label="Combinado" cents={sum("total_cents")} />
            <Line label="Pago" cents={sum("paid_cents")} />
            <Line label="Falta" cents={sum("open_cents")} strong />
            {overdue ? <Line label="Em atraso" cents={overdue} strong tone="text-red-700" /> : null}
          </dl>
          <ul className="space-y-2">
            {charges.map((c) => {
              const body = (
                <>
                  <span className="flex items-start justify-between gap-2">
                    <span className="min-w-0 font-medium break-words">{c.description}</span>
                    <ChargeBadge charge={c} />
                  </span>
                  <span className="block text-slate-500">{chargeDetail(c)}</span>
                </>
              );
              const box = "block rounded-lg border border-slate-200 p-3 text-sm";
              return (
                <li key={c.id}>
                  {receives ? (
                    <Link href={`/app/financeiro/cobrancas/${c.id}`} className={`${box} hover:bg-slate-50`}>
                      {body}
                    </Link>
                  ) : (
                    <div className={box}>{body}</div>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      ) : uncharged.length ? null : (
        <p className="text-sm text-slate-500">Nenhuma cobrança.</p>
      )}
      {uncharged.map((p) => (
        <details key={p.plan_id} className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm">
          <summary className="cursor-pointer font-medium text-amber-900">
            Plano aceito em {formatDateBR(p.accepted_on)} sem cobrança: {formatCents(p.total_cents)}
          </summary>
          <div className="mt-3">
            <ActionForm
              action={chargePlan}
              confirm={{
                title: `Criar a cobrança de ${formatCents(p.total_cents)}?`,
                details: [
                  { label: "Pagamento", name: "parcelas" },
                  { label: "Vencimento", name: "vencimento" },
                ],
              }}
              submitLabel="Criar cobrança"
            >
              <input type="hidden" name="plan_id" value={p.plan_id} />
              <InstallmentFields firstDue={todayInTz(tz)} />
            </ActionForm>
          </div>
        </details>
      ))}
    </Card>
  );
}

function Line({ label, cents, strong, tone = "" }: { label: string; cents: number; strong?: boolean; tone?: string }) {
  return (
    <div className={`flex justify-between gap-3 ${tone}`}>
      <dt className={tone || "text-slate-600"}>{label}</dt>
      <dd className={`tabular-nums ${strong ? "font-semibold" : ""}`}>{formatCents(cents)}</dd>
    </div>
  );
}
