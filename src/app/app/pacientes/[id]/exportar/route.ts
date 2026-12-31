import { NextResponse, type NextRequest } from "next/server";
import { ANAMNESIS_COLUMNS, CHARGE_COLUMNS, DOCUMENT_COLUMNS, IMAGE_COLUMNS, PLAN_COLUMNS, entryColumns, fetchAll, ifExists, jsonDownload, slug } from "@/lib/export";
import { canViewClinical, odontogramReady } from "@/lib/clinical-access";
import { canReceive, financeReady } from "@/lib/finance";
import { getProcedures } from "@/lib/plans";
import { requireClinic } from "@/lib/session";

/** Exporta todos os dados de um paciente (pedido de acesso/portabilidade). */
export async function GET(_req: NextRequest, route: RouteContext<"/app/pacientes/[id]/exportar">) {
  const { id } = await route.params;
  const ctx = await requireClinic();
  const { supabase, active } = ctx;
  const { data: patient } = await supabase
    .from("patients")
    .select("full_name, phone, email, birth_date, cpf, sex, address, guardian_name, notes, archived_at, created_at")
    .eq("id", id)
    .eq("clinic_id", active.clinicId)
    .maybeSingle();
  if (!patient) return new NextResponse("Paciente não encontrado", { status: 404 });

  const { data: appointments } = await supabase
    .from("appointments")
    .select("starts_at, ends_at, status, procedure, notes, created_at, dentists(full_name)")
    .eq("patient_id", id)
    .eq("clinic_id", active.clinicId)
    .order("starts_at");

  // Prontuário só sai para quem pode vê-lo; para os demais, o arquivo avisa que ficou de fora.
  const clinical = await canViewClinical(ctx);
  const read = (table: string, columns: string) =>
    fetchAll((from, to) =>
      supabase
        .from(table)
        .select(columns)
        .eq("patient_id", id)
        .eq("clinic_id", active.clinicId)
        .order("created_at")
        .order("id")
        .range(from, to),
    );
  const table = await getProcedures(supabase, active.clinicId);
  const [anamneses, entries, documents, plans, images] = clinical
    ? await Promise.all([
        read("clinical_anamneses", ANAMNESIS_COLUMNS),
        read("clinical_entries", entryColumns(await odontogramReady(supabase))),
        read("clinical_documents", DOCUMENT_COLUMNS),
        table ? read("treatment_plans", PLAN_COLUMNS) : [],
        ifExists(read("clinical_images", IMAGE_COLUMNS)),
      ])
    : [[], [], [], [], []];

  const finance = await financeReady(supabase);
  const charges = finance && canReceive(active.role) ? await read("charges", CHARGE_COLUMNS) : [];

  await supabase.rpc("log_event", { p_clinic: active.clinicId, p_action: "export", p_entity: "patients", p_entity_id: id });

  return jsonDownload(`paciente-${slug(patient.full_name)}.json`, {
    gerado_em: new Date().toISOString(),
    controlador: active.clinicName,
    paciente: patient,
    consultas: (appointments ?? []).map((a) => ({
      inicio: a.starts_at,
      fim: a.ends_at,
      situacao: a.status,
      procedimento: a.procedure,
      observacoes: a.notes,
      dentista: (a.dentists as unknown as { full_name: string } | null)?.full_name ?? null,
      registrada_em: a.created_at,
    })),
    ...(finance
      ? {
          financeiro: canReceive(active.role)
            ? charges
            : "Não incluído: quem exportou não vê os pagamentos. Peça à recepção ou ao dono(a) do consultório.",
        }
      : {}),
    prontuario: clinical
      ? { anamneses, registros: entries, receitas_e_atestados: documents, planos_de_tratamento: plans, imagens_e_exames: images }
      : "Não incluído: quem exportou não tem acesso ao prontuário. Peça a um dentista ou ao dono(a) do consultório.",
  });
}
