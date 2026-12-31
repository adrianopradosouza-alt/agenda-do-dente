"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { ActionResult } from "@/components/action-form";
import { normalizePhone } from "@/lib/agenda";
import { MAX_DAYS_OPTIONS, NOTICE_OPTIONS, SLUG_RE, slugify } from "@/lib/booking";
import { TIMEZONES, isHexColor } from "@/lib/branding";
import { optStr, qs, str } from "@/lib/form";
import { EXAMS_BUCKET } from "@/lib/images";
import { errorCode, messageFor } from "@/lib/messages";
import { parseCents } from "@/lib/money";
import { TREATMENTS } from "@/lib/odontogram";
import { isManager } from "@/lib/roles";
import { requireClinic } from "@/lib/session";
import { isDateStr } from "@/lib/time";

const BACK = "/app/configuracoes";

async function requireManager() {
  const ctx = await requireClinic();
  if (!isManager(ctx.active.role)) redirect(`${BACK}?erro=not_allowed`);
  return ctx;
}

function done(ok: string) {
  revalidatePath("/app", "layout");
  redirect(`${BACK}?ok=${ok}`);
}

export async function updateClinicName(form: FormData) {
  const { supabase, active } = await requireManager();
  const name = str(form, "name");
  if (name.length < 2) redirect(`${BACK}?erro=campos_obrigatorios`);
  const { error } = await supabase.from("clinics").update({ name }).eq("id", active.clinicId);
  if (error) redirect(`${BACK}?erro=${errorCode(error)}`);
  done("nome");
}

export async function updateClinic(form: FormData) {
  const { supabase, active } = await requireManager();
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
      phone: normalizePhone(optStr(form, "phone")),
      address: optStr(form, "address"),
      brand_color: isHexColor(color) ? color.toLowerCase() : "#0f766e",
      timezone: TIMEZONES.some((t) => t.id === timezone) ? timezone : "America/Sao_Paulo",
      reminder_template: optStr(form, "reminder_template"),
      // O campo sai da tela quando a tabela de valores assume a lista.
      ...(form.has("procedures") ? { procedures: [...new Set(procedures)] } : {}),
    })
    .eq("id", active.clinicId);
  if (error) redirect(`${BACK}?erro=${errorCode(error)}`);
  done("salvo");
}

export async function updateBooking(form: FormData) {
  const { supabase, active } = await requireManager();
  const slug = slugify(str(form, "booking_slug"));
  if (!SLUG_RE.test(slug)) redirect(`${BACK}?erro=link_invalido_slug#agendamento-online`);
  const notice = Number(str(form, "booking_min_notice_hours"));
  const maxDays = Number(str(form, "booking_max_days"));
  const { error } = await supabase
    .from("clinics")
    .update({
      booking_enabled: form.get("booking_enabled") === "on",
      booking_slug: slug,
      booking_min_notice_hours: NOTICE_OPTIONS.some((o) => o.value === notice) ? notice : 2,
      booking_max_days: MAX_DAYS_OPTIONS.includes(maxDays) ? maxDays : 30,
      booking_note: optStr(form, "booking_note")?.slice(0, 500) ?? null,
    })
    .eq("id", active.clinicId);
  if (error) redirect(`${BACK}?erro=${error.code === "23505" ? "slug_em_uso" : errorCode(error)}#agendamento-online`);
  revalidatePath("/app", "layout");
  redirect(`${BACK}?ok=agendamento#agendamento-online`);
}

function backToHolidays(form: FormData, result: { ok: string } | { erro: string }, day?: string): never {
  const year = day?.slice(0, 4) ?? str(form, "ano");
  redirect(`${BACK}${qs({ ano: /^\d{4}$/.test(year) ? year : null, ...result })}#feriados`);
}

function parseHoliday(form: FormData) {
  const name = str(form, "nome").slice(0, 80);
  const day = str(form, "data");
  if (!name || !isDateStr(day)) return null;
  return { name, day, yearly: form.get("todo_ano") === "on" };
}

function holidayError(error: { code?: string; message?: string }): string {
  return error.code === "23505" ? "feriado_repetido" : errorCode(error);
}

export async function createHoliday(form: FormData) {
  const { supabase, active } = await requireManager();
  const data = parseHoliday(form);
  if (!data) backToHolidays(form, { erro: "feriado_invalido" });
  const { error } = await supabase.from("holidays").insert({ ...data, clinic_id: active.clinicId, scope: "local" });
  if (error) backToHolidays(form, { erro: holidayError(error) });
  revalidatePath("/app", "layout");
  backToHolidays(form, { ok: "feriado_salvo" }, data.day);
}

export async function updateHoliday(form: FormData) {
  const { supabase, active } = await requireManager();
  const data = parseHoliday(form);
  if (!data) backToHolidays(form, { erro: "feriado_invalido" });
  const { data: saved, error } = await supabase
    .from("holidays")
    .update(data)
    .eq("id", str(form, "id"))
    .eq("clinic_id", active.clinicId)
    .select("id");
  if (error) backToHolidays(form, { erro: holidayError(error) });
  if (!saved?.length) backToHolidays(form, { erro: "nao_encontrado" });
  revalidatePath("/app", "layout");
  backToHolidays(form, { ok: "feriado_salvo" }, data.day);
}

export async function deleteHoliday(form: FormData) {
  const { supabase, active } = await requireManager();
  const { error } = await supabase.from("holidays").delete().eq("id", str(form, "id")).eq("clinic_id", active.clinicId);
  if (error) backToHolidays(form, { erro: errorCode(error) });
  revalidatePath("/app", "layout");
  backToHolidays(form, { ok: "feriado_excluido" });
}

function backToRooms(result: { ok: string } | { erro: string }): never {
  // "secao" faz a mensagem aparecer junto da lista de salas.
  redirect(`${BACK}${qs({ secao: "salas", ...result })}#salas`);
}

function roomError(error: { code?: string; message?: string }): string {
  return error.code === "23505" ? "sala_repetida" : errorCode(error);
}

export async function createRoom(form: FormData) {
  const { supabase, active } = await requireManager();
  const name = str(form, "nome").slice(0, 60);
  if (!name) backToRooms({ erro: "sala_sem_nome" });
  const { error } = await supabase.from("rooms").insert({ clinic_id: active.clinicId, name });
  if (error) backToRooms({ erro: roomError(error) });
  revalidatePath("/app", "layout");
  backToRooms({ ok: "sala_salva" });
}

export async function updateRoom(form: FormData) {
  const { supabase, active } = await requireManager();
  const name = str(form, "nome").slice(0, 60);
  if (!name) backToRooms({ erro: "sala_sem_nome" });
  const { data: saved, error } = await supabase
    .from("rooms")
    .update({ name, active: form.get("ativa") === "on" })
    .eq("id", str(form, "id"))
    .eq("clinic_id", active.clinicId)
    .select("id");
  if (error) backToRooms({ erro: roomError(error) });
  if (!saved?.length) backToRooms({ erro: "nao_encontrado" });
  revalidatePath("/app", "layout");
  backToRooms({ ok: "sala_salva" });
}

export async function deleteRoom(form: FormData) {
  const { supabase, active } = await requireManager();
  const { error } = await supabase.from("rooms").delete().eq("id", str(form, "id")).eq("clinic_id", active.clinicId);
  if (error) backToRooms({ erro: errorCode(error) });
  revalidatePath("/app", "layout");
  backToRooms({ ok: "sala_excluida" });
}

/** Tabela de procedimentos e valores: grava todas as linhas de uma vez. */
export async function saveProcedures(form: FormData): Promise<ActionResult> {
  const { supabase, active } = await requireManager();
  const fail = (code: string) => ({ error: messageFor(code)! });
  let rows: { id: string; name: string; price: string; treatment: string }[];
  let removed: string[];
  try {
    rows = JSON.parse(str(form, "linhas"));
    removed = JSON.parse(str(form, "excluidos"));
    if (!Array.isArray(rows) || !Array.isArray(removed) || rows.length > 500) return fail("erro");
  } catch {
    return fail("erro");
  }
  const values = [];
  const names = new Set<string>();
  for (const r of rows) {
    const name = String(r.name ?? "").trim().slice(0, 120);
    const price = String(r.price ?? "").trim();
    const cents = price ? parseCents(price) : null;
    if (!name) return fail("procedimento_sem_nome");
    if (names.has(name.toLowerCase())) return fail("procedimento_repetido");
    if (price && (cents === null || cents > 100_000_000)) return fail("valor_invalido");
    names.add(name.toLowerCase());
    values.push({
      id: String(r.id),
      clinic_id: active.clinicId,
      name,
      price_cents: cents,
      treatment: Object.hasOwn(TREATMENTS, r.treatment) ? r.treatment : null,
    });
  }
  // Exclui antes, para um nome excluído poder ser usado em outra linha.
  if (removed.length) {
    const { error } = await supabase
      .from("clinic_procedures")
      .delete()
      .eq("clinic_id", active.clinicId)
      .in("id", removed.map(String));
    if (error) return fail(errorCode(error));
  }
  if (values.length) {
    const { error } = await supabase.from("clinic_procedures").upsert(values, { onConflict: "id" });
    if (error) return fail(error.code === "23505" ? "procedimento_repetido" : errorCode(error));
  }
  revalidatePath("/app", "layout");
  redirect(`${BACK}?secao=procedimentos&ok=tabela#procedimentos-e-valores`);
}

/** Salva o caminho do logo já enviado pelo navegador para logos/<clinic_id>/. */
export async function setLogo(path: string) {
  const { supabase, active } = await requireManager();
  const valid = new RegExp(`^${active.clinicId}/logo-\\d+\\.(png|webp)$`);
  if (!valid.test(path)) redirect(`${BACK}?erro=logo_falhou`);

  const { error } = await supabase.from("clinics").update({ logo_path: path }).eq("id", active.clinicId);
  if (error) redirect(`${BACK}?erro=${errorCode(error)}`);
  if (active.logoPath && active.logoPath !== path) await supabase.storage.from("logos").remove([active.logoPath]);
  done("logo");
}

export async function removeLogo() {
  const { supabase, active } = await requireManager();
  const { error } = await supabase.from("clinics").update({ logo_path: null }).eq("id", active.clinicId);
  if (error) redirect(`${BACK}?erro=${errorCode(error)}`);
  if (active.logoPath) await supabase.storage.from("logos").remove([active.logoPath]);
  done("logo_removido");
}

/** Apaga os arquivos do consultório encerrado. O banco só libera isso depois que ele sai, e só para quem encerrou. */
async function removeClosedExams(supabase: Awaited<ReturnType<typeof requireClinic>>["supabase"], clinicId: string) {
  for (let last = ""; ; ) {
    const { data, error } = await supabase.rpc("closed_exam_files");
    const names = (data ?? []) as string[];
    if (!error && names.length === 0) return;
    // O mesmo primeiro nome de novo quer dizer que nada foi apagado: para, em vez de repetir sem fim.
    const failed = error ?? (names[0] === last ? { message: "arquivos não saíram" } : null);
    if (failed) return console.error("[encerramento] imagens não apagadas", clinicId, failed.message);
    last = names[0];
    for (let i = 0; i < names.length; i += 100) {
      await supabase.storage.from(EXAMS_BUCKET).remove(names.slice(i, i + 100));
    }
  }
}

/** Encerramento da conta: apaga o consultório e todos os dados (só o dono). */
export async function deleteClinic(form: FormData) {
  const { supabase, active } = await requireClinic();
  if (active.role !== "owner") redirect(`${BACK}?erro=not_allowed`);
  const confirm = str(form, "confirmacao");
  if (confirm.trim().toLowerCase() !== active.clinicName.trim().toLowerCase()) {
    redirect(`${BACK}?erro=confirmacao_invalida`);
  }
  if (active.logoPath) await supabase.storage.from("logos").remove([active.logoPath]);
  const { error } = await supabase.rpc("delete_clinic", { p_clinic: active.clinicId, p_confirm_name: confirm });
  if (error) redirect(`${BACK}?erro=${errorCode(error)}`);
  await removeClosedExams(supabase, active.clinicId);
  revalidatePath("/", "layout");
  redirect("/app");
}
