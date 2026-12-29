import Link from "next/link";
import { Suspense } from "react";
import { Notice } from "@/components/clinical";
import { Skeleton } from "@/components/ui";
import { isManager } from "@/lib/roles";
import { PlanEditor } from "../editor";
import { loadEditor } from "../load";

export const metadata = { title: "Novo plano de tratamento · Agenda do Dente" };

export default function NovoPlanoPage(props: PageProps<"/app/pacientes/[id]/planos/novo">) {
  return (
    <div className="max-w-4xl space-y-6">
      <Suspense fallback={<Skeleton className="h-96" />}>
        <NewPlan {...props} />
      </Suspense>
    </div>
  );
}

async function NewPlan({ params }: PageProps<"/app/pacientes/[id]/planos/novo">) {
  const { id } = await params;
  const { patient, active, procedures, dentists, clinicDentists, before, startDeciduous } = await loadEditor(id);
  return (
    <>
      <div>
        <Link href={`/app/pacientes/${id}/prontuario`} className="text-sm text-brand hover:underline">
          ‹ Prontuário de {patient.full_name}
        </Link>
        <h1 className="mt-1 text-2xl font-bold">Novo plano de tratamento</h1>
      </div>
      {procedures.length === 0 || procedures.every((p) => p.price_cents === null) ? (
        <Notice>
          A tabela de procedimentos ainda não tem valores, então você precisa digitar o preço de cada etapa.{" "}
          {isManager(active.role) ? (
            <Link href="/app/configuracoes#procedimentos-e-valores" className="font-semibold underline">
              Preencher a tabela em Configurações
            </Link>
          ) : (
            "Peça ao dono(a) ou administrador(a) para preencher em Configurações."
          )}
        </Notice>
      ) : null}
      <PlanEditor
        patientId={id}
        patientName={patient.full_name}
        procedures={procedures}
        writers={dentists}
        dentists={clinicDentists}
        before={before}
        startDeciduous={startDeciduous}
      />
    </>
  );
}
