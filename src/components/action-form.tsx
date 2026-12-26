"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent, type ReactNode } from "react";
import { Alert, Button } from "@/components/ui";

export type ActionResult = { error: string } | void;

/**
 * Formulário que mantém o que foi digitado quando o servidor recusa o envio.
 * Usado no prontuário, onde perder um texto longo seria grave.
 */
export function ActionForm(props: Props) {
  // O Next guarda a página anterior com os campos preenchidos. A chave muda a cada nova visita,
  // então "Nova receita" sempre abre em branco, sem dados da receita anterior.
  const { bfcacheId } = useRouter();
  return <Form key={bfcacheId} {...props} />;
}

type Props = {
  action: (form: FormData) => Promise<ActionResult>;
  submitLabel: string;
  pendingLabel?: string;
  className?: string;
  children: ReactNode;
};

function Form({
  action,
  submitLabel,
  pendingLabel = "Salvando...",
  className = "space-y-4",
  children,
}: Props) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    setError(null);
    startTransition(async () => {
      try {
        const result = await action(data);
        if (result?.error) setError(result.error);
        else form.reset();
      } catch (err) {
        // O redirecionamento do Next passa por aqui e precisa seguir adiante.
        if (err && typeof err === "object" && "digest" in err && String(err.digest).startsWith("NEXT_")) throw err;
        setError("Não foi possível salvar. Verifique sua conexão e tente de novo. O texto continua aqui.");
      }
    });
  }

  return (
    <form onSubmit={submit} className={className}>
      {children}
      {error ? <Alert>{error}</Alert> : null}
      <Button type="submit" disabled={pending}>
        {pending ? pendingLabel : submitLabel}
      </Button>
    </form>
  );
}
