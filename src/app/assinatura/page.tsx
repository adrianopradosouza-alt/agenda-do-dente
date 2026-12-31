import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { LEGAL } from "@/components/legal";
import { Alert, Button, ButtonLink, Card, Field, Logo, Skeleton } from "@/components/ui";
import { sp } from "@/lib/form";
import { messageFor } from "@/lib/messages";
import { OFFER, installmentsText, reais, yearlyCheckout } from "@/lib/offer";
import { isManager } from "@/lib/roles";
import { getActiveClinic, requireUser } from "@/lib/session";
import { claimPurchase } from "./actions";

export const metadata: Metadata = { title: "Assinatura · Agenda do Dente" };

/** Fica fora de /app porque também serve a quem está com o acesso suspenso. */
export default function AssinaturaPage({ searchParams }: PageProps<"/assinatura">) {
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-6 px-6 py-12">
      <div className="flex justify-center">
        <Logo className="h-11" />
      </div>
      <Suspense fallback={<Skeleton className="h-96" />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Content({ searchParams }: { searchParams: PageProps<"/assinatura">["searchParams"] }) {
  const [params, { user }, active] = await Promise.all([searchParams, requireUser(), getActiveClinic()]);
  if (!active) redirect("/onboarding");
  const erro = messageFor(sp(params.erro));
  const checkout = yearlyCheckout(user.email);

  return (
    <Card className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-xl font-semibold">Assinatura</h1>
        <p className="text-sm text-slate-600">{active.clinicName}</p>
      </div>
      {params.ok ? <Alert kind="success">Compra confirmada. O acesso do consultório está liberado.</Alert> : null}
      {erro ? <Alert>{erro}</Alert> : null}
      {!params.ok && active.access.ok && active.access.warning ? <p className="text-sm text-slate-700">{active.access.warning}</p> : null}

      {params.ok ? null : !isManager(active.role) ? (
        <p className="text-sm text-slate-600">A assinatura é feita pelo dono(a) ou administrador(a) do consultório.</p>
      ) : (
        <>
          {checkout ? (
            <section className="space-y-3">
              <h2 className="font-semibold">Plano anual: {reais(OFFER.yearlyPrice)} à vista</h2>
              <p className="text-sm text-slate-600">
                Ou {installmentsText()}. O pagamento é feito na Hotmart. Use lá o e-mail{" "}
                <strong>{user.email}</strong> e o acesso é liberado sozinho depois que o pagamento for confirmado. No boleto, isso pode levar até 3 dias úteis.
              </p>
              <a
                href={checkout}
                className="inline-flex w-full items-center justify-center rounded-lg bg-brand px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-dark"
              >
                Assinar pela Hotmart
              </a>
            </section>
          ) : null}
          <section className="space-y-3">
            <h2 className="font-semibold">Já paguei com outro e-mail</h2>
            <p className="text-sm text-slate-600">
              Informe o e-mail usado na compra e o código da transação, que começa com HP e está no e-mail da Hotmart.
            </p>
            <form action={claimPurchase} className="space-y-4">
              <Field label="E-mail da compra" name="email" type="email" required />
              <Field label="Código da transação" name="transaction" placeholder="HP0000000000" maxLength={60} required />
              <Button variant="secondary" className="w-full">
                Liberar acesso
              </Button>
            </form>
          </section>
        </>
      )}
      <p className="border-t border-slate-200 pt-4 text-sm text-slate-600">
        Precisa de ajuda? Escreva para <strong>{LEGAL.email}</strong>.
      </p>
      {active.access.ok ? (
        <ButtonLink href="/app" variant="secondary" className="w-full">
          Ir para a agenda
        </ButtonLink>
      ) : null}
    </Card>
  );
}
