"use client";

import { useActionState } from "react";
import { Alert, Button, Field } from "@/components/ui";
import { checkCode, startSetup } from "./actions";

export function CodeForm({ next, factorId, submitLabel = "Entrar" }: { next: string; factorId?: string; submitLabel?: string }) {
  const [state, action, pending] = useActionState(checkCode, {});
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="next" value={next} />
      {factorId ? <input type="hidden" name="factor_id" value={factorId} /> : null}
      <Field
        label="Código de 6 números"
        name="code"
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={7}
        autoFocus={!factorId}
        required
      />
      {state.error ? <Alert>{state.error}</Alert> : null}
      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? "Conferindo..." : submitLabel}
      </Button>
    </form>
  );
}

export function SetupForm({ next }: { next: string }) {
  const [{ setup, error }, start, pending] = useActionState(startSetup, {});

  if (!setup) {
    return (
      <form action={start} className="space-y-4">
        {error ? <Alert>{error}</Alert> : null}
        <Button type="submit" className="w-full" disabled={pending}>
          {pending ? "Preparando..." : "Começar"}
        </Button>
      </form>
    );
  }

  return (
    <ol className="space-y-6 text-sm text-slate-700">
      <li className="space-y-3">
        <h2 className="font-semibold text-slate-900">1. Leia o QR code com o aplicativo</h2>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={setup.qr} alt="QR code para o aplicativo autenticador" className="mx-auto h-64 w-64" />
        <p>
          Está no celular?{" "}
          <a href={setup.uri} className="font-medium text-brand hover:underline">
            Abrir no aplicativo
          </a>{" "}
          ou digite nele a chave abaixo.
        </p>
      </li>
      <li className="space-y-2">
        <h2 className="font-semibold text-slate-900">2. Guarde esta chave</h2>
        <code className="block select-all break-all rounded-lg bg-slate-100 px-3 py-2 text-slate-900">{setup.secret}</code>
        <p>
          Se perder o celular, é com ela que você volta a entrar: basta digitá-la no aplicativo do celular novo. Guarde em
          papel ou num gerenciador de senhas, nunca só no celular. Ela não aparece de novo.
        </p>
      </li>
      <li className="space-y-3">
        <h2 className="font-semibold text-slate-900">3. Digite o código que o aplicativo mostra</h2>
        <CodeForm next={next} factorId={setup.factorId} submitLabel="Ativar e entrar" />
      </li>
    </ol>
  );
}
