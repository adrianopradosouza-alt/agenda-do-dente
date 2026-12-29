import Link from "next/link";
import { Suspense } from "react";
import { Button, Card, Skeleton } from "@/components/ui";
import { ADMIN_TZ, listClinics, requirePlatformAdmin, situationOf } from "@/lib/admin";
import { qs, sp } from "@/lib/form";
import { dateInTz, formatDateBR, todayInTz } from "@/lib/time";
import { ClinicRow, Empty } from "../parts";

const FILTERS = [
  { id: "", label: "Todos" },
  { id: "pagantes", label: "Pagantes" },
  { id: "teste", label: "Em teste" },
  { id: "sem_acesso", label: "Sem acesso" },
];

const count = (n: number, noun: string) => `${n} ${noun}${n === 1 ? "" : "s"}`;
const plain = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

export default function ConsultoriosPage({ searchParams }: PageProps<"/admin/consultorios">) {
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Consultórios</h1>
      <Suspense fallback={<Skeleton className="h-96" />}>
        <List searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function List({ searchParams }: { searchParams: PageProps<"/admin/consultorios">["searchParams"] }) {
  const params = await searchParams;
  const { supabase } = await requirePlatformAdmin();
  const today = todayInTz(ADMIN_TZ);
  const busca = (sp(params.busca) ?? "").trim();
  const filter = FILTERS.find((f) => f.id === sp(params.situacao))?.id ?? "";

  const term = plain(busca);
  const digits = busca.replace(/\D/g, "");
  const found = (await listClinics(supabase))
    .filter(
      (c) =>
        !term ||
        [c.name, c.owner_name, c.owner_email].some((v) => v && plain(v).includes(term)) ||
        (digits.length >= 3 && c.phone?.includes(digits)),
    )
    .map((clinic) => ({ clinic, situation: situationOf(clinic, today) }));
  const rows = filter ? found.filter((r) => r.situation.group === filter) : found;

  return (
    <>
      <form className="flex flex-wrap gap-2">
        <input
          name="busca"
          defaultValue={busca}
          aria-label="Buscar consultório"
          placeholder="Buscar por consultório, dono, e-mail ou telefone"
          className="min-w-60 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2"
        />
        {filter ? <input type="hidden" name="situacao" value={filter} /> : null}
        <Button variant="secondary">Buscar</Button>
      </form>
      <nav aria-label="Filtrar por situação" className="flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <Link
            key={f.id}
            href={`/admin/consultorios${qs({ situacao: f.id, busca })}`}
            aria-current={f.id === filter ? "page" : undefined}
            className={`rounded-full border px-3 py-1.5 text-sm font-medium ${
              f.id === filter ? "border-brand bg-brand-soft text-brand-dark" : "border-slate-300 bg-white text-slate-600 hover:bg-slate-50"
            }`}
          >
            {f.label} ({f.id ? found.filter((r) => r.situation.group === f.id).length : found.length})
          </Link>
        ))}
      </nav>
      <Card className="p-0!">
        {rows.length ? (
          <ul className="divide-y divide-slate-100">
            {rows.map((r) => (
              <ClinicRow key={r.clinic.id} {...r}>
                <div className="text-xs text-slate-500 sm:w-56">
                  <div>
                    {count(r.clinic.patients, "paciente")} · {count(r.clinic.appointments_30d, "consulta")} em 30 dias
                  </div>
                  <div>
                    {r.clinic.last_activity_at
                      ? `Último uso em ${formatDateBR(dateInTz(new Date(r.clinic.last_activity_at), ADMIN_TZ))}`
                      : "Ainda não usou"}
                  </div>
                </div>
              </ClinicRow>
            ))}
          </ul>
        ) : (
          <Empty>{busca || filter ? "Nenhum consultório encontrado com esse filtro." : "Nenhum consultório cadastrado ainda."}</Empty>
        )}
      </Card>
    </>
  );
}
