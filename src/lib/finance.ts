import { notFound, redirect } from "next/navigation";
import { isManager, type MemberRole } from "@/lib/roles";
import { requireClinic } from "@/lib/session";
import { addMonths, isDateStr } from "@/lib/time";

type Supabase = Awaited<ReturnType<typeof requireClinic>>["supabase"];

export type PaymentMethod = "pix" | "credit" | "debit" | "cash" | "transfer" | "boleto";
export const METHOD_LABELS: Record<PaymentMethod, string> = {
  pix: "Pix",
  credit: "Cartão de crédito",
  debit: "Cartão de débito",
  cash: "Dinheiro",
  transfer: "Transferência",
  boleto: "Boleto",
};

export type ExpenseCategory =
  | "rent" | "materials" | "lab" | "staff" | "utilities" | "taxes" | "equipment" | "marketing" | "other";
export const CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  rent: "Aluguel e condomínio",
  materials: "Materiais",
  lab: "Laboratório",
  staff: "Equipe",
  utilities: "Água, luz, internet e telefone",
  taxes: "Impostos e taxas",
  equipment: "Equipamentos e manutenção",
  marketing: "Divulgação",
  other: "Outras",
};
export const isCategory = (v: string): v is ExpenseCategory => Object.hasOwn(CATEGORY_LABELS, v);

/** Situação de uma cobrança, calculada no banco. */
export type ChargeStatus = {
  id: string;
  plan_id: string | null;
  description: string;
  created_at: string;
  total_cents: number;
  paid_cents: number;
  open_cents: number;
  credit_cents: number;
  overdue_cents: number;
  next_due_on: string | null;
  needs_review: boolean;
};
export type ChargeBalance = ChargeStatus & { patient_id: string; patient_name: string; appointment_id: string | null };

export type Installment = { id: string; number: number; due_on: string; amount_cents: number; open_cents: number };

export type Payment = {
  id: string;
  charge_id: string;
  kind: "payment" | "refund";
  amount_cents: number;
  paid_on: string;
  method: PaymentMethod;
  notes: string | null;
  voided_at: string | null;
  void_reason: string | null;
  created_by: string | null;
};

export type Expense = {
  id: string;
  description: string;
  category: ExpenseCategory;
  amount_cents: number;
  due_on: string;
  paid_on: string | null;
};

export function chargeBadge(c: ChargeStatus): { label: string; tone: string } {
  if (c.needs_review) return { label: "A revisar", tone: "bg-amber-100 text-amber-800" };
  if (c.credit_cents > 0) return { label: "Com crédito", tone: "bg-amber-100 text-amber-800" };
  if (c.total_cents === 0) return { label: "Cancelada", tone: "bg-slate-200 text-slate-700" };
  if (c.open_cents === 0) return { label: "Paga", tone: "bg-emerald-100 text-emerald-800" };
  if (c.overdue_cents > 0) return { label: "Em atraso", tone: "bg-red-100 text-red-700" };
  return { label: "Em dia", tone: "bg-sky-100 text-sky-800" };
}

/** Quem registra pagamentos: dono(a), administrador(a) e recepção. A regra vive no banco. */
export const canReceive = (role: MemberRole) => role !== "dentist";

/** O SQL do financeiro já foi rodado? Sem ele, o sistema funciona como antes. */
export async function financeReady(supabase: Supabase): Promise<boolean> {
  const { error } = await supabase.from("charges").select("id").limit(1);
  return !error;
}

/** Exige acesso às telas do financeiro. "manager": só dono(a) e administrador(a). */
export async function requireFinance(manager = false) {
  const ctx = await requireClinic();
  if (!canReceive(ctx.active.role)) redirect("/app");
  if (manager && !isManager(ctx.active.role)) redirect("/app/financeiro/receber");
  if (!(await financeReady(ctx.supabase))) redirect("/app");
  return { ...ctx, manager: isManager(ctx.active.role) };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (v: string | undefined): v is string => Boolean(v && UUID.test(v));
export function requireUuid(v: string) {
  if (!isUuid(v)) notFound();
}

export async function getPatientCharges(supabase: Supabase, patientId: string): Promise<ChargeStatus[]> {
  const { data } = await supabase.rpc("patient_charges", { p_patient: patientId });
  return (data ?? []) as ChargeStatus[];
}

/** Mês pedido no endereço (?mes=2027-01) ou o atual, com os vizinhos. */
export function monthFrom(raw: string | undefined, today: string) {
  const asked = `${raw ?? ""}-01`;
  const current = `${today.slice(0, 7)}-01`;
  const first = isDateStr(asked) ? asked : current;
  return { first, current, next: addMonths(first, 1), previous: addMonths(first, -1), title: monthTitle(first) };
}

export function monthTitle(first: string): string {
  const s = new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" }).format(
    new Date(`${first}T12:00:00Z`),
  );
  return s.charAt(0).toUpperCase() + s.slice(1);
}
