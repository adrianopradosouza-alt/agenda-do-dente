"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { errorCode } from "@/lib/messages";
import { safeNext } from "@/lib/redirect";

function str(form: FormData, key: string): string {
  const v = form.get(key);
  return typeof v === "string" ? v.trim() : "";
}

function withParams(path: string, params: Record<string, string>) {
  const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v)).toString();
  return qs ? `${path}?${qs}` : path;
}

export async function signIn(form: FormData) {
  const email = str(form, "email").toLowerCase();
  const password = form.get("password");
  const next = safeNext(form.get("next"));
  if (!email || typeof password !== "string" || !password) {
    redirect(withParams("/entrar", { erro: "campos_obrigatorios", next, email }));
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) redirect(withParams("/entrar", { erro: errorCode(error), next, email }));
  redirect(next);
}

export async function signUp(form: FormData) {
  const email = str(form, "email").toLowerCase();
  const password = form.get("password");
  const confirm = form.get("confirm");
  const next = safeNext(form.get("next"), "/onboarding");
  const back = (erro: string) => withParams("/cadastro", { erro, next, email });

  if (!email || typeof password !== "string" || !password) redirect(back("campos_obrigatorios"));
  if (form.get("aceite") !== "on") redirect(back("aceite_obrigatorio"));
  if (password.length < 8) redirect(back("weak_password"));
  if (password !== confirm) redirect(back("senhas_diferentes"));

  const origin = (await headers()).get("origin") ?? "";
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { emailRedirectTo: `${origin}/auth/confirm?next=${encodeURIComponent(next)}` },
  });
  if (error) redirect(back(errorCode(error)));

  // Com confirmação de e-mail desligada, o Supabase já devolve a sessão.
  if (data.session) redirect(next);
  redirect(withParams("/entrar", { aviso: "confirme_email", next, email }));
}

