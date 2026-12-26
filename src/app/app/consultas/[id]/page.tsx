import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Alert, Button, ButtonLink, Card, Skeleton } from "@/components/ui";
import {
  STATUS_BADGE,
  STATUS_LABELS,
  formatPhone,
  type AppointmentStatus,
  type Dentist,
} from "@/lib/agenda";
import { REMINDER_BADGE, REMINDER_LABELS, type ReminderStatus } from "@/lib/reminders";
import { sp } from "@/lib/form";
import { messageFor } from "@/lib/messages";
import { canViewClinical } from "@/lib/clinical-access";
import { requireClinic } from "@/lib/session";
import { dateInTz, formatDateLong, timeInTz } from "@/lib/time";
import { setAppointmentStatus, updateAppointment } from "../actions";
import { AppointmentFields } from "../fields";

const ACTIONS: { status: AppointmentStatus; label: string; from: AppointmentStatus[]; variant?: "secondary" | "danger" }[] = [
  { status: "confirmed", label: "Confirmar", from: ["scheduled"] },
  { status: "done", label: "Marcar como atendida", from: ["scheduled", "confirmed"] },
  { status: "no_show", label: "Paciente faltou", from: ["scheduled", "confirmed"], variant: "secondary" },
  { status: "scheduled", label: "Reabrir", from: ["done", "no_show", "cancelled", "confirmed"], variant: "secondary" },
  { status: "cancelled", label: "Cancelar consulta", from: ["scheduled", "confirmed"], variant: "danger" },
];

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
  const { supabase, active } = ctx;
  const tz = active.timezone;

  const [{ data: appt }, { data: dentistsData }, { data: clinic }, clinical] = await Promise.all([
    supabase
      .from("appointments")
      .select("*, patients(id, full_name, phone), dentists(full_name)")
      .eq("id", id)
      .eq("clinic_id", active.clinicId)
      .maybeSingle(),
    supabase.from("dentists").select("*").eq("clinic_id", active.clinicId).order("full_name"),
    supabase.from("clinics").select("procedures").eq("id", active.clinicId).single(),
    canViewClinical(ctx),
  ]);
  if (!appt) notFound();

  const status = appt.status as AppointmentStatus;
  const start = new Date(appt.starts_at);
  const end = new Date(appt.ends_at);
  const date = dateInTz(start, tz);
  const duration = Math.round((end.getTime() - start.getTime()) / 60_000);
  const patient = appt.patients as { id: string; full_name: string; phone: string | null } | null;
  const dentist = appt.dentists as { full_name: string } | null;
  const dentists = ((dentistsData ?? []) as Dentist[]).filter((d) => d.active || d.id === appt.dentist_id);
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
        {ok ? <Alert kind="success">{ok === "status" ? "Situação atualizada." : "Consulta atualizada."}</Alert> : null}

        <Card>
          <h2 className="mb-4 font-semibold">Remarcar ou editar</h2>
          <form action={updateAppointment} className="space-y-4">
            <input type="hidden" name="id" value={appt.id} />
            <AppointmentFields
              dentists={dentists}
              dentistId={appt.dentist_id}
              date={date}
              time={timeInTz(start, tz)}
              duration={duration}
              procedure={appt.procedure}
              notes={appt.notes}
              procedures={clinic?.procedures ?? []}
            />
            <Button type="submit">Salvar alterações</Button>
          </form>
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
          {clinical && patient ? (
            <ButtonLink
              href={`/app/pacientes/${patient.id}/prontuario?consulta=${appt.id}`}
              variant="secondary"
              className="w-full"
            >
              Abrir prontuário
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
        <Card className="space-y-2">
          {ACTIONS.filter((a) => a.from.includes(status)).map((a) => (
            <form key={a.status} action={setAppointmentStatus}>
              <input type="hidden" name="id" value={appt.id} />
              <input type="hidden" name="status" value={a.status} />
              <Button variant={a.variant} className="w-full">
                {a.label}
              </Button>
            </form>
          ))}
        </Card>
      </div>
    </div>
  );
}
