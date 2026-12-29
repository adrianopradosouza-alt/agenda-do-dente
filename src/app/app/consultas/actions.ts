"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { ActionResult } from "@/components/action-form";
import { DURATIONS, isStatus } from "@/lib/agenda";
import { optStr, qs, str } from "@/lib/form";
import { errorCode, messageFor } from "@/lib/messages";
import { STEP_PREFIX, getPlanSteps, isNoPlanReason } from "@/lib/plans";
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

type Supabase = Awaited<ReturnType<typeof requireClinic>>["supabase"];

/**
 * Vínculo com o plano de tratamento: a etapa ou o motivo de não ter plano. O campo só existe com o SQL do plano.
 * Com etapa, o procedimento mostrado na agenda é o nome dela.
 */
async function careFrom(form: FormData, supabase: Supabase, patientId: string, appointmentId?: string) {
  const procedure = optStr(form, "procedimento");
  if (!form.has("vinculo")) return { procedure };
  const value = str(form, "vinculo");
  if (value.startsWith(STEP_PREFIX)) {
    const id = value.slice(STEP_PREFIX.length);
    const step = (await getPlanSteps(supabase, patientId, appointmentId)).find((s) => s.id === id);
    if (!step) return { error: "etapa_indisponivel" };
    return { plan_item_id: id, no_plan_reason: null, no_plan_note: null, procedure: step.label };
  }
  const note = optStr(form, "motivo_texto")?.slice(0, 200) ?? null;
  if (value && (!isNoPlanReason(value) || (value === "other" && !note))) return { error: "motivo_obrigatorio" };
  return { plan_item_id: null, no_plan_reason: value || null, no_plan_note: value === "other" ? note : null, procedure };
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
      vinculo: str(form, "vinculo"),
      motivo_texto: str(form, "motivo_texto"),
      erro,
    })}`;
  if (!patientId) redirect(back("paciente_obrigatorio"));
  if (!dentistId || !sched) redirect(back("data_invalida"));
  if (form.has("vinculo") && !str(form, "vinculo")) redirect(back("motivo_obrigatorio"));
  const care = await careFrom(form, supabase, patientId);
  if ("error" in care) redirect(back(care.error!));

  const { error } = await supabase.from("appointments").insert({
    clinic_id: active.clinicId,
    dentist_id: dentistId,
    patient_id: patientId,
    ...roomFrom(form),
    starts_at: sched.starts_at,
    ends_at: sched.ends_at,
    ...care,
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
  const { data: current } = await supabase
    .from("appointments")
    .select("patient_id")
    .eq("id", id)
    .eq("clinic_id", active.clinicId)
    .maybeSingle();
  if (!current) redirect(`${back}?erro=nao_encontrado`);
  const care = await careFrom(form, supabase, current.patient_id, id);
  if ("error" in care) redirect(`${back}?erro=${care.error}`);

  const { error } = await supabase
    .from("appointments")
    .update({
      dentist_id: str(form, "dentista"),
      ...roomFrom(form),
      starts_at: sched.starts_at,
      ends_at: sched.ends_at,
      ...care,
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
      .select("*")
      .eq("id", id)
      .eq("clinic_id", active.clinicId)
      .maybeSingle();
    if (!appt) redirect(`${back}?erro=nao_encontrado`);
    // Todo atendimento segue um plano ou tem o motivo registrado (com o SQL do plano já rodado).
    if ("plan_item_id" in appt && !appt.plan_item_id && !appt.no_plan_reason) redirect(`${back}?erro=motivo_obrigatorio`);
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

const fail = (code: string): ActionResult => ({ error: messageFor(code)! });

/** Conclusão pelo dentista da consulta: situação, ficha, odontograma e plano são atualizados juntos pelo banco. */
export async function concludeAppointment(form: FormData): Promise<ActionResult> {
  const id = str(form, "id");
  const { supabase, active } = await requireClinic();
  const answer = str(form, "atestado");
  if (answer !== "sim" && answer !== "nao") return fail("atestado_sem_resposta");
  let steps: unknown;
  try {
    steps = JSON.parse(str(form, "etapas"));
  } catch {
    return fail("erro");
  }
  const { error } = await supabase.rpc("conclude_appointment", {
    p_appointment: id,
    p_steps: steps,
    p_description: optStr(form, "descricao"),
    p_reason: optStr(form, "motivo"),
    p_reason_note: optStr(form, "motivo_texto"),
  });
  if (error) return fail(errorCode(error));
  revalidatePath("/app", "layout");
  if (answer === "sim") {
    const { data } = await supabase.from("appointments").select("patient_id").eq("id", id).eq("clinic_id", active.clinicId).single();
    if (data) redirect(`/app/pacientes/${data.patient_id}/atestado${qs({ consulta: id })}`);
  }
  redirect(`/app/consultas/${id}?ok=concluida`);
}

export async function undoConclusion(form: FormData): Promise<ActionResult> {
  const id = str(form, "id");
  const { supabase } = await requireClinic();
  const { error } = await supabase.rpc("undo_conclusion", { p_appointment: id, p_reason: str(form, "motivo") });
  if (error) return fail(errorCode(error));
  revalidatePath("/app", "layout");
  redirect(`/app/consultas/${id}?ok=desfeita`);
}
