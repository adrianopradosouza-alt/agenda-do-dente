import Link from "next/link";
import { Suspense } from "react";
import { Alert, Button, Card, Field, Skeleton } from "@/components/ui";
import { messageFor } from "@/lib/messages";
import { safeNext } from "@/lib/redirect";
import { signIn } from "../actions";

export default function EntrarPage({ searchParams }: PageProps<"/entrar">) {
  return (
    <Card>
      <h1 className="mb-4 text-xl font-semibold">Entrar</h1>
      <Suspense fallback={<Skeleton className="h-64" />}>
        <LoginForm searchParams={searchParams} />
      </Suspense>
    </Card>
  );
}

async function LoginForm({ searchParams }: { searchParams: PageProps<"/entrar">["searchParams"] }) {
  const sp = await searchParams;
  const erro = messageFor(typeof sp.erro === "string" ? sp.erro : null);
  const next = safeNext(typeof sp.next === "string" ? sp.next : null);
  const email = typeof sp.email === "string" ? sp.email : "";

  return (
    <form action={signIn} className="space-y-4">
      {sp.aviso === "email_confirmado" ? (
        <Alert kind="success">
          E-mail confirmado! Agora entre com a senha que você criou. Se ela não funcionar, use “Esqueci
          minha senha”.
        </Alert>
      ) : null}
      {erro ? <Alert>{erro}</Alert> : null}
      <input type="hidden" name="next" value={next} />
      <Field label="E-mail" name="email" type="email" autoComplete="email" defaultValue={email} required />
      <Field label="Senha" name="password" type="password" autoComplete="current-password" required />
      <div className="-mt-2 text-right text-sm">
        <Link className="text-brand hover:underline" href={`/esqueci-senha${email ? `?email=${encodeURIComponent(email)}` : ""}`}>
          Esqueci minha senha
        </Link>
      </div>
      <Button type="submit" className="w-full">
        Entrar
      </Button>
      <p className="text-center text-sm text-slate-600">
        Não tem conta?{" "}
        <Link className="font-medium text-brand hover:underline" href={`/cadastro?next=${encodeURIComponent(next)}`}>
          Cadastre-se
        </Link>
      </p>
      <p className="text-center text-sm text-slate-600">
        Comprou pela Hotmart?{" "}
        <Link className="font-medium text-brand hover:underline" href="/comprei">
          Veja como começar
        </Link>
      </p>
    </form>
  );
}
