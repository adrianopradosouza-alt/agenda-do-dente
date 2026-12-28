import type { WorkingHour } from "@/lib/agenda";
import { WEEKDAYS } from "@/lib/time";

const ORDER = [1, 2, 3, 4, 5, 6, 0];

/** Horário semanal: até dois turnos por dia, lidos por parseHours em actions.ts. */
export function HoursFields({ hours }: { hours: WorkingHour[] }) {
  return (
    <div className="space-y-3">
      {ORDER.map((wd) => {
        const day = hours.filter((h) => h.weekday === wd);
        return (
          <div key={wd} className="grid items-center gap-2 sm:gap-3 sm:grid-cols-[110px_1fr_1fr]">
            <span className="text-sm font-medium">{WEEKDAYS[wd]}</span>
            {[1, 2].map((shift) => {
              const h = day[shift - 1];
              return (
                <div key={shift} className="flex min-w-0 items-center gap-2">
                  <input
                    type="time"
                    name={`wd${wd}_${shift}_start`}
                    defaultValue={h?.start_time.slice(0, 5) ?? ""}
                    aria-label={`${WEEKDAYS[wd]} turno ${shift} início`}
                    className="w-full min-w-0 rounded-lg border border-slate-300 px-2 py-1.5 text-sm"
                  />
                  <span className="text-slate-400">às</span>
                  <input
                    type="time"
                    name={`wd${wd}_${shift}_end`}
                    defaultValue={h?.end_time.slice(0, 5) ?? ""}
                    aria-label={`${WEEKDAYS[wd]} turno ${shift} fim`}
                    className="w-full min-w-0 rounded-lg border border-slate-300 px-2 py-1.5 text-sm"
                  />
                </div>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}
