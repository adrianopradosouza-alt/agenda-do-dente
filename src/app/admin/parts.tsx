import Link from "next/link";
import type { ReactNode } from "react";
import { ConfirmForm } from "@/components/confirm";
import {
  PAYMENT_METHOD_LABELS,
  PAYMENT_PLAN_LABELS,
  TONE,
  formatCents,
  type AdminClinic,
  type AdminPayment,
  type Situation,
} from "@/lib/admin";
import { formatDateBR } from "@/lib/time";
import { voidPayment } from "./actions";

export function Badge({ situation }: { situation: Situation }) {
  return (
    <span className={`inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${TONE[situation.tone]}`}>
      {situation.label}
    </span>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="px-6 py-8 text-center text-sm text-slate-500">{children}</p>;
}

export function ClinicRow({ clinic, situation, children }: { clinic: AdminClinic; situation: Situation; children?: ReactNode }) {
  return (
    <li className="relative flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 hover:bg-slate-50 sm:px-6">
      <div className="min-w-0 flex-1 basis-56">
        <Link href={`/admin/consultorios/${clinic.id}`} className="font-semibold text-slate-900 after:absolute after:inset-0">
          {clinic.name}
        </Link>
        <div className="truncate text-sm text-slate-600">{clinic.owner_name ?? "Sem dono"}</div>
      </div>
      {children}
      <div className="w-full sm:w-72">
        <Badge situation={situation} />
        <div className="mt-0.5 text-xs text-slate-500">{situation.detail}</div>
      </div>
    </li>
  );
}

/** Lista de pagamentos. "back" é a página para onde o cancelamento volta. */
export function PaymentList({ payments, back, showClinic = false }: { payments: AdminPayment[]; back: string; showClinic?: boolean }) {
  return (
    <ul className="divide-y divide-slate-100 text-sm">
      {payments.map((p) => (
        <li key={p.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 sm:px-6">
          <span className="w-24 text-slate-500">{formatDateBR(p.paid_on)}</span>
          <div className="min-w-0 flex-1 basis-48">
            {showClinic ? (
              p.clinic_id ? (
                <Link href={`/admin/consultorios/${p.clinic_id}`} className="font-medium text-brand hover:underline">
                  {p.clinic_name}
                </Link>
              ) : (
                <span className="font-medium">{p.clinic_name} (conta encerrada)</span>
              )
            ) : null}
            <div className="text-slate-600">
              {PAYMENT_PLAN_LABELS[p.plan]} · {PAYMENT_METHOD_LABELS[p.method]} · pago até {formatDateBR(p.covers_until)}
            </div>
            {p.notes ? <div className="text-xs text-slate-500">{p.notes}</div> : null}
          </div>
          <span className={`font-semibold tabular-nums ${p.voided ? "text-slate-400 line-through" : ""}`}>{formatCents(p.amount_cents)}</span>
          <span className="w-28 text-right">
            {p.voided ? (
              <span className="text-xs text-slate-500">Cancelado</span>
            ) : (
              <ConfirmForm
                action={voidPayment}
                confirm={{
                  title: `Cancelar o registro de ${formatCents(p.amount_cents)}?`,
                  message:
                    "Use só se foi registrado por engano. Ele sai dos totais e continua na lista, riscado. Se for o último pagamento, o vencimento anterior volta, e o consultório pode perder o acesso.",
                  danger: true,
                }}
              >
                <input type="hidden" name="payment_id" value={p.id} />
                <input type="hidden" name="back" value={back} />
                <button className="py-1 text-xs font-medium text-red-700 hover:underline">Cancelar registro</button>
              </ConfirmForm>
            )}
          </span>
        </li>
      ))}
    </ul>
  );
}
