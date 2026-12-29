"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { errorCode } from "@/lib/messages";
import { getMemberships } from "@/lib/session";

export async function acceptInvite(form: FormData) {
  const token = String(form.get("token") ?? "");
  const fullName = String(form.get("full_name") ?? "").trim();
  if (!fullName) redirect(`/convite/${token}?erro=campos_obrigatorios`);

  // Cada usuário tem um único consultório.
  if ((await getMemberships()).length > 0) redirect(`/convite/${token}?erro=ja_tem_consultorio`);

  const supabase = await createClient();
  const { error } = await supabase.rpc("accept_invite", {
    p_token: token,
    p_full_name: fullName,
  });
  if (error) redirect(`/convite/${token}?erro=${errorCode(error)}`);

  redirect("/app");
}
