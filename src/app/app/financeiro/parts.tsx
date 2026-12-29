import Link from "next/link";
import type { ReactNode } from "react";
import { Alert, ButtonLink, Field, Select } from "@/components/ui";
import { METHOD_LABELS, chargeBadge, type ChargeBalance, type ChargeStatus } from "@/lib/finance";
import { sp } from "@/lib/form";
import { messageFor } from "@/lib/messages";
import { formatCents } from "@/lib/money";
import { formatDateBR } from "@/lib/time";

const TABS = [
  { id: "resumo", href: "/app/financeiro", label: "Resumo", manager: true },
  { id: "receber", href: "/app/financeiro/receber", label: "A receber", manager: false },
  { id: "recebimentos", href: "/app/financeiro/recebimentos", label: "Recebimentos", manager: false },
  { id: "despesas", href: "/app/financeiro/despesas", label: "Despesas", manager: true },
];

/** Título e abas. A recepção vê só as duas abas do atendimento. */
export function FinanceHeader({ current, manager }: { current: string; manager: boolean }) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Financeiro</h1>
        <ButtonLink href="/app/financeiro/cobrancas/nova">Nova cobrança</ButtonLink>
      </div>
      <nav aria-label="Financeiro" className="flex overflow-x-auto border-b sm:gap-1 border-slate-200">
        {TABS.filter((t) => manager || !t.manager).map((t) => (
          <Link
            key={t.id}
            href={t.href}
            aria-current={t.id === current ? "page" : undefined}
            className={`-mb-px whitespace-nowrap border-b-2 px-2 py-2 text-sm sm:px-3 font-medium ${
              t.id === current ? "border-brand text-brand-dark" : "border-transparent text-slate-600 hover:text-slate-900"
            }`}
          >
            {t.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}

const OK: Record<string, string> = {
  cobranca: "Cobrança criada.",
  parcelas: "Cobrança atualizada.",
  recebido: "Recebimento registrado.",
  devolvido: "Devolução registrada.",
  estornado: "Registro estornado. Ele continua na lista, riscado, e não conta mais.",
  despesa: "Despesa salva.",
  paga: "Despesa marcada como paga.",
  reaberta: "Despesa voltou para “a pagar”.",
  excluida: "Despesa excluída.",
};

export function Messages({ params }: { params: Record<string, string | string[] | undefined> }) {
  const erro = messageFor(sp(params.erro));
  const ok = OK[sp(params.ok) ?? ""];
  return (
    <>
      {erro ? <Alert>{erro}</Alert> : null}
      {ok ? <Alert kind="success">{ok}</Alert> : null}
    </>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="px-6 py-8 text-center text-sm text-slate-500">{children}</p>;
}

type MonthNavProps = { base: string; title: string; previous: string; next: string | null; query?: Record<string, string> };

export function MonthNav({ base, title, previous, next, query }: MonthNavProps) {
  const link = (day: string) => `${base}?${new URLSearchParams({ mes: day.slice(0, 7), ...query })}`;
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="text-lg font-semibold">{title}</h2>
      <div className="flex gap-2">
        <ButtonLink variant="secondary" href={link(previous)}>
          Mês anterior
        </ButtonLink>
        {next ? (
          <ButtonLink variant="secondary" href={link(next)}>
            Mês seguinte
          </ButtonLink>
        ) : null}
      </div>
    </div>
  );
}

export function ChargeBadge({ charge }: { charge: ChargeStatus }) {
  const b = chargeBadge(charge);
  return <span className={`shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${b.tone}`}>{b.label}</span>;
}

/** O que falta, o que está vencido e o próximo vencimento, em uma linha. */
export function chargeDetail(c: ChargeStatus): string {
  if (c.needs_review) return "Plano encerrado: falta definir quanto o paciente deve";
  if (c.credit_cents > 0) return `Pagou ${formatCents(c.credit_cents)} a mais`;
  if (c.open_cents === 0) return c.total_cents ? `Total de ${formatCents(c.total_cents)}` : "Sem valor a pagar";
  return [
    `Pagou ${formatCents(c.paid_cents)} de ${formatCents(c.total_cents)}`,
    c.overdue_cents > 0
      ? `${formatCents(c.overdue_cents)} em atraso desde ${formatDateBR(c.next_due_on!)}`
      : c.next_due_on
        ? `próximo vencimento em ${formatDateBR(c.next_due_on)}`
        : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

export function ChargeList({ charges }: { charges: ChargeBalance[] }) {
  return (
    <ul className="divide-y divide-slate-100">
      {charges.map((c) => (
        <li key={c.id}>
          <Link href={`/app/financeiro/cobrancas/${c.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 hover:bg-slate-50 sm:px-6">
            <span className="min-w-0 flex-1 basis-60">
              <span className="block font-medium break-words">{c.patient_name}</span>
              <span className="block text-sm text-slate-500">
                {c.description} · {chargeDetail(c)}
              </span>
            </span>
            <ChargeBadge charge={c} />
            <span className="ml-auto w-28 text-right font-semibold tabular-nums">{formatCents(c.open_cents)}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

const COUNTS = [...Array.from({ length: 24 }, (_, i) => i + 1), 30, 36, 48, 60];

/** À vista ou em parcelas mensais. Usado no aceite do plano e nas cobranças. */
export function InstallmentFields({ count = 1, firstDue }: { count?: number; firstDue: string }) {
  const options = COUNTS.includes(count) ? COUNTS : [...COUNTS, count].sort((a, b) => a - b);
  return (
    <div className="space-y-4">
      <Select label="Pagamento" name="parcelas" defaultValue={String(count)}>
        {options.map((n) => (
          <option key={n} value={n}>
            {n === 1 ? "À vista" : `${n} parcelas mensais`}
          </option>
        ))}
      </Select>
      <Field label="Primeiro vencimento" name="vencimento" type="date" defaultValue={firstDue} required />
    </div>
  );
}

export function MethodSelect() {
  return (
    <Select label="Forma" name="forma" defaultValue="" required>
      <option value="" disabled>
        Escolha
      </option>
      {Object.entries(METHOD_LABELS).map(([k, label]) => (
        <option key={k} value={k}>
          {label}
        </option>
      ))}
    </Select>
  );
}
