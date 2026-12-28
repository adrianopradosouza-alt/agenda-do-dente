import { weekdayOf, WEEKDAYS_SHORT } from "@/lib/time";

export type Holiday = {
  id: string;
  name: string;
  day: string;
  yearly: boolean;
  scope: "national" | "local";
};

export type HolidayUnlock = { dentist_id: string; day: string };

export const HOLIDAY_COLUMNS = "id, name, day, yearly, scope";

/** Data do feriado no ano pedido, ou null se ele não cai nesse ano. */
export function holidayInYear(h: Holiday, year: number): string | null {
  if (!h.yearly) return h.day.startsWith(`${year}-`) ? h.day : null;
  const monthDay = h.day.slice(5);
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  return monthDay === "02-29" && !leap ? null : `${year}-${monthDay}`;
}

/** Nome do feriado na data (ou dos feriados, se coincidirem), ou null. */
export function holidayName(holidays: Holiday[], date: string): string | null {
  const names = holidays.filter((h) => holidayInYear(h, Number(date.slice(0, 4))) === date).map((h) => h.name);
  return names.length ? names.join(" e ") : null;
}

/** Datas de feriado no intervalo, em ordem e sem repetição. */
export function holidaysBetween(holidays: Holiday[], from: string, to: string): { date: string; name: string }[] {
  const dates = new Set<string>();
  for (let y = Number(from.slice(0, 4)); y <= Number(to.slice(0, 4)); y++) {
    for (const h of holidays) {
      const d = holidayInYear(h, y);
      if (d && d >= from && d <= to) dates.add(d);
    }
  }
  return [...dates].sort().map((date) => ({ date, name: holidayName(holidays, date)! }));
}

/** Data com dia da semana: "Seg, 07/09/2026". */
export function holidayDateLabel(date: string): string {
  const [y, m, d] = date.split("-");
  return `${WEEKDAYS_SHORT[weekdayOf(date)]}, ${d}/${m}/${y}`;
}
