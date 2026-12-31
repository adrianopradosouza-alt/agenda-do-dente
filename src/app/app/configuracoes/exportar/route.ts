import { NextResponse } from "next/server";
import { canViewClinical, odontogramReady } from "@/lib/clinical-access";
import { ANAMNESIS_COLUMNS, CHARGE_COLUMNS, DOCUMENT_COLUMNS, IMAGE_COLUMNS, PLAN_COLUMNS, entryColumns, fetchAll, ifExists, jsonDownload, slug } from "@/lib/export";
import { financeReady } from "@/lib/finance";
import { HOLIDAY_COLUMNS } from "@/lib/holidays";
import { getProcedures } from "@/lib/plans";
import { getRooms } from "@/lib/rooms";
import { isManager } from "@/lib/roles";
import { requireClinic } from "@/lib/session";

/** Exporta todos os dados do consultório (portabilidade ao encerrar ou trocar de sistema). */
export async function GET() {
  const ctx = await requireClinic({ allowSuspended: true });
  const { supabase, active } = ctx;
  if (!isManager(active.role)) return new NextResponse("Sem permissão", { status: 403 });
  const c = active.clinicId;

  const [rooms, table] = await Promise.all([getRooms(supabase, c), getProcedures(supabase, c)]);
  const appointmentColumns = "id, dentist_id, patient_id, starts_at, ends_at, status, procedure, notes, created_at";

  const [clinic, members, dentists, hours, holidays, unlocks, patients, appointments] = await Promise.all([
    supabase.from("clinics").select("name, phone, address, timezone, procedures, reminder_template, created_at").eq("id", c).single(),
    supabase.from("clinic_members").select("full_name, email, role, created_at").eq("clinic_id", c),
    supabase.from("dentists").select("id, full_name, color, slot_minutes, active, cro, cro_uf").eq("clinic_id", c),
    supabase.from("working_hours").select("dentist_id, weekday, start_time, end_time").eq("clinic_id", c),
    supabase.from("holidays").select(HOLIDAY_COLUMNS).eq("clinic_id", c).order("day"),
    supabase.from("holiday_unlocks").select("dentist_id, day").eq("clinic_id", c).order("day"),
    fetchAll((from, to) =>
      supabase
        .from("patients")
        .select("id, full_name, phone, email, birth_date, cpf, sex, address, guardian_name, notes, archived_at, created_at")
        .eq("clinic_id", c)
        .order("created_at")
        .range(from, to),
    ),
    fetchAll((from, to) =>
      supabase
        .from("appointments")
        .select([appointmentColumns, rooms && "room_id", table && "plan_item_id, no_plan_reason, no_plan_note"].filter(Boolean).join(", "))
        .eq("clinic_id", c)
        .order("starts_at")
        .range(from, to),
    ),
  ]);

  const clinical = await canViewClinical(ctx);
  const read = (table: string, columns: string) =>
    fetchAll((from, to) =>
      supabase.from(table).select(columns).eq("clinic_id", c).order("created_at").order("id").range(from, to),
    );
  const [anamneses, entries, documents, plans, images] = clinical
    ? await Promise.all([
        read("clinical_anamneses", ANAMNESIS_COLUMNS),
        read("clinical_entries", entryColumns(await odontogramReady(supabase))),
        read("clinical_documents", DOCUMENT_COLUMNS),
        table ? read("treatment_plans", PLAN_COLUMNS) : [],
        ifExists(read("clinical_images", IMAGE_COLUMNS)),
      ])
    : [[], [], [], [], []];

  const [charges, expenses] = (await financeReady(supabase))
    ? await Promise.all([
        read("charges", CHARGE_COLUMNS),
        read("expenses", "description, category, amount_cents, due_on, paid_on, created_at"),
      ])
    : [[], []];

  await supabase.rpc("log_event", { p_clinic: c, p_action: "export", p_entity: "clinics", p_entity_id: c });

  return jsonDownload(`agenda-do-dente-${slug(active.clinicName)}.json`, {
    gerado_em: new Date().toISOString(),
    consultorio: clinic.data,
    equipe: members.data ?? [],
    dentistas: dentists.data ?? [],
    horarios: hours.data ?? [],
    salas: rooms ?? [],
    procedimentos_e_valores: table ?? [],
    feriados: holidays.data ?? [],
    feriados_desbloqueados: unlocks.data ?? [],
    pacientes: patients,
    consultas: appointments,
    cobrancas: charges,
    despesas: expenses,
    prontuarios: clinical
      ? { anamneses, registros: entries, receitas_e_atestados: documents, planos_de_tratamento: plans, imagens_e_exames: images }
      : "Não incluídos: quem exportou não tem acesso aos prontuários. Peça a um dentista ou ao dono(a) do consultório.",
  });
}
