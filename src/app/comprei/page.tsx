import type { Metadata } from "next";
import { LEGAL } from "@/components/legal";
import { ButtonLink, Card, Logo } from "@/components/ui";

export const metadata: Metadata = { title: "Obrigado pela compra · Agenda do Dente", robots: { index: false } };

/** Página de obrigado da Hotmart: quem acabou de comprar ainda pode não ter conta. */
export default function CompreiPage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-6 px-6 py-12">
      <div className="flex justify-center">
        <Logo className="h-11" />
      </div>
      <Card className="space-y-5">
        <h1 className="text-xl font-semibold">Falta pouco para usar o Agenda do Dente</h1>
        <ol className="list-decimal space-y-3 pl-5 text-slate-700">
          <li>
            Crie sua conta com o <strong>mesmo e-mail da compra</strong>.
          </li>
          <li>Abra o link de confirmação que chega nesse e-mail e entre com a sua senha.</li>
          <li>Dê o nome do consultório. Com o pagamento confirmado, o acesso de 1 ano já vem liberado.</li>
        </ol>
        <p className="text-sm text-slate-600">
          Cartão e Pix são confirmados em minutos. Boleto pode levar até 3 dias úteis; enquanto isso, você já usa o período
          de teste.
        </p>
        <ButtonLink href="/cadastro?compra=1" className="w-full">
          Criar minha conta
        </ButtonLink>
        <ButtonLink href="/entrar?next=/assinatura" variant="secondary" className="w-full">
          Já tenho conta
        </ButtonLink>
        <p className="text-sm text-slate-600">
          Precisa de ajuda? Escreva para <strong>{LEGAL.email}</strong>.
        </p>
      </Card>
    </main>
  );
}
