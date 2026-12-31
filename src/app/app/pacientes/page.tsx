import Link from "next/link";
import { Suspense } from "react";
import { Alert, Button, ButtonLink, Card, Skeleton } from "@/components/ui";
import { formatPhone } from "@/lib/agenda";
import { namePattern, searchTerm, sp } from "@/lib/form";
import { requireClinic } from "@/lib/session";
import { formatDateBR } from "@/lib/time";

export default function PacientesPage({ searchParams }: PageProps<"/app/pacientes">) {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-bold">Pacientes</h1>
        <ButtonLink href="/app/pacientes/novo">Novo paciente</ButtonLink>
      </div>
      <Suspense fallback={<Skeleton className="h-64" />}>
        <List searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function List({ searchParams }: { searchParams: PageProps<"/app/pacientes">["searchParams"] }) {
  const params = await searchParams;
  const busca = (sp(params.busca) ?? "").trim();
  const arquivados = sp(params.arquivados) === "1";
  const { supabase, active } = await requireClinic();

  let query = supabase
    .from("patients")
    .select("id, full_name, phone, birth_date, archived_at")
    .eq("clinic_id", active.clinicId)
    .order("full_name")
    .limit(100);
  query = arquivados ? query.not("archived_at", "is", null) : query.is("archived_at", null);
  const term = searchTerm(busca);
  if (term) {
    const digits = term.replace(/\D/g, "");
    query = digits.length >= 3
      ? query.or(`full_name.imatch."${namePattern(term)}",phone.ilike.%${digits}%`)
      : query.filter("full_name", "imatch", namePattern(term));
  }
  const { data: patients } = await query;

  return (
    <>
      {sp(params.ok) === "excluido" ? (
        <Alert kind="success">Paciente e todas as suas consultas foram excluídos definitivamente.</Alert>
      ) : null}
      <form className="flex flex-wrap gap-2">
        <input
          name="busca"
          defaultValue={busca}
          placeholder="Buscar por nome ou telefone"
          aria-label="Buscar por nome ou telefone"
          className="min-w-60 flex-1 rounded-lg border border-slate-300 px-3 py-2"
        />
        {arquivados ? <input type="hidden" name="arquivados" value="1" /> : null}
        <Button variant="secondary">Buscar</Button>
      </form>
      <Card className="p-0">
        {patients && patients.length > 0 ? (
          <ul className="divide-y divide-slate-100">
            {patients.map((p) => (
              <li key={p.id}>
                <Link href={`/app/pacientes/${p.id}`} className="flex flex-wrap justify-between gap-2 px-6 py-3 hover:bg-slate-50">
                  <span className="font-medium">{p.full_name}</span>
                  <span className="text-sm text-slate-500">
                    {[formatPhone(p.phone), p.birth_date ? formatDateBR(p.birth_date) : null].filter(Boolean).join(" · ")}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="px-6 py-8 text-center text-sm text-slate-500">
            {busca ? "Nenhum paciente encontrado." : "Nenhum paciente cadastrado ainda."}
          </p>
        )}
      </Card>
      <Link
        href={arquivados ? "/app/pacientes" : "/app/pacientes?arquivados=1"}
        className="text-sm text-slate-500 hover:underline"
      >
        {arquivados ? "Ver pacientes ativos" : "Ver pacientes arquivados"}
      </Link>
    </>
  );
}
