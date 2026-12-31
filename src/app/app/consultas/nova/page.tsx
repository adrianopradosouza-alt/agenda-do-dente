import Link from "next/link";
import { Suspense } from "react";
import { ConfirmForm } from "@/components/confirm";
import { Alert, Button, ButtonLink, Card, Skeleton } from "@/components/ui";
import { formatPhone, type Dentist } from "@/lib/agenda";
import { qs, namePattern, searchTerm, sp } from "@/lib/form";
import { HOLIDAY_COLUMNS, holidayName, type Holiday } from "@/lib/holidays";
import { messageFor } from "@/lib/messages";
import { STEP_PREFIX, getPlanSteps, getProcedures } from "@/lib/plans";
import { getRooms } from "@/lib/rooms";
import { requireClinic } from "@/lib/session";
import { formatDateBR, isDateStr, isTimeStr, todayInTz } from "@/lib/time";
import { createPatient } from "../../pacientes/actions";
import { PatientFields } from "../../pacientes/fields";
import { createAppointment } from "../actions";
import { AppointmentFields } from "../fields";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default function NovaConsultaPage({ searchParams }: PageProps<"/app/consultas/nova">) {
  return (
    <div className="max-w-2xl space-y-6">
      <h1 className="text-2xl font-bold">Nova consulta</h1>
      <Suspense fallback={<Skeleton className="h-96" />}>
        <NewAppointment searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function NewAppointment({ searchParams }: { searchParams: PageProps<"/app/consultas/nova">["searchParams"] }) {
  const params = await searchParams;
  const { supabase, active } = await requireClinic();
  const date = isDateStr(sp(params.data)) ? sp(params.data)! : todayInTz(active.timezone);
  const time = isTimeStr(sp(params.hora)) ? sp(params.hora) : undefined;
  const dentistParam = sp(params.dentista);
  const roomParam = sp(params.sala);
  const patientParam = sp(params.paciente);
  const busca = (sp(params.busca) ?? "").trim();
  const erro = messageFor(sp(params.erro));
  const keep = { data: date, hora: time ?? null, dentista: dentistParam ?? null };

  const [{ data: dentistsData }, { data: clinic }, rooms, table] = await Promise.all([
    supabase.from("dentists").select("*").eq("clinic_id", active.clinicId).eq("active", true).order("full_name"),
    supabase.from("clinics").select("procedures").eq("id", active.clinicId).single(),
    getRooms(supabase, active.clinicId),
    getProcedures(supabase, active.clinicId),
  ]);
  const dentists = (dentistsData ?? []) as Dentist[];
  const activeRooms = (rooms ?? []).filter((r) => r.active);
  if (dentists.length === 0) {
    return (
      <Card>
        <p className="mb-4 text-sm text-slate-600">Cadastre um dentista antes de marcar consultas.</p>
        <ButtonLink href="/app/dentistas/novo">Cadastrar dentista</ButtonLink>
      </Card>
    );
  }
  const dentist = dentists.find((d) => d.id === dentistParam) ?? dentists[0];

  // Avisa do feriado antes de a pessoa preencher tudo. Quem bloqueia de fato é o banco.
  const [{ data: holidays }, { data: unlock }] = await Promise.all([
    supabase.from("holidays").select(HOLIDAY_COLUMNS).eq("clinic_id", active.clinicId).limit(1000),
    supabase.from("holiday_unlocks").select("day").eq("dentist_id", dentist.id).eq("day", date).maybeSingle(),
  ]);
  const holiday = date >= todayInTz(active.timezone) && !unlock ? holidayName((holidays ?? []) as Holiday[], date) : null;
  const holidayAlert =
    holiday && !erro ? (
      <Alert>
        {formatDateBR(date)} é feriado ({holiday}) e está bloqueado para {dentist.full_name}. Escolha outra data ou use
        “Desbloquear feriado” em <Link href="/app/dentistas" className="font-semibold underline">Dentistas</Link>.
      </Alert>
    ) : null;

  const patient =
    patientParam && UUID.test(patientParam)
      ? (
          await supabase
            .from("patients")
            .select("id, full_name, phone")
            .eq("id", patientParam)
            .eq("clinic_id", active.clinicId)
            .maybeSingle()
        ).data
      : null;

  if (patient) {
    const steps = table ? await getPlanSteps(supabase, patient.id) : [];
    // "etapa" vem do botão Agendar do plano; "vinculo" volta preenchido quando há erro.
    const step = steps.find((s) => s.id === sp(params.etapa) && s.available);
    const linked = sp(params.vinculo) ?? (step ? STEP_PREFIX + step.id : "");
    return (
      <Card>
        <ConfirmForm action={createAppointment} confirm={{ title: `Marcar consulta de ${patient.full_name}?`, details: [{ label: "Dentista", name: "dentista" }, { label: "Data", name: "data" }, { label: "Horário", name: "hora" }, { label: "Duração", name: "duracao" }, { label: "Sala", name: "sala" }, { label: "Será feito", name: "vinculo" }, { label: "Motivo", name: "motivo_texto" }, { label: "Procedimento", name: "procedimento" }] }} className="space-y-4">
          {erro ? <Alert>{erro}</Alert> : null}
          {holidayAlert}
          <input type="hidden" name="paciente" value={patient.id} />
          <div className="flex items-center justify-between gap-3 rounded-lg bg-slate-50 px-4 py-3">
            <div>
              <div className="text-xs text-slate-500">Paciente</div>
              <div className="font-semibold">{patient.full_name}</div>
              {patient.phone ? <div className="text-sm text-slate-600">{formatPhone(patient.phone)}</div> : null}
            </div>
            <Link href={`/app/consultas/nova${qs(keep)}`} className="text-sm font-medium text-brand hover:underline">
              Trocar
            </Link>
          </div>
          <AppointmentFields dentists={dentists} dentistId={dentist.id} date={date} time={time} duration={dentist.slot_minutes} procedures={table?.map((p) => p.name) ?? clinic?.procedures ?? []} care={table ? { steps, value: linked, note: sp(params.motivo_texto), required: true } : undefined} rooms={activeRooms} roomId={activeRooms.some((r) => r.id === roomParam) ? roomParam : null} />
          <Button type="submit">Marcar consulta</Button>
        </ConfirmForm>
      </Card>
    );
  }

  // Passo 1: escolher ou cadastrar o paciente.
  const term = searchTerm(busca);
  let results: { id: string; full_name: string; phone: string | null }[] = [];
  if (term) {
    const digits = term.replace(/\D/g, "");
    let q = supabase
      .from("patients")
      .select("id, full_name, phone")
      .eq("clinic_id", active.clinicId)
      .is("archived_at", null)
      .order("full_name")
      .limit(20);
    q = digits.length >= 3 ? q.or(`full_name.imatch."${namePattern(term)}",phone.ilike.%${digits}%`) : q.filter("full_name", "imatch", namePattern(term));
    results = (await q).data ?? [];
  }
  const here = `/app/consultas/nova${qs(keep)}`;

  return (
    <div className="space-y-6">
      {erro ? <Alert>{erro}</Alert> : null}
      {holidayAlert}
      <Card>
        <h2 className="mb-3 font-semibold">1. Quem é o paciente?</h2>
        <form className="flex gap-2">
          {Object.entries(keep).map(([k, v]) => (v ? <input key={k} type="hidden" name={k} value={v} /> : null))}
          <input
            name="busca"
            defaultValue={busca}
            placeholder="Nome ou telefone"
            aria-label="Nome ou telefone do paciente"
            autoFocus
            className="flex-1 rounded-lg border border-slate-300 px-3 py-2"
          />
          <Button variant="secondary">Buscar</Button>
        </form>
        {term ? (
          results.length > 0 ? (
            <ul className="mt-4 divide-y divide-slate-100 rounded-lg border border-slate-200">
              {results.map((p) => (
                <li key={p.id}>
                  <Link
                    href={`/app/consultas/nova${qs({ ...keep, paciente: p.id })}`}
                    className="flex justify-between gap-2 px-4 py-2 hover:bg-slate-50"
                  >
                    <span className="font-medium">{p.full_name}</span>
                    <span className="text-sm text-slate-500">{formatPhone(p.phone)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-4 text-sm text-slate-500">Nenhum paciente encontrado. Cadastre abaixo.</p>
          )
        ) : null}
      </Card>
      <Card>
        <h2 className="mb-3 font-semibold">Ou cadastre um paciente novo</h2>
        <ConfirmForm action={createPatient} confirm={{ title: "Cadastrar este paciente?", details: [{ label: "Nome", name: "full_name" }, { label: "Celular", name: "phone" }] }} className="space-y-4">
          <input type="hidden" name="next" value={here} />
          <PatientFields compact />
          <Button type="submit">Cadastrar e continuar</Button>
        </ConfirmForm>
      </Card>
    </div>
  );
}
