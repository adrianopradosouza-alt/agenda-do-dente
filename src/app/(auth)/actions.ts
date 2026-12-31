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

function confirmUrl(origin: string, next: string) {
  return `${origin}/auth/confirm?next=${encodeURIComponent(next)}`;
}

/** Como errorCode, mas distingue a falha no serviço de e-mail, que o Supabase devolve sem código próprio. */
function emailErrorCode(error: { code?: string; message?: string }) {
  return error.message?.startsWith("Error sending") ? "email_nao_enviado" : errorCode(error);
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
  // O Supabase só devolve este erro com a senha certa, então não revela contas a terceiros.
  if (error?.code === "email_not_confirmed") {
    redirect(withParams("/confirmar-email", { erro: error.code, next, email }));
  }
  if (error) redirect(withParams("/entrar", { erro: errorCode(error), next, email }));
  await logAccess(supabase);
  redirect(next);
}

/** Guarda data, hora e IP da entrada (Marco Civil da Internet, art. 15). Uma falha aqui não impede o acesso. */
async function logAccess(supabase: Awaited<ReturnType<typeof createClient>>) {
  const h = await headers();
  const ip = h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0].trim() ?? "";
  const { error } = await supabase.rpc("log_access", { p_ip: ip });
  if (error) console.error("[acesso]", error.code, error.message);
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
    options: { emailRedirectTo: confirmUrl(origin, next) },
  });
  if (error) redirect(back(emailErrorCode(error)));

  // Com confirmação de e-mail desligada, o Supabase já devolve a sessão.
  if (data.session) redirect(next);
  redirect(withParams("/confirmar-email", { enviado: "1", next, email }));
}

/** Envia de novo o link de confirmação do cadastro. */
export async function resendConfirmation(form: FormData) {
  const email = str(form, "email").toLowerCase();
  const next = safeNext(form.get("next"), "/onboarding");
  if (!email) redirect(withParams("/confirmar-email", { erro: "campos_obrigatorios", next }));

  const origin = (await headers()).get("origin") ?? "";
  const supabase = await createClient();
  const { error } = await supabase.auth.resend({
    type: "signup",
    email,
    options: { emailRedirectTo: confirmUrl(origin, next) },
  });
  if (error) redirect(withParams("/confirmar-email", { erro: emailErrorCode(error), next, email }));
  redirect(withParams("/confirmar-email", { enviado: "2", next, email }));
}

export async function requestPasswordReset(form: FormData) {
  const email = str(form, "email").toLowerCase();
  if (!email) redirect(withParams("/esqueci-senha", { erro: "campos_obrigatorios" }));
  const origin = (await headers()).get("origin") ?? "";
  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${origin}/auth/confirm?next=${encodeURIComponent("/nova-senha")}`,
  });
  // Não revela se o e-mail existe; só mostra erro de limite de envio.
  if (error && error.code === "over_email_send_rate_limit") {
    redirect(withParams("/esqueci-senha", { erro: error.code, email }));
  }
  redirect(withParams("/esqueci-senha", { enviado: "1", email }));
}

export async function setNewPassword(form: FormData) {
  const password = form.get("password");
  const confirm = form.get("confirm");
  if (typeof password !== "string" || password.length < 8) redirect("/nova-senha?erro=weak_password");
  if (password !== confirm) redirect("/nova-senha?erro=senhas_diferentes");
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/entrar?erro=link_invalido");
  const { error } = await supabase.auth.updateUser({ password });
  // Conta com verificação em duas etapas: o link do e-mail, sozinho, não troca a senha.
  if (error?.code === "insufficient_aal") redirect("/verificacao?next=/nova-senha");
  if (error) redirect(`/nova-senha?erro=${errorCode(error)}`);
  redirect("/app");
}
