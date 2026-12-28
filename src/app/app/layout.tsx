import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { Icon } from "@/components/app-shell/icons";
import { MobileMenu, NavLinks, type NavItem } from "@/components/app-shell/nav";
import { ConfirmProvider } from "@/components/confirm";
import { Skeleton } from "@/components/ui";
import { isHexColor, logoUrl } from "@/lib/branding";
import { ROLE_LABELS, isManager } from "@/lib/roles";
import { requireClinic } from "@/lib/session";
import { switchClinic } from "./actions";

const sidebar =
  "fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-slate-200 bg-white lg:flex print:hidden";
const mobileBar =
  "sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-slate-200 bg-white px-4 sm:px-6 lg:hidden print:hidden";

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen lg:pl-60 print:pl-0">
      <Suspense fallback={<MenuFallback />}>
        <Menu />
      </Suspense>
      <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:py-8 print:max-w-none print:p-0">
        <ConfirmProvider>
          <Suspense fallback={<Skeleton className="h-64" />}>{children}</Suspense>
        </ConfirmProvider>
      </div>
    </div>
  );
}

function MenuFallback() {
  return (
    <>
      <div className={`${sidebar} gap-3 p-4`}>
        <Skeleton className="mb-4 h-9" />
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="h-9" />
        ))}
      </div>
      <div className={mobileBar}>
        <Skeleton className="h-9 w-48" />
      </div>
    </>
  );
}

async function Menu() {
  const { supabase, memberships, active } = await requireClinic();
  const [{ data: platformAdmin }, { count: pendingRequests }] = await Promise.all([
    supabase.rpc("is_platform_admin"),
    supabase
      .from("booking_requests")
      .select("id", { count: "exact", head: true })
      .eq("clinic_id", active.clinicId)
      .eq("status", "pending")
      .gte("starts_at", new Date().toISOString()),
  ]);
  const warning = active.access.ok ? active.access.warning : null;
  const brand = isHexColor(active.brandColor) ? active.brandColor : "#0f766e";

  const items: NavItem[] = [
    { href: "/app", label: "Agenda", icon: "agenda" },
    { href: "/app/pedidos", label: "Pedidos", icon: "pedidos", badge: pendingRequests ?? 0 },
    { href: "/app/lembretes", label: "Lembretes", icon: "lembretes" },
    { href: "/app/pacientes", label: "Pacientes", icon: "pacientes" },
    { href: "/app/dentistas", label: "Dentistas", icon: "dentistas" },
    { href: "/app/equipe", label: "Equipe", icon: "equipe" },
  ];
  if (isManager(active.role)) items.push({ href: "/app/configuracoes", label: "Configurações", icon: "configuracoes" });
  if (platformAdmin) items.push({ href: "/admin", label: "Admin", icon: "admin" });

  const clinic = <ClinicLink name={active.clinicName} logo={logoUrl(active.logoPath)} />;
  const content = (
    <>
      <div className="flex min-h-16 items-center border-b border-slate-200 py-3 pl-4 pr-14 lg:pr-4">{clinic}</div>
      {memberships.length > 1 ? (
        <form action={switchClinic} className="flex items-center gap-2 border-b border-slate-200 p-3 text-sm">
          <select
            name="clinic_id"
            defaultValue={active.clinicId}
            className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2 py-1.5"
            aria-label="Consultório"
          >
            {memberships.map((m) => (
              <option key={m.clinicId} value={m.clinicId}>
                {m.clinicName}
              </option>
            ))}
          </select>
          <button className="rounded-lg border border-slate-300 px-2 py-1.5 hover:bg-slate-50">Trocar</button>
        </form>
      ) : null}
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
        {clinic}
      </header>
      {warning ? (
        <div className="bg-amber-50 px-6 py-2 text-center text-sm text-amber-900 print:hidden">{warning}</div>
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
