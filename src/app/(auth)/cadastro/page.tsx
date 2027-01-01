import Link from "next/link";
import { Suspense } from "react";
import { Alert, Button, Card, Field, Skeleton } from "@/components/ui";
import { OFFER } from "@/lib/offer";
import { messageFor } from "@/lib/messages";
import { safeNext } from "@/lib/redirect";
import { signUp } from "../actions";

export default function CadastroPage({ searchParams }: PageProps<"/cadastro">) {
  return (
    <Card>
      <h1 className="mb-1 text-xl font-semibold">Criar conta</h1>
      <p className="mb-4 text-sm text-slate-600">
        Use seu e-mail profissional. Se você recebeu um convite, use o e-mail convidado.
      </p>
      <Suspense fallback={<Skeleton className="h-80" />}>
        <SignUpForm searchParams={searchParams} />
      </Suspense>
    </Card>
  );
}

async function SignUpForm({ searchParams }: { searchParams: PageProps<"/cadastro">["searchParams"] }) {
  const sp = await searchParams;
  const erro = messageFor(typeof sp.erro === "string" ? sp.erro : null);
  const next = safeNext(typeof sp.next === "string" ? sp.next : null, "/onboarding");
  const email = typeof sp.email === "string" ? sp.email : "";

  // Quem foi convidado ou já comprou não está começando um teste.
  const trial = !next.startsWith("/convite/") && sp.compra !== "1";

  return (
    <form action={signUp} className="space-y-4">
      {trial ? (
        <p className="rounded-lg bg-brand-soft p-3 text-sm leading-relaxed">
          <strong>{OFFER.trialDays} dias grátis, tudo liberado, sem cartão.</strong> Depois do teste, nada é cobrado
          automaticamente.
        </p>
      ) : null}
      {erro ? <Alert>{erro}</Alert> : null}
      <input type="hidden" name="next" value={next} />
      <Field label="E-mail" name="email" type="email" autoComplete="email" defaultValue={email} required />
      <Field
        label="Senha"
        name="password"
        type="password"
        autoComplete="new-password"
        minLength={8}
        hint="Mínimo de 8 caracteres."
        required
      />
      <Field label="Confirmar senha" name="confirm" type="password" autoComplete="new-password" required />
      <label className="flex items-start gap-2 text-sm text-slate-600">
        <input type="checkbox" name="aceite" required className="mt-0.5 h-4 w-4" />
        <span>
          Li e aceito os{" "}
          <Link href="/termos" target="_blank" className="text-brand underline">
            termos de uso
          </Link>{" "}
          e a{" "}
          <Link href="/privacidade" target="_blank" className="text-brand underline">
            política de privacidade
          </Link>
          .
        </span>
      </label>
      <Button type="submit" className="w-full">
        Criar conta
      </Button>
      <p className="text-center text-sm text-slate-600">
        Já tem conta?{" "}
        <Link className="font-medium text-brand hover:underline" href={`/entrar?next=${encodeURIComponent(next)}`}>
          Entrar
        </Link>
      </p>
    </form>
  );
}
