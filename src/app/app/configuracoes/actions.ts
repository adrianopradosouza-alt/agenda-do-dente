"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { normalizePhone } from "@/lib/agenda";
import { TIMEZONES, isHexColor } from "@/lib/branding";
import { optStr, str } from "@/lib/form";
import { errorCode } from "@/lib/messages";
import { isManager } from "@/lib/roles";
import { requireClinic } from "@/lib/session";

const BACK = "/app/configuracoes";
const LOGO_TYPES: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };
const MAX_LOGO_BYTES = 1024 * 1024;

async function requireManager() {
  const ctx = await requireClinic();
  if (!isManager(ctx.active.role)) redirect(`${BACK}?erro=not_allowed`);
  return ctx;
}

function done(ok: string) {
  revalidatePath("/app", "layout");
  redirect(`${BACK}?ok=${ok}`);
}

export async function updateClinic(form: FormData) {
  const { supabase, active } = await requireManager();
  const name = str(form, "name");
  if (name.length < 2) redirect(`${BACK}?erro=campos_obrigatorios`);
  const color = str(form, "brand_color");
  const timezone = str(form, "timezone");
  const procedures = str(form, "procedures")
    .split("\n")
    .map((p) => p.trim())
    .filter(Boolean)
    .slice(0, 50);

  const { error } = await supabase
    .from("clinics")
    .update({
      name,
      phone: normalizePhone(optStr(form, "phone")),
      address: optStr(form, "address"),
      brand_color: isHexColor(color) ? color.toLowerCase() : "#0f766e",
      timezone: TIMEZONES.some((t) => t.id === timezone) ? timezone : "America/Sao_Paulo",
      reminder_template: optStr(form, "reminder_template"),
      procedures: [...new Set(procedures)],
    })
    .eq("id", active.clinicId);
  if (error) redirect(`${BACK}?erro=${errorCode(error)}`);
  done("salvo");
}

export async function uploadLogo(form: FormData) {
  const { supabase, active } = await requireManager();
  const file = form.get("logo");
  if (!(file instanceof File) || file.size === 0) redirect(`${BACK}?erro=logo_vazio`);
  const ext = LOGO_TYPES[file.type];
  if (!ext) redirect(`${BACK}?erro=logo_formato`);
  if (file.size > MAX_LOGO_BYTES) redirect(`${BACK}?erro=logo_grande`);

  const path = `${active.clinicId}/logo-${Date.now()}.${ext}`;
  const { error } = await supabase.storage.from("logos").upload(path, file, {
    contentType: file.type,
    cacheControl: "31536000",
    upsert: false,
  });
  if (error) redirect(`${BACK}?erro=logo_falhou`);

  const { error: updError } = await supabase.from("clinics").update({ logo_path: path }).eq("id", active.clinicId);
  if (updError) redirect(`${BACK}?erro=${errorCode(updError)}`);
  if (active.logoPath) await supabase.storage.from("logos").remove([active.logoPath]);
  done("logo");
}

export async function removeLogo() {
  const { supabase, active } = await requireManager();
  const { error } = await supabase.from("clinics").update({ logo_path: null }).eq("id", active.clinicId);
  if (error) redirect(`${BACK}?erro=${errorCode(error)}`);
  if (active.logoPath) await supabase.storage.from("logos").remove([active.logoPath]);
  done("logo_removido");
}
