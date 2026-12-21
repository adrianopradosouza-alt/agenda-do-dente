import { NextResponse } from "next/server";
import { fetchAll, jsonDownload, slug } from "@/lib/export";
import { isManager } from "@/lib/roles";
import { requireClinic } from "@/lib/session";

/** Exporta todos os dados do consultório (portabilidade ao encerrar ou trocar de sistema). */
export async function GET() {
  const { supabase, active } = await requireClinic();
  if (!isManager(active.role)) return new NextResponse("Sem permissão", { status: 403 });
  const c = active.clinicId;

  const [clinic, members, dentists, hours, patients, appointments] = await Promise.all([
    supabase.from("clinics").select("name, phone, address, timezone, procedures, reminder_template, created_at").eq("id", c).single(),
    supabase.from("clinic_members").select("full_name, email, role, created_at").eq("clinic_id", c),
    supabase.from("dentists").select("id, full_name, color, slot_minutes, active").eq("clinic_id", c),
    supabase.from("working_hours").select("dentist_id, weekday, start_time, end_time").eq("clinic_id", c),
    fetchAll((from, to) =>
      supabase
        .from("patients")
        .select("id, full_name, phone, email, birth_date, notes, archived_at, created_at")
        .eq("clinic_id", c)
        .order("created_at")
        .range(from, to),
    ),
    fetchAll((from, to) =>
      supabase
        .from("appointments")
        .select("id, dentist_id, patient_id, starts_at, ends_at, status, procedure, notes, created_at")
        .eq("clinic_id", c)
        .order("starts_at")
        .range(from, to),
    ),
  ]);

  await supabase.rpc("log_event", { p_clinic: c, p_action: "export", p_entity: "clinics", p_entity_id: c });

  return jsonDownload(`agenda-do-dente-${slug(active.clinicName)}.json`, {
    gerado_em: new Date().toISOString(),
    consultorio: clinic.data,
    equipe: members.data ?? [],
    dentistas: dentists.data ?? [],
    horarios: hours.data ?? [],
    pacientes: patients,
    consultas: appointments,
  });
}
