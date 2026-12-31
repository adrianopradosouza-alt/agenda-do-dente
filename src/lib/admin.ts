import { redirect } from "next/navigation";
import { cache } from "react";
import { GRACE_DAYS, accessFor, daysBetween, type PlanStatus } from "@/lib/billing";
import type { MemberRole } from "@/lib/roles";
import { requireUser } from "@/lib/session";
import { formatDateBR } from "@/lib/time";

/** Fuso usado nas datas de cobrança do painel. */
export const ADMIN_TZ = "America/Sao_Paulo";

export type PaymentPlan = "monthly" | "yearly";
export type PaymentMethod = "pix" | "card" | "boleto" | "transfer" | "cash" | "other";

export const PAYMENT_PLAN_LABELS: Record<PaymentPlan, string> = { monthly: "Mensal", yearly: "Anual" };
export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  pix: "Pix",
  card: "Cartão",
  boleto: "Boleto",
  transfer: "Transferência",
  cash: "Dinheiro",
  other: "Outro",
};

export type AdminClinic = {
  id: string;
  name: string;
  phone: string | null;
  created_at: string;
  plan_status: PlanStatus;
  trial_ends_on: string;
  paid_until: string | null;
  booking_enabled: boolean;
  notes: string | null;
  owner_name: string | null;
  owner_email: string | null;
  members: number;
  dentists: number;
  patients: number;
  appointments_30d: number;
  last_activity_at: string | null;
  last_payment: { plan: PaymentPlan; amount_cents: number; paid_on: string } | null;
};

export type AdminPayment = {
  id: string;
  clinic_id: string | null;
  clinic_name: string;
  plan: PaymentPlan;
  amount_cents: number;
  method: PaymentMethod;
  paid_on: string;
  covers_until: string;
  notes: string | null;
  voided: boolean;
};

export type AdminMember = { full_name: string; email: string; role: MemberRole };

type Supabase = Awaited<ReturnType<typeof requireUser>>["supabase"];

/** "nao": não é administrador. "ativar" e "codigo": é, mas falta a segunda etapa. "ok": pode entrar no painel. */
export type AdminAccess = "nao" | "ativar" | "codigo" | "ok";

/** Situação de quem está logado, decidida pelo banco. Sem a migração 20261231000021, vale só a senha, como antes. */
export async function adminAccess(supabase: Supabase): Promise<AdminAccess> {
  const { data, error } = await supabase.rpc("platform_admin_access");
  if (!error) return data as AdminAccess;
  if (error.code !== "PGRST202") throw new Error(`platform_admin_access: ${error.message}`);
  return (await supabase.rpc("is_platform_admin")).data === true ? "ok" : "nao";
}

/** Só administradores da plataforma, com o código em dia, passam daqui. O banco confere de novo em cada função. */
export const requirePlatformAdmin = cache(async () => {
  const ctx = await requireUser();
  const access = await adminAccess(ctx.supabase);
  if (access === "nao") redirect("/app");
  if (access !== "ok") redirect("/verificacao");
  return ctx;
});

/** Chama uma função do painel. Falha vira erro na tela, para nunca parecer que não há clientes. */
async function read<T>(supabase: Supabase, fn: string, args?: Record<string, string>): Promise<T[]> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw new Error(`${fn}: ${error.message}`);
  return (data ?? []) as T[];
}

export const listClinics = (s: Supabase) => read<AdminClinic>(s, "admin_clinics");
export const listTeam = (s: Supabase, clinic: string) => read<AdminMember>(s, "admin_clinic_team", { p_clinic: clinic });
export const listClinicPayments = (s: Supabase, clinic: string) =>
  read<AdminPayment>(s, "admin_payments", { p_clinic: clinic });
export const listPayments = (s: Supabase, from: string, to: string) =>
  read<AdminPayment>(s, "admin_payments", { p_from: from, p_to: to });

export type HotmartPurchase = {
  transaction: string;
  status: "approved" | "refunded";
  buyer_email: string;
  buyer_name: string | null;
  amount_cents: number | null;
  paid_on: string;
  review: string | null;
  used: boolean;
  clinic_id: string | null;
  clinic_name: string | null;
};
export type HotmartPanel = {
  settings: {
    product_id: string | null;
    has_token: boolean;
    last_event: string | null;
    last_result: string | null;
    last_product: string | null;
    last_event_at: string | null;
  } | null;
  purchases: HotmartPurchase[];
};

/** Ligação com a Hotmart, ou null sem a migração 20261231000022. */
export async function getHotmart(s: Supabase): Promise<HotmartPanel | null> {
  const { data, error } = await s.rpc("admin_hotmart");
  if (error?.code === "PGRST202") return null;
  if (error) throw new Error(`admin_hotmart: ${error.message}`);
  return data as HotmartPanel;
}

export async function getClinic(s: Supabase, clinic: string): Promise<AdminClinic | null> {
  return (await read<AdminClinic>(s, "admin_clinics", { p_clinic: clinic }))[0] ?? null;
}

export type Group = "pagantes" | "teste" | "sem_acesso";
export type Situation = {
  group: Group;
  label: string;
  /** Explicação com a data que importa. */
  detail: string;
  tone: "ok" | "info" | "warn" | "off";
  /** Dias até o fim do teste ou o vencimento (negativo = já passou). */
  daysLeft: number | null;
};

export const TONE: Record<Situation["tone"], string> = {
  ok: "bg-emerald-100 text-emerald-800",
  info: "bg-sky-100 text-sky-800",
  warn: "bg-amber-100 text-amber-800",
  off: "bg-red-100 text-red-700",
};

const days = (n: number) => `${n} ${n === 1 ? "dia" : "dias"}`;

/** Situação do consultório, com as mesmas regras que liberam ou cortam o acesso (accessFor). */
export function situationOf(c: AdminClinic, today: string): Situation {
  const access = accessFor({ status: c.plan_status, trialEndsOn: c.trial_ends_on, paidUntil: c.paid_until }, today);
  if (c.plan_status === "blocked") {
    return { group: "sem_acesso", label: "Bloqueado", detail: "Bloqueado por você", tone: "off", daysLeft: null };
  }
  if (c.plan_status === "trial") {
    const left = daysBetween(today, c.trial_ends_on);
    const date = formatDateBR(c.trial_ends_on);
    if (!access.ok) return { group: "sem_acesso", label: "Teste encerrado", detail: `Terminou em ${date}`, tone: "off", daysLeft: left };
    return {
      group: "teste",
      label: "Em teste",
      detail: left === 0 ? "Termina hoje" : `Até ${date} (${days(left)})`,
      tone: left <= 3 ? "warn" : "info",
      daysLeft: left,
    };
  }
  if (!c.paid_until) return { group: "pagantes", label: "Ativo", detail: "Sem data de vencimento", tone: "ok", daysLeft: null };
  const left = daysBetween(today, c.paid_until);
  const date = formatDateBR(c.paid_until);
  if (!access.ok) return { group: "sem_acesso", label: "Suspenso por atraso", detail: `Venceu em ${date}`, tone: "off", daysLeft: left };
  if (left < 0) {
    return { group: "pagantes", label: "Atrasado", detail: `Venceu em ${date}, perde o acesso em ${days(GRACE_DAYS + left + 1)}`, tone: "warn", daysLeft: left };
  }
  if (left <= 5) {
    return { group: "pagantes", label: "Vence em breve", detail: left === 0 ? "Vence hoje" : `Vence em ${date} (${days(left)})`, tone: "warn", daysLeft: left };
  }
  return { group: "pagantes", label: "Em dia", detail: `Pago até ${date}`, tone: "ok", daysLeft: left };
}

/** Vale um contato agora: teste ou mensalidade no fim, ou encerrados há menos de 30 dias. */
export function needsAttention(s: Situation): boolean {
  return s.daysLeft !== null && s.daysLeft >= -30 && (s.tone === "warn" || s.tone === "off");
}

/** Quanto o consultório rende por mês, pelo último pagamento registrado. */
export function monthlyCents(c: AdminClinic): number {
  if (!c.last_payment) return 0;
  return c.last_payment.plan === "yearly" ? c.last_payment.amount_cents / 12 : c.last_payment.amount_cents;
}

export { formatCents, parseCents } from "@/lib/money";

/** Vencimento sugerido: soma a partir do fim do período atual, para o cliente não perder dias. */
export function renewalBase(c: AdminClinic, today: string): string {
  const current = c.plan_status === "trial" ? c.trial_ends_on : c.paid_until;
  return current && current > today ? current : today;
}
