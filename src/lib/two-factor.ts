import type { User } from "@supabase/supabase-js";
import { requireUser } from "@/lib/session";

/** Aplicativo autenticador já ligado à conta, ou undefined. */
export function authenticatorOf(user: User) {
  return user.factors?.find((f) => f.factor_type === "totp" && f.status === "verified");
}

/** A conta tem aplicativo autenticador, mas nesta entrada o código ainda não foi digitado. */
export async function needsCode(): Promise<boolean> {
  const { supabase, user } = await requireUser();
  if (!authenticatorOf(user)) return false;
  const { data } = await supabase.auth.getClaims();
  return data?.claims.aal !== "aal2";
}
