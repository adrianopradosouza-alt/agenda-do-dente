import Link from "next/link";
import { Suspense } from "react";
import { Alert, ButtonLink, Card, Skeleton } from "@/components/ui";
import type { Dentist, WorkingHour } from "@/lib/agenda";
import { isManager } from "@/lib/roles";
import { requireClinic } from "@/lib/session";
import { WEEKDAYS_SHORT } from "@/lib/time";

export default function DentistasPage() {
  return (
    <Suspense fallback={<Skeleton className="h-64" />}>
      <DentistList />
    </Suspense>
  );
}

async function DentistList() {
  const { supabase, user, active } = await requireClinic();
  const manager = isManager(active.role);
  const [{ data: dentists }, { data: hours }] = await Promise.all([
    supabase.from("dentists").select("*").eq("clinic_id", active.clinicId).order("full_name"),
    supabase.from("working_hours").select("dentist_id, weekday, start_time, end_time").eq("clinic_id", active.clinicId),
  ]);
  const list = (dentists ?? []) as Dentist[];
  const wh = (hours ?? []) as WorkingHour[];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-bold">Dentistas</h1>
        {manager ? <ButtonLink href="/app/dentistas/novo">Novo dentista</ButtonLink> : null}
      </div>
      {active.role === "dentist" && !list.some((d) => d.user_id === user.id) ? (
        <Alert>
          Seu login ainda não está ligado a um dentista. Para definir seus horários, peça ao dono ou administrador para
          abrir o seu cadastro nesta tela e escolher você em “Login no sistema”.
        </Alert>
      ) : null}
      {list.length === 0 ? (
        <Card>
          <p className="text-sm text-slate-600">
            Nenhum dentista cadastrado ainda. Cadastre pelo menos um para começar a marcar consultas.
          </p>
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {list.map((d) => {
            const days = [...new Set(wh.filter((h) => h.dentist_id === d.id).map((h) => h.weekday))].sort();
            const own = d.user_id === user.id;
            const body = (
              <>
                <div className="flex items-center gap-3">
                  <span className="h-4 w-4 rounded-full" style={{ background: d.color }} />
                  <span className="font-semibold">{d.full_name}</span>
                  {!d.active ? <span className="text-xs text-slate-500">(inativo)</span> : null}
                </div>
                <p className="mt-2 text-sm text-slate-600">
                  {days.length ? `Atende: ${days.map((x) => WEEKDAYS_SHORT[x]).join(", ")}` : "Sem horário definido"}
                  {` · consultas de ${d.slot_minutes} min`}
                </p>
                {own && !manager ? (
                  <p className="mt-3 text-sm font-medium text-brand">Definir meus horários</p>
                ) : null}
              </>
            );
            return (
              <Card key={d.id} className={`flex h-full flex-col gap-4 ${d.active ? "" : "opacity-60"}`}>
                {manager || own ? (
                  <Link href={`/app/dentistas/${d.id}`} className="block flex-1 hover:opacity-80">
                    {body}
                  </Link>
                ) : (
                  <div className="flex-1">{body}</div>
                )}
                {d.active && (manager || own) ? (
                  <ButtonLink href={`/app/dentistas/${d.id}/feriados`} variant="secondary" className="self-start">
                    Desbloquear feriado
                  </ButtonLink>
                ) : null}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
