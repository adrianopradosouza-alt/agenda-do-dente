import { fillReminder } from "@/lib/branding";
import { formatDateLong, dateInTz, timeInTz } from "@/lib/time";

export type ReminderStatus =
  | "sent"
  | "delivered"
  | "read"
  | "failed"
  | "confirmed_by_patient"
  | "reschedule_requested";

export const REMINDER_LABELS: Record<ReminderStatus, string> = {
  sent: "Lembrete enviado",
  delivered: "Lembrete entregue",
  read: "Lembrete lido",
  failed: "Lembrete falhou",
  confirmed_by_patient: "Paciente confirmou",
  reschedule_requested: "Paciente quer remarcar",
};

export const REMINDER_BADGE: Record<ReminderStatus, string> = {
  sent: "bg-sky-100 text-sky-800",
  delivered: "bg-sky-100 text-sky-800",
  read: "bg-indigo-100 text-indigo-800",
  failed: "bg-red-100 text-red-700",
  confirmed_by_patient: "bg-emerald-100 text-emerald-800",
  reschedule_requested: "bg-amber-100 text-amber-800",
};

export function reminderText(
  template: string | null | undefined,
  a: { starts_at: string; patientName: string; dentistName: string },
  clinic: { name: string; address: string | null; timezone: string },
): string {
  const start = new Date(a.starts_at);
  return fillReminder(template, {
    paciente: a.patientName.split(" ")[0] ?? "",
    data: formatDateLong(dateInTz(start, clinic.timezone)).toLowerCase(),
    hora: timeInTz(start, clinic.timezone),
    dentista: a.dentistName,
    consultorio: clinic.name,
    endereco: clinic.address ?? "",
  });
}
