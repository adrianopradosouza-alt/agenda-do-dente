"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { ActionResult } from "@/components/action-form";
import { requireClinical } from "@/lib/clinical-access";
import { financeReady } from "@/lib/finance";
import { optStr, str } from "@/lib/form";
import { errorCode, messageFor } from "@/lib/messages";
import { parseCents } from "@/lib/money";
import { isDateStr } from "@/lib/time";

const fail = (code: string): ActionResult => ({ error: messageFor(code)! });

export async function savePlan(form: FormData): Promise<ActionResult> {
  const patientId = str(form, "patient_id");
  const { supabase } = await requireClinical(patientId);
  let raw: Record<string, unknown>[];
  try {
    raw = JSON.parse(str(form, "itens"));
    if (!Array.isArray(raw)) return fail("plano_invalido");
  } catch {
    return fail("plano_invalido");
  }
  if (raw.length === 0) return fail("plano_vazio");
  const items = [];
  for (const r of raw) {
    const price = String(r.price ?? "").trim();
    if (!price) return fail("plano_sem_valor");
    const cents = parseCents(price);
    if (cents === null || cents > 100_000_000) return fail("valor_invalido");
    const sessions = Number(r.sessions);
    if (!Number.isInteger(sessions)) return fail("plano_invalido");
    items.push({
      id: r.id ?? null,
      procedure_id: r.procedure_id ?? null,
      tooth: r.tooth ?? null,
      points: r.points ?? [],
      dentist_id: r.dentist_id ?? null,
      sessions,
      price_cents: cents,
    });
  }
  const typed = str(form, "desconto");
  const discount = typed ? parseCents(typed) : 0;
  if (discount === null) return fail("desconto_invalido");

  const { data, error } = await supabase.rpc("save_treatment_plan", {
    p_plan: optStr(form, "plan_id"),
    p_patient: patientId,
    p_dentist: str(form, "dentist_id"),
    p_items: items,
    p_discount_cents: discount,
    p_notes: optStr(form, "notes"),
  });
  if (error) return fail(errorCode(error));
  revalidatePath("/app", "layout");
  redirect(`/app/pacientes/${patientId}/planos/${data}?ok=salvo`);
}

export async function acceptPlan(form: FormData): Promise<ActionResult> {
  const patientId = str(form, "patient_id");
  const plan = str(form, "plan_id");
  const { supabase } = await requireClinical(patientId);
  const date = str(form, "accepted_on");
  if (!isDateStr(date)) return fail("data_invalida");
  const accept = {
    p_plan: plan,
    p_dentist: str(form, "dentist_id"),
    p_accepted_by: str(form, "accepted_by"),
    p_accepted_on: date,
  };
  // Com a área financeira, o aceite já cria ou ajusta a cobrança com a forma combinada.
  const firstDue = str(form, "vencimento");
  const finance = form.has("parcelas") && (await financeReady(supabase));
  if (finance && !isDateStr(firstDue)) return fail("parcelas_invalidas");
  const { error } = finance
    ? await supabase.rpc("accept_plan_with_terms", { ...accept, p_installments: Number(str(form, "parcelas")), p_first_due: firstDue })
    : await supabase.rpc("accept_treatment_plan", accept);
  if (error) return fail(errorCode(error));
  revalidatePath("/app", "layout");
  redirect(`/app/pacientes/${patientId}/planos/${plan}?ok=aceito`);
}

export async function cancelPlan(form: FormData): Promise<ActionResult> {
  const patientId = str(form, "patient_id");
  const plan = str(form, "plan_id");
  const { supabase } = await requireClinical(patientId);
  const { error } = await supabase.rpc("cancel_treatment_plan", {
    p_plan: plan,
    p_dentist: str(form, "dentist_id"),
    p_reason: str(form, "reason"),
  });
  if (error) return fail(errorCode(error));
  revalidatePath("/app", "layout");
  redirect(`/app/pacientes/${patientId}/planos/${plan}?ok=encerrado`);
}
