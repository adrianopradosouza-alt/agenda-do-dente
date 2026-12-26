import { redirect } from "next/navigation";
import { requireClinic } from "@/lib/session";

export type OwnDentist = { id: string; full_name: string; cro: string | null; cro_uf: string | null };

/** O usuário pode ver dados clínicos neste consultório? (a regra vive no banco) */
export async function canViewClinical(ctx: Awaited<ReturnType<typeof requireClinic>>): Promise<boolean> {
  const { data } = await ctx.supabase.rpc("can_view_clinical", { p_clinic: ctx.active.clinicId });
  return data === true;
}

/**
 * Exige acesso ao prontuário. "dentists" são os cadastros de dentista ligados ao login:
 * só em nome deles dá para registrar. "blocked" diz por que não dá, se for o caso.
 */
export async function requireClinical(patientId: string) {
  const ctx = await requireClinic();
  if (!(await canViewClinical(ctx))) redirect(`/app/pacientes/${patientId}?erro=sem_acesso_clinico`);
  const { data } = await ctx.supabase
    .from("dentists")
    .select("id, full_name, cro, cro_uf")
    .eq("clinic_id", ctx.active.clinicId)
    .eq("user_id", ctx.user.id)
    .eq("active", true)
    .order("full_name");
  const linked = (data ?? []) as OwnDentist[];
  const dentists = linked.filter((d) => d.cro);
  const blocked: "sem_vinculo" | "sem_cro" | null =
    linked.length === 0 ? "sem_vinculo" : dentists.length === 0 ? "sem_cro" : null;
  return { ...ctx, dentists, linked, blocked };
}
