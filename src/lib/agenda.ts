export type AppointmentStatus = "scheduled" | "confirmed" | "done" | "no_show" | "cancelled";

export const STATUS_LABELS: Record<AppointmentStatus, string> = {
  scheduled: "Agendada",
  confirmed: "Confirmada",
  done: "Atendida",
  no_show: "Faltou",
  cancelled: "Cancelada",
};

export const STATUS_BADGE: Record<AppointmentStatus, string> = {
  scheduled: "bg-sky-100 text-sky-800",
  confirmed: "bg-emerald-100 text-emerald-800",
  done: "bg-slate-200 text-slate-700",
  no_show: "bg-amber-100 text-amber-800",
  cancelled: "bg-red-100 text-red-700",
};

export function isStatus(v: unknown): v is AppointmentStatus {
  return typeof v === "string" && v in STATUS_LABELS;
}

export type Dentist = {
  id: string;
  full_name: string;
  color: string;
  slot_minutes: number;
  active: boolean;
  online_booking?: boolean;
  user_id: string | null;
  cro?: string | null;
  cro_uf?: string | null;
};

export type WorkingHour = {
  dentist_id: string;
  weekday: number;
  start_time: string;
  end_time: string;
};

export type AppointmentRow = {
  id: string;
  dentist_id: string;
  patient_id: string;
  starts_at: string;
  ends_at: string;
  status: AppointmentStatus;
  procedure: string | null;
  notes: string | null;
  room_id?: string | null;
  patients: { full_name: string; phone: string | null } | null;
};

export const DURATIONS = [10, 15, 20, 30, 40, 45, 60, 90, 120];

export const DENTIST_COLORS = [
  "#0f766e",
  "#2563eb",
  "#7c3aed",
  "#db2777",
  "#ea580c",
  "#65a30d",
  "#0891b2",
  "#4b5563",
];

/** Link de WhatsApp a partir de um telefone brasileiro. */
export function whatsappLink(phone: string | null | undefined, text?: string): string | null {
  if (!phone) return null;
  let digits = phone.replace(/\D/g, "");
  if (digits.length === 10 || digits.length === 11) digits = `55${digits}`;
  if (digits.length < 12) return null;
  const q = text ? `?text=${encodeURIComponent(text)}` : "";
  return `https://wa.me/${digits}${q}`;
}

/** Segunda a sexta, 8h às 12h e 13h às 18h. */
export const DEFAULT_HOURS = [1, 2, 3, 4, 5].flatMap((weekday) => [
  { weekday, start_time: "08:00", end_time: "12:00" },
  { weekday, start_time: "13:00", end_time: "18:00" },
]);


/** Guarda só os dígitos do telefone (facilita busca e WhatsApp). */
export function normalizePhone(raw: string | null): string | null {
  const d = (raw ?? "").replace(/\D/g, "");
  return d || null;
}

/** Exibe telefone brasileiro: (11) 99999-9999. */
export function formatPhone(phone: string | null | undefined): string {
  if (!phone) return "";
  let d = phone.replace(/\D/g, "");
  if (d.length === 13 && d.startsWith("55")) d = d.slice(2);
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return phone;
}
