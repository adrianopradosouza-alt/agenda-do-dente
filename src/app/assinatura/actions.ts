"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { str } from "@/lib/form";
import { errorCode } from "@/lib/messages";
import { requireClinic } from "@/lib/session";

/** Comprou na Hotmart com um e-mail diferente do login. O banco confere e-mail e código da compra. */
export async function claimPurchase(form: FormData) {
  const { supabase, active } = await requireClinic({ allowSuspended: true });
  const email = str(form, "email");
  const transaction = str(form, "transaction");
  if (!email || !transaction) redirect("/assinatura?erro=campos_obrigatorios");
  const { error } = await supabase.rpc("claim_hotmart_purchase", {
    p_clinic: active.clinicId,
    p_email: email,
    p_transaction: transaction,
  });
  if (error) redirect(`/assinatura?erro=${errorCode(error)}`);
  revalidatePath("/", "layout");
  redirect("/assinatura?ok=1");
}
