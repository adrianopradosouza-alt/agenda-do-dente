/** Tabela de procedimentos e plano de tratamento. Também é usado em telas do navegador: nada de servidor aqui. */

import { TREATMENTS, markText, type Point, type Treatment } from "@/lib/odontogram";
import type { requireClinic } from "@/lib/session";

type Supabase = Awaited<ReturnType<typeof requireClinic>>["supabase"];

export type Procedure = { id: string; name: string; price_cents: number | null; treatment: Treatment | null };

/**
 * Tabela de procedimentos, ou null se o SQL do plano de tratamento ainda não foi rodado.
 * Nesse caso o sistema funciona como antes, sem planos.
 */
export async function getProcedures(supabase: Supabase, clinicId: string): Promise<Procedure[] | null> {
  const { data, error } = await supabase
    .from("clinic_procedures")
    .select("id, name, price_cents, treatment")
    .eq("clinic_id", clinicId)
    .limit(1000);
  if (error) return null;
  return (data as Procedure[]).sort((a, b) => a.name.localeCompare(b.name, "pt-BR", { numeric: true }));
}

export type PlanStatus = "draft" | "accepted" | "finished" | "cancelled";

export type Plan = {
  id: string;
  patient_id: string;
  dentist_id: string | null;
  dentist_name: string;
  dentist_cro: string;
  status: PlanStatus;
  version: number;
  discount_cents: number;
  notes: string | null;
  cancel_reason: string | null;
  created_at: string;
  edited_at: string;
};

export type PlanItem = {
  id: string;
  plan_id: string;
  position: number;
  procedure_id: string | null;
  name: string;
  treatment: Treatment | null;
  tooth: number | null;
  points: Point[];
  dentist_id: string | null;
  sessions: number;
  sessions_done: number;
  price_cents: number;
  accepted_at: string | null;
  completed_at: string | null;
  removed_at: string | null;
};

/** Etapa como ficou guardada no aceite. */
export type VersionItem = Pick<PlanItem, "id" | "name" | "treatment" | "tooth" | "points" | "price_cents">;

export type PlanVersion = {
  id: string;
  number: number;
  accepted_on: string;
  accepted_by: string;
  dentist_name: string;
  dentist_cro: string;
  total_cents: number;
  notes: string | null;
  items: VersionItem[];
  snapshot: {
    patient: { full_name: string; cpf: string | null; guardian_name: string | null };
    clinic: { name: string; phone: string | null; address: string | null };
  };
  created_at: string;
};

/** Etapa oferecida ao agendar e ao concluir. Não traz valores. */
export type PlanStep = {
  id: string;
  plan_id: string;
  label: string;
  dentist_id: string | null;
  sessions: number;
  sessions_done: number;
  completed: boolean;
  available: boolean;
};

export async function getPlanSteps(supabase: Supabase, patientId: string, appointmentId?: string): Promise<PlanStep[]> {
  const { data } = await supabase.rpc("plan_steps", {
    p_patient: patientId,
    ...(appointmentId ? { p_appointment: appointmentId } : {}),
  });
  return (data ?? []) as PlanStep[];
}

export type NoPlanReason = "evaluation" | "urgency" | "followup" | "other";

/** Atendimentos que não seguem um plano, com o motivo guardado. */
export const NO_PLAN_REASONS: Record<NoPlanReason, string> = {
  evaluation: "Avaliação",
  urgency: "Urgência",
  followup: "Retorno",
  other: "Outro motivo",
};
export const isNoPlanReason = (v: unknown): v is NoPlanReason =>
  typeof v === "string" && Object.hasOwn(NO_PLAN_REASONS, v);

/** Valor do campo "vinculo" quando a consulta é de uma etapa do plano. */
export const STEP_PREFIX = "etapa:";

export function planStatusLabel(p: Pick<Plan, "status" | "version">): string {
  if (p.status === "draft") return p.version ? "Alterado, aguardando novo aceite" : "Aguardando aceite";
  return { accepted: "Em andamento", finished: "Concluído", cancelled: "Encerrado" }[p.status];
}

export const PLAN_BADGE: Record<PlanStatus, string> = {
  draft: "bg-amber-100 text-amber-800",
  accepted: "bg-sky-100 text-sky-800",
  finished: "bg-emerald-100 text-emerald-800",
  cancelled: "bg-slate-200 text-slate-700",
};

/** "Restauração, dente 36 (oclusal, mesial)" */
export function itemLabel(i: Pick<PlanItem, "name" | "tooth" | "treatment" | "points">): string {
  if (!i.tooth) return i.name;
  const where =
    i.treatment && TREATMENTS[i.treatment].scope === "points"
      ? markText({ tooth: i.tooth, points: i.points, treatment: i.treatment, status: "todo" }).match(/ \(.*\)$/)?.[0]
      : "";
  return `${i.name}, dente ${i.tooth}${where ?? ""}`;
}

export const activeItems = (items: PlanItem[]) =>
  items.filter((i) => !i.removed_at).sort((a, b) => a.position - b.position);

export const planTotal = (plan: Pick<Plan, "discount_cents">, items: { price_cents: number }[]) =>
  items.reduce((sum, i) => sum + i.price_cents, 0) - plan.discount_cents;

/** "3 de 7 etapas" */
export function progressText(items: PlanItem[]): string {
  const done = items.filter((i) => i.completed_at).length;
  return `${done} de ${items.length} ${items.length === 1 ? "etapa" : "etapas"}`;
}
