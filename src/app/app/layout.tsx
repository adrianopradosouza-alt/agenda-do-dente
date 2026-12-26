import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { Logo, Skeleton } from "@/components/ui";
import { isHexColor, logoUrl } from "@/lib/branding";
import { ROLE_LABELS, isManager } from "@/lib/roles";
import { requireClinic } from "@/lib/session";
import { switchClinic } from "./actions";

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen">
      <header className="border-b border-slate-200 bg-white print:hidden">
        <Suspense
          fallback={
            <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-6 py-3">
              <Logo />
              <Skeleton className="h-9 w-72" />
            </div>
          }
        >
          <TopBar />
        </Suspense>
      </header>
      <div className="mx-auto max-w-6xl px-6 py-8 print:max-w-none print:p-0">
        <Suspense fallback={<Skeleton className="h-64" />}>{children}</Suspense>
      </div>
    </div>
  );
}

const navLink = "font-medium text-slate-700 hover:text-brand";

async function TopBar() {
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
  const logo = logoUrl(active.logoPath);
  return (
    <>
    {warning ? (
      <div className="bg-amber-50 px-6 py-2 text-center text-sm text-amber-900">{warning}</div>
    ) : null}
    <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-3">
      {/* Cor do consultório: validada como #RRGGBB antes de entrar no CSS. */}
      <style>{`:root{--brand:${brand}}`}</style>
      <Link href="/app" className="flex items-center gap-3">
        {logo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={logo} alt="" className="h-9 w-auto max-w-36 object-contain" />
        ) : (
          <span aria-hidden className="grid h-9 w-9 place-items-center rounded-lg bg-brand text-sm font-bold text-white">
            {initials(active.clinicName)}
          </span>
        )}
        <span className="font-bold text-slate-900">{active.clinicName}</span>
      </Link>
      <nav className="flex flex-wrap items-center gap-4 text-sm">
        <Link href="/app" className={navLink}>
          Agenda
        </Link>
        <Link href="/app/pedidos" className={`${navLink} inline-flex items-center gap-1`}>
          Pedidos
          {pendingRequests ? (
            <span className="rounded-full bg-red-600 px-1.5 text-xs font-bold text-white">{pendingRequests}</span>
          ) : null}
        </Link>
        <Link href="/app/lembretes" className={navLink}>
          Lembretes
        </Link>
        <Link href="/app/pacientes" className={navLink}>
          Pacientes
        </Link>
        <Link href="/app/dentistas" className={navLink}>
          Dentistas
        </Link>
        <Link href="/app/equipe" className={navLink}>
          Equipe
        </Link>
        {isManager(active.role) ? (
          <Link href="/app/configuracoes" className={navLink}>
            Configurações
          </Link>
        ) : null}
        {memberships.length > 1 ? (
          <form action={switchClinic} className="flex items-center gap-2">
            <select
              name="clinic_id"
              defaultValue={active.clinicId}
              className="rounded-lg border border-slate-300 bg-white px-2 py-1"
              aria-label="Consultório"
            >
              {memberships.map((m) => (
                <option key={m.clinicId} value={m.clinicId}>
                  {m.clinicName}
                </option>
              ))}
            </select>
            <button className="rounded-lg border border-slate-300 px-2 py-1 hover:bg-slate-50">Trocar</button>
          </form>
        ) : null}
        {platformAdmin ? (
          <Link href="/admin" className="font-medium text-amber-700 hover:underline">
            Admin
          </Link>
        ) : null}
        <span className="text-slate-500">
          {active.fullName} · {ROLE_LABELS[active.role]}
        </span>
        <form action="/auth/sair" method="post">
          <button className="font-medium text-slate-700 hover:text-red-700">Sair</button>
        </form>
      </nav>
    </div>
    </>
  );
}

function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter((w) => w.length > 2);
  return (words.slice(0, 2).map((w) => w[0]).join("") || name.slice(0, 2)).toUpperCase();
}
