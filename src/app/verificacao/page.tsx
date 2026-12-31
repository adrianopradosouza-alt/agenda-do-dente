import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Card, Logo, Skeleton } from "@/components/ui";
import { adminAccess } from "@/lib/admin";
import { sp } from "@/lib/form";
import { safeNext } from "@/lib/redirect";
import { requireUser } from "@/lib/session";
import { authenticatorOf, needsCode } from "@/lib/two-factor";
import { CodeForm, SetupForm } from "./forms";

/** Segunda etapa da entrada: o código do aplicativo. Fica fora de /admin porque o painel só abre depois dela. */
export default function VerificacaoPage({ searchParams }: PageProps<"/verificacao">) {
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-6 px-6 py-12">
      <div className="flex justify-center">
        <Logo className="h-11" />
      </div>
      <Card className="space-y-4">
        <h1 className="text-xl font-semibold">Verificação em duas etapas</h1>
        <Suspense fallback={<Skeleton className="h-48" />}>
          <Step searchParams={searchParams} />
        </Suspense>
      </Card>
    </main>
  );
}

async function Step({ searchParams }: { searchParams: PageProps<"/verificacao">["searchParams"] }) {
  const next = safeNext(sp((await searchParams).next), "/admin");
  const { supabase, user } = await requireUser();
  const access = await adminAccess(supabase);

  if (access === "ativar") {
    return (
      <>
        <p className="text-sm text-slate-600">
          O painel do administrador agora pede, além da senha, um código que muda a cada 30 segundos no seu celular. Instale
          um aplicativo autenticador, como Google Authenticator ou Microsoft Authenticator, e comece.
        </p>
        <SetupForm next={next} />
        <Back />
      </>
    );
  }
  // Nada a pedir: o código está em dia ou a conta não usa a segunda etapa.
  if (!authenticatorOf(user) || (access !== "codigo" && !(await needsCode()))) redirect(next);

  return (
    <>
      <p className="text-sm text-slate-600">
        Abra o aplicativo autenticador no celular e digite o código do <strong>Agenda do Dente</strong>.
      </p>
      <CodeForm next={next} />
      <Back />
    </>
  );
}

function Back() {
  return (
    <p className="text-center text-sm">
      <Link href="/app" className="text-brand hover:underline">
        Voltar à agenda
      </Link>
    </p>
  );
}
