import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Alert, Button, Card, Field, Skeleton } from "@/components/ui";
import { sp } from "@/lib/form";
import { messageFor } from "@/lib/messages";
import { needsCode } from "@/lib/two-factor";
import { setNewPassword } from "../actions";

export default function NovaSenhaPage({ searchParams }: PageProps<"/nova-senha">) {
  return (
    <Card>
      <h1 className="mb-4 text-xl font-semibold">Criar nova senha</h1>
      <Suspense fallback={<Skeleton className="h-48" />}>
        <Form searchParams={searchParams} />
      </Suspense>
    </Card>
  );
}

async function Form({ searchParams }: { searchParams: PageProps<"/nova-senha">["searchParams"] }) {
  // Quem tem verificação em duas etapas digita o código antes, para não preencher a senha à toa.
  if (await needsCode()) redirect("/verificacao?next=/nova-senha");
  const erro = messageFor(sp((await searchParams).erro));
  return (
    <form action={setNewPassword} className="space-y-4">
      {erro ? <Alert>{erro}</Alert> : null}
      <Field label="Nova senha" name="password" type="password" autoComplete="new-password" minLength={8} hint="Mínimo de 8 caracteres." required />
      <Field label="Confirmar nova senha" name="confirm" type="password" autoComplete="new-password" required />
      <Button type="submit" className="w-full">
        Salvar senha
      </Button>
    </form>
  );
}
