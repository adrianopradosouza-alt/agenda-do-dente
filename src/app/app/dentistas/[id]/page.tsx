import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { ConfirmForm } from "@/components/confirm";
import { Alert, Button, Card, Skeleton } from "@/components/ui";
import type { Dentist, WorkingHour } from "@/lib/agenda";
import { sp } from "@/lib/form";
import { messageFor } from "@/lib/messages";
import { isManager } from "@/lib/roles";
import { requireClinic } from "@/lib/session";
import { updateDentist, updateOwnHours } from "../actions";
import { DentistFields } from "../fields";
import { HoursFields } from "../hours-fields";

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
  const { supabase, user, active } = await requireClinic();
  const manager = isManager(active.role);

  const [{ data: dentist }, { data: hours }, { data: members }] = await Promise.all([
    supabase.from("dentists").select("*").eq("id", id).eq("clinic_id", active.clinicId).maybeSingle(),
    supabase.from("working_hours").select("*").eq("dentist_id", id).order("start_time"),
    supabase.from("clinic_members").select("user_id, full_name").eq("clinic_id", active.clinicId).order("full_name"),
  ]);
  if (!dentist) notFound();
  const d = dentist as Dentist;
  if (!manager && d.user_id !== user.id) redirect("/app/dentistas");
  const wh = (hours ?? []) as WorkingHour[];
  const erro = messageFor(sp(query.erro));
  const ok = sp(query.ok);

  if (!manager) {
    return (
      <>
        <h1 className="text-2xl font-bold">Meus horários</h1>
        <ConfirmForm action={updateOwnHours} confirm={{ title: "Salvar os seus horários?", message: "A agenda e o agendamento online passam a usar os novos horários. Consultas já marcadas não mudam." }} className="space-y-6">
          <input type="hidden" name="id" value={d.id} />
          {erro ? <Alert>{erro}</Alert> : null}
          {ok ? <Alert kind="success">Horários salvos.</Alert> : null}
          <Card>
            <h2 className="mb-1 font-semibold">{d.full_name}</h2>
            <p className="mb-4 text-sm text-slate-600">
              Até dois turnos por dia. Deixe em branco os dias em que não atende. Consultas já marcadas não mudam.
            </p>
            <HoursFields hours={wh} />
          </Card>
          <Button type="submit">Salvar horários</Button>
        </ConfirmForm>
      </>
    );
  }

  return (
    <>
      <h1 className="text-2xl font-bold">{d.full_name}</h1>
      <ConfirmForm action={updateDentist} confirm={{ title: `Salvar as alterações de ${d.full_name}?`, message: "Inclui os dados e o horário de atendimento. Consultas já marcadas não mudam.", details: [{ label: "Nome", name: "full_name" }, { label: "Ativo", name: "active" }, { label: "Online", name: "online_booking" }] }} className="space-y-6">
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
          <HoursFields hours={wh} />
        </Card>
        <Button type="submit">Salvar</Button>
      </ConfirmForm>
    </>
  );
}
