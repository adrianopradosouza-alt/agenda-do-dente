"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { errorCode } from "@/lib/messages";
import { isManager } from "@/lib/roles";
import { requireClinic } from "@/lib/session";

export async function updateClinic(form: FormData) {
  const { supabase, active } = await requireClinic();
  if (!isManager(active.role)) redirect("/app/consultorio?erro=not_allowed");
  const name = String(form.get("name") ?? "").trim();
  const phone = String(form.get("phone") ?? "").trim() || null;
  if (name.length < 2) redirect("/app/consultorio?erro=campos_obrigatorios");

  const { error } = await supabase.from("clinics").update({ name, phone }).eq("id", active.clinicId);
  if (error) redirect(`/app/consultorio?erro=${errorCode(error)}`);
  revalidatePath("/app", "layout");
  redirect("/app/consultorio?ok=1");
}
