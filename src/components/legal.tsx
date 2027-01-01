import type { ReactNode } from "react";
import { Logo } from "@/components/ui";

/** Dados da empresa, usados nos termos e no rodapé da página de vendas. */
export const LEGAL = {
  empresa: "Adriano Prado Consultoria LTDA",
  documento: "CNPJ 52.968.433/0001-39",
  email: "adriano.prado.souza@gmail.com",
  cidade: "Curitiba/PR",
  responsavel: "Adriano Prado",
  /** Dia em que o texto mudou de verdade, no horário de Brasília. Nunca uma data futura. */
  atualizado: "31 de dezembro de 2026",
  /**
   * Código do aceite, que não aparece nas páginas. Troque por um valor nunca usado só quando o texto mudar: todos
   * recebem um aviso no sistema e aceitam de novo. Corrigir só a data acima não muda a versão.
   */
  versao: "2027-01-03",
};

/** Empresas que tratam dados em nome do Agenda do Dente (suboperadores). */
export const SUBPROCESSORS = [
  { name: "Supabase Inc.", what: "Banco de dados, login e armazenamento de arquivos", where: "dados no Brasil, em São Paulo; empresa dos Estados Unidos" },
  { name: "Vercel Inc.", what: "Hospedagem do site e processamento das páginas", where: "Brasil, em São Paulo, e Estados Unidos" },
  { name: "Brevo (Sendinblue SAS)", what: "Envio de e-mails de confirmação e senha", where: "União Europeia" },
  { name: "GitHub Inc.", what: "Preparo diário das cópias de segurança", where: "Estados Unidos" },
  { name: "Cloudflare, Inc.", what: "Guarda das cópias de segurança, criptografadas", where: "Estados Unidos" },
];

export function LegalPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="mx-auto max-w-3xl px-6 py-10">
      <Logo />
      <h1 className="mt-8 text-3xl font-bold">{title}</h1>
      <p className="mt-1 text-sm text-slate-500">Última atualização: {LEGAL.atualizado}</p>
      <div className="mt-8 space-y-4 leading-relaxed text-slate-700 [&_h2]:mt-8 [&_h2]:text-lg [&_h2]:font-semibold [&_h2]:text-slate-900 [&_li]:ml-5 [&_li]:list-disc">
        {children}
      </div>
    </main>
  );
}
