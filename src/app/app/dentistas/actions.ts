"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { DEFAULT_HOURS, DENTIST_COLORS } from "@/lib/agenda";
import { UFS } from "@/lib/clinical";
import { optStr, qs, str } from "@/lib/form";
import { HOLIDAY_COLUMNS, holidayName, type Holiday } from "@/lib/holidays";
import { errorCode } from "@/lib/messages";
import { isManager } from "@/lib/roles";
import { requireClinic } from "@/lib/session";
import { isDateStr, isTimeStr, timeToMinutes, todayInTz } from "@/lib/time";

const SLOTS = [10, 15, 20, 30, 45, 60];

async function requireManager(back: string) {
  const ctx = await requireClinic();
  if (!isManager(ctx.active.role)) redirect(`${back}?erro=not_allowed`);
  return ctx;
}

function parseDentist(form: FormData) {
  const color = str(form, "color");
  const slot = Number(str(form, "slot_minutes"));
  return {
    full_name: str(form, "full_name"),
    color: /^#[0-9a-fA-F]{6}$/.test(color) ? color : DENTIST_COLORS[0],
    slot_minutes: SLOTS.includes(slot) ? slot : 30,
    user_id: optStr(form, "user_id"),
    cro: str(form, "cro").replace(/\D/g, "") || null,
    cro_uf: optStr(form, "cro_uf"),
  };
}

/** Número e estado andam juntos: os dois preenchidos ou os dois vazios. */
function validCro(d: { cro: string | null; cro_uf: string | null }): boolean {
  if (!d.cro && !d.cro_uf) return true;
  return Boolean(d.cro && d.cro.length <= 8 && d.cro_uf && UFS.includes(d.cro_uf));
}

type Shift = { weekday: number; start_time: string; end_time: string };

/** Lê o formulário de horários: wd{dia}_{turno}_start / _end. Devolve o código do erro, se houver. */
function parseHours(form: FormData): Shift[] | "horario_invalido" | "turnos_sobrepostos" {
  const rows: Shift[] = [];
  for (let wd = 0; wd <= 6; wd++) {
    for (const shift of [1, 2]) {
      const start = str(form, `wd${wd}_${shift}_start`);
      const end = str(form, `wd${wd}_${shift}_end`);
      if (!start && !end) continue;
      if (!isTimeStr(start) || !isTimeStr(end) || timeToMinutes(end) <= timeToMinutes(start)) {
        return "horario_invalido";
      }
      // Turnos sobrepostos repetiriam horários no agendamento online.
      if (rows.some((r) => r.weekday === wd && start < r.end_time && r.start_time < end)) {
        return "turnos_sobrepostos";
      }
      rows.push({ weekday: wd, start_time: start, end_time: end });
    }
  }
  return rows;
}

/** Troca o horário semanal inteiro do dentista. Devolve o erro do banco, se houver. */
async function replaceHours(
  supabase: Awaited<ReturnType<typeof requireClinic>>["supabase"],
  clinicId: string,
  dentistId: string,
  hours: Shift[],
) {
  const del = await supabase.from("working_hours").delete().eq("dentist_id", dentistId).eq("clinic_id", clinicId);
  if (del.error || hours.length === 0) return del.error;
  const ins = await supabase
    .from("working_hours")
    .insert(hours.map((h) => ({ ...h, clinic_id: clinicId, dentist_id: dentistId })));
  return ins.error;
}

export async function createDentist(form: FormData) {
  const { supabase, active } = await requireManager("/app/dentistas/novo");
  const data = parseDentist(form);
  if (!data.full_name) redirect("/app/dentistas/novo?erro=campos_obrigatorios");
  if (!validCro(data)) redirect("/app/dentistas/novo?erro=cro_invalido");

  const { data: dentist, error } = await supabase
    .from("dentists")
    .insert({ ...data, clinic_id: active.clinicId })
    .select("id")
    .single();
  if (error) redirect(`/app/dentistas/novo?erro=${errorCode(error)}`);

  await supabase
    .from("working_hours")
    .insert(DEFAULT_HOURS.map((h) => ({ ...h, clinic_id: active.clinicId, dentist_id: dentist.id })));
  revalidatePath("/app", "layout");
  redirect(`/app/dentistas/${dentist.id}?ok=criado`);
}

export async function updateDentist(form: FormData) {
  const id = str(form, "id");
  const back = `/app/dentistas/${id}`;
  const { supabase, active } = await requireManager(back);
  const data = parseDentist(form);
  if (!data.full_name) redirect(`${back}?erro=campos_obrigatorios`);
  if (!validCro(data)) redirect(`${back}?erro=cro_invalido`);
  const hours = parseHours(form);
  if (typeof hours === "string") redirect(`${back}?erro=${hours}`);

  const { error } = await supabase
    .from("dentists")
    .update({ ...data, active: form.get("active") === "on", online_booking: form.get("online_booking") === "on" })
    .eq("id", id)
    .eq("clinic_id", active.clinicId);
  if (error) redirect(`${back}?erro=${errorCode(error)}`);

  const hoursError = await replaceHours(supabase, active.clinicId, id, hours);
  if (hoursError) redirect(`${back}?erro=${errorCode(hoursError)}`);
  revalidatePath("/app", "layout");
  redirect(`${back}?ok=salvo`);
}

/** O dentista altera só o próprio horário (cadastro ligado ao login dele). */
export async function updateOwnHours(form: FormData) {
  const id = str(form, "id");
  const back = `/app/dentistas/${id}`;
  const { supabase, user, active } = await requireClinic();
  const { data: own } = await supabase
    .from("dentists")
    .select("id")
    .eq("id", id)
    .eq("clinic_id", active.clinicId)
    .eq("user_id", user.id)
    .maybeSingle();
  if (!own) redirect("/app/dentistas");
  const hours = parseHours(form);
  if (typeof hours === "string") redirect(`${back}?erro=${hours}`);

  const error = await replaceHours(supabase, active.clinicId, own.id, hours);
  if (error) redirect(`${back}?erro=${errorCode(error)}`);
  revalidatePath("/app", "layout");
  redirect(`${back}?ok=salvo`);
}

/** Dono e administrador mexem no feriado de qualquer dentista; o dentista, só no próprio. */
async function requireHolidayAccess(form: FormData) {
  const ctx = await requireClinic();
  let query = ctx.supabase
    .from("dentists")
    .select("id")
    .eq("id", str(form, "id"))
    .eq("clinic_id", ctx.active.clinicId);
  if (!isManager(ctx.active.role)) query = query.eq("user_id", ctx.user.id);
  const { data: dentist } = await query.maybeSingle();
  if (!dentist) redirect("/app/dentistas");
  return { ...ctx, dentistId: dentist.id as string, back: `/app/dentistas/${dentist.id}/feriados` };
}

export async function unlockHoliday(form: FormData) {
  const { supabase, active, dentistId, back } = await requireHolidayAccess(form);
  const day = str(form, "data");
  if (!isDateStr(day) || day < todayInTz(active.timezone)) redirect(`${back}?erro=data_invalida`);
  const { data: holidays } = await supabase
    .from("holidays")
    .select(HOLIDAY_COLUMNS)
    .eq("clinic_id", active.clinicId)
    .limit(1000);
  if (!holidayName((holidays ?? []) as Holiday[], day)) redirect(`${back}?erro=nao_e_feriado`);

  const { error } = await supabase
    .from("holiday_unlocks")
    .insert({ clinic_id: active.clinicId, dentist_id: dentistId, day });
  // 23505: já estava desbloqueado (clique duplo).
  if (error && error.code !== "23505") redirect(`${back}?erro=${errorCode(error)}`);
  revalidatePath("/app", "layout");
  redirect(`${back}${qs({ ok: "desbloqueado", dia: day })}`);
}

export async function relockHoliday(form: FormData) {
  const { supabase, active, dentistId, back } = await requireHolidayAccess(form);
  const day = str(form, "data");
  if (!isDateStr(day)) redirect(`${back}?erro=data_invalida`);
  const { error } = await supabase
    .from("holiday_unlocks")
    .delete()
    .eq("clinic_id", active.clinicId)
    .eq("dentist_id", dentistId)
    .eq("day", day);
  if (error) redirect(`${back}?erro=${errorCode(error)}`);
  revalidatePath("/app", "layout");
  redirect(`${back}${qs({ ok: "bloqueado", dia: day })}`);
}
