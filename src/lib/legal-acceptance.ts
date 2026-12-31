import { LEGAL } from "@/components/legal";
import type { requireUser } from "@/lib/session";

type Supabase = Awaited<ReturnType<typeof requireUser>>["supabase"];

/** Registra que a pessoa aceitou a versão atual dos termos. Uma falha aqui não pode impedir o cadastro: o aviso volta depois. */
export async function recordAcceptance(supabase: Supabase, clinicId: string): Promise<boolean> {
  const { error } = await supabase.rpc("accept_legal", { p_clinic: clinicId, p_version: LEGAL.versao });
  if (error) console.error("[aceite]", error.code, error.message);
  return !error;
}

/** A pessoa ainda não aceitou a versão atual? Sem o SQL do registro de aceites, não pergunta nada. */
export async function needsAcceptance(supabase: Supabase, clinicId: string): Promise<boolean> {
  const { data, error } = await supabase
    .from("legal_acceptances")
    .select("id")
    .eq("clinic_id", clinicId)
    .eq("version", LEGAL.versao)
    .limit(1);
  return !error && data.length === 0;
}
