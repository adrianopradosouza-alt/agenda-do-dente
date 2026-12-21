import Link from "next/link";
import { Suspense } from "react";
import { Alert, Button, Card, Field, Skeleton } from "@/components/ui";
import { sp } from "@/lib/form";
import { messageFor } from "@/lib/messages";
import { requestPasswordReset } from "../actions";

export default function EsqueciSenhaPage({ searchParams }: PageProps<"/esqueci-senha">) {
  return (
    <Card>
      <h1 className="mb-1 text-xl font-semibold">Esqueci minha senha</h1>
      <p className="mb-4 text-sm text-slate-600">Enviaremos um link para você criar uma senha nova.</p>
      <Suspense fallback={<Skeleton className="h-40" />}>
        <Form searchParams={searchParams} />
      </Suspense>
    </Card>
  );
}

async function Form({ searchParams }: { searchParams: PageProps<"/esqueci-senha">["searchParams"] }) {
  const params = await searchParams;
  const email = sp(params.email) ?? "";
  const erro = messageFor(sp(params.erro));
  if (sp(params.enviado)) {
    return (
      <div className="space-y-4">
        <Alert kind="success">
          Se existir uma conta com <strong>{email}</strong>, você vai receber um e-mail com o link em
          alguns minutos. Confira também a caixa de spam.
        </Alert>
        <Link href="/entrar" className="text-sm text-brand hover:underline">
          Voltar para o login
        </Link>
      </div>
    );
  }
  return (
    <form action={requestPasswordReset} className="space-y-4">
      {erro ? <Alert>{erro}</Alert> : null}
      <Field label="E-mail" name="email" type="email" autoComplete="email" defaultValue={email} required />
      <Button type="submit" className="w-full">
        Enviar link
      </Button>
      <p className="text-center text-sm">
        <Link href="/entrar" className="text-brand hover:underline">
          Voltar para o login
        </Link>
      </p>
    </form>
  );
}
