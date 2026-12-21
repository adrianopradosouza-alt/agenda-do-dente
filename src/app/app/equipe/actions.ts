"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { errorCode } from "@/lib/messages";
import { ASSIGNABLE_ROLES, isManager, type MemberRole } from "@/lib/roles";
import { requireClinic } from "@/lib/session";

async function requireManager() {
  const ctx = await requireClinic();
  if (!isManager(ctx.active.role)) redirect("/app/equipe?erro=not_allowed");
  return ctx;
}

function role(form: FormData): MemberRole | null {
  const r = form.get("role");
  return ASSIGNABLE_ROLES.includes(r as MemberRole) ? (r as MemberRole) : null;
}

export async function inviteMember(form: FormData) {
  const { supabase, user, active } = await requireManager();
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const r = role(form);
  if (!email || !r) redirect("/app/equipe?erro=campos_obrigatorios");

  const { data: member } = await supabase
    .from("clinic_members")
    .select("user_id")
    .eq("clinic_id", active.clinicId)
    .eq("email", email)
    .maybeSingle();
  if (member) redirect("/app/equipe?erro=ja_membro");

  const { data: pending } = await supabase
    .from("clinic_invites")
    .select("id")
    .eq("clinic_id", active.clinicId)
    .eq("email", email)
    .is("accepted_at", null)
    .gt("expires_at", new Date().toISOString())
    .maybeSingle();
  if (pending) redirect("/app/equipe?erro=convite_duplicado");

  const { error } = await supabase
    .from("clinic_invites")
    .insert({ clinic_id: active.clinicId, email, role: r, invited_by: user.id });
  if (error) redirect(`/app/equipe?erro=${errorCode(error)}`);
  revalidatePath("/app/equipe");
  redirect("/app/equipe?ok=convite");
}

export async function revokeInvite(form: FormData) {
  const { supabase, active } = await requireManager();
  const { error } = await supabase
    .from("clinic_invites")
    .delete()
    .eq("id", String(form.get("invite_id")))
    .eq("clinic_id", active.clinicId);
  if (error) redirect(`/app/equipe?erro=${errorCode(error)}`);
  revalidatePath("/app/equipe");
}

export async function changeRole(form: FormData) {
  const { supabase, active } = await requireManager();
  const r = role(form);
  if (!r) redirect("/app/equipe?erro=campos_obrigatorios");
  const { error } = await supabase
    .from("clinic_members")
    .update({ role: r })
    .eq("clinic_id", active.clinicId)
    .eq("user_id", String(form.get("user_id")));
  if (error) redirect(`/app/equipe?erro=${errorCode(error)}`);
  revalidatePath("/app/equipe");
}

export async function removeMember(form: FormData) {
  const { supabase, active } = await requireManager();
  const { error } = await supabase
    .from("clinic_members")
    .delete()
    .eq("clinic_id", active.clinicId)
    .eq("user_id", String(form.get("user_id")));
  if (error) redirect(`/app/equipe?erro=${errorCode(error)}`);
  revalidatePath("/app/equipe");
}
