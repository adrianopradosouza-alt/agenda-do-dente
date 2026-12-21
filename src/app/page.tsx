import Link from "next/link";
import { ButtonLink, Logo } from "@/components/ui";

export default function Home() {
  return (
    <main className="mx-auto flex min-h-screen max-w-5xl flex-col px-6">
      <header className="flex items-center justify-between py-6">
        <Logo />
        <ButtonLink href="/entrar" variant="secondary">
          Entrar
        </ButtonLink>
      </header>
      <section className="flex flex-1 flex-col justify-center gap-6 pb-24">
        <h1 className="max-w-2xl text-4xl font-bold tracking-tight text-slate-900 sm:text-5xl">
          A agenda do seu consultório, simples e organizada.
        </h1>
        <p className="max-w-xl text-lg text-slate-600">
          Marque, remarque e acompanhe consultas de todos os dentistas em um só lugar. Feito para
          pequenos consultórios odontológicos.
        </p>
        <div className="flex gap-3">
          <ButtonLink href="/cadastro">Criar conta grátis</ButtonLink>
          <ButtonLink href="/entrar" variant="secondary">
            Já tenho conta
          </ButtonLink>
        </div>
      </section>
      <footer className="flex gap-4 border-t border-slate-200 py-6 text-sm text-slate-500">
        <Link href="/termos" className="hover:underline">Termos de uso</Link>
        <Link href="/privacidade" className="hover:underline">Privacidade</Link>
        <Link href="/contrato-de-dados" className="hover:underline">Contrato de dados</Link>
      </footer>
    </main>
  );
}
