import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Alert, Button, Card, Field, Skeleton } from "@/components/ui";
import { messageFor } from "@/lib/messages";
import { isManager } from "@/lib/roles";
import { requireClinic } from "@/lib/session";
import { updateClinic } from "./actions";

export default function ConsultorioPage({ searchParams }: PageProps<"/app/consultorio">) {
  return (
    <div className="max-w-xl space-y-6">
      <h1 className="text-2xl font-bold">Dados do consultório</h1>
      <Suspense fallback={<Skeleton className="h-56" />}>
        <ClinicForm searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function ClinicForm({ searchParams }: { searchParams: PageProps<"/app/consultorio">["searchParams"] }) {
  const sp = await searchParams;
  const { supabase, active } = await requireClinic();
  if (!isManager(active.role)) redirect("/app");
  const { data: clinic } = await supabase
    .from("clinics")
    .select("name, phone")
    .eq("id", active.clinicId)
    .single();
  const erro = messageFor(typeof sp.erro === "string" ? sp.erro : null);

  return (
    <Card>
      <form action={updateClinic} className="space-y-4">
        {erro ? <Alert>{erro}</Alert> : null}
        {sp.ok ? <Alert kind="success">Dados salvos.</Alert> : null}
        <Field label="Nome" name="name" defaultValue={clinic?.name ?? ""} minLength={2} required />
        <Field label="Telefone" name="phone" type="tel" defaultValue={clinic?.phone ?? ""} />
        <Button type="submit">Salvar</Button>
      </form>
    </Card>
  );
}
