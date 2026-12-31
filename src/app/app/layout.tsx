import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { Icon } from "@/components/app-shell/icons";
import { MobileMenu, NavLinks, type NavItem } from "@/components/app-shell/nav";
import { MenuFallback, MenuHeader, MobileBarTitle, mobileBar, sidebar } from "@/components/app-shell/frame";
import { LegalNotice } from "@/components/legal-notice";
import { ConfirmProvider } from "@/components/confirm";
import { Skeleton } from "@/components/ui";
import { adminAccess } from "@/lib/admin";
import { isHexColor, logoUrl } from "@/lib/branding";
import { canReceive, financeReady } from "@/lib/finance";
import { ROLE_LABELS, isManager } from "@/lib/roles";
import { requireClinic } from "@/lib/session";

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen lg:pl-60 print:pl-0">
      <Suspense fallback={<MenuFallback />}>
        <Menu />
      </Suspense>
      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:py-8 print:max-w-none print:p-0">
        <Suspense fallback={null}>
          <LegalNotice />
        </Suspense>
        <ConfirmProvider>
          <Suspense fallback={<Skeleton className="h-64" />}>{children}</Suspense>
        </ConfirmProvider>
      </main>
    </div>
  );
}

async function Menu() {
  const { supabase, active } = await requireClinic();
  const [admin, { count: pendingRequests }, finance] = await Promise.all([
    adminAccess(supabase),
    supabase
      .from("booking_requests")
      .select("id", { count: "exact", head: true })
      .eq("clinic_id", active.clinicId)
      .eq("status", "pending")
      .gte("starts_at", new Date().toISOString()),
    canReceive(active.role) ? financeReady(supabase) : false,
  ]);
  const warning = active.access.ok ? active.access.warning : null;
  const brand = isHexColor(active.brandColor) ? active.brandColor : "#0f766e";

  const items: NavItem[] = [
    { href: "/app", label: "Agenda", icon: "agenda" },
    { href: "/app/pedidos", label: "Pedidos", icon: "pedidos", badge: pendingRequests ?? 0 },
    { href: "/app/lembretes", label: "Lembretes", icon: "lembretes" },
    { href: "/app/pacientes", label: "Pacientes", icon: "pacientes" },
    ...(finance ? [{ href: "/app/financeiro", label: "Financeiro", icon: "financeiro" } satisfies NavItem] : []),
    { href: "/app/dentistas", label: "Dentistas", icon: "dentistas" },
    { href: "/app/equipe", label: "Equipe", icon: "equipe" },
  ];
  if (isManager(active.role)) items.push({ href: "/app/configuracoes", label: "Configurações", icon: "configuracoes" });
  if (admin !== "nao") items.push({ href: "/admin", label: "Admin", icon: "admin" });

  const clinic = <ClinicLink name={active.clinicName} logo={logoUrl(active.logoPath)} />;
  const content = (
    <>
      <MenuHeader>{clinic}</MenuHeader>
      <nav aria-label="Principal" className="flex-1 overflow-y-auto p-3">
        <NavLinks items={items} />
      </nav>
      <div className="border-t border-slate-200 p-3">
        <div className="px-3 pb-2">
          <div className="truncate text-sm font-medium text-slate-900">{active.fullName}</div>
          <div className="text-xs text-slate-500">{ROLE_LABELS[active.role]}</div>
        </div>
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
      {/* Cor do consultório: validada como #RRGGBB antes de entrar no CSS. */}
      <style>{`:root{--brand:${brand}}`}</style>
      <aside className={sidebar}>{content}</aside>
      <header className={mobileBar}>
        <MobileMenu alert={Boolean(pendingRequests)}>{content}</MobileMenu>
        <MobileBarTitle>{clinic}</MobileBarTitle>
      </header>
      {warning ? (
        <div className="bg-amber-50 px-6 py-2 text-center text-sm text-amber-900 print:hidden">
          {warning}
          {isManager(active.role) ? (
            <>
              {" "}
              <Link href="/assinatura" className="font-semibold underline">
                Ver assinatura
              </Link>
            </>
          ) : null}
        </div>
      ) : null}
    </>
  );
}

function ClinicLink({ name, logo }: { name: string; logo: string | null }) {
  return (
    <Link href="/app" className="flex min-w-0 items-center gap-3">
      {logo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={logo} alt="" className="h-9 w-auto max-w-20 object-contain" />
      ) : (
        <span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-brand text-sm font-bold text-white">
          {initials(name)}
        </span>
      )}
      <span className="line-clamp-2 text-sm font-bold leading-tight text-slate-900">{name}</span>
    </Link>
  );
}

function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter((w) => w.length > 2);
  return (words.slice(0, 2).map((w) => w[0]).join("") || name.slice(0, 2)).toUpperCase();
}
