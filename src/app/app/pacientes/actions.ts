"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { normalizePhone } from "@/lib/agenda";
import { isCpf } from "@/lib/clinical";
import { optStr, str } from "@/lib/form";
import { errorCode } from "@/lib/messages";
import { safeNext } from "@/lib/redirect";
import { isManager } from "@/lib/roles";
import { requireClinic } from "@/lib/session";
import { isDateStr } from "@/lib/time";

function parsePatient(form: FormData) {
  const birth = str(form, "birth_date");
  const sex = str(form, "sex");
  return {
    full_name: str(form, "full_name"),
    phone: normalizePhone(optStr(form, "phone")),
    email: optStr(form, "email")?.toLowerCase() ?? null,
    birth_date: isDateStr(birth) ? birth : null,
    notes: optStr(form, "notes"),
    cpf: str(form, "cpf").replace(/\D/g, "") || null,
    sex: sex === "F" || sex === "M" ? sex : null,
    address: optStr(form, "address"),
    guardian_name: optStr(form, "guardian_name"),
  };
}

/** Cria paciente. Se vier "next", volta para lá com ?paciente=<id> (usado ao marcar consulta). */
export async function createPatient(form: FormData) {
  const { supabase, active } = await requireClinic();
  const data = parsePatient(form);
  const next = form.get("next") ? safeNext(form.get("next")) : null;
  const errBack = next ?? "/app/pacientes/novo";
  const sep = errBack.includes("?") ? "&" : "?";
  if (!data.full_name) redirect(`${errBack}${sep}erro=campos_obrigatorios`);
  if (data.cpf && !isCpf(data.cpf)) redirect(`${errBack}${sep}erro=cpf_invalido`);

  const { data: patient, error } = await supabase
    .from("patients")
    .insert({ ...data, clinic_id: active.clinicId })
    .select("id")
    .single();
  if (error) redirect(`${errBack}${sep}erro=${errorCode(error)}`);
  revalidatePath("/app/pacientes");
  if (next) redirect(`${next}${sep}paciente=${patient.id}`);
  redirect(`/app/pacientes/${patient.id}?ok=criado`);
}

export async function updatePatient(form: FormData) {
  const id = str(form, "id");
  const back = `/app/pacientes/${id}`;
  const { supabase, active } = await requireClinic();
  const data = parsePatient(form);
  if (!data.full_name) redirect(`${back}?erro=campos_obrigatorios`);
  if (data.cpf && !isCpf(data.cpf)) redirect(`${back}?erro=cpf_invalido`);
  const { error } = await supabase.from("patients").update(data).eq("id", id).eq("clinic_id", active.clinicId);
  if (error) redirect(`${back}?erro=${errorCode(error)}`);
  revalidatePath("/app", "layout");
  redirect(`${back}?ok=salvo`);
}

export async function setPatientArchived(form: FormData) {
  const id = str(form, "id");
  const archive = form.get("archive") === "1";
  const { supabase, active } = await requireClinic();
  const { error } = await supabase
    .from("patients")
    .update({ archived_at: archive ? new Date().toISOString() : null })
    .eq("id", id)
    .eq("clinic_id", active.clinicId);
  if (error) redirect(`/app/pacientes/${id}?erro=${errorCode(error)}`);
  revalidatePath("/app/pacientes");
  redirect(`/app/pacientes/${id}?ok=${archive ? "arquivado" : "reativado"}`);
}

/** Exclusão definitiva (pedido do titular, LGPD art. 18, VI). Apaga também as consultas. */
export async function deletePatientPermanently(form: FormData) {
  const id = str(form, "id");
  const { supabase, active } = await requireClinic();
  if (!isManager(active.role)) redirect(`/app/pacientes/${id}?erro=not_allowed`);
  if (str(form, "confirmacao").toUpperCase() !== "EXCLUIR") redirect(`/app/pacientes/${id}?erro=confirmacao_invalida`);
  const { error } = await supabase.from("patients").delete().eq("id", id).eq("clinic_id", active.clinicId);
  if (error) redirect(`/app/pacientes/${id}?erro=${errorCode(error)}`);
  revalidatePath("/app", "layout");
  redirect("/app/pacientes?ok=excluido");
}
