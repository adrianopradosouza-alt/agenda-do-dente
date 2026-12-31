import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { safeNext } from "@/lib/redirect";

/**
 * Destino do link de confirmação de e-mail.
 * Aceita o fluxo PKCE (?code=) e o de token (?token_hash=&type=).
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const next = safeNext(searchParams.get("next"), "/onboarding");
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;

  const supabase = await createClient();
  let ok = false;
  if (code) {
    ok = !(await supabase.auth.exchangeCodeForSession(code)).error;
  } else if (tokenHash && type) {
    ok = !(await supabase.auth.verifyOtp({ type, token_hash: tokenHash })).error;
  }

  const isRecovery = type === "recovery" || next === "/nova-senha";
  if (ok && (isRecovery || type === "email_change")) return NextResponse.redirect(new URL(next, origin));
  if (ok) {
    // Cadastro confirmado: pede a senha em vez de já entrar. Se outra pessoa tiver cadastrado este
    // e-mail antes, o Supabase mantém a senha dela. Entrando direto, a dona do e-mail usaria a conta
    // sem saber disso; pedindo a senha, ela precisa redefinir, e a da outra pessoa deixa de valer.
    const email = (await supabase.auth.getUser()).data.user?.email ?? "";
    await supabase.auth.signOut({ scope: "local" });
    const qs = new URLSearchParams({ aviso: "email_confirmado", next, email });
    return NextResponse.redirect(new URL(`/entrar?${qs}`, origin));
  }

  if (isRecovery) {
    return NextResponse.redirect(new URL("/esqueci-senha?erro=link_invalido", origin));
  }
  // Segundo clique no mesmo link: a pessoa já entrou no primeiro, então só segue adiante.
  if ((await supabase.auth.getUser()).data.user) return NextResponse.redirect(new URL(next, origin));
  return NextResponse.redirect(
    new URL(`/confirmar-email?erro=link_confirmacao&next=${encodeURIComponent(next)}`, origin),
  );
}
