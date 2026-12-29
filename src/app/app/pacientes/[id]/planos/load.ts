import { notFound, redirect } from "next/navigation";
import { ageOn } from "@/lib/clinical";
import { requireClinical } from "@/lib/clinical-access";
import { effectiveEntries, isDeciduous, type ToothMark } from "@/lib/odontogram";
import { activeItems, getProcedures, type Plan, type PlanItem } from "@/lib/plans";
import { todayInTz } from "@/lib/time";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Paciente e, se pedido, o plano com as etapas atuais. Exige acesso ao prontuário. */
export async function loadPlan(patientId: string, planId?: string) {
  if (!UUID.test(patientId) || (planId && !UUID.test(planId))) notFound();
  const ctx = await requireClinical(patientId);
  const { supabase, active } = ctx;
  const [{ data: patient }, { data: plan }, { data: items }] = await Promise.all([
    supabase
      .from("patients")
      .select("id, full_name, birth_date, guardian_name, archived_at")
      .eq("id", patientId)
      .eq("clinic_id", active.clinicId)
      .maybeSingle(),
    planId
      ? supabase.from("treatment_plans").select("*").eq("id", planId).eq("patient_id", patientId).maybeSingle()
      : Promise.resolve({ data: null }),
    planId ? supabase.from("treatment_plan_items").select("*").eq("plan_id", planId).limit(1000) : Promise.resolve({ data: [] }),
  ]);
  if (!patient || (planId && !plan)) notFound();
  return { ...ctx, patient, plan: plan as Plan | null, items: activeItems((items ?? []) as PlanItem[]) };
}

/** O que a montagem do plano precisa além do plano: tabela, dentistas e odontograma atual. */
export async function loadEditor(patientId: string, planId?: string) {
  const data = await loadPlan(patientId, planId);
  const { supabase, active, blocked, patient } = data;
  const [procedures, { data: dentists }, { data: entries }] = await Promise.all([
    getProcedures(supabase, active.clinicId),
    supabase.from("dentists").select("id, full_name").eq("clinic_id", active.clinicId).eq("active", true).order("full_name"),
    supabase
      .from("clinical_entries")
      .select("id, entry_date, created_at, amends_id, teeth")
      .eq("patient_id", patientId)
      .order("entry_date", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(1000),
  ]);
  if (blocked || !procedures) redirect(`/app/pacientes/${patientId}/prontuario`);
  type Row = { id: string; entry_date: string; created_at: string; amends_id: string | null; teeth?: ToothMark[] };
  // Só o que já foi tratado: o "a tratar" vem das próprias etapas em edição.
  const before = effectiveEntries((entries ?? []) as Row[])
    .flatMap((e) => e.teeth ?? [])
    .filter((m) => m.status === "done" || m.status === "existing");
  const age = patient.birth_date ? ageOn(patient.birth_date, todayInTz(active.timezone)) : null;
  const startDeciduous = age !== null ? age < 6 : before.length > 0 && before.every((m) => isDeciduous(m.tooth));
  return { ...data, procedures, clinicDentists: dentists ?? [], before, startDeciduous };
}
