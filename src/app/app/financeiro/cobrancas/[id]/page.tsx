import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ActionForm } from "@/components/action-form";
import { Notice } from "@/components/clinical";
import { Card, Field, Skeleton } from "@/components/ui";
import { METHOD_LABELS, requireFinance, requireUuid, type ChargeBalance, type Installment, type Payment } from "@/lib/finance";
import { centsToInput, formatCents } from "@/lib/money";
import { dateInTz, formatDateBR, todayInTz } from "@/lib/time";
import { registerPayment, updateCharge, voidPayment } from "../../actions";
import { ChargeBadge, InstallmentFields, Messages, MethodSelect } from "../../parts";

export const metadata = { title: "Cobrança · Agenda do Dente" };

export default function CobrancaPage(props: PageProps<"/app/financeiro/cobrancas/[id]">) {
  return (
    <Suspense fallback={<Skeleton className="h-96" />}>
      <Detail {...props} />
    </Suspense>
  );
}

type Change = { id: string; old_total_cents: number; new_total_cents: number; reason: string; created_by: string | null; created_at: string };

async function Detail({ params, searchParams }: PageProps<"/app/financeiro/cobrancas/[id]">) {
  const { id } = await params;
  requireUuid(id);
  const query = await searchParams;
  const { supabase, active, manager } = await requireFinance();
  const tz = active.timezone;
  const today = todayInTz(tz);
  const [{ data }, { data: installmentsData }, { data: paymentsData }, { data: changesData }, { data: members }] = await Promise.all([
    supabase.from("charge_balances").select("*").eq("id", id).eq("clinic_id", active.clinicId).maybeSingle(),
    supabase.from("installment_balances").select("*").eq("charge_id", id).order("number"),
    supabase.from("charge_payments").select("*").eq("charge_id", id).order("paid_on").order("created_at").limit(1000),
    supabase.from("charge_changes").select("*").eq("charge_id", id).order("created_at").limit(1000),
    supabase.from("clinic_members").select("user_id, full_name").eq("clinic_id", active.clinicId),
  ]);
  if (!data) notFound();
  const c = data as ChargeBalance;
  const installments = (installmentsData ?? []) as Installment[];
  const payments = (paymentsData ?? []) as Payment[];
  const changes = (changesData ?? []) as Change[];
  const nameOf = (user: string | null) => members?.find((m) => m.user_id === user)?.full_name ?? null;
  const open = installments.filter((i) => i.open_cents > 0);
  const suggested = c.needs_review && manager ? ((await supabase.rpc("charge_done_cents", { p_charge: id })).data as number | null) : null;
  // Os formulários recomeçam com os valores novos depois de cada mudança.
  const version = `${c.total_cents}-${c.paid_cents}-${open.length}-${c.next_due_on}-${c.needs_review}`;

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
      <div className="min-w-0 space-y-6">
        <div>
          <Link href="/app/financeiro/receber" className="text-sm text-brand hover:underline">
            ‹ A receber
          </Link>
          <div className="mt-1 flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold break-words">
              <Link href={`/app/pacientes/${c.patient_id}`} className="hover:underline">
                {c.patient_name}
              </Link>
            </h1>
            <ChargeBadge charge={c} />
          </div>
          <p className="text-sm text-slate-600">
            {c.description} · criada em {formatDateBR(dateInTz(new Date(c.created_at), tz))}
            {c.appointment_id ? (
              <>
                {" · "}
                <Link href={`/app/consultas/${c.appointment_id}`} className="text-brand hover:underline">
                  ver consulta
                </Link>
              </>
            ) : null}
          </p>
        </div>
        <Messages params={query} />
        {c.needs_review ? (
          <Notice>
            O plano foi encerrado antes do fim.{" "}
            {manager
              ? `Defina em “Rever o valor” quanto o paciente deve.${suggested === null ? "" : ` As etapas concluídas somam ${formatCents(suggested)}, já com o desconto proporcional.`}`
              : "O dono(a) ou administrador(a) precisa definir quanto o paciente deve."}
          </Notice>
        ) : c.credit_cents > 0 ? (
          <Notice>
            O valor diminuiu depois do pagamento e o paciente tem {formatCents(c.credit_cents)} de crédito.{" "}
            {manager ? "Se devolver, registre a devolução ao lado." : "O dono(a) ou administrador(a) registra a devolução."}
          </Notice>
        ) : null}

        <Card>
          <dl className="grid grid-cols-[repeat(auto-fit,minmax(8.5rem,1fr))] gap-4">
            {[
              ["Combinado", c.total_cents, ""],
              ["Pago", c.paid_cents, ""],
              ["Falta", c.open_cents, ""],
              ["Em atraso", c.overdue_cents, c.overdue_cents ? "text-red-700" : ""],
            ].map(([label, cents, tone]) => (
              <div key={label}>
                <dt className="text-sm text-slate-500">{label}</dt>
                <dd className={`text-lg font-bold tabular-nums ${tone}`}>{formatCents(Number(cents))}</dd>
              </div>
            ))}
          </dl>
        </Card>

        {installments.length ? (
          <Card className="space-y-3">
            <h2 className="font-semibold">Parcelas</h2>
            <ul className="divide-y divide-slate-100 text-sm">
              {installments.map((i, index) => {
                const late = i.open_cents > 0 && i.due_on < today && !c.needs_review;
                return (
                  <li key={i.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2.5">
                    <span className="w-12 text-slate-500">
                      {index + 1} de {installments.length}
                    </span>
                    <span className="flex-1">Vencimento em {formatDateBR(i.due_on)}</span>
                    <span className={i.open_cents === 0 ? "text-emerald-700" : late ? "font-medium text-red-700" : "text-slate-500"}>
                      {i.open_cents === 0 ? "Paga" : i.open_cents < i.amount_cents ? `Faltam ${formatCents(i.open_cents)}` : late ? "Vencida" : "A vencer"}
                    </span>
                    <span className="ml-auto w-24 text-right font-medium tabular-nums">{formatCents(i.amount_cents)}</span>
                  </li>
                );
              })}
            </ul>
          </Card>
        ) : null}

        <Card className="space-y-3">
          <h2 className="font-semibold">Recebimentos</h2>
          {payments.length ? (
            <ul className="divide-y divide-slate-100 text-sm">
              {payments.map((p) => (
                <li key={p.id} className="space-y-2 py-3">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                    <span className="w-24 text-slate-500">{formatDateBR(p.paid_on)}</span>
                    <span className="min-w-0 flex-1 basis-40">
                      {p.kind === "refund" ? "Devolução, " : ""}
                      {METHOD_LABELS[p.method]}
                      <span className="block text-slate-500">
                        {[p.notes, nameOf(p.created_by) ? `registrado por ${nameOf(p.created_by)}` : null].filter(Boolean).join(" · ")}
                      </span>
                      {p.voided_at ? <span className="block text-slate-500">Estornado: {p.void_reason}</span> : null}
                    </span>
                    <span className={`ml-auto font-semibold tabular-nums ${p.voided_at ? "text-slate-400 line-through" : p.kind === "refund" ? "text-red-700" : ""}`}>
                      {p.kind === "refund" ? "- " : ""}
                      {formatCents(p.amount_cents)}
                    </span>
                  </div>
                  {p.voided_at ? null : (
                    <div className="flex flex-wrap items-start gap-4">
                      {p.kind === "payment" ? (
                        <Link href={`/app/financeiro/comprovante/${p.id}`} prefetch={false} className="font-medium text-brand hover:underline">
                          Comprovante
                        </Link>
                      ) : null}
                      {manager ? (
                        <details>
                          <summary className="cursor-pointer font-medium text-red-700">Estornar</summary>
                          <div className="mt-3 max-w-sm">
                            <ActionForm
                              action={voidPayment}
                              confirm={{ title: `Estornar o registro de ${formatCents(p.amount_cents)}?`, message: "Use quando foi registrado por engano. Ele sai das contas e continua na lista, riscado.", danger: true, details: [{ label: "Motivo", name: "motivo" }] }}
                              submitLabel="Estornar registro"
                              pendingLabel="Estornando..."
                            >
                              <input type="hidden" name="payment_id" value={p.id} />
                              <Field label="Motivo" name="motivo" maxLength={300} required />
                            </ActionForm>
                          </div>
                        </details>
                      ) : null}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-slate-500">Nenhum recebimento ainda.</p>
          )}
        </Card>

        {changes.length ? (
          <Card className="space-y-3 text-sm">
            <h2 className="text-base font-semibold">Mudanças no valor</h2>
            <ul className="space-y-2">
              {changes.map((h) => (
                <li key={h.id}>
                  {formatDateBR(dateInTz(new Date(h.created_at), tz))}: de {formatCents(h.old_total_cents)} para {formatCents(h.new_total_cents)}
                  <span className="block text-slate-500">
                    {[h.reason, nameOf(h.created_by)].filter(Boolean).join(" · ")}
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        ) : null}
      </div>

      <div className="space-y-6">
        {c.open_cents > 0 ? (
          <Card className="space-y-4">
            <h2 className="font-semibold">Registrar recebimento</h2>
            <PaymentForm key={version} id={id} amount={open[0]?.open_cents ?? c.open_cents} today={today} name={c.patient_name} />
          </Card>
        ) : null}
        {c.credit_cents > 0 && !c.needs_review && manager ? (
          <Card className="space-y-4">
            <h2 className="font-semibold">Registrar devolução</h2>
            <PaymentForm key={version} id={id} amount={c.credit_cents} today={today} name={c.patient_name} refund />
          </Card>
        ) : null}
        {manager || (c.open_cents > 0 && !c.needs_review) ? (
          <Card>
            <details open={c.needs_review}>
              <summary className="cursor-pointer font-semibold">{c.needs_review ? "Rever o valor" : manager ? "Mudar valor ou parcelas" : "Mudar parcelas"}</summary>
              <div className="mt-4">
                <ActionForm
                  key={version}
                  action={updateCharge}
                  confirm={{
                    title: "Atualizar esta cobrança?",
                    message: "As parcelas dividem só o que falta. O que já foi pago não muda.",
                    details: [
                      { label: "Novo valor", name: "valor" },
                      { label: "Pagamento", name: "parcelas" },
                      { label: "Vencimento", name: "vencimento" },
                      { label: "Motivo", name: "motivo" },
                    ],
                  }}
                  submitLabel="Atualizar cobrança"
                >
                  <input type="hidden" name="charge_id" value={id} />
                  {manager ? (
                    <Field label="Valor combinado (R$)" name="valor" inputMode="decimal" defaultValue={centsToInput(suggested ?? c.total_cents)} required hint="O total, contando o que já foi pago. Use 0,00 para cancelar a cobrança." />
                  ) : null}
                  <InstallmentFields count={Math.max(open.length, 1)} firstDue={c.next_due_on && c.next_due_on > today ? c.next_due_on : today} />
                  {manager ? (
                    <Field label="Motivo" name="motivo" maxLength={300} required={c.needs_review} defaultValue={c.needs_review ? "Plano encerrado antes do fim" : ""} hint={c.needs_review ? undefined : "Obrigatório só quando o valor muda."} />
                  ) : null}
                </ActionForm>
              </div>
            </details>
          </Card>
        ) : null}
      </div>
    </div>
  );
}

function PaymentForm({ id, amount, today, name, refund = false }: { id: string; amount: number; today: string; name: string; refund?: boolean }) {
  return (
    <ActionForm
      action={registerPayment}
      confirm={{
        title: refund ? `Registrar a devolução para ${name}?` : `Registrar o recebimento de ${name}?`,
        details: [
          { label: "Valor", name: "valor" },
          { label: "Forma", name: "forma" },
          { label: "Data", name: "data" },
        ],
      }}
      submitLabel={refund ? "Registrar devolução" : "Registrar recebimento"}
    >
      <input type="hidden" name="charge_id" value={id} />
      <input type="hidden" name="tipo" value={refund ? "devolucao" : "recebimento"} />
      <Field label="Valor (R$)" name="valor" inputMode="decimal" defaultValue={centsToInput(amount)} required hint={refund ? undefined : "Já vem com a próxima parcela. Pode ser menor ou maior."} />
      <MethodSelect />
      <Field label="Data" name="data" type="date" max={today} defaultValue={today} required />
      <Field label="Observação (opcional)" name="observacao" maxLength={300} />
    </ActionForm>
  );
}
