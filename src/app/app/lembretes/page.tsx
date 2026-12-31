import Link from "next/link";
import { Suspense } from "react";
import { Alert, Button, Card, Skeleton } from "@/components/ui";
import { STATUS_LABELS, formatPhone, type AppointmentStatus } from "@/lib/agenda";
import { sp } from "@/lib/form";
import { messageFor } from "@/lib/messages";
import { REMINDER_BADGE, REMINDER_LABELS, type ReminderStatus } from "@/lib/reminders";
import { requireClinic } from "@/lib/session";
import { addDays, formatDateLong, isDateStr, timeInTz, todayInTz, zonedToUtc } from "@/lib/time";

type Row = {
  id: string;
  starts_at: string;
  status: AppointmentStatus;
  reminder_status: ReminderStatus | null;
  reminder_sent_at: string | null;
  patients: { id: string; full_name: string; phone: string | null } | null;
  dentists: { full_name: string; color: string } | null;
};

export default function LembretesPage({ searchParams }: PageProps<"/app/lembretes">) {
  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Lembretes</h1>
        <p className="text-sm text-slate-600">
          Clique em <strong>Abrir no WhatsApp</strong> e envie a mensagem pronta por lá. O sistema marca os
          lembretes que você já abriu, mas não confirma se o paciente recebeu.
        </p>
        <p className="mt-2 text-sm text-slate-600">
          <strong>Dica:</strong> envie só para pacientes que passaram o número ao consultório e evite mandar
          promoções por aqui. Assim, seu WhatsApp continua em dia.
        </p>
      </div>
      <Suspense fallback={<Skeleton className="h-96" />}>
        <List searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function List({ searchParams }: { searchParams: PageProps<"/app/lembretes">["searchParams"] }) {
  const params = await searchParams;
  const { supabase, active } = await requireClinic();
  const tz = active.timezone;
  const tomorrow = addDays(todayInTz(tz), 1);
  const date = isDateStr(sp(params.data)) ? sp(params.data)! : tomorrow;
  const erro = sp(params.erro) === "sem_telefone" ? "Este paciente não tem celular válido cadastrado." : messageFor(sp(params.erro));

  const { data } = await supabase
    .from("appointments")
    .select("id, starts_at, status, reminder_status, reminder_sent_at, patients(id, full_name, phone), dentists(full_name, color)")
    .eq("clinic_id", active.clinicId)
    .in("status", ["scheduled", "confirmed"])
    .gte("starts_at", zonedToUtc(date, "00:00", tz).toISOString())
    .lt("starts_at", zonedToUtc(addDays(date, 1), "00:00", tz).toISOString())
    .order("starts_at");
  const rows = (data ?? []) as unknown as Row[];
  const pending = rows.filter((r) => !r.reminder_status).length;

  return (
    <>
      {erro ? <Alert>{erro}</Alert> : null}
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex overflow-hidden rounded-lg border border-slate-300 bg-white text-sm">
          <Link href={`/app/lembretes?data=${addDays(date, -1)}`} className="px-3 py-2 hover:bg-slate-50" aria-label="Dia anterior">
            ‹
          </Link>
          <Link href="/app/lembretes" className="border-x border-slate-300 px-3 py-2 hover:bg-slate-50">
            Amanhã
          </Link>
          <Link href={`/app/lembretes?data=${addDays(date, 1)}`} className="px-3 py-2 hover:bg-slate-50" aria-label="Próximo dia">
            ›
          </Link>
        </div>
        <form className="flex gap-2">
          <input type="date" name="data" defaultValue={date} aria-label="Data" className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm" />
          <Button variant="secondary">Ir</Button>
        </form>
      </div>
      <Card className="p-0">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-6 py-3">
          <span className="font-semibold">Consultas de {formatDateLong(date).toLowerCase()}</span>
          <span className="text-sm text-slate-500">
            {rows.length} {rows.length === 1 ? "consulta" : "consultas"} · {pending} sem lembrete
          </span>
        </div>
        {rows.length === 0 ? (
          <p className="px-6 py-8 text-center text-sm text-slate-500">Nenhuma consulta marcada para este dia.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {rows.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-3 px-6 py-3">
                <span className="w-12 font-semibold">{timeInTz(new Date(r.starts_at), tz)}</span>
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: r.dentists?.color }} title={r.dentists?.full_name} />
                <div className="min-w-40 flex-1">
                  <Link href={`/app/consultas/${r.id}`} className="font-medium hover:underline">
                    {r.patients?.full_name}
                  </Link>
                  <div className="text-xs text-slate-500">
                    {[formatPhone(r.patients?.phone) || "sem celular", r.dentists?.full_name, STATUS_LABELS[r.status]].join(" · ")}
                  </div>
                </div>
                {r.reminder_status ? (
                  <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${REMINDER_BADGE[r.reminder_status]}`}>
                    {REMINDER_LABELS[r.reminder_status]}
                  </span>
                ) : null}
                {r.patients?.phone ? (
                  <a
                    href={`/app/lembretes/enviar/${r.id}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`inline-flex items-center rounded-lg px-3 py-1.5 text-sm font-semibold ${
                      r.reminder_status ? "border border-slate-300 text-slate-700 hover:bg-slate-50" : "bg-emerald-600 text-white hover:bg-emerald-700"
                    }`}
                  >
                    {r.reminder_status ? "Abrir de novo" : "Abrir no WhatsApp"}
                  </a>
                ) : (
                  <Link href={`/app/pacientes/${r.patients?.id}`} className="text-sm text-brand hover:underline">
                    Cadastrar celular
                  </Link>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>
      <p className="text-xs text-slate-500">
        Atualize a página depois de enviar para ver as marcações. O texto da mensagem é configurado em
        Configurações.
      </p>
    </>
  );
}
