"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { errorCode } from "@/lib/messages";
import { ACTIVE_CLINIC_COOKIE, getMemberships } from "@/lib/session";
import { DEFAULT_HOURS } from "@/lib/agenda";

export async function createClinic(form: FormData) {
  // Cada usuário tem um único consultório.
  if ((await getMemberships()).length > 0) redirect("/app");
  const clinicName = String(form.get("clinic_name") ?? "").trim();
  const fullName = String(form.get("full_name") ?? "").trim();
  if (clinicName.length < 2 || !fullName) redirect("/onboarding?erro=campos_obrigatorios");
  if (form.get("aceite_dpa") !== "on") redirect("/onboarding?erro=aceite_obrigatorio");

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_clinic", {
    p_name: clinicName,
    p_full_name: fullName,
  });
  if (error) redirect(`/onboarding?erro=${errorCode(error)}`);
  const clinicId = String(data);

  // Quem cria o consultório normalmente também atende: já vira dentista na agenda.
  if (form.get("is_dentist") === "on") {
    const { data: auth } = await supabase.auth.getUser();
    const { data: dentist } = await supabase
      .from("dentists")
      .insert({ clinic_id: clinicId, full_name: fullName, user_id: auth.user?.id ?? null })
      .select("id")
      .single();
    if (dentist) {
      await supabase
        .from("working_hours")
        .insert(DEFAULT_HOURS.map((h) => ({ ...h, clinic_id: clinicId, dentist_id: dentist.id })));
    }
  }

  (await cookies()).set(ACTIVE_CLINIC_COOKIE, clinicId, {
    path: "/",
    sameSite: "lax",
    httpOnly: true,
    maxAge: 60 * 60 * 24 * 365,
  });
  redirect("/app");
}
