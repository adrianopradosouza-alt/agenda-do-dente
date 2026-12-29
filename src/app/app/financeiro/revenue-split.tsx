import Link from "next/link";
import type { ReactNode } from "react";
import { Alert, Button, Card } from "@/components/ui";
import { sp } from "@/lib/form";
import { formatCents } from "@/lib/money";
import { addDays, addMonths, formatDateBR, isDateStr } from "@/lib/time";

export type Share = { label: string | null; cents: number };

const VIEWS = {
  procedimento: { label: "Procedimento", unnamed: "Sem procedimento" },
  dentista: { label: "Dentista", unnamed: "Sem dentista (cobrança avulsa)" },
  forma: { label: "Forma de pagamento", unnamed: "Outra" },
};
type View = keyof typeof VIEWS;
type Splits = Partial<Record<View, Share[]>>;

const has = (v: string, splits: Splits): v is View => Object.hasOwn(splits, v);

/** Divisão pedida no endereço, ou a primeira disponível. */
export function splitFrom(raw: string | undefined, splits: Splits): View {
  return raw && has(raw, splits) ? raw : (Object.keys(splits)[0] as View);
}

const PERIODS = { mes: "Mês", "3m": "3 meses", "12m": "12 meses", ano: "Ano", datas: "Escolher datas" };
type PeriodId = keyof typeof PERIODS;
export type Period = { id: PeriodId; from: string; to: string; error?: string; query: Record<string, string> };

/** Período do gráfico. O padrão é o mês da tela; 3 e 12 meses terminam nele, e "ano" é o ano dele. */
export function periodFrom(params: Record<string, string | string[] | undefined>, first: string): Period {
  const raw = sp(params.periodo) ?? "mes";
  const id: PeriodId = Object.hasOwn(PERIODS, raw) ? (raw as PeriodId) : "mes";
  const end = addDays(addMonths(first, 1), -1);
  const month = { from: first, to: end };
  switch (id) {
    case "3m":
      return { id, from: addMonths(first, -2), to: end, query: { periodo: id } };
    case "12m":
      return { id, from: addMonths(first, -11), to: end, query: { periodo: id } };
    case "ano":
      return { id, from: `${first.slice(0, 4)}-01-01`, to: `${first.slice(0, 4)}-12-31`, query: { periodo: id } };
    case "datas": {
      const de = sp(params.de);
      const ate = sp(params.ate);
      const query = { periodo: id };
      if (de === undefined && ate === undefined) return { id, ...month, query };
      if (!isDateStr(de) || !isDateStr(ate)) return { id, ...month, query, error: "Preencha as duas datas. Mostrando o mês." };
      if (de > ate) return { id, ...month, query, error: "A data inicial vem depois da final. Mostrando o mês." };
      return { id, from: de, to: ate, query: { ...query, de, ate } };
    }
    default:
      return { id, ...month, query: {} };
  }
}

/** Barras visíveis. As demais ficam em "Ver mais". */
const VISIBLE = 8;

/** Arredonda para centavos inteiros sem perder nem criar um centavo no total. */
function wholeCents(shares: Share[]): Share[] {
  const total = Math.round(shares.reduce((s, x) => s + x.cents, 0));
  const rows = shares.map((s) => ({ ...s, cents: Math.floor(s.cents), rest: s.cents - Math.floor(s.cents) }));
  let missing = total - rows.reduce((s, x) => s + x.cents, 0);
  for (const r of [...rows].sort((a, b) => b.rest - a.rest)) {
    if (missing <= 0) break;
    r.cents += 1;
    missing -= 1;
  }
  return rows.map(({ label, cents }) => ({ label, cents })).filter((r) => r.cents !== 0).sort((a, b) => b.cents - a.cents);
}

/** Gráfico de barras com a divisão do que entrou no período. Sem "period", mostra só o mês da tela. Cada barra já traz nome, valor e porcentagem. */
export function RevenueSplit({ splits, view, month, period }: { splits: Splits; view: View; month: string; period: Period | null }) {
  const link = (query: Record<string, string>) => `/app/financeiro?${new URLSearchParams({ mes: month, dividir: view, ...query })}`;
  const rows = wholeCents(splits[view] ?? []);
  const total = rows.reduce((s, r) => s + r.cents, 0);
  const top = Math.max(...rows.map((r) => r.cents), 1);
  // Com devolução maior que o recebido em alguma linha, porcentagem do total engana: mostra só os valores.
  const percent = total > 0 && rows.every((r) => r.cents > 0);
  const bars = (list: Share[]) => (
    <ul className="space-y-3">
      {list.map((r) => (
        <li key={r.label ?? ""} className="space-y-1 text-sm">
          <div className="flex items-baseline justify-between gap-3">
            <span className="min-w-0 break-words text-slate-700">{r.label ?? VIEWS[view].unnamed}</span>
            <span className="shrink-0 tabular-nums">
              <span className="font-medium">{formatCents(r.cents)}</span>
              {percent ? <span className="inline-block w-12 text-right text-slate-500">{share(r.cents / total)}</span> : null}
            </span>
          </div>
          <div aria-hidden className="h-3">
            {r.cents > 0 ? <div className="h-full min-w-0.5 rounded-r bg-brand" style={{ width: `${(r.cents / top) * 100}%` }} /> : null}
          </div>
        </li>
      ))}
    </ul>
  );

  return (
    <Card className="space-y-4">
      <div>
        <h2 className="font-semibold">Divisão do faturamento</h2>
        <p className="text-sm text-slate-600">
          {period ? `Entrou de ${formatDateBR(period.from)} a ${formatDateBR(period.to)}: ` : "Entrou no mês: "}
          <span className="font-medium text-slate-900">{formatCents(total)}</span>
        </p>
      </div>
      {period ? (
        <Options label="Período">
          {Object.entries(PERIODS).map(([id, label]) => (
            <Option
              key={id}
              href={link(id === "mes" ? {} : id === "datas" ? { periodo: id, de: period.from, ate: period.to } : { periodo: id })}
              selected={id === period.id}
            >
              {label}
            </Option>
          ))}
        </Options>
      ) : null}
      {period?.id === "datas" ? (
        <form key={`${period.from}${period.to}`} className="flex flex-wrap items-center gap-2 text-sm">
          <input type="hidden" name="mes" value={month} />
          <input type="hidden" name="dividir" value={view} />
          <input type="hidden" name="periodo" value="datas" />
          <label className="flex items-center gap-2">
            De <input type="date" name="de" required defaultValue={period.from} className={DATE} />
          </label>
          <label className="flex items-center gap-2">
            até <input type="date" name="ate" required defaultValue={period.to} className={DATE} />
          </label>
          <Button variant="secondary">Ver</Button>
        </form>
      ) : null}
      {period?.error ? <Alert>{period.error}</Alert> : null}
      <Options label="Dividir por">
        {Object.entries(VIEWS)
          .filter(([id]) => has(id, splits))
          .map(([id, v]) => (
            <Option key={id} href={link({ dividir: id, ...period?.query })} selected={id === view}>
              {v.label}
            </Option>
          ))}
      </Options>
      {rows.length ? bars(rows.slice(0, VISIBLE)) : <p className="text-sm text-slate-500">Nenhum recebimento neste período.</p>}
      {rows.length > VISIBLE ? (
        <details>
          <summary className="cursor-pointer text-sm font-medium text-brand">
            Ver mais {rows.length - VISIBLE}, que somam {formatCents(rows.slice(VISIBLE).reduce((s, r) => s + r.cents, 0))}
          </summary>
          <div className="mt-3">{bars(rows.slice(VISIBLE))}</div>
        </details>
      ) : null}
      {view !== "forma" && rows.length ? (
        <p className="text-xs text-slate-500">O pagamento de um plano é repartido entre as etapas, na proporção do valor de cada uma.</p>
      ) : null}
    </Card>
  );
}

const DATE = "rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm";

function Options({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap items-center gap-2">
      <span className="w-full text-sm text-slate-600 sm:w-20">{label}</span>
      {children}
    </div>
  );
}

function Option({ href, selected, children }: { href: string; selected: boolean; children: ReactNode }) {
  return (
    <Link
      href={href}
      scroll={false}
      aria-current={selected ? "true" : undefined}
      className={`rounded-full border px-3 py-1.5 text-sm font-medium ${
        selected ? "border-brand bg-brand-soft text-brand-dark" : "border-slate-300 bg-white text-slate-600 hover:bg-slate-50"
      }`}
    >
      {children}
    </Link>
  );
}

const share = (v: number) => (v < 0.01 ? "<1%" : `${Math.round(v * 100)}%`);
