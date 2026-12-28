/** Agendamento online: o paciente pede um horário e o consultório aprova. */

export const NOTICE_OPTIONS = [
  { value: 0, label: "Sem antecedência mínima" },
  { value: 1, label: "1 hora" },
  { value: 2, label: "2 horas" },
  { value: 4, label: "4 horas" },
  { value: 12, label: "12 horas" },
  { value: 24, label: "1 dia" },
  { value: 48, label: "2 dias" },
];

export const MAX_DAYS_OPTIONS = [7, 14, 30, 60, 90];

export const SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$/;

/** "Clínica Sorriso Feliz" -> "clinica-sorriso-feliz" */
export function slugify(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/g, "");
}

export type BookingDentist = { id: string; full_name: string; slot_minutes: number; weekdays: number[]; blocked_days?: string[] };

export type BookingPage = {
  name: string;
  logo_path: string | null;
  brand_color: string | null;
  timezone: string;
  address: string | null;
  phone: string | null;
  note: string | null;
  max_days: number;
  today: string;
  dentists: BookingDentist[];
};

export type BookingRequestRow = {
  id: string;
  starts_at: string;
  ends_at: string;
  full_name: string;
  phone: string;
  email: string | null;
  notes: string | null;
  status: "pending" | "approved" | "rejected";
  appointment_id: string | null;
  created_at: string;
  decided_at: string | null;
  dentists: { full_name: string; color: string } | null;
};
