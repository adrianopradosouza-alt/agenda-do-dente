import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ActionForm } from "@/components/action-form";
import { PrintButton } from "@/components/print-button";
import { Alert, ButtonLink, Card, Field, Skeleton } from "@/components/ui";
import { formatPhone } from "@/lib/agenda";
import { logoUrl } from "@/lib/branding";
import {
  DOCUMENT_KINDS,
  SEX_LABELS,
  ageOn,
  formatCpf,
  inWords,
  isPrescription,
  type CertificateContent,
  type ClinicalDocument,
  type PrescriptionContent,
} from "@/lib/clinical";
import { canViewClinical } from "@/lib/clinical-access";
import { sp } from "@/lib/form";
import { requireClinic } from "@/lib/session";
import { dateInTz, formatDateBR } from "@/lib/time";
import { cancelDocument } from "../../pacientes/[id]/prontuario/actions";

export const metadata = { title: "Documento · Agenda do Dente" };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default function DocumentoPage(props: PageProps<"/app/documentos/[id]">) {
  return (
    <Suspense fallback={<Skeleton className="h-96" />}>
      <Document {...props} />
    </Suspense>
  );
}

async function Document({ params, searchParams }: PageProps<"/app/documentos/[id]">) {
  const { id } = await params;
  const query = await searchParams;
  if (!UUID.test(id)) notFound();
  const ctx = await requireClinic();
  const { supabase, active, user } = ctx;
  if (!(await canViewClinical(ctx))) notFound();
  const { data } = await supabase
    .from("clinical_documents")
    .select("*")
    .eq("id", id)
    .eq("clinic_id", active.clinicId)
    .maybeSingle();
  if (!data) notFound();
  const doc = data as ClinicalDocument;
  await supabase.rpc("log_event", {
    p_clinic: active.clinicId,
    p_action: "view",
    p_entity: "clinical_documents",
    p_entity_id: id,
  });

  const { data: author } = doc.dentist_id
    ? await supabase.from("dentists").select("user_id").eq("id", doc.dentist_id).maybeSingle()
    : { data: null };
  const mine = author?.user_id === user.id;
  const issued = dateInTz(new Date(doc.created_at), active.timezone);
  const logo = logoUrl(active.logoPath);
  const ok = sp(query.ok);
  const prescription = isPrescription(doc.kind);
  const copies =
    doc.kind === "antimicrobial" ? ["1ª via: paciente", "2ª via: farmácia (retenção)"] : [null];

  return (
    <div className="mx-auto max-w-3xl space-y-6 print:max-w-none print:space-y-0">
      <style>{"@page{size:A4;margin:16mm}"}</style>
      <div className="space-y-4 print:hidden">
        <Link href={`/app/pacientes/${doc.patient_id}/prontuario`} className="text-sm text-brand hover:underline">
          ‹ Prontuário de {doc.snapshot.patient.full_name}
        </Link>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-bold">{DOCUMENT_KINDS[doc.kind]}</h1>
          <div className="flex flex-wrap gap-2">
            {prescription ? (
              <ButtonLink href={`/app/pacientes/${doc.patient_id}/receita?modelo=${doc.id}`} variant="secondary">
                Usar como modelo
              </ButtonLink>
            ) : null}
            {!doc.cancelled_at ? <PrintButton /> : null}
          </div>
        </div>
        {ok === "emitido" ? <Alert kind="success">Documento emitido e guardado no prontuário.</Alert> : null}
        {doc.cancelled_at ? (
          <Alert>
            Cancelado em {formatDateBR(dateInTz(new Date(doc.cancelled_at), active.timezone))}. Motivo: {doc.cancel_reason}
          </Alert>
        ) : (
          <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            Só vale depois de assinado. Imprima, assine à mão e carimbe. Para enviar por WhatsApp ou e-mail, salve em
            PDF e assine com certificado digital ICP-Brasil; foto ou PDF sem essa assinatura não substitui o original.
          </div>
        )}
      </div>

      {copies.map((copy, i) => (
        <section
          key={i}
          className={`relative flex min-h-[900px] flex-col bg-white p-5 text-black sm:p-10 shadow-sm print:min-h-[255mm] print:p-0 print:shadow-none ${
            i > 0 ? "break-before-page" : ""
          }`}
        >
          {doc.cancelled_at ? (
            <p className="absolute inset-x-0 top-1/3 -rotate-12 text-center text-7xl font-bold text-red-600/30">CANCELADO</p>
          ) : null}
          <header className="flex items-center gap-4 border-b border-slate-400 pb-4">
            {logo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={logo} alt="" className="h-14 w-auto max-w-40 object-contain" />
            ) : null}
            <div className="text-sm">
              <p className="text-base font-bold">{doc.snapshot.clinic.name}</p>
              <p>{doc.snapshot.clinic.address}</p>
              {doc.snapshot.clinic.phone ? <p>Telefone: {formatPhone(doc.snapshot.clinic.phone)}</p> : null}
              <p>
                {doc.dentist_name}, cirurgião(ã)-dentista, {doc.dentist_cro}
              </p>
            </div>
            {copy ? <p className="ml-auto text-right text-xs font-semibold">{copy}</p> : null}
          </header>
          <div className="flex-1 py-8">
            {prescription ? (
              <Prescription doc={doc} content={doc.content as PrescriptionContent} issued={issued} />
            ) : (
              <Certificate doc={doc} content={doc.content as CertificateContent} />
            )}
          </div>
          <footer className="break-inside-avoid space-y-14 text-sm">
            <p>Data de emissão: {formatDateBR(issued)}</p>
            <div className="mx-auto w-80 max-w-full border-t border-black pt-1 text-center">
              <p className="font-semibold">{doc.dentist_name}</p>
              <p>Cirurgião(ã)-dentista · {doc.dentist_cro}</p>
              <p className="text-xs">Assinatura e carimbo</p>
            </div>
            {doc.kind === "antimicrobial" ? (
              <p className="text-center text-xs">Receita válida por 10 dias a partir da data de emissão.</p>
            ) : null}
          </footer>
        </section>
      ))}

      {mine && !doc.cancelled_at ? (
        <Card className="print:hidden">
          <details>
            <summary className="cursor-pointer text-sm font-medium text-red-700">Cancelar este documento</summary>
            <div className="mt-3">
              <ActionForm action={cancelDocument} confirm={{ title: "Cancelar este documento?", message: "Ele continua no prontuário, marcado como cancelado. Não dá para desfazer.", danger: true, details: [{ label: "Motivo", name: "reason" }] }} submitLabel="Cancelar documento" pendingLabel="Cancelando...">
                <input type="hidden" name="id" value={doc.id} />
                <input type="hidden" name="patient_id" value={doc.patient_id} />
                <p className="text-sm text-slate-600">
                  Ele continua guardado no prontuário, marcado como cancelado. Se já entregou uma cópia, recolha.
                </p>
                <Field label="Motivo" name="reason" maxLength={500} required />
              </ActionForm>
            </div>
          </details>
        </Card>
      ) : null}
    </div>
  );
}

function Prescription({ doc, content, issued }: { doc: ClinicalDocument; content: PrescriptionContent; issued: string }) {
  const p = doc.snapshot.patient;
  const groups = (["interno", "externo"] as const)
    .map((use) => ({ use, items: content.items.filter((it) => it.use === use) }))
    .filter((g) => g.items.length);
  return (
    <div className="space-y-6 text-sm">
      <h2 className="text-center text-lg font-bold uppercase tracking-wide">Receita</h2>
      <div>
        <p>
          <strong>Paciente:</strong> {p.full_name}
        </p>
        {p.address ? (
          <p>
            <strong>Endereço:</strong> {p.address}
          </p>
        ) : null}
        <p>
          {p.birth_date ? (
            <>
              <strong>Idade:</strong> {ageOn(p.birth_date, issued)} anos
              {p.sex ? " · " : ""}
            </>
          ) : null}
          {p.sex ? (
            <>
              <strong>Sexo:</strong> {SEX_LABELS[p.sex]}
            </>
          ) : null}
        </p>
      </div>
      {groups.map((g) => (
        <div key={g.use} className="space-y-4">
          <p className="font-bold">Uso {g.use}</p>
          <ol className="space-y-4">
            {g.items.map((it, i) => (
              <li key={i} className="break-inside-avoid">
                <p className="font-semibold">
                  {i + 1}. {it.name}
                </p>
                <p className="pl-4">Quantidade: {it.quantity}</p>
                <p className="whitespace-pre-wrap pl-4">{it.directions}</p>
              </li>
            ))}
          </ol>
        </div>
      ))}
      {content.notes ? (
        <div>
          <p className="font-bold">Orientações</p>
          <p className="whitespace-pre-wrap">{content.notes}</p>
        </div>
      ) : null}
    </div>
  );
}

function Certificate({ doc, content }: { doc: ClinicalDocument; content: CertificateContent }) {
  const p = doc.snapshot.patient;
  const patient = `${p.full_name}${p.cpf ? `, CPF ${formatCpf(p.cpf)},` : ""}`;
  const purpose = content.purpose ? `, para fins ${content.purpose},` : "";
  const date = formatDateBR(content.date);
  const days = content.days ?? 0;
  let text: string;
  if (doc.kind === "leave") {
    text = `Atesto${purpose} que ${patient} esteve sob meus cuidados profissionais no dia ${date} e necessita de ${days} (${inWords(days)}) ${
      days === 1 ? "dia" : "dias"
    } de afastamento de suas atividades, a contar dessa data.`;
  } else if (doc.kind === "attendance") {
    text = `Declaro${purpose} que ${patient} compareceu a este consultório para atendimento odontológico no dia ${date}, das ${content.start} às ${content.end}.`;
  } else {
    text = `Declaro${purpose} que ${content.companion} acompanhou ${patient} em atendimento odontológico neste consultório no dia ${date}, das ${content.start} às ${content.end}.`;
  }
  return (
    <div className="space-y-8">
      <h2 className="text-center text-lg font-bold uppercase tracking-wide">
        {doc.kind === "leave" ? "Atestado odontológico" : "Declaração"}
      </h2>
      <p className="text-justify leading-8">{text}</p>
      {content.notes ? <p className="whitespace-pre-wrap leading-7">{content.notes}</p> : null}
      {content.cid ? (
        <div className="space-y-10 text-sm">
          <p>CID: {content.cid}, incluído com autorização do paciente.</p>
          <p className="w-80 border-t border-black pt-1 text-center text-xs">
            Assinatura do paciente ou responsável, autorizando o CID
          </p>
        </div>
      ) : null}
    </div>
  );
}
