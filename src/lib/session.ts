import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { MemberRole } from "@/lib/roles";

export const ACTIVE_CLINIC_COOKIE = "consultorio_ativo";

export type Membership = {
  clinicId: string;
  clinicName: string;
  timezone: string;
  role: MemberRole;
  fullName: string;
};

/** Usuário logado (validado no servidor do Supabase) ou redireciona para /entrar. */
export async function requireUser() {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) redirect("/entrar");
  return { supabase, user: data.user };
}

export async function getMemberships(): Promise<Membership[]> {
  const { supabase, user } = await requireUser();
  const { data } = await supabase
    .from("clinic_members")
    .select("clinic_id, role, full_name, clinics(name, timezone)")
    .eq("user_id", user.id)
    .order("created_at");

  return (data ?? []).map((row) => {
    const clinic = row.clinics as unknown as { name: string; timezone: string } | null;
    return {
      clinicId: row.clinic_id as string,
      clinicName: clinic?.name ?? "",
      timezone: clinic?.timezone ?? "America/Sao_Paulo",
      role: row.role as MemberRole,
      fullName: row.full_name as string,
    };
  });
}

/**
 * Consultório ativo do usuário (escolhido por cookie, padrão o primeiro).
 * Sem consultório, manda para o onboarding.
 */
export async function requireClinic() {
  const { supabase, user } = await requireUser();
  const memberships = await getMemberships();
  if (memberships.length === 0) redirect("/onboarding");

  const cookieStore = await cookies();
  const chosen = cookieStore.get(ACTIVE_CLINIC_COOKIE)?.value;
  const active = memberships.find((m) => m.clinicId === chosen) ?? memberships[0];
  return { supabase, user, memberships, active };
}
