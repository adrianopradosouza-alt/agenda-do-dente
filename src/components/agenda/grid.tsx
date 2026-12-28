import Link from "next/link";
import { STATUS_LABELS, type AppointmentStatus } from "@/lib/agenda";
import { minutesToTime } from "@/lib/time";

export type GridAppointment = {
  id: string;
  startMin: number;
  endMin: number;
  patient: string;
  procedure: string | null;
  status: AppointmentStatus;
};

export type GridColumn = {
  key: string;
  title: string;
  subtitle?: string;
  highlight?: boolean;
  date: string;
  dentistId: string;
  color: string;
  slotMinutes: number;
  shifts: [number, number][];
  /** Feriado na data. Bloqueia a coluna, a menos que o dentista tenha desbloqueado. */
  holiday?: { name: string; unlocked: boolean; unlockHref?: string };
  appointments: GridAppointment[];
};

const PX_PER_MIN = 1.6;
const HOLIDAY_STRIPES = "repeating-linear-gradient(45deg, #fef3c7 0 8px, #f1f5f9 8px 16px)";

function isBlocked(c: GridColumn): boolean {
  return Boolean(c.holiday && !c.holiday.unlocked);
}

/** Grade da agenda: colunas (dentistas ou dias) x horários. */
export function AgendaGrid({
  columns,
  startMin,
  endMin,
  nowMin,
}: {
  columns: GridColumn[];
  startMin: number;
  endMin: number;
  nowMin?: { date: string; min: number };
}) {
  const height = (endMin - startMin) * PX_PER_MIN;
  const hours: number[] = [];
  for (let m = Math.ceil(startMin / 60) * 60; m < endMin; m += 60) hours.push(m);
  const top = (m: number) => (m - startMin) * PX_PER_MIN;

  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
      <div className="grid min-w-fit" style={{ gridTemplateColumns: `56px repeat(${columns.length}, minmax(150px, 1fr))` }}>
        <div className="sticky left-0 z-20 border-b border-slate-200 bg-white" />
        {columns.map((c) => (
          <div
            key={c.key}
            className={`border-b border-l border-slate-200 px-3 py-2 ${c.highlight ? "bg-brand-soft" : ""}`}
          >
            <div className="flex items-center gap-2 text-sm font-semibold">
              <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: c.color }} />
              <span className="truncate">{c.title}</span>
            </div>
            {c.subtitle ? <div className="text-xs text-slate-500">{c.subtitle}</div> : null}
            {c.holiday ? (
              <div className="mt-1 text-xs text-amber-800">
                <span className="font-medium">Feriado:</span> {c.holiday.name}
                {c.holiday.unlocked ? " (desbloqueado)" : null}
                {!c.holiday.unlocked && c.holiday.unlockHref ? (
                  <Link href={c.holiday.unlockHref} className="mt-0.5 block font-semibold text-brand underline">
                    Desbloquear
                  </Link>
                ) : null}
              </div>
            ) : null}
          </div>
        ))}

        <div className="sticky left-0 z-20 bg-white" style={{ height }}>
          <div className="relative h-full">
            {hours.map((m) => (
              <span key={m} className="absolute right-2 -translate-y-1/2 text-xs text-slate-400" style={{ top: top(m) }}>
                {minutesToTime(m)}
              </span>
            ))}
          </div>
        </div>

        {columns.map((c) => (
          <div key={c.key} className="relative border-l border-slate-200 bg-slate-100" style={{ height }}>
            {isBlocked(c) ? (
              <div className="absolute inset-0" style={{ background: HOLIDAY_STRIPES }} />
            ) : (
              c.shifts.map(([s, e]) => (
                <div key={s} className="absolute inset-x-0 bg-white" style={{ top: top(s), height: (e - s) * PX_PER_MIN }} />
              ))
            )}
            {hours.map((m) => (
              <div key={m} className="pointer-events-none absolute inset-x-0 border-t border-slate-200" style={{ top: top(m) }} />
            ))}
            {freeSlots(c).map((s) => (
              <Link
                key={s}
                href={`/app/consultas/nova?data=${c.date}&hora=${minutesToTime(s)}&dentista=${c.dentistId}`}
                className="group absolute inset-x-1 flex items-center rounded px-2 text-xs text-transparent hover:bg-brand-soft hover:text-brand"
                style={{ top: top(s) + 1, height: c.slotMinutes * PX_PER_MIN - 2 }}
                aria-label={`Marcar às ${minutesToTime(s)}`}
              >
                + {minutesToTime(s)}
              </Link>
            ))}
            {c.appointments.map((a) => (
              <Link
                key={a.id}
                href={`/app/consultas/${a.id}`}
                className={`absolute inset-x-1 z-10 overflow-hidden rounded-md border-l-4 px-2 py-1 text-xs shadow-sm hover:brightness-95 ${
                  a.status === "no_show" ? "opacity-50" : ""
                } ${a.status === "done" ? "bg-slate-100" : "bg-white"}`}
                style={{
                  top: top(a.startMin) + 1,
                  height: Math.max((a.endMin - a.startMin) * PX_PER_MIN - 2, 18),
                  borderLeftColor: c.color,
                  background: a.status === "done" ? undefined : `${c.color}14`,
                }}
                title={`${minutesToTime(a.startMin)}–${minutesToTime(a.endMin)} ${a.patient} (${STATUS_LABELS[a.status]})`}
              >
                <div className="truncate font-semibold text-slate-800">
                  {minutesToTime(a.startMin)} {a.patient}
                </div>
                <div className="truncate text-slate-600">
                  {[a.procedure, a.status !== "scheduled" ? STATUS_LABELS[a.status] : null].filter(Boolean).join(" · ")}
                </div>
              </Link>
            ))}
            {nowMin && nowMin.date === c.date && nowMin.min >= startMin && nowMin.min <= endMin ? (
              <div className="pointer-events-none absolute inset-x-0 z-10 border-t-2 border-red-500" style={{ top: top(nowMin.min) }} />
            ) : null}
          </div>
        ))}
      </div>
    </div>
  );
}

/** Horários livres dentro do expediente, no tamanho padrão de consulta do dentista. */
function freeSlots(c: GridColumn): number[] {
  if (isBlocked(c)) return [];
  const slots: number[] = [];
  for (const [s, e] of c.shifts) {
    for (let m = s; m + c.slotMinutes <= e; m += c.slotMinutes) {
      const busy = c.appointments.some((a) => a.startMin < m + c.slotMinutes && a.endMin > m);
      if (!busy) slots.push(m);
    }
  }
  return slots;
}
