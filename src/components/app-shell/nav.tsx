"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef, type MouseEvent, type ReactNode } from "react";
import { Icon, type IconName } from "./icons";

export type NavItem = { href: string; label: string; icon: IconName; badge?: number };

/** Telas que ficam fora do endereço do item de menu a que pertencem. */
const SECTION_OF: [prefix: string, href: string][] = [
  ["/app/consultas", "/app"],
  ["/app/documentos", "/app/pacientes"],
];

/** Itens que só ficam marcados no endereço exato, porque os outros ficam dentro deles. */
const ROOTS = ["/app", "/admin"];

function activeHref(pathname: string, items: NavItem[]): string | undefined {
  const under = (prefix: string) => pathname === prefix || pathname.startsWith(`${prefix}/`);
  const mapped = SECTION_OF.find(([prefix]) => under(prefix));
  if (mapped) return mapped[1];
  return items.find((i) => (ROOTS.includes(i.href) ? pathname === i.href : under(i.href)))?.href;
}

export function NavLinks({ items }: { items: NavItem[] }) {
  const current = activeHref(usePathname(), items);
  return (
    <ul className="space-y-1">
      {items.map((item) => {
        const active = item.href === current;
        return (
          <li key={item.href}>
            <Link
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                active ? "bg-brand-soft text-brand-dark" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              }`}
            >
              <Icon name={item.icon} />
              <span className="flex-1">{item.label}</span>
              {item.badge ? (
                <span className="rounded-full bg-red-600 px-1.5 text-xs font-bold leading-5 text-white">
                  {item.badge}
                  <span className="sr-only"> aguardando resposta</span>
                </span>
              ) : null}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/** Menu lateral em telas pequenas: abre por cima da página. */
export function MobileMenu({ children, alert }: { children: ReactNode; alert?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const close = () => ref.current?.close();
  // Fecha ao tocar fora do painel ou ao escolher um item (e, no formulário, ao enviar).
  const onClick = (e: MouseEvent<HTMLDialogElement>) => {
    if (e.target === ref.current || (e.target as Element).closest("a")) close();
  };
  return (
    <>
      <button
        type="button"
        onClick={() => ref.current?.showModal()}
        aria-label={alert ? "Abrir menu (há pedidos aguardando)" : "Abrir menu"}
        className="relative -ml-2 grid h-11 w-11 shrink-0 place-items-center rounded-lg text-slate-700 hover:bg-slate-100"
      >
        <Icon name="menu" className="h-6 w-6" />
        {alert ? <span className="absolute right-2 top-2 h-2.5 w-2.5 rounded-full bg-red-600 ring-2 ring-white" /> : null}
      </button>
      <dialog
        ref={ref}
        onClick={onClick}
        onSubmit={close}
        aria-label="Menu"
        className="fixed inset-y-0 left-0 m-0 h-dvh max-h-none w-72 max-w-[85vw] bg-white p-0 text-slate-900 shadow-xl backdrop:bg-slate-900/40 lg:hidden"
      >
        <div className="relative flex h-full flex-col">
          <button
            type="button"
            onClick={close}
            aria-label="Fechar menu"
            className="absolute right-2 top-2.5 z-10 grid h-11 w-11 place-items-center rounded-lg text-slate-500 hover:bg-slate-100"
          >
            <Icon name="fechar" />
          </button>
          {children}
        </div>
      </dialog>
    </>
  );
}
