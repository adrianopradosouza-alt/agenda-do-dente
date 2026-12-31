"use server";

import { redirect } from "next/navigation";
import { adminAccess } from "@/lib/admin";
import { str } from "@/lib/form";
import { errorCode, messageFor } from "@/lib/messages";
import { safeNext } from "@/lib/redirect";
import { requireUser } from "@/lib/session";
import { authenticatorOf } from "@/lib/two-factor";

export type Setup = { factorId: string; qr: string; secret: string; uri: string };
export type SetupState = { setup?: Setup; error?: string };
export type CodeState = { error?: string };

const failure = (error: { code?: string; message?: string }) => ({ error: messageFor(errorCode(error))! });

/** Cria o QR code. Ele só passa a valer depois que o primeiro código é digitado. */
export async function startSetup(): Promise<SetupState> {
  const { supabase, user } = await requireUser();
  // Só o painel do administrador pede o aplicativo, e trocar um que já existe não é por aqui.
  if ((await adminAccess(supabase)) !== "ativar") redirect("/verificacao");

  // Sobras de tentativas que não chegaram ao fim: o Supabase recusa dois com o mesmo nome.
  for (const factor of user.factors ?? []) {
    if (factor.status === "unverified") await supabase.auth.mfa.unenroll({ factorId: factor.id });
  }
  const { data, error } = await supabase.auth.mfa.enroll({
    factorType: "totp",
    friendlyName: "Aplicativo autenticador",
    issuer: "Agenda do Dente",
  });
  if (error) return failure(error);
  return { setup: { factorId: data.id, qr: data.totp.qr_code, secret: data.totp.secret, uri: data.totp.uri } };
}

export async function checkCode(_: CodeState, form: FormData): Promise<CodeState> {
  const { supabase, user } = await requireUser();
  const code = str(form, "code").replace(/\s/g, "");
  if (!/^\d{6}$/.test(code)) return { error: messageFor("codigo_invalido")! };

  const factorId = authenticatorOf(user)?.id ?? str(form, "factor_id");
  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code });
  if (error) return failure(error);
  redirect(safeNext(form.get("next"), "/admin"));
}
