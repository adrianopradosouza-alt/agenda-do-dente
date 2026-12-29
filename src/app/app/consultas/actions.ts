"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { DURATIONS, isStatus } from "@/lib/agenda";
import { optStr, qs, str } from "@/lib/form";
import { errorCode } from "@/lib/messages";
import { requireClinic } from "@/lib/session";
import { isDateStr, isTimeStr, zonedToUtc } from "@/lib/time";

function parseSchedule(form: FormData, tz: string) {
  const date = str(form, "data");
  const time = str(form, "hora");
  const duration = Number(str(form, "duracao"));
  if (!isDateStr(date) || !isTimeStr(time) || !DURATIONS.includes(duration)) return null;
  const start = zonedToUtc(date, time, tz);
  const end = new Date(start.getTime() + duration * 60_000);
  return { date, time, duration, starts_at: start.toISOString(), ends_at: end.toISOString() };
}

/** O campo só existe quando o consultório tem salas. Sem ele, a sala da consulta não muda. */
function roomFrom(form: FormData): { room_id?: string | null } {
  return form.has("sala") ? { room_id: optStr(form, "sala") } : {};
}

export async function createAppointment(form: FormData) {
  const { supabase, user, active } = await requireClinic();
  const dentistId = str(form, "dentista");
  const patientId = str(form, "paciente");
  const sched = parseSchedule(form, active.timezone);
  const back = (erro: string) =>
    `/app/consultas/nova${qs({
      data: str(form, "data"),
      hora: str(form, "hora"),
      dentista: dentistId,
      paciente: patientId,
      sala: str(form, "sala"),
      erro,
    })}`;
  if (!patientId) redirect(back("paciente_obrigatorio"));
  if (!dentistId || !sched) redirect(back("data_invalida"));

  const { error } = await supabase.from("appointments").insert({
    clinic_id: active.clinicId,
    dentist_id: dentistId,
    patient_id: patientId,
    ...roomFrom(form),
    starts_at: sched.starts_at,
    ends_at: sched.ends_at,
    procedure: optStr(form, "procedimento"),
    notes: optStr(form, "observacoes"),
    created_by: user.id,
  });
  if (error) redirect(back(errorCode(error)));
  revalidatePath("/app", "layout");
  redirect(`/app${qs({ data: sched.date })}`);
}

export async function updateAppointment(form: FormData) {
  const id = str(form, "id");
  const { supabase, active } = await requireClinic();
  const sched = parseSchedule(form, active.timezone);
  const back = `/app/consultas/${id}`;
  if (!sched) redirect(`${back}?erro=data_invalida`);

  const { error } = await supabase
    .from("appointments")
    .update({
      dentist_id: str(form, "dentista"),
      ...roomFrom(form),
      starts_at: sched.starts_at,
      ends_at: sched.ends_at,
      procedure: optStr(form, "procedimento"),
      notes: optStr(form, "observacoes"),
    })
    .eq("id", id)
    .eq("clinic_id", active.clinicId);
  if (error) redirect(`${back}?erro=${errorCode(error)}`);
  revalidatePath("/app", "layout");
  redirect(`${back}?ok=salvo`);
}

export async function setAppointmentStatus(form: FormData) {
  const id = str(form, "id");
  const status = str(form, "status");
  const back = `/app/consultas/${id}`;
  if (!isStatus(status)) redirect(`${back}?erro=erro`);
  const { supabase, user, active } = await requireClinic();

  // Ao concluir, o dentista da consulta responde se o paciente deseja atestado.
  // Os demais (ex.: recepção) concluem sem a pergunta, porque não podem emitir.
  let certificateFor: string | null = null;
  if (status === "done") {
    const { data: appt } = await supabase
      .from("appointments")
      .select("patient_id, dentist_id")
      .eq("id", id)
      .eq("clinic_id", active.clinicId)
      .maybeSingle();
    if (!appt) redirect(`${back}?erro=nao_encontrado`);
    const { data: dentist } = await supabase
      .from("dentists")
      .select("user_id, active")
      .eq("id", appt.dentist_id)
      .maybeSingle();
    if (dentist?.active && dentist.user_id === user.id) {
      const answer = str(form, "atestado");
      if (answer !== "sim" && answer !== "nao") redirect(`${back}?erro=atestado_sem_resposta`);
      if (answer === "sim") certificateFor = appt.patient_id;
    }
  }

  const { error } = await supabase
    .from("appointments")
    .update({ status })
    .eq("id", id)
    .eq("clinic_id", active.clinicId);
  if (error) redirect(`${back}?erro=${errorCode(error)}`);
  revalidatePath("/app", "layout");
  if (certificateFor) redirect(`/app/pacientes/${certificateFor}/atestado${qs({ consulta: id })}`);
  redirect(`${back}?ok=status`);
}
