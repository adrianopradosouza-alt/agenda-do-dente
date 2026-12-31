import Link from "next/link";
import { Suspense } from "react";
import { Alert, Button, Card, Field, Skeleton } from "@/components/ui";
import { sp } from "@/lib/form";
import { messageFor } from "@/lib/messages";
import { safeNext } from "@/lib/redirect";
import { resendConfirmation } from "../actions";

export const metadata = { title: "Confirme seu e-mail · Agenda do Dente" };

export default function ConfirmarEmailPage({ searchParams }: PageProps<"/confirmar-email">) {
  return (
    <Card>
      <h1 className="mb-4 text-xl font-semibold">Confirme seu e-mail</h1>
      <Suspense fallback={<Skeleton className="h-64" />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </Card>
  );
}

async function Content({ searchParams }: { searchParams: PageProps<"/confirmar-email">["searchParams"] }) {
  const params = await searchParams;
  const email = sp(params.email) ?? "";
  const enviado = sp(params.enviado);
  const next = safeNext(sp(params.next), "/onboarding");
  const erro = messageFor(sp(params.erro));
  const loginHref = `/entrar?${new URLSearchParams({ next, ...(email ? { email } : {}) })}`;

  return (
    <div className="space-y-4">
      {erro ? <Alert>{erro}</Alert> : null}
      {enviado && !erro ? (
        <>
          <Alert kind="success">
            {enviado === "2" ? "Pedido recebido. O novo link vai para " : "Enviamos um link para "}
            <strong className="break-all">{email}</strong>. Abra o e-mail e clique em{" "}
            <strong>Confirmar e-mail</strong> para ativar sua conta.
          </Alert>
          {/* O Supabase não diz se o e-mail já tinha conta, para não revelar quem usa o sistema. */}
          <p className="text-sm text-slate-600">
            Pode levar alguns minutos. Se não chegar, veja a caixa de spam. Se você já tinha uma conta
            com este e-mail, nenhum link será enviado: é só entrar.
          </p>
        </>
      ) : null}

      <form action={resendConfirmation} className="space-y-4">
        <input type="hidden" name="next" value={next} />
        <Field label="E-mail" name="email" type="email" autoComplete="email" defaultValue={email} required />
        <Button type="submit" variant={enviado && !erro ? "secondary" : undefined} className="w-full">
          Enviar novo link
        </Button>
      </form>
      <p className="text-center text-sm text-slate-600">
        Já confirmou?{" "}
        <Link className="font-medium text-brand hover:underline" href={loginHref}>
          Entrar
        </Link>
      </p>
    </div>
  );
}
