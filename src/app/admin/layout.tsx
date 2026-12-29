import { Suspense, type ReactNode } from "react";
import { MenuFallback, mobileBar, sidebar } from "@/components/app-shell/frame";
import { Icon } from "@/components/app-shell/icons";
import { MobileMenu, NavLinks, type NavItem } from "@/components/app-shell/nav";
import { ConfirmProvider } from "@/components/confirm";
import { Skeleton } from "@/components/ui";
import { requirePlatformAdmin } from "@/lib/admin";

const ITEMS: NavItem[] = [
  { href: "/admin", label: "Visão geral", icon: "visao" },
  { href: "/admin/consultorios", label: "Consultórios", icon: "consultorios" },
  { href: "/admin/pagamentos", label: "Pagamentos", icon: "pagamentos" },
];

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen lg:pl-60 print:pl-0">
      <Suspense fallback={<MenuFallback />}>
        <Menu />
      </Suspense>
      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:py-8 print:max-w-none print:p-0">
        <ConfirmProvider>
          <Suspense fallback={<Skeleton className="h-64" />}>{children}</Suspense>
        </ConfirmProvider>
      </main>
    </div>
  );
}

async function Menu() {
  const { user } = await requirePlatformAdmin();
  const title = (
    <span className="flex min-w-0 items-center gap-3">
      <span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-slate-900 text-white">
        <Icon name="admin" />
      </span>
      <span className="text-sm font-bold leading-tight text-slate-900">
        Administração
        <span className="block text-xs font-normal text-slate-500">Agenda do Dente</span>
      </span>
    </span>
  );
  const content = (
    <>
      <div className="flex min-h-16 items-center border-b border-slate-200 py-3 pl-4 pr-14 lg:pr-4">{title}</div>
      <nav aria-label="Administração" className="flex-1 overflow-y-auto p-3">
        <NavLinks items={ITEMS} />
      </nav>
      <div className="border-t border-slate-200 p-3">
        <NavLinks items={[{ href: "/app", label: "Voltar à agenda", icon: "voltar" }]} />
        <div className="truncate px-3 py-2 text-xs text-slate-500">{user.email}</div>
        <form action="/auth/sair" method="post">
          <button className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-slate-600 transition-colors hover:bg-red-50 hover:text-red-700">
            <Icon name="sair" />
            Sair
          </button>
        </form>
      </div>
    </>
  );
  return (
    <>
      <aside className={sidebar}>{content}</aside>
      <header className={mobileBar}>
        <MobileMenu>{content}</MobileMenu>
        {title}
      </header>
    </>
  );
}
