import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { Alert, Button, Card, Skeleton } from "@/components/ui";
import type { Dentist, WorkingHour } from "@/lib/agenda";
import { sp } from "@/lib/form";
import { messageFor } from "@/lib/messages";
import { isManager } from "@/lib/roles";
import { requireClinic } from "@/lib/session";
import { WEEKDAYS } from "@/lib/time";
import { updateDentist } from "../actions";
import { DentistFields } from "../fields";

const ORDER = [1, 2, 3, 4, 5, 6, 0];

export default function DentistaPage(props: PageProps<"/app/dentistas/[id]">) {
  return (
    <div className="max-w-3xl space-y-6">
      <Suspense fallback={<Skeleton className="h-96" />}>
        <Edit {...props} />
      </Suspense>
    </div>
  );
}

async function Edit({ params, searchParams }: PageProps<"/app/dentistas/[id]">) {
  const { id } = await params;
  const query = await searchParams;
  const { supabase, active } = await requireClinic();
  if (!isManager(active.role)) redirect("/app/dentistas");

  const [{ data: dentist }, { data: hours }, { data: members }] = await Promise.all([
    supabase.from("dentists").select("*").eq("id", id).eq("clinic_id", active.clinicId).maybeSingle(),
    supabase.from("working_hours").select("*").eq("dentist_id", id).order("start_time"),
    supabase.from("clinic_members").select("user_id, full_name").eq("clinic_id", active.clinicId).order("full_name"),
  ]);
  if (!dentist) notFound();
  const d = dentist as Dentist;
  const wh = (hours ?? []) as WorkingHour[];
  const erro = messageFor(sp(query.erro));
  const ok = sp(query.ok);

  return (
    <>
      <h1 className="text-2xl font-bold">{d.full_name}</h1>
      <form action={updateDentist} className="space-y-6">
        <input type="hidden" name="id" value={d.id} />
        {erro ? <Alert>{erro}</Alert> : null}
        {ok ? <Alert kind="success">{ok === "criado" ? "Dentista cadastrado. Confira o horário de atendimento." : "Alterações salvas."}</Alert> : null}
        <Card className="space-y-4">
          <DentistFields dentist={d} members={members ?? []} />
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="active" defaultChecked={d.active} className="h-4 w-4" />
            Ativo (aparece na agenda)
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="online_booking" defaultChecked={d.online_booking} className="h-4 w-4" />
            Aceita agendamento online (pacientes podem pedir horários pelo link do consultório)
          </label>
        </Card>

        <Card>
          <h2 className="mb-1 font-semibold">Horário de atendimento</h2>
          <p className="mb-4 text-sm text-slate-600">
            Até dois turnos por dia. Deixe em branco os dias em que não atende.
          </p>
          <div className="space-y-3">
            {ORDER.map((wd) => {
              const day = wh.filter((h) => h.weekday === wd);
              return (
                <div key={wd} className="grid grid-cols-[90px_1fr] items-center gap-3 sm:grid-cols-[110px_1fr_1fr]">
                  <span className="text-sm font-medium">{WEEKDAYS[wd]}</span>
                  {[1, 2].map((shift) => {
                    const h = day[shift - 1];
                    return (
                      <div key={shift} className="col-start-2 flex items-center gap-2 sm:col-start-auto">
                        <input
                          type="time"
                          name={`wd${wd}_${shift}_start`}
                          defaultValue={h?.start_time.slice(0, 5) ?? ""}
                          aria-label={`${WEEKDAYS[wd]} turno ${shift} início`}
                          className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-sm"
                        />
                        <span className="text-slate-400">às</span>
                        <input
                          type="time"
                          name={`wd${wd}_${shift}_end`}
                          defaultValue={h?.end_time.slice(0, 5) ?? ""}
                          aria-label={`${WEEKDAYS[wd]} turno ${shift} fim`}
                          className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-sm"
                        />
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </Card>
        <Button type="submit">Salvar</Button>
      </form>
    </>
  );
}
