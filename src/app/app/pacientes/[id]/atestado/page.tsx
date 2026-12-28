import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { ActionForm } from "@/components/action-form";
import { DentistPicker, Notice, Textarea } from "@/components/clinical";
import { Alert, Card, Skeleton } from "@/components/ui";
import { requireClinical } from "@/lib/clinical-access";
import { sp } from "@/lib/form";
import { isManager } from "@/lib/roles";
import { dateInTz, timeInTz, todayInTz } from "@/lib/time";
import { issueCertificate } from "../prontuario/actions";
import { CertificateFields } from "./fields";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const metadata = { title: "Novo atestado · Agenda do Dente" };

export default function AtestadoPage(props: PageProps<"/app/pacientes/[id]/atestado">) {
  return (
    <div className="max-w-2xl space-y-6">
      <Suspense fallback={<Skeleton className="h-96" />}>
        <NewCertificate {...props} />
      </Suspense>
    </div>
  );
}

async function NewCertificate({ params, searchParams }: PageProps<"/app/pacientes/[id]/atestado">) {
  const { id } = await params;
  const consulta = sp((await searchParams).consulta);
  const { supabase, active, dentists, blocked } = await requireClinical(id);
  const back = `/app/pacientes/${id}/prontuario`;
  if (blocked) redirect(back);
  const [{ data: patient }, { data: clinic }, { data: appt }] = await Promise.all([
    supabase.from("patients").select("full_name").eq("id", id).eq("clinic_id", active.clinicId).maybeSingle(),
    supabase.from("clinics").select("address").eq("id", active.clinicId).single(),
    consulta && UUID.test(consulta)
      ? supabase
          .from("appointments")
          .select("id, starts_at, ends_at, status, dentist_id")
          .eq("id", consulta)
          .eq("patient_id", id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
  ]);
  if (!patient) notFound();
  const tz = active.timezone;
  const today = todayInTz(tz);
  const apptDate = appt ? dateInTz(new Date(appt.starts_at), tz) : null;
  // Quem veio de uma consulta já encontra data e horário preenchidos.
  const fromAppt = appt && apptDate && apptDate <= today ? appt : null;
  // O atestado sai em nome do dentista da consulta.
  const ordered = [...dentists].sort((a, b) => Number(b.id === appt?.dentist_id) - Number(a.id === appt?.dentist_id));

  return (
    <>
      <div>
        <Link href={back} className="text-sm text-brand hover:underline">
          ‹ Prontuário
        </Link>
        <h1 className="mt-1 text-2xl font-bold">Novo atestado</h1>
        <p className="text-sm text-slate-600">{patient.full_name}</p>
      </div>
      {appt?.status === "done" ? (
        <Alert kind="success">
          Atendimento concluído. Preencha o atestado abaixo ou{" "}
          <Link href={`/app/consultas/${appt.id}`} className="font-semibold underline">
            volte para a consulta
          </Link>
          .
        </Alert>
      ) : null}
      {!clinic?.address?.trim() ? (
        <Notice>
          Falta o endereço do consultório, que aparece no atestado.{" "}
          {isManager(active.role) ? (
            <Link href="/app/configuracoes" className="font-semibold underline">
              Preencher em Configurações
            </Link>
          ) : (
            "Peça ao dono(a) ou administrador(a) para preencher em Configurações."
          )}
        </Notice>
      ) : (
        <Card>
          <ActionForm action={issueCertificate} confirm={{ title: `Emitir este documento para ${patient.full_name}?`, message: "Depois de emitido, não pode ser editado, só cancelado.", details: [{ label: "Tipo", name: "kind" }, { label: "Data", name: "date" }, { label: "Dias", name: "days" }, { label: "Chegada", name: "start" }, { label: "Saída", name: "end" }] }} submitLabel="Emitir" pendingLabel="Emitindo...">
            <input type="hidden" name="patient_id" value={id} />
            <DentistPicker dentists={ordered} />
            <CertificateFields
              today={today}
              date={fromAppt && apptDate ? apptDate : today}
              start={fromAppt ? timeInTz(new Date(fromAppt.starts_at), tz) : undefined}
              end={fromAppt ? timeInTz(new Date(fromAppt.ends_at), tz) : undefined}
            />
            <Textarea
              label="Observação (opcional)"
              name="notes"
              rows={2}
              maxLength={1000}
              hint="Evite citar diagnóstico ou tratamento, por causa do sigilo."
            />
            <p className="text-xs text-slate-500">
              Confira tudo antes de emitir: o documento emitido não pode ser editado, só cancelado.
            </p>
          </ActionForm>
        </Card>
      )}
    </>
  );
}
