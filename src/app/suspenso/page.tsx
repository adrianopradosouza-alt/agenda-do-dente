import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ExportButtons } from "@/components/export-buttons";
import { Button, ButtonLink, Card, Logo, Skeleton } from "@/components/ui";
import { LEGAL } from "@/components/legal";
import { isManager } from "@/lib/roles";
import { getActiveClinic, requireClinic } from "@/lib/session";

const REASONS = {
  blocked: "O acesso deste consultório está suspenso.",
  trial_over: "O período de teste deste consultório terminou.",
  overdue: "O acesso foi suspenso porque a assinatura está em atraso.",
};

export default function SuspensoPage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-6 px-6 py-12">
      <div className="flex justify-center">
        <Logo className="h-11" />
      </div>
      <Suspense fallback={<Skeleton className="h-48" />}>
        <Message />
      </Suspense>
    </main>
  );
}

async function Message() {
  const active = await getActiveClinic();
  if (!active) redirect("/onboarding");
  if (active.access.ok) redirect("/app");

  return (
    <Card className="space-y-4">
      <h1 className="text-xl font-semibold">{active.clinicName}</h1>
      <p className="text-slate-700">{REASONS[active.access.reason]}</p>
      <p className="text-sm text-slate-600">
        Seus dados continuam guardados. Para liberar o acesso, fale com a gente pelo e-mail{" "}
        <strong>{LEGAL.email}</strong>.
      </p>
      {isManager(active.role) ? (
        <ButtonLink href="/assinatura" className="w-full">
          Assinar ou informar pagamento
        </ButtonLink>
      ) : null}
      {isManager(active.role) ? (
        <div className="space-y-3 border-t border-slate-200 pt-4">
          <p className="text-sm text-slate-600">
            Você ainda pode baixar uma cópia de tudo. A lei exige guardar os prontuários por 20 anos a partir do último
            registro.
          </p>
          <div className="flex flex-wrap gap-2">
            <ExportButtons ctx={await requireClinic({ allowSuspended: true })} />
          </div>
        </div>
      ) : null}
      <form action="/auth/sair" method="post">
        <Button variant="secondary" className="w-full">
          Sair
        </Button>
      </form>
    </Card>
  );
}
