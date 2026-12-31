"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  ADMIN_TZ,
  PAYMENT_METHOD_LABELS,
  parseCents,
  requirePlatformAdmin,
  type PaymentMethod,
} from "@/lib/admin";
import { optStr, str } from "@/lib/form";
import { errorCode } from "@/lib/messages";
import { isDateStr, todayInTz } from "@/lib/time";

const STATUSES = ["trial", "active", "blocked"];
const UUID = /^[0-9a-f-]{36}$/i;

function clinicPage(form: FormData): string {
  const id = str(form, "clinic_id");
  return UUID.test(id) ? `/admin/consultorios/${id}` : "/admin/consultorios";
}

export async function registerPayment(form: FormData) {
  const { supabase } = await requirePlatformAdmin();
  const back = clinicPage(form);
  const cents = parseCents(str(form, "amount"));
  const paidOn = str(form, "paid_on");
  const covers = str(form, "covers_until");
  const method = str(form, "method");
  if (!cents) redirect(`${back}?erro=valor_invalido`);
  if (!isDateStr(paidOn) || !isDateStr(covers) || paidOn > todayInTz(ADMIN_TZ)) redirect(`${back}?erro=data_invalida`);

  const { error } = await supabase.rpc("admin_register_payment", {
    p_clinic: str(form, "clinic_id"),
    p_plan: str(form, "plan") === "yearly" ? "yearly" : "monthly",
    p_amount_cents: cents,
    p_method: method in PAYMENT_METHOD_LABELS ? (method as PaymentMethod) : "other",
    p_paid_on: paidOn,
    p_covers_until: covers,
    p_notes: optStr(form, "notes")?.slice(0, 500) ?? null,
  });
  if (error) redirect(`${back}?erro=${errorCode(error)}`);
  revalidatePath("/admin", "layout");
  redirect(`${back}?ok=pagamento`);
}

export async function voidPayment(form: FormData) {
  const { supabase } = await requirePlatformAdmin();
  // Só volta para páginas do painel.
  const raw = str(form, "back");
  const back = /^\/admin\/(consultorios\/[0-9a-f-]{36}|pagamentos\?mes=\d{4}-\d{2})$/i.test(raw) ? raw : "/admin/pagamentos";
  const sep = back.includes("?") ? "&" : "?";
  const { data: restored, error } = await supabase.rpc("admin_void_payment", { p_payment: str(form, "payment_id") });
  if (error) redirect(`${back}${sep}erro=${errorCode(error)}`);
  revalidatePath("/admin", "layout");
  redirect(`${back}${sep}ok=${restored ? "cancelado" : "cancelado_sem_mudar"}`);
}

export async function saveHotmart(form: FormData) {
  const { supabase } = await requirePlatformAdmin();
  const { error } = await supabase.rpc("admin_hotmart_save", {
    p_product_id: str(form, "product_id"),
    p_token: str(form, "hottok"),
  });
  if (error) redirect(`/admin/hotmart?erro=${errorCode(error)}`);
  revalidatePath("/admin", "layout");
  redirect("/admin/hotmart?ok=hotmart");
}

export async function linkHotmartPurchase(form: FormData) {
  const { supabase } = await requirePlatformAdmin();
  const clinic = str(form, "clinic_id");
  if (!UUID.test(clinic)) redirect("/admin/hotmart?erro=nao_encontrado");
  const { error } = await supabase.rpc("admin_hotmart_link", { p_transaction: str(form, "transaction"), p_clinic: clinic });
  if (error) redirect(`/admin/hotmart?erro=${errorCode(error)}`);
  revalidatePath("/admin", "layout");
  redirect("/admin/hotmart?ok=vinculo");
}

export async function saveAccess(form: FormData) {
  const { supabase } = await requirePlatformAdmin();
  const back = clinicPage(form);
  const status = str(form, "plan_status");
  const trial = str(form, "trial_ends_on");
  const paid = str(form, "paid_until");
  if (!STATUSES.includes(status) || !isDateStr(trial) || (paid && !isDateStr(paid))) redirect(`${back}?erro=data_invalida`);
  const { error } = await supabase.rpc("admin_set_billing", {
    p_clinic: str(form, "clinic_id"),
    p_status: status,
    p_trial_ends_on: trial,
    p_paid_until: paid || null,
    p_notes: optStr(form, "notes"),
  });
  if (error) redirect(`${back}?erro=${errorCode(error)}`);
  revalidatePath("/admin", "layout");
  redirect(`${back}?ok=acesso`);
}
