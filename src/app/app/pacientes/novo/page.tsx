import { Suspense } from "react";
import { Alert, Button, Card } from "@/components/ui";
import { sp } from "@/lib/form";
import { messageFor } from "@/lib/messages";
import { createPatient } from "../actions";
import { PatientFields } from "../fields";

export default function NovoPacientePage({ searchParams }: PageProps<"/app/pacientes/novo">) {
  return (
    <div className="max-w-xl space-y-6">
      <h1 className="text-2xl font-bold">Novo paciente</h1>
      <Card>
        <form action={createPatient} className="space-y-4">
          <Suspense fallback={null}>
            <Error searchParams={searchParams} />
          </Suspense>
          <PatientFields />
          <Button type="submit">Cadastrar</Button>
        </form>
      </Card>
    </div>
  );
}

async function Error({ searchParams }: { searchParams: PageProps<"/app/pacientes/novo">["searchParams"] }) {
  const erro = messageFor(sp((await searchParams).erro));
  return erro ? <Alert>{erro}</Alert> : null;
}

