import Link from "next/link";
import { revalidatePath } from "next/cache";
import { Button } from "@/components/ui";
import { needsAcceptance, recordAcceptance } from "@/lib/legal-acceptance";
import { requireClinic } from "@/lib/session";

async function accept() {
  "use server";
  const { supabase, active } = await requireClinic();
  await recordAcceptance(supabase, active.clinicId);
  revalidatePath("/app", "layout");
}

/** Aviso de mudança nos termos, na política ou nos fornecedores, até a pessoa aceitar a versão nova. */
export async function LegalNotice() {
  const { supabase, active } = await requireClinic();
  if (!(await needsAcceptance(supabase, active.clinicId))) return null;
  const link = "font-medium underline underline-offset-2";
  return (
    <form
      action={accept}
      className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-300 bg-white p-4 text-sm text-slate-700 print:hidden"
    >
      <p className="max-w-3xl">
        Atualizamos os <Link href="/termos" target="_blank" className={link}>termos de uso</Link>, a{" "}
        <Link href="/privacidade" target="_blank" className={link}>política de privacidade</Link> e o{" "}
        <Link href="/contrato-de-dados" target="_blank" className={link}>contrato de tratamento de dados</Link>, com a lista
        de fornecedores. Leia e confirme.
      </p>
      <Button type="submit">Li e aceito</Button>
    </form>
  );
}
