import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ConfirmForm } from "@/components/confirm";
import { Alert, Button, Card, Skeleton } from "@/components/ui";
import { sp } from "@/lib/form";
import { messageFor } from "@/lib/messages";
import { isManager } from "@/lib/roles";
import { requireClinic } from "@/lib/session";
import { createDentist } from "../actions";
import { DentistFields } from "../fields";

export default function NovoDentistaPage({ searchParams }: PageProps<"/app/dentistas/novo">) {
  return (
    <div className="max-w-xl space-y-6">
      <h1 className="text-2xl font-bold">Novo dentista</h1>
      <Suspense fallback={<Skeleton className="h-80" />}>
        <Form searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Form({ searchParams }: { searchParams: PageProps<"/app/dentistas/novo">["searchParams"] }) {
  const params = await searchParams;
  const { supabase, active } = await requireClinic();
  if (!isManager(active.role)) redirect("/app/dentistas");
  const { data: members } = await supabase
    .from("clinic_members")
    .select("user_id, full_name")
    .eq("clinic_id", active.clinicId)
    .order("full_name");
  const erro = messageFor(sp(params.erro));
  return (
    <Card>
      <ConfirmForm action={createDentist} confirm={{ title: "Cadastrar este dentista?", details: [{ label: "Nome", name: "full_name" }] }} className="space-y-4">
        {erro ? <Alert>{erro}</Alert> : null}
        <DentistFields members={members ?? []} />
        <p className="text-xs text-slate-500">
          O horário de atendimento começa como segunda a sexta, 8h às 12h e 13h às 18h. Você ajusta na
          próxima tela.
        </p>
        <Button type="submit">Cadastrar</Button>
      </ConfirmForm>
    </Card>
  );
}
