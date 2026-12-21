"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { errorCode } from "@/lib/messages";
import { ACTIVE_CLINIC_COOKIE } from "@/lib/session";

export async function createClinic(form: FormData) {
  const clinicName = String(form.get("clinic_name") ?? "").trim();
  const fullName = String(form.get("full_name") ?? "").trim();
  if (clinicName.length < 2 || !fullName) redirect("/onboarding?erro=campos_obrigatorios");

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_clinic", {
    p_name: clinicName,
    p_full_name: fullName,
  });
  if (error) redirect(`/onboarding?erro=${errorCode(error)}`);

  (await cookies()).set(ACTIVE_CLINIC_COOKIE, String(data), {
    path: "/",
    sameSite: "lax",
    httpOnly: true,
    maxAge: 60 * 60 * 24 * 365,
  });
  redirect("/app");
}
