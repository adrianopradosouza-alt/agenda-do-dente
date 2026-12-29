import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui";
import { PlanEditor } from "../../editor";
import { loadEditor } from "../../load";

export const metadata = { title: "Alterar plano de tratamento · Agenda do Dente" };

export default function EditarPlanoPage(props: PageProps<"/app/pacientes/[id]/planos/[plano]/editar">) {
  return (
    <div className="max-w-4xl space-y-6">
      <Suspense fallback={<Skeleton className="h-96" />}>
        <EditPlan {...props} />
      </Suspense>
    </div>
  );
}

async function EditPlan({ params }: PageProps<"/app/pacientes/[id]/planos/[plano]/editar">) {
  const { id, plano } = await params;
  const { patient, plan, items, procedures, dentists, clinicDentists, before, startDeciduous } = await loadEditor(id, plano);
  const back = `/app/pacientes/${id}/planos/${plano}`;
  if (!plan || plan.status === "cancelled") redirect(back);
  return (
    <>
      <div>
        <Link href={back} className="text-sm text-brand hover:underline">
          ‹ Voltar ao plano
        </Link>
        <h1 className="mt-1 text-2xl font-bold">Alterar o plano de {patient.full_name}</h1>
      </div>
      <PlanEditor
        key={plan.edited_at}
        patientId={id}
        patientName={patient.full_name}
        planId={plan.id}
        accepted={plan.version > 0}
        items={items}
        discountCents={plan.discount_cents}
        notes={plan.notes}
        procedures={procedures}
        writers={dentists}
        dentists={clinicDentists}
        before={before}
        startDeciduous={startDeciduous}
      />
    </>
  );
}
