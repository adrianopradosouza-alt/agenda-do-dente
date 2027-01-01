import type { Metadata } from "next";
import Link from "next/link";
import { ButtonLink, Logo } from "@/components/ui";
import { OFFER } from "@/lib/offer";

export const metadata: Metadata = { title: "Página não encontrada · Agenda do Dente" };

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-6 px-6 py-12">
      <Logo className="h-11 self-start" />
      <div>
        <h1 className="text-3xl font-bold">Página não encontrada</h1>
        <p className="mt-3 leading-relaxed text-slate-600">
          O endereço pode ter sido digitado errado, ou a página mudou de lugar.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <ButtonLink href="/">Ir para a página inicial</ButtonLink>
        <Link href="/cadastro" className="inline-flex min-h-11 items-center font-medium text-brand underline underline-offset-4">
          Testar {OFFER.trialDays} dias grátis
        </Link>
      </div>
    </main>
  );
}
