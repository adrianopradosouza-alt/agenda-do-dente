"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { ActionResult } from "@/components/action-form";
import { requireClinical } from "@/lib/clinical-access";
import { str } from "@/lib/form";
import { IMAGE_KINDS, MAX_FILES, parseTeeth } from "@/lib/images";
import { errorCode, messageFor } from "@/lib/messages";
import { isDateStr } from "@/lib/time";

const fail = (code: string): ActionResult => ({ error: messageFor(code)! });

export type NewImages = {
  patientId: string;
  dentistId: string;
  kind: string;
  takenOn: string;
  teeth: string;
  notes: string;
  files: { path: string; thumb: string | null }[];
};

/** Registra na ficha os arquivos que o navegador já enviou. O banco confere se cada um existe mesmo. */
export async function saveImages(input: NewImages): Promise<ActionResult> {
  const { supabase, active } = await requireClinical(input.patientId);
  const teeth = parseTeeth(input.teeth);
  if (!Object.hasOwn(IMAGE_KINDS, input.kind)) return fail("erro");
  if (!isDateStr(input.takenOn)) return fail("data_invalida");
  if (!teeth) return fail("dentes_invalidos");
  if (input.files.length === 0 || input.files.length > MAX_FILES) return fail("imagem_vazia");
  const { error } = await supabase.from("clinical_images").insert(
    input.files.map((f) => ({
      clinic_id: active.clinicId,
      patient_id: input.patientId,
      dentist_id: input.dentistId,
      kind: input.kind,
      taken_on: input.takenOn,
      teeth,
      notes: input.notes.trim() || null,
      path: f.path,
      thumb_path: f.thumb,
    })),
  );
  if (error) return fail(errorCode(error));
  revalidatePath(`/app/pacientes/${input.patientId}`, "layout");
}

export async function voidImage(form: FormData): Promise<ActionResult> {
  const patientId = str(form, "patient_id");
  const { supabase } = await requireClinical(patientId);
  const { error } = await supabase.rpc("void_clinical_image", { p_id: str(form, "id"), p_reason: str(form, "reason") });
  if (error) return fail(errorCode(error));
  revalidatePath(`/app/pacientes/${patientId}`, "layout");
  redirect(`/app/pacientes/${patientId}/imagens?ok=retirada`);
}
