"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { useFormStatus } from "react-dom";
import { signIn } from "@/app/(auth)/actions";

const field =
  "min-h-11 w-full rounded-lg border border-white bg-white px-3 text-base text-tinta placeholder:text-slate-500 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-cera md:w-52 md:text-sm";

/** Área do assinante no topo da página: formulário aberto no computador e atrás de um botão no celular. */
export function SubscriberBar() {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <section aria-label="Área do assinante" className="bg-jaleco text-white">
      <div className="mx-auto max-w-6xl px-5 py-2.5 sm:px-8 md:flex md:items-center md:justify-between md:gap-6">
        <div className="flex items-center justify-between gap-4">
          <p className="font-display text-lg font-bold">Área do assinante</p>
          <button
            type="button"
            onClick={() => setOpen(!open)}
            aria-expanded={open}
            aria-controls={id}
            className="min-h-11 rounded-lg bg-cera px-5 font-bold text-tinta focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-white md:hidden"
          >
            {open ? "Fechar" : "Entrar"}
          </button>
        </div>
        <form
          id={id}
          action={signIn}
          className={`${open ? "grid" : "hidden"} gap-3 pt-3 pb-3 md:flex md:flex-wrap md:items-center md:justify-end md:py-0`}
        >
          <input type="hidden" name="next" value="/app" />
          <label>
            <span className="mb-1 block text-sm font-semibold md:sr-only">E-mail</span>
            <input name="email" type="email" autoComplete="email" placeholder="Seu e-mail" required className={field} />
          </label>
          <label>
            <span className="mb-1 block text-sm font-semibold md:sr-only">Senha</span>
            <input name="password" type="password" autoComplete="current-password" placeholder="Sua senha" required className={field} />
          </label>
          <Submit />
          <Link
            href="/esqueci-senha"
            className="inline-flex min-h-11 items-center justify-center text-sm underline underline-offset-4 focus-visible:outline-3 focus-visible:outline-white"
          >
            Esqueci minha senha
          </Link>
        </form>
      </div>
    </section>
  );
}

function Submit() {
  const { pending } = useFormStatus();
  return (
    <button
      disabled={pending}
      className="min-h-11 rounded-lg bg-cera px-5 font-bold text-tinta transition-colors hover:bg-white focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-white disabled:opacity-70"
    >
      {pending ? "Entrando..." : "Entrar"}
    </button>
  );
}
