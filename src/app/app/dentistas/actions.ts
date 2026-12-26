"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { DEFAULT_HOURS, DENTIST_COLORS } from "@/lib/agenda";
import { UFS } from "@/lib/clinical";
import { optStr, str } from "@/lib/form";
import { errorCode } from "@/lib/messages";
import { isManager } from "@/lib/roles";
import { requireClinic } from "@/lib/session";
import { isTimeStr, timeToMinutes } from "@/lib/time";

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

/** Lê o formulário de horários: wd{dia}_{turno}_start / _end. */
function parseHours(form: FormData) {
  const rows: { weekday: number; start_time: string; end_time: string }[] = [];
  for (let wd = 0; wd <= 6; wd++) {
    for (const shift of [1, 2]) {
      const start = str(form, `wd${wd}_${shift}_start`);
      const end = str(form, `wd${wd}_${shift}_end`);
      if (!start && !end) continue;
      if (!isTimeStr(start) || !isTimeStr(end) || timeToMinutes(end) <= timeToMinutes(start)) {
        return null;
      }
      rows.push({ weekday: wd, start_time: start, end_time: end });
    }
  }
  return rows;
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
  if (!hours) redirect(`${back}?erro=horario_invalido`);

  const { error } = await supabase
    .from("dentists")
    .update({ ...data, active: form.get("active") === "on", online_booking: form.get("online_booking") === "on" })
    .eq("id", id)
    .eq("clinic_id", active.clinicId);
  if (error) redirect(`${back}?erro=${errorCode(error)}`);

  const del = await supabase.from("working_hours").delete().eq("dentist_id", id).eq("clinic_id", active.clinicId);
  if (del.error) redirect(`${back}?erro=${errorCode(del.error)}`);
  if (hours.length > 0) {
    const ins = await supabase
      .from("working_hours")
      .insert(hours.map((h) => ({ ...h, clinic_id: active.clinicId, dentist_id: id })));
    if (ins.error) redirect(`${back}?erro=${errorCode(ins.error)}`);
  }
  revalidatePath("/app", "layout");
  redirect(`${back}?ok=salvo`);
}
