import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Button, Card, Logo, Skeleton } from "@/components/ui";
import { LEGAL } from "@/components/legal";
import { getChosenClinic } from "@/lib/session";
import { switchClinic } from "../app/actions";

const REASONS = {
  blocked: "O acesso deste consultório está suspenso.",
  trial_over: "O período de teste deste consultório terminou.",
  overdue: "O acesso foi suspenso porque a mensalidade está em atraso.",
};

export default function SuspensoPage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-6 px-6 py-12">
      <div className="flex justify-center">
        <Logo />
      </div>
      <Suspense fallback={<Skeleton className="h-48" />}>
        <Message />
      </Suspense>
    </main>
  );
}

async function Message() {
  const { memberships, active } = await getChosenClinic();
  if (!active) redirect("/onboarding");
  if (active.access.ok) redirect("/app");
  const others = memberships.filter((m) => m.clinicId !== active.clinicId && m.access.ok);

  return (
    <Card className="space-y-4">
      <h1 className="text-xl font-semibold">{active.clinicName}</h1>
      <p className="text-slate-700">{REASONS[active.access.reason]}</p>
      <p className="text-sm text-slate-600">
        Seus dados continuam guardados. Para liberar o acesso, fale com a gente pelo e-mail{" "}
        <strong>{LEGAL.email}</strong>.
      </p>
      {others.length > 0 ? (
        <form action={switchClinic} className="flex gap-2">
          <select name="clinic_id" className="flex-1 rounded-lg border border-slate-300 bg-white px-2 py-2 text-sm" aria-label="Outro consultório">
            {others.map((m) => (
              <option key={m.clinicId} value={m.clinicId}>
                {m.clinicName}
              </option>
            ))}
          </select>
          <Button variant="secondary">Abrir outro consultório</Button>
        </form>
      ) : null}
      <form action="/auth/sair" method="post">
        <Button variant="secondary" className="w-full">
          Sair
        </Button>
      </form>
    </Card>
  );
}
