import Link from "next/link";
import { Suspense } from "react";
import { ActionForm } from "@/components/action-form";
import { DentistPicker, WriteBlocked } from "@/components/clinical";
import { Alert, ButtonLink, Card, Field, Skeleton } from "@/components/ui";
import { financeReady, getPatientCharges } from "@/lib/finance";
import { sp } from "@/lib/form";
import { formatCents } from "@/lib/money";
import { PLAN_BADGE, itemLabel, planStatusLabel, planTotal, progressText, type PlanVersion } from "@/lib/plans";
import { dateInTz, formatDateBR, timeInTz, todayInTz } from "@/lib/time";
import { InstallmentFields } from "@/app/app/financeiro/parts";
import { acceptPlan, cancelPlan } from "../actions";
import { loadPlan } from "../load";

const OK: Record<string, string> = {
  salvo: "Plano salvo.",
  aceito: "Aceite registrado na ficha do paciente. As etapas já podem ser agendadas.",
  encerrado: "Plano encerrado. O que já foi feito continua na ficha.",
};

export const metadata = { title: "Plano de tratamento · Agenda do Dente" };

export default function PlanoPage(props: PageProps<"/app/pacientes/[id]/planos/[plano]">) {
  return (
    <Suspense fallback={<Skeleton className="h-96" />}>
      <PlanDetail {...props} />
    </Suspense>
  );
}

async function PlanDetail({ params, searchParams }: PageProps<"/app/pacientes/[id]/planos/[plano]">) {
  const { id, plano } = await params;
  const query = await searchParams;
  const { supabase, active, patient, plan: found, items, dentists, linked, blocked } = await loadPlan(id, plano);
  const plan = found!;
  const tz = active.timezone;
  const itemIds = items.map((i) => i.id);
  const [{ data: versionsData }, { data: sessionsData }, { data: apptsData }, { data: team }] = await Promise.all([
    supabase.from("treatment_plan_versions").select("*").eq("plan_id", plano).order("number", { ascending: false }),
    supabase.from("treatment_plan_sessions").select("item_id, done_on, finished, appointment_id").in("item_id", itemIds).is("voided_at", null).order("done_on").limit(1000),
    supabase.from("appointments").select("id, plan_item_id, starts_at").in("plan_item_id", itemIds).in("status", ["scheduled", "confirmed"]).order("starts_at").limit(1000),
    supabase.from("dentists").select("id, full_name").eq("clinic_id", active.clinicId),
    supabase.rpc("log_event", { p_clinic: active.clinicId, p_action: "view", p_entity: "treatment_plans", p_entity_id: plano }),
  ]);
  const versions = (versionsData ?? []) as PlanVersion[];
  const sessions = (sessionsData ?? []) as { item_id: string; done_on: string; finished: boolean; appointment_id: string | null }[];
  const booked = (apptsData ?? []) as { id: string; plan_item_id: string; starts_at: string }[];
  const base = `/app/pacientes/${id}/planos/${plano}`;
  const ok = OK[sp(query.ok) ?? ""];
  const done = items.filter((i) => i.completed_at).length;
  // Forma de pagamento no aceite, só com a área financeira ativada.
  const finance = plan.status !== "cancelled" && plan.status !== "finished" && (await financeReady(supabase));
  const charge = finance && plan.version > 0 ? (await getPatientCharges(supabase, id)).find((c) => c.plan_id === plano) : undefined;
  const toPay = planTotal(plan, items) - (charge?.paid_cents ?? 0);
  const open = plan.status === "draft" || plan.status === "accepted";

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
      <div className="min-w-0 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <Link href={`/app/pacientes/${id}/prontuario`} className="text-sm text-brand hover:underline">
              ‹ Prontuário de {patient.full_name}
            </Link>
            <h1 className="mt-1 text-2xl font-bold">Plano de tratamento</h1>
            <p className="text-sm text-slate-600">
              {plan.dentist_name}, {plan.dentist_cro} · montado em {formatDateBR(dateInTz(new Date(plan.created_at), tz))}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {!blocked && plan.status !== "cancelled" ? (
              <ButtonLink href={`${base}/editar`} variant="secondary">
                Alterar plano
              </ButtonLink>
            ) : null}
            {plan.status !== "cancelled" ? <ButtonLink href={`${base}/imprimir`}>Imprimir para o paciente</ButtonLink> : null}
          </div>
        </div>
        {ok ? <Alert kind="success">{ok}</Alert> : null}
        {blocked ? <WriteBlocked reason={blocked} role={active.role} linked={linked} /> : null}
        {plan.status === "cancelled" ? <Alert>Plano encerrado. Motivo: {plan.cancel_reason}</Alert> : null}

        <Card className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-semibold">Etapas</h2>
            <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${PLAN_BADGE[plan.status]}`}>{planStatusLabel(plan)}</span>
          </div>
          <div className="space-y-1.5">
            <p className="text-sm font-medium">{progressText(items)}</p>
            <div className="h-2 overflow-hidden rounded-full bg-slate-200" aria-hidden>
              <div className="h-full rounded-full bg-brand" style={{ width: `${items.length ? (done / items.length) * 100 : 0}%` }} />
            </div>
          </div>
          <ol className="divide-y divide-slate-100">
            {items.map((i, index) => {
              const dates = sessions.filter((s) => s.item_id === i.id);
              const next = booked.filter((a) => a.plan_item_id === i.id);
              const canBook = open && i.accepted_at && !i.completed_at && i.sessions_done + next.length < i.sessions && !patient.archived_at;
              return (
                <li key={i.id} className="flex flex-wrap items-start gap-3 py-3">
                  <span className={`mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs font-bold ${i.completed_at ? "bg-emerald-600 text-white" : "bg-brand-soft text-brand-dark"}`}>
                    {i.completed_at ? "✓" : index + 1}
                  </span>
                  <div className="min-w-0 flex-1 text-sm">
                    <p className="font-medium break-words">{itemLabel(i)}</p>
                    <p className="text-slate-500">
                      {[
                        i.completed_at
                          ? "Concluída"
                          : i.sessions > 1
                            ? `${i.sessions_done} de ${i.sessions} sessões`
                            : "A fazer",
                        i.dentist_id ? team?.find((d) => d.id === i.dentist_id)?.full_name : null,
                        !i.accepted_at && plan.version > 0 ? "aguarda aceite" : null,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                    {dates.length ? <p className="text-slate-500">Atendimentos: {dates.map((s) => formatDateBR(s.done_on)).join(", ")}</p> : null}
                    {next.map((a) => (
                      <p key={a.id}>
                        <Link href={`/app/consultas/${a.id}`} prefetch={false} className="font-medium text-brand hover:underline">
                          Marcada para {formatDateBR(dateInTz(new Date(a.starts_at), tz))} às {timeInTz(new Date(a.starts_at), tz)}
                        </Link>
                      </p>
                    ))}
                  </div>
                  <div className="flex flex-col items-end gap-2">
                    <span className="text-sm tabular-nums">{formatCents(i.price_cents)}</span>
                    {canBook ? (
                      <ButtonLink href={`/app/consultas/nova?paciente=${id}&etapa=${i.id}${i.dentist_id || plan.dentist_id ? `&dentista=${i.dentist_id ?? plan.dentist_id}` : ""}`} variant="secondary" className="px-3 py-1">
                        Agendar
                      </ButtonLink>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ol>
          <dl className="ml-auto max-w-xs space-y-1 border-t border-slate-200 pt-3 text-sm">
            {plan.discount_cents ? (
              <>
                <div className="flex justify-between text-slate-600">
                  <dt>Soma das etapas</dt>
                  <dd className="tabular-nums">{formatCents(planTotal({ discount_cents: 0 }, items))}</dd>
                </div>
                <div className="flex justify-between text-slate-600">
                  <dt>Desconto</dt>
                  <dd className="tabular-nums">- {formatCents(plan.discount_cents)}</dd>
                </div>
              </>
            ) : null}
            <div className="flex items-baseline justify-between">
              <dt className="font-semibold">Valor total</dt>
              <dd className="text-xl font-bold tabular-nums">{formatCents(planTotal(plan, items))}</dd>
            </div>
          </dl>
          {plan.notes ? (
            <p className="border-t border-slate-100 pt-3 text-sm whitespace-pre-wrap">
              <span className="block text-xs text-slate-500">Observações para o paciente</span>
              {plan.notes}
            </p>
          ) : null}
        </Card>
      </div>

      <div className="space-y-6">
        {plan.status === "draft" && !blocked ? (
          <Card className="space-y-4">
            <div>
              <h2 className="font-semibold">Registrar o aceite</h2>
              <p className="text-sm text-slate-600">
                Imprima, colha a assinatura e registre aqui. As etapas passam a poder ser agendadas e entram no odontograma
                como “a tratar”.
              </p>
            </div>
            <ActionForm
              key={plan.edited_at}
              action={acceptPlan}
              confirm={{
                title: `Registrar o aceite de ${patient.full_name}?`,
                message: `Valor total: ${formatCents(planTotal(plan, items))}. Esta versão fica guardada na ficha e não pode ser apagada.`,
                details: [
                  { label: "Aceito por", name: "accepted_by" },
                  { label: "Data", name: "accepted_on" },
                  { label: "Pagamento", name: "parcelas" },
                  { label: "Vencimento", name: "vencimento" },
                ],
              }}
              submitLabel="Registrar aceite"
            >
              <input type="hidden" name="patient_id" value={id} />
              <input type="hidden" name="plan_id" value={plano} />
              <DentistPicker dentists={dentists} />
              <Field label="Quem aceitou" name="accepted_by" defaultValue={patient.guardian_name ?? patient.full_name} maxLength={160} required hint="O paciente ou o responsável legal." />
              <Field label="Data do aceite" name="accepted_on" type="date" max={todayInTz(tz)} defaultValue={todayInTz(tz)} required />
              {finance && toPay > 0 ? (
                <div className="space-y-2 border-t border-slate-100 pt-4">
                  <p className="text-sm text-slate-600">
                    {charge?.paid_cents
                      ? `O paciente já pagou ${formatCents(charge.paid_cents)}. Faltam ${formatCents(toPay)}, divididos assim:`
                      : `O aceite cria a cobrança de ${formatCents(toPay)}:`}
                  </p>
                  <InstallmentFields firstDue={todayInTz(tz)} />
                </div>
              ) : null}
              {finance && toPay < 0 ? (
                <p className="text-sm text-slate-600">O paciente já pagou {formatCents(charge!.paid_cents)}. A diferença fica como crédito dele no Financeiro.</p>
              ) : null}
            </ActionForm>
          </Card>
        ) : null}

        <Card className="space-y-3 text-sm">
          <h2 className="text-base font-semibold">Aceites do paciente</h2>
          {versions.length === 0 ? <p className="text-slate-500">Nenhum aceite registrado.</p> : null}
          <ul className="space-y-2">
            {versions.map((v) => (
              <li key={v.id}>
                <Link href={`${base}/imprimir?versao=${v.number}`} prefetch={false} className="block rounded-lg border border-slate-200 p-3 hover:bg-slate-50">
                  <span className="font-medium">
                    {formatDateBR(v.accepted_on)} · {formatCents(v.total_cents)}
                  </span>
                  <span className="block text-slate-500">
                    Versão {v.number}, aceita por {v.accepted_by}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>

        {open && !blocked ? (
          <Card>
            <details>
              <summary className="cursor-pointer text-sm font-medium text-red-700">Encerrar este plano</summary>
              <div className="mt-3">
                <ActionForm
                  action={cancelPlan}
                  confirm={{
                    title: "Encerrar este plano?",
                    message: `As etapas que faltam deixam de poder ser agendadas.${charge ? " A cobrança fica para o dono(a) ou administrador(a) rever." : ""} Não dá para desfazer.`,
                    danger: true,
                    details: [{ label: "Motivo", name: "reason" }],
                  }}
                  submitLabel="Encerrar plano"
                  pendingLabel="Encerrando..."
                >
                  <input type="hidden" name="patient_id" value={id} />
                  <input type="hidden" name="plan_id" value={plano} />
                  <DentistPicker dentists={dentists} />
                  <p className="text-sm text-slate-600">Use quando o paciente recusar ou desistir. O que já foi feito continua na ficha.</p>
                  <Field label="Motivo" name="reason" maxLength={500} required />
                </ActionForm>
              </div>
            </details>
          </Card>
        ) : null}
      </div>
    </div>
  );
}
