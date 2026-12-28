import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { ConfirmForm } from "@/components/confirm";
import { Alert, Button, Card, Select, Skeleton } from "@/components/ui";
import { sp } from "@/lib/form";
import { HOLIDAY_COLUMNS, holidayDateLabel, holidaysBetween, type Holiday } from "@/lib/holidays";
import { messageFor } from "@/lib/messages";
import { isManager } from "@/lib/roles";
import { requireClinic } from "@/lib/session";
import { WEEKDAYS, addDays, formatDateBR, isDateStr, todayInTz, weekdayOf } from "@/lib/time";
import { relockHoliday, unlockHoliday } from "../../actions";

/** Até quando a lista de feriados vai, a partir de hoje. */
const DAYS_AHEAD = 365;

export default function FeriadosDoDentistaPage(props: PageProps<"/app/dentistas/[id]/feriados">) {
  return (
    <div className="max-w-2xl space-y-6">
      <Suspense fallback={<Skeleton className="h-64" />}>
        <DentistHolidays {...props} />
      </Suspense>
    </div>
  );
}

async function DentistHolidays({ params, searchParams }: PageProps<"/app/dentistas/[id]/feriados">) {
  const { id } = await params;
  const query = await searchParams;
  const { supabase, user, active } = await requireClinic();
  const today = todayInTz(active.timezone);

  const [{ data: dentist }, { data: holidays }, { data: unlocks }, { data: hours }] = await Promise.all([
    supabase.from("dentists").select("id, full_name, user_id").eq("id", id).eq("clinic_id", active.clinicId).maybeSingle(),
    supabase.from("holidays").select(HOLIDAY_COLUMNS).eq("clinic_id", active.clinicId).limit(1000),
    supabase.from("holiday_unlocks").select("day").eq("dentist_id", id).gte("day", today).order("day"),
    supabase.from("working_hours").select("weekday").eq("dentist_id", id),
  ]);
  if (!dentist) notFound();
  if (!isManager(active.role) && dentist.user_id !== user.id) redirect("/app/dentistas");

  const unlocked = new Set((unlocks ?? []).map((u) => u.day as string));
  const workdays = new Set((hours ?? []).map((h) => h.weekday as number));
  // O feriado escolhido na agenda pode estar além do período padrão da lista.
  const chosen = sp(query.data);
  const lastUnlock = [...unlocked].at(-1) ?? today;
  const end = [addDays(today, DAYS_AHEAD), lastUnlock, isDateStr(chosen) ? chosen : today].sort().at(-1)!;
  const upcoming = holidaysBetween((holidays ?? []) as Holiday[], today, end);
  const blocked = upcoming.filter((h) => !unlocked.has(h.date));
  const open = upcoming.filter((h) => unlocked.has(h.date));

  const erro = messageFor(sp(query.erro));
  const ok = sp(query.ok);
  const dia = sp(query.dia);
  const label = isDateStr(dia) ? formatDateBR(dia) : "A data";

  return (
    <>
      <div>
        <Link href="/app/dentistas" className="text-sm text-brand hover:underline">
          ‹ Dentistas
        </Link>
        <h1 className="text-2xl font-bold">Feriados de {dentist.full_name}</h1>
        <p className="text-sm text-slate-600">
          O desbloqueio vale só para a agenda de {dentist.full_name}. Os outros dentistas continuam bloqueados.
        </p>
      </div>
      {erro ? <Alert>{erro}</Alert> : null}
      {ok === "desbloqueado" ? <Alert kind="success">{label} foi desbloqueado na agenda.</Alert> : null}
      {ok === "bloqueado" ? (
        <Alert kind="success">{label} voltou a ficar bloqueado. Consultas já marcadas nesse dia continuam na agenda.</Alert>
      ) : null}

      <Card className="space-y-4">
        <h2 className="font-semibold">Desbloquear feriado</h2>
        {blocked.length === 0 ? (
          <p className="text-sm text-slate-600">Nenhum feriado bloqueado nos próximos 12 meses.</p>
        ) : (
          <ConfirmForm key={blocked.map((h) => h.date).join()} action={unlockHoliday} confirm={{ title: `Desbloquear a agenda de ${dentist.full_name}?`, message: "Os horários desse dia ficam livres para marcar, inclusive no agendamento online.", details: [{ label: "Feriado", name: "data" }] }} className="space-y-4">
            <input type="hidden" name="id" value={dentist.id} />
            <Select label="Data que será atendida" name="data" defaultValue={blocked.find((h) => h.date === chosen)?.date ?? ""} required>
              <option value="" disabled>
                Escolha o feriado
              </option>
              {blocked.map((h) => (
                <option key={h.date} value={h.date}>
                  {holidayDateLabel(h.date)} · {h.name}
                  {workdays.has(weekdayOf(h.date)) ? "" : " (sem horário neste dia da semana)"}
                </option>
              ))}
            </Select>
            <p className="text-xs text-slate-500">
              A agenda abre no horário normal daquele dia da semana, inclusive no agendamento online.
            </p>
            <Button type="submit">Desbloquear feriado</Button>
          </ConfirmForm>
        )}
      </Card>

      <Card className="space-y-3">
        <h2 className="font-semibold">Feriados desbloqueados</h2>
        {open.length === 0 ? (
          <p className="text-sm text-slate-600">Nenhum. Todos os próximos feriados estão bloqueados.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {open.map((h) => (
              <li key={h.date} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0 text-sm">
                  <div className="font-medium">{h.name}</div>
                  <div className="text-slate-600">{holidayDateLabel(h.date)}</div>
                  {!workdays.has(weekdayOf(h.date)) ? (
                    <div className="text-xs text-amber-800">
                      Sem horário de atendimento cadastrado para {WEEKDAYS[weekdayOf(h.date)].toLowerCase()}: nenhum
                      horário aparece livre na agenda.
                    </div>
                  ) : null}
                </div>
                <ConfirmForm action={relockHoliday} confirm={{ title: `Bloquear de novo ${holidayDateLabel(h.date)} (${h.name})?`, message: "Consultas já marcadas nesse dia continuam na agenda." }}>
                  <input type="hidden" name="id" value={dentist.id} />
                  <input type="hidden" name="data" value={h.date} />
                  <Button variant="secondary">Bloquear de novo</Button>
                </ConfirmForm>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
