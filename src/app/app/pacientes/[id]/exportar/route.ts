import { NextResponse, type NextRequest } from "next/server";
import { jsonDownload, slug } from "@/lib/export";
import { requireClinic } from "@/lib/session";

/** Exporta todos os dados de um paciente (pedido de acesso/portabilidade). */
export async function GET(_req: NextRequest, ctx: RouteContext<"/app/pacientes/[id]/exportar">) {
  const { id } = await ctx.params;
  const { supabase, active } = await requireClinic();
  const { data: patient } = await supabase
    .from("patients")
    .select("full_name, phone, email, birth_date, notes, archived_at, created_at")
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
  });
}
