"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { ActionResult } from "@/components/action-form";
import {
  CONDITIONS,
  ENTRY_KINDS,
  MAX_ITEMS,
  MAX_LEAVE_DAYS,
  type CertificateContent,
  type DocumentKind,
  type EntryKind,
  type PrescriptionItem,
} from "@/lib/clinical";
import { requireClinical } from "@/lib/clinical-access";
import { optStr, qs, str } from "@/lib/form";
import { parseMarks } from "@/lib/odontogram";
import { errorCode, messageFor } from "@/lib/messages";
import { isDateStr, isTimeStr, timeToMinutes } from "@/lib/time";

const fail = (code: string): ActionResult => ({ error: messageFor(code)! });

export async function saveAnamnesis(form: FormData): Promise<ActionResult> {
  const patientId = str(form, "patient_id");
  const { supabase, active } = await requireClinical(patientId);
  const allergies = optStr(form, "allergies");
  if (!allergies) return fail("alergias_obrigatorio");
  const { error } = await supabase.from("clinical_anamneses").insert({
    clinic_id: active.clinicId,
    patient_id: patientId,
    dentist_id: str(form, "dentist_id"),
    chief_complaint: optStr(form, "chief_complaint"),
    allergies,
    medications: optStr(form, "medications"),
    conditions: form.getAll("conditions").filter((c): c is string => typeof c === "string" && CONDITIONS.includes(c)),
    notes: optStr(form, "notes"),
  });
  if (error) return fail(errorCode(error));
  revalidatePath(`/app/pacientes/${patientId}/prontuario`);
  // Volta com a mesma consulta aberta, para o registro seguinte continuar ligado a ela.
  redirect(`/app/pacientes/${patientId}/prontuario${qs({ ok: "anamnese", consulta: optStr(form, "appointment_id") })}`);
}

export async function saveEntry(form: FormData): Promise<ActionResult> {
  const patientId = str(form, "patient_id");
  const { supabase, active } = await requireClinical(patientId);
  const kind = str(form, "kind");
  const date = str(form, "entry_date");
  const description = str(form, "description");
  const amendsId = optStr(form, "amends_id");
  const reason = optStr(form, "amend_reason");
  if (!(kind in ENTRY_KINDS) || !description || (amendsId && !reason)) return fail("campos_obrigatorios");
  if (!isDateStr(date)) return fail("data_invalida");
  const teeth = parseMarks(str(form, "teeth"));
  if (!teeth) return fail("odontograma_invalido");

  const { error } = await supabase.from("clinical_entries").insert({
    clinic_id: active.clinicId,
    patient_id: patientId,
    dentist_id: str(form, "dentist_id"),
    appointment_id: optStr(form, "appointment_id"),
    kind: kind as EntryKind,
    entry_date: date,
    tooth: optStr(form, "tooth"),
    procedure: optStr(form, "procedure"),
    description,
    amends_id: amendsId,
    amend_reason: amendsId ? reason : null,
    // Só vai quando há marcação: sem o SQL do odontograma, o registro em texto continua funcionando.
    ...(teeth.length ? { teeth } : {}),
  });
  if (error?.code === "PGRST204") return fail("odontograma_sem_sql");
  if (error) return fail(errorCode(error));
  revalidatePath(`/app/pacientes/${patientId}/prontuario`);
  redirect(`/app/pacientes/${patientId}/prontuario?ok=${amendsId ? "correcao" : "registro"}`);
}

async function insertDocument(patientId: string, dentistId: string, kind: DocumentKind, content: object): Promise<ActionResult> {
  const { supabase, active } = await requireClinical(patientId);
  const { data, error } = await supabase
    .from("clinical_documents")
    .insert({ clinic_id: active.clinicId, patient_id: patientId, dentist_id: dentistId, kind, content })
    .select("id")
    .single();
  if (error) return fail(errorCode(error));
  revalidatePath(`/app/pacientes/${patientId}/prontuario`);
  redirect(`/app/documentos/${data.id}?ok=emitido`);
}

export async function issuePrescription(form: FormData): Promise<ActionResult> {
  const all = (key: string) => form.getAll(key).map((v) => (typeof v === "string" ? v.trim() : ""));
  const [names, quantities, directions, uses] = [all("item_name"), all("item_quantity"), all("item_directions"), all("item_use")];
  const items: PrescriptionItem[] = names
    .map((name, i) => ({
      name,
      quantity: quantities[i] ?? "",
      directions: directions[i] ?? "",
      use: uses[i] === "externo" ? ("externo" as const) : ("interno" as const),
    }))
    .filter((it) => it.name || it.quantity || it.directions);
  if (items.length === 0 || items.length > MAX_ITEMS) return fail("receita_vazia");
  if (items.some((it) => !it.name || !it.quantity || !it.directions)) return fail("item_incompleto");
  const kind = str(form, "kind") === "antimicrobial" ? "antimicrobial" : "prescription";
  return insertDocument(str(form, "patient_id"), str(form, "dentist_id"), kind, { items, notes: optStr(form, "notes") });
}

export async function issueCertificate(form: FormData): Promise<ActionResult> {
  const kind = str(form, "kind");
  if (kind !== "leave" && kind !== "attendance" && kind !== "companion") return fail("erro");
  const date = str(form, "date");
  if (!isDateStr(date)) return fail("data_invalida");
  const content: CertificateContent = {
    date,
    purpose: optStr(form, "purpose"),
    notes: optStr(form, "notes"),
  };
  if (kind === "leave") {
    const days = Number(str(form, "days"));
    if (!Number.isInteger(days) || days < 1 || days > MAX_LEAVE_DAYS) return fail("dias_invalidos");
    content.days = days;
    const cid = str(form, "cid").toUpperCase();
    if (cid) {
      if (!/^[A-Z]\d{2}(\.?\d)?$/.test(cid)) return fail("cid_invalido");
      if (form.get("cid_authorized") !== "on") return fail("cid_sem_autorizacao");
      content.cid = cid;
      content.cid_authorized = true;
    }
  } else {
    const start = str(form, "start");
    const end = str(form, "end");
    if (!isTimeStr(start) || !isTimeStr(end) || timeToMinutes(end) <= timeToMinutes(start)) return fail("horario_invalido");
    content.start = start;
    content.end = end;
    if (kind === "companion") {
      const companion = optStr(form, "companion");
      if (!companion) return fail("acompanhante_obrigatorio");
      content.companion = companion;
    }
  }
  return insertDocument(str(form, "patient_id"), str(form, "dentist_id"), kind, content);
}

export async function cancelDocument(form: FormData): Promise<ActionResult> {
  const id = str(form, "id");
  const patientId = str(form, "patient_id");
  const { supabase } = await requireClinical(patientId);
  const { error } = await supabase.rpc("cancel_clinical_document", { p_id: id, p_reason: str(form, "reason") });
  if (error) return fail(errorCode(error));
  revalidatePath(`/app/documentos/${id}`);
  revalidatePath(`/app/pacientes/${patientId}/prontuario`);
  redirect(`/app/documentos/${id}?ok=cancelado`);
}
