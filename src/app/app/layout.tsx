import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { Logo, Skeleton } from "@/components/ui";
import { ROLE_LABELS, isManager } from "@/lib/roles";
import { requireClinic } from "@/lib/session";
import { switchClinic } from "./actions";

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-3">
          <Logo />
          <Suspense fallback={<Skeleton className="h-9 w-72" />}>
            <TopBar />
          </Suspense>
        </div>
      </header>
      <div className="mx-auto max-w-6xl px-6 py-8">
        <Suspense fallback={<Skeleton className="h-64" />}>{children}</Suspense>
      </div>
    </div>
  );
}

async function TopBar() {
  const { memberships, active } = await requireClinic();
  return (
    <nav className="flex flex-wrap items-center gap-4 text-sm">
      <Link href="/app" className="font-medium text-slate-700 hover:text-teal-700">
        Agenda
      </Link>
      <Link href="/app/pacientes" className="font-medium text-slate-700 hover:text-teal-700">
        Pacientes
      </Link>
      <Link href="/app/dentistas" className="font-medium text-slate-700 hover:text-teal-700">
        Dentistas
      </Link>
      <Link href="/app/equipe" className="font-medium text-slate-700 hover:text-teal-700">
        Equipe
      </Link>
      {isManager(active.role) ? (
        <Link href="/app/consultorio" className="font-medium text-slate-700 hover:text-teal-700">
          Consultório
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
      <span className="text-slate-500">
        {active.fullName} · {ROLE_LABELS[active.role]}
      </span>
      <form action="/auth/sair" method="post">
        <button className="font-medium text-slate-700 hover:text-red-700">Sair</button>
      </form>
    </nav>
  );
}
