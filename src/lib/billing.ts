/** Regras de acesso por plano. O pagamento entra em /admin, à mão ou pelo aviso da Hotmart. */

export type PlanStatus = "trial" | "active" | "blocked";

export const GRACE_DAYS = 7;

export type Access =
  | { ok: true; warning: string | null }
  | { ok: false; reason: "blocked" | "trial_over" | "overdue" };

export function daysBetween(fromIso: string, toIso: string): number {
  return Math.round((Date.parse(`${toIso}T12:00:00Z`) - Date.parse(`${fromIso}T12:00:00Z`)) / 86_400_000);
}

export function accessFor(
  plan: { status: PlanStatus; trialEndsOn: string | null; paidUntil: string | null },
  today: string,
): Access {
  if (plan.status === "blocked") return { ok: false, reason: "blocked" };
  if (plan.status === "trial") {
    const left = plan.trialEndsOn ? daysBetween(today, plan.trialEndsOn) : 0;
    if (left < 0) return { ok: false, reason: "trial_over" };
    return {
      ok: true,
      warning: left === 0 ? "Seu período de teste termina hoje." : `Período de teste: ${left} ${left === 1 ? "dia restante" : "dias restantes"}.`,
    };
  }
  if (!plan.paidUntil) return { ok: true, warning: null };
  const left = daysBetween(today, plan.paidUntil);
  if (left < -GRACE_DAYS) return { ok: false, reason: "overdue" };
  if (left < 0) return { ok: true, warning: `A assinatura venceu há ${-left} ${left === -1 ? "dia" : "dias"}. Regularize para não perder o acesso.` };
  if (left === 0) return { ok: true, warning: "A assinatura vence hoje." };
  if (left <= 5) return { ok: true, warning: `A assinatura vence em ${left} ${left === 1 ? "dia" : "dias"}.` };
  return { ok: true, warning: null };
}
