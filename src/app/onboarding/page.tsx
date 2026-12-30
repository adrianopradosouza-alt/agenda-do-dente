import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Alert, Button, Card, Field, Logo, Skeleton } from "@/components/ui";
import { messageFor } from "@/lib/messages";
import { getMemberships } from "@/lib/session";
import { createClinic } from "./actions";

export default function OnboardingPage({ searchParams }: PageProps<"/onboarding">) {
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-6 px-6 py-12">
      <div className="flex justify-center">
        <Logo className="h-11" />
      </div>
      <Card>
        <h1 className="mb-1 text-xl font-semibold">Cadastre seu consultório</h1>
        <p className="mb-4 text-sm text-slate-600">
          Você será o dono do consultório e poderá convidar dentistas e a recepção depois.
        </p>
        <Suspense fallback={<Skeleton className="h-56" />}>
          <ClinicForm searchParams={searchParams} />
        </Suspense>
      </Card>
    </main>
  );
}

async function ClinicForm({ searchParams }: { searchParams: PageProps<"/onboarding">["searchParams"] }) {
  const sp = await searchParams;
  if ((await getMemberships()).length > 0) redirect("/app");
  const erro = messageFor(typeof sp.erro === "string" ? sp.erro : null);
  return (
    <form action={createClinic} className="space-y-4">
      {erro ? <Alert>{erro}</Alert> : null}
      <Field label="Nome do consultório" name="clinic_name" placeholder="Ex.: Clínica Sorriso" minLength={2} required />
      <Field label="Seu nome" name="full_name" placeholder="Ex.: Dra. Ana Souza" required />
      <label className="flex items-center gap-2 text-sm text-slate-700">
        <input type="checkbox" name="is_dentist" defaultChecked className="h-4 w-4" />
        Eu também atendo como dentista
      </label>
      <label className="flex items-start gap-2 text-sm text-slate-700">
        <input type="checkbox" name="aceite_dpa" required className="mt-0.5 h-4 w-4" />
        <span>
          Como responsável pelo consultório, aceito o{" "}
          <a href="/contrato-de-dados" target="_blank" className="text-brand underline">
            contrato de tratamento de dados
          </a>{" "}
          dos pacientes.
        </span>
      </label>
      <Button type="submit" className="w-full">
        Criar consultório
      </Button>
    </form>
  );
}
