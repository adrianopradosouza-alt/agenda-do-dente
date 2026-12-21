"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { optStr, str } from "@/lib/form";
import { errorCode } from "@/lib/messages";
import { requireUser } from "@/lib/session";
import { addDays, isDateStr, todayInTz } from "@/lib/time";

const STATUSES = ["trial", "active", "blocked"];

export async function saveBilling(form: FormData) {
  const { supabase } = await requireUser();
  const status = str(form, "plan_status");
  const trial = str(form, "trial_ends_on");
  let paid = str(form, "paid_until");
  const extend = Number(str(form, "extend"));

  // Atalho "pago +30 dias": soma a partir do vencimento atual (ou de hoje, se já venceu).
  if (extend > 0) {
    const today = todayInTz("America/Sao_Paulo");
    const base = isDateStr(paid) && paid > today ? paid : today;
    paid = addDays(base, extend);
  }
  const { error } = await supabase.rpc("admin_set_billing", {
    p_clinic: str(form, "clinic_id"),
    p_status: extend > 0 ? "active" : STATUSES.includes(status) ? status : "trial",
    p_trial_ends_on: isDateStr(trial) ? trial : todayInTz("America/Sao_Paulo"),
    p_paid_until: isDateStr(paid) ? paid : null,
    p_notes: optStr(form, "billing_notes"),
  });
  if (error) redirect(`/admin?erro=${errorCode(error)}`);
  revalidatePath("/admin");
  redirect("/admin?ok=1");
}
