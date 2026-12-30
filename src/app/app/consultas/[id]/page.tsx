import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ActionForm } from "@/components/action-form";
import { ConfirmForm } from "@/components/confirm";
import { Alert, Button, ButtonLink, Card, Field, Skeleton } from "@/components/ui";
import {
  STATUS_BADGE,
  STATUS_LABELS,
  formatPhone,
  type AppointmentStatus,
  type Dentist,
} from "@/lib/agenda";
import { REMINDER_BADGE, REMINDER_LABELS, type ReminderStatus } from "@/lib/reminders";
import { canReceive } from "@/lib/finance";
import { sp } from "@/lib/form";
import { messageFor } from "@/lib/messages";
import { canViewClinical } from "@/lib/clinical-access";
import { NO_PLAN_REASONS, STEP_PREFIX, getPlanSteps, getProcedures, isNoPlanReason, type NoPlanReason } from "@/lib/plans";
import { OCCUPYING, getRooms } from "@/lib/rooms";
import { requireClinic } from "@/lib/session";
import { dateInTz, formatDateLong, timeInTz } from "@/lib/time";
import { concludeAppointment, setAppointmentStatus, undoConclusion, updateAppointment } from "../actions";
import { ConcludeFields } from "../conclude-fields";
import { AppointmentFields } from "../fields";

const ACTIONS: {
  status: AppointmentStatus;
  label: string;
  from: AppointmentStatus[];
  variant?: "secondary" | "danger";
  /** Pergunta da janela de confirmação. "of" é " de Fulano" ou vazio. */
  question: (of: string) => string;
  message?: string;
}[] = [
  { status: "confirmed", label: "Confirmar", from: ["scheduled"], question: (of) => `Marcar a consulta${of} como confirmada?` },
  { status: "done", label: "Marcar como atendida", from: ["scheduled", "confirmed"], question: (of) => `Marcar a consulta${of} como atendida?` },
  { status: "no_show", label: "Paciente faltou", from: ["scheduled", "confirmed"], variant: "secondary", question: (of) => `Registrar falta na consulta${of}?` },
  {
    status: "scheduled",
    label: "Reabrir",
    from: ["done", "no_show", "cancelled", "confirmed"],
    variant: "secondary",
    question: (of) => `Reabrir a consulta${of}?`,
    message: "A situação volta para Agendada.",
  },
  {
    status: "cancelled",
    label: "Cancelar consulta",
    from: ["scheduled", "confirmed"],
    variant: "danger",
    question: (of) => `Cancelar a consulta${of}?`,
    message: "O horário volta a ficar livre na agenda. O paciente não é avisado automaticamente.",
  },
];

const OK: Record<string, string> = {
  status: "Situação atualizada.",
  concluida: "Atendimento concluído. A ficha, o odontograma e o plano foram atualizados.",
  desfeita: "Conclusão desfeita. A consulta voltou para Agendada e a correção ficou na ficha.",
};

export default function ConsultaPage(props: PageProps<"/app/consultas/[id]">) {
  return (
    <Suspense fallback={<Skeleton className="h-96" />}>
      <Detail {...props} />
    </Suspense>
  );
}

async function Detail({ params, searchParams }: PageProps<"/app/consultas/[id]">) {
  const { id } = await params;
  const query = await searchParams;
  const ctx = await requireClinic();
  const { supabase, user, active } = ctx;
  const tz = active.timezone;

  const [{ data: appt }, { data: dentistsData }, { data: clinic }, clinical, rooms, table] = await Promise.all([
    supabase
      .from("appointments")
      .select("*, patients(id, full_name, phone), dentists(full_name)")
      .eq("id", id)
      .eq("clinic_id", active.clinicId)
      .maybeSingle(),
    supabase.from("dentists").select("*").eq("clinic_id", active.clinicId).order("full_name"),
    supabase.from("clinics").select("procedures").eq("id", active.clinicId).single(),
    canViewClinical(ctx),
    getRooms(supabase, active.clinicId),
    getProcedures(supabase, active.clinicId),
  ]);
  if (!appt) notFound();

  const status = appt.status as AppointmentStatus;
  const start = new Date(appt.starts_at);
  const end = new Date(appt.ends_at);
  const date = dateInTz(start, tz);
  const duration = Math.round((end.getTime() - start.getTime()) / 60_000);
  const patient = appt.patients as { id: string; full_name: string; phone: string | null } | null;
  const of = patient ? ` de ${patient.full_name}` : "";
  const dentist = appt.dentists as { full_name: string } | null;
  const dentists = ((dentistsData ?? []) as Dentist[]).filter((d) => d.active || d.id === appt.dentist_id);
  const roomId = (appt.room_id ?? null) as string | null;
  const room = rooms?.find((r) => r.id === roomId);
  // Só o próprio dentista da consulta pode emitir o atestado, então só ele responde à pergunta.
  const own = dentists.some((d) => d.id === appt.dentist_id && d.active && d.user_id === user.id);
  const canFinish = status === "scheduled" || status === "confirmed";
  // Plano de tratamento: "table" só existe com o SQL do plano já rodado.
  const steps = table && patient ? await getPlanSteps(supabase, patient.id, appt.id) : [];
  const step = steps.find((s) => s.id === appt.plan_item_id);
  const reason: NoPlanReason | null = isNoPlanReason(appt.no_plan_reason) ? appt.no_plan_reason : null;
  const linked = step ? STEP_PREFIX + step.id : (reason ?? "");
  // Cobrança da consulta sem plano. Sem o SQL do financeiro, a leitura dá erro e nada aparece.
  const { data: charge, error: noFinance } = canReceive(active.role)
    ? await supabase.from("charges").select("id").eq("appointment_id", appt.id).maybeSingle()
    : { data: null, error: true };
  const canCharge = !noFinance && !charge && !appt.plan_item_id && status !== "cancelled";
  const concluded = Boolean(appt.conclusion_entry_id);
  const hasCro = Boolean(dentists.find((d) => d.id === appt.dentist_id)?.cro);
  // Atendida pela recepção: o dentista ainda pode registrar o que foi feito.
  const lateRecord = Boolean(table) && status === "done" && !concluded && hasCro;
  const erro = messageFor(sp(query.erro));
  const ok = sp(query.ok);
  const wa = patient?.phone ? `/app/lembretes/enviar/${appt.id}` : null;
  const reminderStatus = appt.reminder_status as ReminderStatus | null;

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
      <div className="space-y-6">
        <div>
          <Link href={`/app?data=${date}`} className="text-sm text-brand hover:underline">
            ‹ Voltar para a agenda
          </Link>
          <h1 className="mt-1 text-2xl font-bold">
            {formatDateLong(date)}, {timeInTz(start, tz)}–{timeInTz(end, tz)}
          </h1>
        </div>
        {erro ? <Alert>{erro}</Alert> : null}
        {ok ? <Alert kind="success">{OK[ok] ?? "Consulta atualizada."}</Alert> : null}

        <Card>
          <h2 className="mb-4 font-semibold">Remarcar ou editar</h2>
          <ConfirmForm action={updateAppointment} confirm={{ title: `Salvar as alterações da consulta${of}?`, details: [{ label: "Dentista", name: "dentista" }, { label: "Data", name: "data" }, { label: "Horário", name: "hora" }, { label: "Duração", name: "duracao" }, { label: "Sala", name: "sala" }, { label: "Será feito", name: "vinculo" }, { label: "Motivo", name: "motivo_texto" }, { label: "Procedimento", name: "procedimento" }] }} className="space-y-4">
            <input type="hidden" name="id" value={appt.id} />
            <AppointmentFields
              dentists={dentists}
              dentistId={appt.dentist_id}
              date={date}
              time={timeInTz(start, tz)}
              duration={duration}
              procedure={appt.procedure}
              notes={appt.notes}
              procedures={table?.map((p) => p.name) ?? clinic?.procedures ?? []}
              care={table && !concluded ? { steps, value: linked, note: appt.no_plan_note } : undefined}
              rooms={(rooms ?? []).filter((r) => r.active || r.id === roomId)}
              roomId={roomId}
              appointmentId={appt.id}
              occupiesRoom={OCCUPYING.includes(status)}
            />
            <Button type="submit">Salvar alterações</Button>
          </ConfirmForm>
        </Card>
      </div>

      <div className="space-y-4">
        <Card className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-sm text-slate-500">Situação</span>
            <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_BADGE[status]}`}>{STATUS_LABELS[status]}</span>
          </div>
          <div>
            <div className="text-sm text-slate-500">Paciente</div>
            {patient ? (
              <Link href={`/app/pacientes/${patient.id}`} className="font-semibold text-brand-dark hover:underline">
                {patient.full_name}
              </Link>
            ) : null}
            {patient?.phone ? <div className="text-sm text-slate-600">{formatPhone(patient.phone)}</div> : null}
          </div>
          <div>
            <div className="text-sm text-slate-500">Dentista</div>
            <div className="font-medium">{dentist?.full_name}</div>
          </div>
          {room ? (
            <div>
              <div className="text-sm text-slate-500">Sala</div>
              <div className="font-medium">{room.name}</div>
            </div>
          ) : null}
          {table ? (
            <div>
              <div className="text-sm text-slate-500">{step ? "Etapa do plano" : "Atendimento sem plano"}</div>
              {step && patient && clinical ? (
                <Link href={`/app/pacientes/${patient.id}/planos/${step.plan_id}`} className="font-medium text-brand-dark hover:underline">
                  {step.label}
                </Link>
              ) : (
                <div className="font-medium">
                  {step?.label ??
                    (reason ? (reason === "other" ? appt.no_plan_note : NO_PLAN_REASONS[reason]) : (
                      <span className="text-amber-800">Falta escolher a etapa ou o motivo</span>
                    ))}
                </div>
              )}
            </div>
          ) : null}
          {clinical && patient ? (
            <ButtonLink
              href={`/app/pacientes/${patient.id}/prontuario?consulta=${appt.id}`}
              variant="secondary"
              className="w-full"
            >
              Abrir ficha e odontograma
            </ButtonLink>
          ) : null}
          {patient && (charge || canCharge) ? (
            <ButtonLink
              href={charge ? `/app/financeiro/cobrancas/${charge.id}` : `/app/financeiro/cobrancas/nova?paciente=${patient.id}&consulta=${appt.id}`}
              variant="secondary"
              className="w-full"
            >
              {charge ? "Ver cobrança" : "Cobrar esta consulta"}
            </ButtonLink>
          ) : null}
          {wa ? (
            <div className="space-y-2">
              {reminderStatus ? (
                <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${REMINDER_BADGE[reminderStatus]}`}>
                  {REMINDER_LABELS[reminderStatus]}
                </span>
              ) : null}
              <a
                href={wa}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex w-full items-center justify-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50"
              >
                Enviar lembrete por WhatsApp
              </a>
            </div>
          ) : null}
        </Card>
        {own && table && (canFinish || lateRecord) ? (
          <Card>
            <h2 className="mb-4 font-semibold">{lateRecord ? "Registrar o que foi feito" : "Concluir atendimento"}</h2>
            <ActionForm
              key={`${linked}-${steps.map((s) => s.sessions_done).join()}`}
              action={concludeAppointment}
              confirm={{
                title: `Concluir o atendimento${of}?`,
                message: "Entra na ficha do paciente com a data da consulta e atualiza o odontograma e o plano.",
                details: [
                  { label: "Etapas", name: "resumo" },
                  { label: "Motivo", name: "motivo" },
                  { label: "Atestado", name: "atestado" },
                ],
              }}
              submitLabel="Concluir atendimento"
            >
              <input type="hidden" name="id" value={appt.id} />
              <ConcludeFields steps={steps} value={linked} note={appt.no_plan_note} />
              <CertificateQuestion />
            </ActionForm>
          </Card>
        ) : null}
        {own && !table && canFinish ? (
          <Card>
            <ConfirmForm action={setAppointmentStatus} confirm={{ title: `Concluir o atendimento${of}?`, details: [{ label: "Atestado", name: "atestado" }] }} className="space-y-4">
              <input type="hidden" name="id" value={appt.id} />
              <input type="hidden" name="status" value="done" />
              <h2 className="font-semibold">Concluir atendimento</h2>
              <CertificateQuestion />
              <Button className="w-full">Concluir atendimento</Button>
            </ConfirmForm>
          </Card>
        ) : null}
        <Card className="space-y-2">
          {own && status === "done" && patient ? (
            <ButtonLink
              href={`/app/pacientes/${patient.id}/atestado?consulta=${appt.id}`}
              variant="secondary"
              className="w-full"
            >
              Emitir atestado
            </ButtonLink>
          ) : null}
          {ACTIONS.filter((a) => a.from.includes(status) && !(own && a.status === "done") && !concluded).map((a) => (
            <ConfirmForm key={a.status} action={setAppointmentStatus} confirm={{ title: a.question(of), message: a.message, danger: a.variant === "danger" }}>
              <input type="hidden" name="id" value={appt.id} />
              <input type="hidden" name="status" value={a.status} />
              <Button variant={a.variant} className="w-full">
                {a.label}
              </Button>
            </ConfirmForm>
          ))}
          {concluded && own ? (
            <details>
              <summary className="cursor-pointer text-sm font-medium text-red-700">Desfazer conclusão</summary>
              <div className="mt-3">
                <ActionForm
                  action={undoConclusion}
                  confirm={{
                    title: `Desfazer a conclusão${of}?`,
                    message: "A consulta volta para Agendada e o plano deixa de contar este atendimento. O registro original continua na ficha, com a correção.",
                    danger: true,
                    details: [{ label: "Motivo", name: "motivo" }],
                  }}
                  submitLabel="Desfazer conclusão"
                  pendingLabel="Desfazendo..."
                >
                  <input type="hidden" name="id" value={appt.id} />
                  <Field label="Motivo" name="motivo" maxLength={500} required />
                </ActionForm>
              </div>
            </details>
          ) : null}
          {concluded && !own ? (
            <p className="text-xs text-slate-500">O dentista já concluiu este atendimento. Só ele pode desfazer a conclusão.</p>
          ) : null}
          {!own && canFinish ? (
            <p className="text-xs text-slate-500">
              {table ? "Quando o dentista desta consulta conclui com o próprio login, ele registra o que foi feito e o plano é atualizado." : "A pergunta sobre atestado aparece só para o dentista desta consulta, quando ele conclui com o próprio login."}
            </p>
          ) : null}
        </Card>
      </div>
    </div>
  );
}

function CertificateQuestion() {
  return (
    <fieldset className="space-y-2 text-sm">
      <legend className="mb-2 font-medium text-slate-700">O paciente deseja atestado?</legend>
      <div className="grid grid-cols-2 gap-2">
        {[
          ["sim", "Sim"],
          ["nao", "Não"],
        ].map(([value, label]) => (
          <label
            key={value}
            className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 px-3 py-2.5 font-medium has-checked:border-brand has-checked:bg-brand-soft"
          >
            <input type="radio" name="atestado" value={value} required className="h-4 w-4" />
            {label}
          </label>
        ))}
      </div>
      <p className="text-xs text-slate-500">Com “Sim”, o formulário do atestado abre em seguida.</p>
    </fieldset>
  );
}
