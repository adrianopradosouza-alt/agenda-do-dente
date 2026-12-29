import Link from "next/link";
import { Suspense } from "react";
import { DentistFilter } from "@/components/agenda/dentist-filter";
import { AgendaGrid, type GridColumn } from "@/components/agenda/grid";
import { Button, ButtonLink, Card, Skeleton } from "@/components/ui";
import { STATUS_LABELS, type AppointmentRow, type Dentist, type WorkingHour } from "@/lib/agenda";
import { qs, sp } from "@/lib/form";
import { HOLIDAY_COLUMNS, holidayName, type Holiday, type HolidayUnlock } from "@/lib/holidays";
import { isManager } from "@/lib/roles";
import { getRooms } from "@/lib/rooms";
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

  const [{ data: dentistsData }, { data: hoursData }, rooms] = await Promise.all([
    supabase.from("dentists").select("*").eq("clinic_id", active.clinicId).eq("active", true).order("full_name"),
    supabase.from("working_hours").select("dentist_id, weekday, start_time, end_time").eq("clinic_id", active.clinicId),
    getRooms(supabase, active.clinicId),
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

  // Sem escolha (ou com um dentista que não existe mais), mostra todos.
  const chosen = dentists.find((d) => d.id === sp(params.dentista));
  const shown = chosen ? [chosen] : dentists;
  // Com um só dentista na tela, a semana permite marcar clicando no horário livre.
  const single = shown.length === 1 ? shown[0] : undefined;

  const rangeStart = view === "semana" ? startOfWeek(date) : date;
  const days = view === "semana" ? Array.from({ length: 7 }, (_, i) => addDays(rangeStart, i)) : [date];
  const fromUtc = zonedToUtc(days[0], "00:00", tz).toISOString();
  const toUtc = zonedToUtc(addDays(days[days.length - 1], 1), "00:00", tz).toISOString();

  const columnsToRead = "id, dentist_id, patient_id, starts_at, ends_at, status, procedure, notes, patients(full_name, phone)";
  let apptQuery = supabase
    .from("appointments")
    .select(rooms ? `${columnsToRead}, room_id` : columnsToRead)
    .eq("clinic_id", active.clinicId)
    .gte("starts_at", fromUtc)
    .lt("starts_at", toUtc)
    .order("starts_at");
  if (chosen) apptQuery = apptQuery.eq("dentist_id", chosen.id);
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
      room: rooms?.find((r) => r.id === a.room_id)?.name,
    };
  };
  const gridAppts = visible.filter((a) => shown.some((d) => d.id === a.dentist_id)).map(toGrid);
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

  // Coluna de um dia com vários dentistas juntos: cada consulta leva a cor e o nome de quem atende.
  const sharedDay = (d: string): Omit<GridColumn, "key" | "title" | "highlight"> => {
    const name = holidayName(holidays, d);
    const working = name ? shown.filter((x) => unlocks.some((u) => u.dentist_id === x.id && u.day === d)) : shown;
    return {
      date: d,
      shifts: working.flatMap((x) => shiftsFor(x.id, d)),
      holiday: name
        ? {
            name,
            unlocked: working.length > 0,
            unlockedFor: working.length < shown.length ? working.map((x) => x.full_name).join(", ") : undefined,
          }
        : undefined,
      appointments: gridAppts
        .filter((a) => a.date === d)
        .map((a) => {
          const dentist = shown.find((x) => x.id === a.dentistId);
          return { ...a, color: dentist?.color, dentist: dentist?.full_name };
        }),
    };
  };
  const singleDay = (dentist: Dentist, d: string): Omit<GridColumn, "key" | "title" | "highlight"> => ({
    date: d,
    dentistId: dentist.id,
    color: dentist.color,
    slotMinutes: dentist.slot_minutes,
    shifts: shiftsFor(dentist.id, d),
    holiday: holidayFor(dentist, d),
    appointments: gridAppts.filter((a) => a.dentistId === dentist.id && a.date === d),
  });

  let columns: GridColumn[];
  if (view === "dia") {
    columns = shown.map((d) => ({ key: d.id, title: d.full_name, ...singleDay(d, date) }));
  } else {
    columns = days
      .filter((d) => weekdayOf(d) !== 0 || shown.some((x) => shiftsFor(x.id, d).length > 0) || gridAppts.some((a) => a.date === d))
      .map((d) => ({
        key: d,
        title: `${WEEKDAYS_SHORT[weekdayOf(d)]} ${formatDateShort(d)}`,
        highlight: d === today,
        ...(single ? singleDay(single, d) : sharedDay(d)),
      }));
  }

  const mins = columns.flatMap((c) => [...c.shifts.flat(), ...c.appointments.flatMap((a) => [a.startMin, a.endMin])]);
  const startMin = mins.length ? Math.floor(Math.min(...mins) / 60) * 60 : 8 * 60;
  const endMin = mins.length ? Math.min(Math.ceil(Math.max(...mins) / 60) * 60, 24 * 60) : 18 * 60;
  const now = new Date();

  const step = view === "semana" ? 7 : 1;
  const base = { vista: view === "semana" ? "semana" : null, dentista: chosen?.id ?? null };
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
        <ButtonLink href={`/app/consultas/nova${qs({ data: date, dentista: chosen?.id ?? null })}`}>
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
        <form className="flex min-w-0 flex-wrap items-center gap-2">
          {view === "semana" ? <input type="hidden" name="vista" value="semana" /> : null}
          <DentistFilter dentists={dentists.map((d) => ({ id: d.id, name: d.full_name }))} selected={chosen?.id ?? ""} />
          <input key={date} type="date" name="data" defaultValue={date} aria-label="Data" className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm" />
          <Button variant="secondary">Ir</Button>
        </form>
        <div className="ml-auto flex overflow-hidden rounded-lg border border-slate-300 bg-white text-sm">
          <Link href={link(date, { vista: null })} className={`px-3 py-2 ${view === "dia" ? "bg-brand text-white" : "hover:bg-slate-50"}`}>
            Dia
          </Link>
          <Link
            href={link(date, { vista: "semana" })}
            className={`px-3 py-2 ${view === "semana" ? "bg-brand text-white" : "hover:bg-slate-50"}`}
          >
            Semana
          </Link>
        </div>
      </div>

      {view === "semana" && !single ? (
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-700" aria-label="Cores dos dentistas">
          {shown.map((d) => (
            <li key={d.id} className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: d.color }} />
              {d.full_name}
            </li>
          ))}
        </ul>
      ) : null}

      <AgendaGrid columns={columns} startMin={startMin} endMin={endMin} nowMin={{ date: today, min: minutesInTz(now, tz) }} />
      <p className="text-xs text-slate-500">
        {view === "semana" && !single
          ? "Para marcar clicando num horário livre, escolha um dentista ou use a visão de dia."
          : "Clique num horário livre para marcar."}{" "}
        Áreas em cinza estão fora do horário de atendimento, e as listradas são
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
