import Link from "next/link";
import { Suspense } from "react";
import { AgendaGrid, type GridColumn } from "@/components/agenda/grid";
import { Button, ButtonLink, Card, Skeleton } from "@/components/ui";
import { STATUS_LABELS, type AppointmentRow, type Dentist, type WorkingHour } from "@/lib/agenda";
import { qs, sp } from "@/lib/form";
import { HOLIDAY_COLUMNS, holidayName, type Holiday, type HolidayUnlock } from "@/lib/holidays";
import { isManager } from "@/lib/roles";
import { requireClinic } from "@/lib/session";
import {
  WEEKDAYS_SHORT,
  addDays,
  dateInTz,
  formatDateLong,
  formatDateShort,
  isDateStr,
  minutesInTz,
  startOfWeek,
  timeInTz,
  timeToMinutes,
  todayInTz,
  weekdayOf,
  zonedToUtc,
} from "@/lib/time";

export default function AgendaPage({ searchParams }: PageProps<"/app">) {
  return (
    <Suspense fallback={<Skeleton className="h-[600px]" />}>
      <Agenda searchParams={searchParams} />
    </Suspense>
  );
}

async function Agenda({ searchParams }: { searchParams: PageProps<"/app">["searchParams"] }) {
  const params = await searchParams;
  const { supabase, user, active } = await requireClinic();
  const tz = active.timezone;
  const today = todayInTz(tz);
  const date = isDateStr(sp(params.data)) ? sp(params.data)! : today;
  const view = sp(params.vista) === "semana" ? "semana" : "dia";

  const [{ data: dentistsData }, { data: hoursData }] = await Promise.all([
    supabase.from("dentists").select("*").eq("clinic_id", active.clinicId).eq("active", true).order("full_name"),
    supabase.from("working_hours").select("dentist_id, weekday, start_time, end_time").eq("clinic_id", active.clinicId),
  ]);
  const dentists = (dentistsData ?? []) as Dentist[];
  const hours = (hoursData ?? []) as WorkingHour[];

  if (dentists.length === 0) {
    return (
      <Card className="mx-auto max-w-lg text-center">
        <h1 className="mb-2 text-xl font-semibold">Cadastre um dentista para começar</h1>
        <p className="mb-4 text-sm text-slate-600">
          A agenda é organizada por dentista. Cadastre quem atende no consultório e o horário de
          atendimento de cada um.
        </p>
        {isManager(active.role) ? (
          <ButtonLink href="/app/dentistas/novo">Cadastrar dentista</ButtonLink>
        ) : (
          <p className="text-sm text-slate-500">Peça ao dono ou administrador do consultório para cadastrar.</p>
        )}
      </Card>
    );
  }

  // Na semana, mostra um dentista (o escolhido, o próprio usuário se for dentista, ou o primeiro).
  const ownDentist = dentists.find((d) => d.user_id === user.id);
  const weekDentist =
    dentists.find((d) => d.id === sp(params.dentista)) ?? ownDentist ?? dentists[0];

  const rangeStart = view === "semana" ? startOfWeek(date) : date;
  const days = view === "semana" ? Array.from({ length: 7 }, (_, i) => addDays(rangeStart, i)) : [date];
  const fromUtc = zonedToUtc(days[0], "00:00", tz).toISOString();
  const toUtc = zonedToUtc(addDays(days[days.length - 1], 1), "00:00", tz).toISOString();

  let apptQuery = supabase
    .from("appointments")
    .select("id, dentist_id, patient_id, starts_at, ends_at, status, procedure, notes, patients(full_name, phone)")
    .eq("clinic_id", active.clinicId)
    .gte("starts_at", fromUtc)
    .lt("starts_at", toUtc)
    .order("starts_at");
  if (view === "semana") apptQuery = apptQuery.eq("dentist_id", weekDentist.id);
  const [{ data: apptData }, { data: holidayData }, { data: unlockData }] = await Promise.all([
    apptQuery,
    supabase.from("holidays").select(HOLIDAY_COLUMNS).eq("clinic_id", active.clinicId).limit(1000),
    supabase
      .from("holiday_unlocks")
      .select("dentist_id, day")
      .eq("clinic_id", active.clinicId)
      .gte("day", days[0])
      .lte("day", days[days.length - 1]),
  ]);
  const holidays = (holidayData ?? []) as Holiday[];
  const unlocks = (unlockData ?? []) as HolidayUnlock[];
  const all = (apptData ?? []) as unknown as AppointmentRow[];
  const visible = all.filter((a) => a.status !== "cancelled");
  const cancelled = all.filter((a) => a.status === "cancelled");

  const toGrid = (a: AppointmentRow) => {
    const s = new Date(a.starts_at);
    const e = new Date(a.ends_at);
    const startMin = minutesInTz(s, tz);
    const endRaw = minutesInTz(e, tz);
    return {
      id: a.id,
      startMin,
      endMin: dateInTz(e, tz) !== dateInTz(s, tz) ? 24 * 60 : endRaw,
      patient: a.patients?.full_name ?? "Paciente",
      procedure: a.procedure,
      status: a.status,
      date: dateInTz(s, tz),
      dentistId: a.dentist_id,
    };
  };
  const gridAppts = visible.map(toGrid);
  const shiftsFor = (dentistId: string, d: string): [number, number][] =>
    hours
      .filter((h) => h.dentist_id === dentistId && h.weekday === weekdayOf(d))
      .map((h) => [timeToMinutes(h.start_time), timeToMinutes(h.end_time)]);

  const holidayFor = (dentist: Dentist, d: string): GridColumn["holiday"] => {
    const name = holidayName(holidays, d);
    if (!name) return undefined;
    const canUnlock = d >= today && (isManager(active.role) || dentist.user_id === user.id);
    return {
      name,
      unlocked: unlocks.some((u) => u.dentist_id === dentist.id && u.day === d),
      unlockHref: canUnlock ? `/app/dentistas/${dentist.id}/feriados?data=${d}` : undefined,
    };
  };

  let columns: GridColumn[];
  if (view === "dia") {
    columns = dentists.map((d) => ({
      key: d.id,
      title: d.full_name,
      date,
      dentistId: d.id,
      color: d.color,
      slotMinutes: d.slot_minutes,
      shifts: shiftsFor(d.id, date),
      holiday: holidayFor(d, date),
      appointments: gridAppts.filter((a) => a.dentistId === d.id),
    }));
  } else {
    columns = days
      .filter((d) => weekdayOf(d) !== 0 || shiftsFor(weekDentist.id, d).length > 0 || gridAppts.some((a) => a.date === d))
      .map((d) => ({
        key: d,
        title: `${WEEKDAYS_SHORT[weekdayOf(d)]} ${formatDateShort(d)}`,
        highlight: d === today,
        date: d,
        dentistId: weekDentist.id,
        color: weekDentist.color,
        slotMinutes: weekDentist.slot_minutes,
        shifts: shiftsFor(weekDentist.id, d),
        holiday: holidayFor(weekDentist, d),
        appointments: gridAppts.filter((a) => a.date === d),
      }));
  }

  const mins = columns.flatMap((c) => [...c.shifts.flat(), ...c.appointments.flatMap((a) => [a.startMin, a.endMin])]);
  const startMin = mins.length ? Math.floor(Math.min(...mins) / 60) * 60 : 8 * 60;
  const endMin = mins.length ? Math.min(Math.ceil(Math.max(...mins) / 60) * 60, 24 * 60) : 18 * 60;
  const now = new Date();

  const step = view === "semana" ? 7 : 1;
  const base = { vista: view === "semana" ? "semana" : null, dentista: view === "semana" ? weekDentist.id : null };
  const link = (d: string, extra: Record<string, string | null> = {}) => `/app${qs({ ...base, data: d, ...extra })}`;
  const title =
    view === "dia"
      ? formatDateLong(date)
      : `Semana de ${formatDateShort(days[0])} a ${formatDateShort(days[6])}`;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm text-slate-500">{active.clinicName}</p>
          <h1 className="text-xl font-bold">{title}</h1>
        </div>
        <ButtonLink href={`/app/consultas/nova${qs({ data: date, dentista: view === "semana" ? weekDentist.id : null })}`}>
          Nova consulta
        </ButtonLink>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex overflow-hidden rounded-lg border border-slate-300 bg-white text-sm">
          <Link href={link(addDays(date, -step))} className="px-3 py-2 hover:bg-slate-50" aria-label="Anterior">
            ‹
          </Link>
          <Link href={link(today)} className="border-x border-slate-300 px-3 py-2 hover:bg-slate-50">
            Hoje
          </Link>
          <Link href={link(addDays(date, step))} className="px-3 py-2 hover:bg-slate-50" aria-label="Próximo">
            ›
          </Link>
        </div>
        <form className="flex items-center gap-2">
          {view === "semana" ? <input type="hidden" name="vista" value="semana" /> : null}
          {view === "semana" ? (
            <select name="dentista" defaultValue={weekDentist.id} aria-label="Dentista" className="rounded-lg border border-slate-300 bg-white px-2 py-2 text-sm">
              {dentists.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.full_name}
                </option>
              ))}
            </select>
          ) : null}
          <input type="date" name="data" defaultValue={date} aria-label="Data" className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm" />
          <Button variant="secondary">Ir</Button>
        </form>
        <div className="ml-auto flex overflow-hidden rounded-lg border border-slate-300 bg-white text-sm">
          <Link href={`/app${qs({ data: date })}`} className={`px-3 py-2 ${view === "dia" ? "bg-brand text-white" : "hover:bg-slate-50"}`}>
            Dia
          </Link>
          <Link
            href={`/app${qs({ data: date, vista: "semana", dentista: weekDentist.id })}`}
            className={`px-3 py-2 ${view === "semana" ? "bg-brand text-white" : "hover:bg-slate-50"}`}
          >
            Semana
          </Link>
        </div>
      </div>

      <AgendaGrid columns={columns} startMin={startMin} endMin={endMin} nowMin={{ date: today, min: minutesInTz(now, tz) }} />
      <p className="text-xs text-slate-500">
        Clique num horário livre para marcar. Áreas em cinza estão fora do horário de atendimento, e as listradas são
        feriados bloqueados.
      </p>

      {cancelled.length > 0 ? (
        <details className="rounded-lg border border-slate-200 bg-white p-4 text-sm">
          <summary className="cursor-pointer font-medium">
            {cancelled.length} {cancelled.length === 1 ? "consulta cancelada" : "consultas canceladas"}
          </summary>
          <ul className="mt-3 space-y-1">
            {cancelled.map((a) => {
              const s = new Date(a.starts_at);
              return (
                <li key={a.id}>
                  <Link href={`/app/consultas/${a.id}`} className="text-slate-600 hover:underline">
                    {view === "semana" ? `${formatDateShort(dateInTz(s, tz))} ` : ""}
                    {timeInTz(s, tz)} · {a.patients?.full_name} · {STATUS_LABELS[a.status]}
                  </Link>
                </li>
              );
            })}
          </ul>
        </details>
      ) : null}
    </div>
  );
}
