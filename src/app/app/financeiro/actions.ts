"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { ActionResult } from "@/components/action-form";
import { isCategory, requireFinance } from "@/lib/finance";
import { optStr, str } from "@/lib/form";
import { errorCode, messageFor } from "@/lib/messages";
import { parseCents } from "@/lib/money";
import { addMonths, isDateStr, todayInTz } from "@/lib/time";

const fail = (code: string): ActionResult => ({ error: messageFor(code)! });
const chargePath = (id: string) => `/app/financeiro/cobrancas/${id}`;

function done(path: string): never {
  revalidatePath("/app", "layout");
  redirect(path);
}

/** Parcelas e primeiro vencimento, ou null se inválidos. */
function terms(form: FormData) {
  const count = Number(str(form, "parcelas"));
  const firstDue = str(form, "vencimento");
  return Number.isInteger(count) && isDateStr(firstDue) ? { p_installments: count, p_first_due: firstDue } : null;
}

export async function createCharge(form: FormData): Promise<ActionResult> {
  const { supabase } = await requireFinance();
  const total = parseCents(str(form, "valor"));
  if (!total) return fail("valor_invalido");
  const t = terms(form);
  if (!t) return fail("parcelas_invalidas");
  const { data, error } = await supabase.rpc("create_charge", {
    p_patient: str(form, "patient_id"),
    p_appointment: optStr(form, "appointment_id"),
    p_description: str(form, "descricao"),
    p_total: total,
    ...t,
  });
  if (error) return fail(errorCode(error));
  done(`${chargePath(data)}?ok=cobranca`);
}

/** Cobrança de um plano aceito antes de existir a área financeira. */
export async function chargePlan(form: FormData): Promise<ActionResult> {
  const { supabase } = await requireFinance();
  const t = terms(form);
  if (!t) return fail("parcelas_invalidas");
  const { data, error } = await supabase.rpc("charge_plan", { p_plan: str(form, "plan_id"), ...t });
  if (error) return fail(errorCode(error));
  done(`${chargePath(data)}?ok=cobranca`);
}

/** Divide de novo o que falta. O campo de valor só aparece para dono(a) e administrador(a). */
export async function updateCharge(form: FormData): Promise<ActionResult> {
  const { supabase } = await requireFinance();
  const id = str(form, "charge_id");
  const total = form.has("valor") ? parseCents(str(form, "valor")) : null;
  if (form.has("valor") && total === null) return fail("valor_invalido");
  const t = terms(form);
  if (!t) return fail("parcelas_invalidas");
  const { error } = await supabase.rpc("update_charge", {
    p_charge: id,
    p_total: total,
    p_reason: optStr(form, "motivo"),
    ...t,
  });
  if (error) return fail(errorCode(error));
  done(`${chargePath(id)}?ok=parcelas`);
}

export async function registerPayment(form: FormData): Promise<ActionResult> {
  const { supabase } = await requireFinance();
  const id = str(form, "charge_id");
  const refund = str(form, "tipo") === "devolucao";
  const amount = parseCents(str(form, "valor"));
  if (!amount) return fail("valor_invalido");
  const paidOn = str(form, "data");
  if (!isDateStr(paidOn)) return fail("data_invalida");
  const { error } = await supabase.rpc("register_payment", {
    p_charge: id,
    p_kind: refund ? "refund" : "payment",
    p_amount: amount,
    p_paid_on: paidOn,
    p_method: str(form, "forma"),
    p_notes: optStr(form, "observacao"),
  });
  if (error) return fail(errorCode(error));
  done(`${chargePath(id)}?ok=${refund ? "devolvido" : "recebido"}`);
}

export async function voidPayment(form: FormData): Promise<ActionResult> {
  const { supabase } = await requireFinance(true);
  const { data, error } = await supabase.rpc("void_payment", {
    p_payment: str(form, "payment_id"),
    p_reason: str(form, "motivo"),
  });
  if (error) return fail(errorCode(error));
  done(`${chargePath(data)}?ok=estornado`);
}

/** Cria ou altera uma despesa. Ao criar, dá para repetir nos meses seguintes. */
export async function saveExpense(form: FormData): Promise<ActionResult> {
  const { supabase, active } = await requireFinance(true);
  const id = optStr(form, "id");
  const description = str(form, "descricao");
  const category = str(form, "categoria");
  const amount = parseCents(str(form, "valor"));
  const dueOn = str(form, "vencimento");
  const paidOn = optStr(form, "pago_em");
  if (!description || !isCategory(category)) return fail("campos_obrigatorios");
  if (!amount || amount > 100_000_000) return fail("valor_invalido");
  if (!isDateStr(dueOn) || (paidOn && !isDateStr(paidOn))) return fail("data_invalida");
  if (paidOn && paidOn > todayInTz(active.timezone)) return fail("pagamento_futuro");
  const row = { description: description.slice(0, 160), category, amount_cents: amount, due_on: dueOn, paid_on: paidOn };

  if (id) {
    const { data, error } = await supabase
      .from("expenses").update(row).eq("id", id).eq("clinic_id", active.clinicId).select("id");
    if (error) return fail(errorCode(error));
    if (!data.length) return fail("nao_encontrado");
  } else {
    const months = Number(str(form, "repetir") || "1");
    if (!Number.isInteger(months) || months < 1 || months > 24) return fail("campos_obrigatorios");
    const { error } = await supabase.from("expenses").insert(
      Array.from({ length: months }, (_, i) => ({
        ...row,
        clinic_id: active.clinicId,
        due_on: addMonths(dueOn, i),
        // Só a primeira pode já ter sido paga.
        paid_on: i === 0 ? paidOn : null,
      })),
    );
    if (error) return fail(errorCode(error));
  }
  done(`/app/financeiro/despesas?mes=${dueOn.slice(0, 7)}&ok=despesa`);
}

/** Marca como paga hoje, ou desfaz. */
export async function setExpensePaid(form: FormData) {
  const { supabase, active } = await requireFinance(true);
  const back = `/app/financeiro/despesas?mes=${str(form, "mes")}`;
  const paid = str(form, "paga") === "1";
  const { error } = await supabase
    .from("expenses")
    .update({ paid_on: paid ? todayInTz(active.timezone) : null })
    .eq("id", str(form, "id"))
    .eq("clinic_id", active.clinicId);
  if (error) redirect(`${back}&erro=${errorCode(error)}`);
  done(`${back}&ok=${paid ? "paga" : "reaberta"}`);
}

export async function deleteExpense(form: FormData) {
  const { supabase, active } = await requireFinance(true);
  const back = `/app/financeiro/despesas?mes=${str(form, "mes")}`;
  const { error } = await supabase.from("expenses").delete().eq("id", str(form, "id")).eq("clinic_id", active.clinicId);
  if (error) redirect(`${back}&erro=${errorCode(error)}`);
  done(`${back}&ok=excluida`);
}
