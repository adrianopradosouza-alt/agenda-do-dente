import Link from "next/link";
import { Suspense } from "react";
import { Alert, Button, Card, Skeleton } from "@/components/ui";
import { requireFinance, type ChargeBalance } from "@/lib/finance";
import { qs, namePattern, searchTerm, sp } from "@/lib/form";
import { ChargeList, Empty, FinanceHeader, Messages } from "../parts";

export const metadata = { title: "Contas a receber · Agenda do Dente" };

const VIEWS = { aberto: "Em aberto", atraso: "Em atraso", resolver: "A resolver", pagas: "Pagas" };
type View = keyof typeof VIEWS;
const LIMIT = 200;

export default function ReceberPage(props: PageProps<"/app/financeiro/receber">) {
  return (
    <Suspense fallback={<Skeleton className="h-96" />}>
      <List {...props} />
    </Suspense>
  );
}

async function List({ searchParams }: PageProps<"/app/financeiro/receber">) {
  const params = await searchParams;
  const { supabase, active, manager } = await requireFinance();
  const asked = sp(params.ver) ?? "";
  const view: View = Object.hasOwn(VIEWS, asked) ? (asked as View) : "aberto";
  const busca = (sp(params.busca) ?? "").trim();
  const term = searchTerm(busca);

  let q = supabase.from("charge_balances").select("*").eq("clinic_id", active.clinicId);
  if (view === "aberto") q = q.gt("open_cents", 0).eq("needs_review", false);
  if (view === "atraso") q = q.gt("overdue_cents", 0);
  if (view === "resolver") q = q.or("needs_review.eq.true,credit_cents.gt.0");
  if (view === "pagas") q = q.eq("open_cents", 0).gt("total_cents", 0).eq("needs_review", false);
  if (term) q = q.filter("patient_name", "imatch", namePattern(term));
  q = view === "pagas" ? q.order("created_at", { ascending: false }) : q.order("next_due_on", { nullsFirst: false });
  const { data, error } = await q.order("id").limit(LIMIT);
  const charges = (data ?? []) as ChargeBalance[];

  return (
    <div className="space-y-6">
      <FinanceHeader current="receber" manager={manager} />
      <Messages params={params} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {Object.entries(VIEWS).map(([id, label]) => (
            <Link
              key={id}
              href={`/app/financeiro/receber${qs({ ver: id, busca })}`}
              aria-current={id === view ? "true" : undefined}
              className={`rounded-full border px-3 py-1.5 text-sm font-medium ${
                id === view ? "border-brand bg-brand-soft text-brand-dark" : "border-slate-300 bg-white text-slate-600 hover:bg-slate-50"
              }`}
            >
              {label}
            </Link>
          ))}
        </div>
        <form className="flex gap-2">
          <input type="hidden" name="ver" value={view} />
          <input
            name="busca"
            defaultValue={busca}
            placeholder="Nome do paciente"
            aria-label="Nome do paciente"
            className="w-full min-w-0 rounded-lg border border-slate-300 px-3 py-2 text-sm sm:w-56"
          />
          <Button variant="secondary">Buscar</Button>
        </form>
      </div>
      {view === "resolver" ? (
        <p className="text-sm text-slate-600">
          Planos encerrados antes do fim e pacientes que pagaram a mais.{" "}
          {manager ? "Abra a cobrança para definir o valor ou registrar a devolução." : "O dono(a) ou administrador(a) define o valor."}
        </p>
      ) : null}
      {error ? <Alert>Não foi possível carregar as cobranças. Recarregue a página.</Alert> : null}
      <Card className="p-0!">
        {charges.length ? <ChargeList charges={charges} /> : <Empty>{term ? "Nenhuma cobrança encontrada para este nome." : "Nenhuma cobrança aqui."}</Empty>}
      </Card>
      {charges.length === LIMIT ? <p className="text-sm text-slate-500">Mostrando as primeiras {LIMIT}. Busque pelo nome para achar as outras.</p> : null}
    </div>
  );
}
