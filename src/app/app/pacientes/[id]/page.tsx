import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ConfirmForm } from "@/components/confirm";
import { ImageButtons } from "@/components/export-buttons";
import { IssuedDocuments } from "@/components/issued-documents";
import { PatientFinance } from "@/components/patient-finance";
import { Alert, Button, ButtonLink, Card, DownloadLink, Skeleton } from "@/components/ui";
import { STATUS_BADGE, STATUS_LABELS, whatsappLink, type AppointmentStatus } from "@/lib/agenda";
import { getIssuedDocuments } from "@/lib/documents";
import { canReceive, financeReady } from "@/lib/finance";
import { imageParts } from "@/lib/export-images";
import { sp } from "@/lib/form";
import { messageFor } from "@/lib/messages";
import { requireClinic } from "@/lib/session";
import { dateInTz, formatDateBR, timeInTz } from "@/lib/time";
import { deletePatientPermanently, setPatientArchived, updatePatient } from "../actions";
import { canViewClinical } from "@/lib/clinical-access";
import { isManager } from "@/lib/roles";
import { PatientFields, type Patient } from "../fields";

const OK_MESSAGES: Record<string, string> = {
  criado: "Paciente cadastrado.",
  salvo: "Alterações salvas.",
  arquivado: "Paciente arquivado. Ele não aparece mais na busca.",
  reativado: "Paciente reativado.",
};

export default function PacientePage(props: PageProps<"/app/pacientes/[id]">) {
  return (
    <Suspense fallback={<Skeleton className="h-96" />}>
      <Detail {...props} />
    </Suspense>
  );
}

async function Detail({ params, searchParams }: PageProps<"/app/pacientes/[id]">) {
  const { id } = await params;
  const query = await searchParams;
  const ctx = await requireClinic();
  const { supabase, active } = ctx;
  const tz = active.timezone;

  const [{ data: patient }, { data: appointments }, clinical, finance] = await Promise.all([
    supabase.from("patients").select("*").eq("id", id).eq("clinic_id", active.clinicId).maybeSingle(),
    supabase
      .from("appointments")
      .select("id, starts_at, status, procedure, dentists(full_name)")
      .eq("patient_id", id)
      .eq("clinic_id", active.clinicId)
      .order("starts_at", { ascending: false })
      .limit(50),
    canViewClinical(ctx),
    financeReady(supabase),
  ]);
  if (!patient) notFound();
  // Quem não vê o prontuário (recepção, por exemplo) também não vê os documentos.
  const issued = clinical ? await getIssuedDocuments(supabase, id, tz) : null;
  // Registro de acesso à ficha (LGPD: rastreabilidade).
  await supabase.rpc("log_event", { p_clinic: active.clinicId, p_action: "view", p_entity: "patients", p_entity_id: id });
  const imageCount = clinical ? (await imageParts(supabase, active.clinicId, id)).length : 0;
  const manager = isManager(active.role);
  const p = patient as Patient;
  const erro = messageFor(sp(query.erro));
  const ok = OK_MESSAGES[sp(query.ok) ?? ""];
  const wa = whatsappLink(p.phone);

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-bold">
            {p.full_name}
            {p.archived_at ? <span className="ml-2 text-sm font-normal text-slate-500">(arquivado)</span> : null}
          </h1>
          <div className="flex flex-wrap gap-2">
            {clinical ? (
              <ButtonLink href={`/app/pacientes/${p.id}/prontuario`} variant="secondary">
                Ficha e odontograma
              </ButtonLink>
            ) : null}
            {wa ? (
              <ButtonLink href={wa} target="_blank" rel="noopener noreferrer" variant="secondary">
                WhatsApp
              </ButtonLink>
            ) : null}
            {!p.archived_at ? <ButtonLink href={`/app/consultas/nova?paciente=${p.id}`}>Agendar consulta</ButtonLink> : null}
          </div>
        </div>
        {erro ? <Alert>{erro}</Alert> : null}
        {ok ? <Alert kind="success">{ok}</Alert> : null}
        <Card>
          <ConfirmForm action={updatePatient} confirm={{ title: `Salvar as alterações no cadastro de ${p.full_name}?`, details: [{ label: "Nome", name: "full_name" }, { label: "Celular", name: "phone" }] }} className="space-y-4">
            <input type="hidden" name="id" value={p.id} />
            <PatientFields patient={p} />
            <Button type="submit">Salvar</Button>
          </ConfirmForm>
        </Card>
        <Card className="space-y-4">
          <div>
            <h2 className="font-semibold">Privacidade (LGPD)</h2>
            <p className="text-sm text-slate-600">
              Use quando o paciente pedir uma cópia dos dados dele ou a exclusão.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <DownloadLink href={`/app/pacientes/${p.id}/exportar`}>Exportar dados do paciente</DownloadLink>
            <ImageButtons count={imageCount} patientId={p.id} />
            {manager ? (
              <ButtonLink href={`/app/configuracoes/atividades?registro=${p.id}`} variant="secondary">
                Ver quem acessou
              </ButtonLink>
            ) : null}
            <ConfirmForm action={setPatientArchived} confirm={{ title: p.archived_at ? `Reativar ${p.full_name}?` : `Arquivar ${p.full_name}?`, message: p.archived_at ? "O paciente volta a aparecer na busca." : "O paciente deixa de aparecer na busca. Dá para reativar depois." }}>
              <input type="hidden" name="id" value={p.id} />
              <input type="hidden" name="archive" value={p.archived_at ? "0" : "1"} />
              <Button variant="secondary">{p.archived_at ? "Reativar paciente" : "Arquivar paciente"}</Button>
            </ConfirmForm>
          </div>
          {manager ? (
            <details className="rounded-lg border border-red-200 p-3">
              <summary className="cursor-pointer text-sm font-medium text-red-700">Excluir definitivamente</summary>
              <ConfirmForm action={deletePatientPermanently} confirm={{ title: `Excluir ${p.full_name} e todas as consultas?`, message: "Não dá para desfazer.", danger: true }} className="mt-3 space-y-3">
                <input type="hidden" name="id" value={p.id} />
                <p className="text-sm text-slate-600">
                  Apaga o cadastro e <strong>todas as consultas</strong> deste paciente. Não dá para desfazer.
                  Se o paciente tiver prontuário, receita ou atestado no sistema, a exclusão é bloqueada por 20 anos a
                  partir do último registro, como manda a lei. Com pagamentos registrados nos últimos 5 anos, ela também é
                  bloqueada. Nesses casos, use <strong>Arquivar paciente</strong>.
                </p>
                <label className="block space-y-1 text-sm">
                  <span>
                    Digite <strong>EXCLUIR</strong> para confirmar
                  </span>
                  <input name="confirmacao" required autoComplete="off" className="w-full rounded-lg border border-slate-300 px-3 py-2" />
                </label>
                <Button variant="danger">Excluir paciente e consultas</Button>
              </ConfirmForm>
            </details>
          ) : null}
        </Card>
      </div>

      <div className="space-y-6">
        {finance ? <PatientFinance supabase={supabase} patientId={id} tz={tz} receives={canReceive(active.role)} /> : null}
        {issued ? <IssuedDocuments documents={issued.all} /> : null}
        <Card className="h-fit">
          <h2 className="mb-3 font-semibold">Consultas</h2>
          {appointments && appointments.length > 0 ? (
            <ul className="space-y-2">
              {appointments.map((a) => {
                const start = new Date(a.starts_at);
                const status = a.status as AppointmentStatus;
                const dentist = a.dentists as unknown as { full_name: string } | null;
                return (
                  <li key={a.id}>
                    <Link href={`/app/consultas/${a.id}`} className="block rounded-lg border border-slate-200 p-3 text-sm hover:bg-slate-50">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium">
                          {formatDateBR(dateInTz(start, tz))} às {timeInTz(start, tz)}
                        </span>
                        <span className={`rounded-full px-2 py-0.5 text-xs ${STATUS_BADGE[status]}`}>{STATUS_LABELS[status]}</span>
                      </div>
                      <div className="text-slate-500">
                        {[dentist?.full_name, a.procedure].filter(Boolean).join(" · ")}
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="text-sm text-slate-500">Nenhuma consulta ainda.</p>
          )}
        </Card>
      </div>
    </div>
  );
}
