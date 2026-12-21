import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import type { MemberRole } from "@/lib/roles";
import { accessFor, type Access, type PlanStatus } from "@/lib/billing";
import { todayInTz } from "@/lib/time";

export const ACTIVE_CLINIC_COOKIE = "consultorio_ativo";

export type Membership = {
  clinicId: string;
  clinicName: string;
  timezone: string;
  brandColor: string;
  logoPath: string | null;
  access: Access;
  role: MemberRole;
  fullName: string;
};

/** Usuário logado (validado no servidor do Supabase) ou redireciona para /entrar. */
export async function requireUser() {
  // Tudo da área logada é por requisição (evita aviso de Date.now() no prerender).
  await connection();
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) redirect("/entrar");
  return { supabase, user: data.user };
}

export async function getMemberships(): Promise<Membership[]> {
  const { supabase, user } = await requireUser();
  const { data } = await supabase
    .from("clinic_members")
    .select("clinic_id, role, full_name, clinics(name, timezone, brand_color, logo_path, plan_status, trial_ends_on, paid_until)")
    .eq("user_id", user.id)
    .order("created_at");

  return (data ?? []).map((row) => {
    const clinic = row.clinics as unknown as {
      name: string;
      timezone: string;
      brand_color: string;
      logo_path: string | null;
      plan_status: PlanStatus;
      trial_ends_on: string | null;
      paid_until: string | null;
    } | null;
    return {
      clinicId: row.clinic_id as string,
      clinicName: clinic?.name ?? "",
      timezone: clinic?.timezone ?? "America/Sao_Paulo",
      brandColor: clinic?.brand_color ?? "#0f766e",
      logoPath: clinic?.logo_path ?? null,
      access: accessFor(
        {
          status: clinic?.plan_status ?? "trial",
          trialEndsOn: clinic?.trial_ends_on ?? null,
          paidUntil: clinic?.paid_until ?? null,
        },
        todayInTz(clinic?.timezone ?? "America/Sao_Paulo"),
      ),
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
  if (!active.access.ok) redirect("/suspenso");
  return { supabase, user, memberships, active };
}

/** Consultório escolhido, mesmo suspenso (para a tela de suspensão). */
export async function getChosenClinic() {
  const memberships = await getMemberships();
  const chosen = (await cookies()).get(ACTIVE_CLINIC_COOKIE)?.value;
  return { memberships, active: memberships.find((m) => m.clinicId === chosen) ?? memberships[0] ?? null };
}
