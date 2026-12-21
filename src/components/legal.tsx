import type { ReactNode } from "react";
import { Logo } from "@/components/ui";

/** Dados da empresa: preencha antes de vender o sistema. */
export const LEGAL = {
  empresa: "[NOME DA EMPRESA]",
  cnpj: "[CNPJ]",
  email: "[E-MAIL DE CONTATO]",
  atualizado: "21 de dezembro de 2026",
};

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
