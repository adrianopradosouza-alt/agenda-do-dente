import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ActionForm } from "@/components/action-form";
import { Gallery } from "@/components/images/gallery";
import { IssuedDocuments } from "@/components/issued-documents";
import { DentistPicker, Notice, Textarea, WriteBlocked } from "@/components/clinical";
import { OdontogramField } from "@/components/odontogram/field";
import { OdontogramView } from "@/components/odontogram/view";
import { Alert, ButtonLink, Card, Field, Select, Skeleton } from "@/components/ui";
import { STATUS_BADGE, STATUS_LABELS, type AppointmentStatus } from "@/lib/agenda";
import {
  CONDITIONS,
  DOCUMENT_KINDS,
  ENTRY_KINDS,
  ageOn,
  type Anamnesis,
  type Entry,
} from "@/lib/clinical";
import { odontogramReady, requireClinical, type OwnDentist } from "@/lib/clinical-access";
import { getIssuedDocuments, type DocumentRow } from "@/lib/documents";
import { sp } from "@/lib/form";
import { IMAGE_KINDS, type ImageKind } from "@/lib/images";
import { getImages, toGallery } from "@/lib/images-server";
import { messageFor } from "@/lib/messages";
import { STATUS_LABEL, effectiveEntries, isDeciduous, markText, type MarkStatus } from "@/lib/odontogram";
import { formatCents } from "@/lib/money";
import { PLAN_BADGE, activeItems, getProcedures, planStatusLabel, planTotal, progressText, type Plan, type PlanItem } from "@/lib/plans";
import { dateInTz, formatDateBR, timeInTz, todayInTz } from "@/lib/time";
import type { Patient } from "../../fields";
import { saveAnamnesis, saveEntry } from "./actions";

const OK: Record<string, string> = {
  anamnese: "Anamnese salva.",
  registro: "Registro salvo no prontuário.",
  correcao: "Correção salva. O registro original continua guardado.",
};
type PastAppointment = {
  id: string;
  starts_at: string;
  status: AppointmentStatus;
  procedure: string | null;
  dentists: { full_name: string } | null;
};
/** O que aparece na ficha histórica. "at" desempata o que aconteceu no mesmo dia. */
type TimelineItem = { date: string; at: string } & (
  | { kind: "entry"; entry: Entry }
  | { kind: "appointment"; appt: PastAppointment }
  | { kind: "document"; doc: DocumentRow }
  | { kind: "images"; type: ImageKind; dentist: string; count: number }
);
/** Quantas miniaturas aparecem na ficha. As demais ficam em "Ver todas". */
const LATEST_IMAGES = 6;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const metadata = { title: "Prontuário · Agenda do Dente" };

export default function ProntuarioPage(props: PageProps<"/app/pacientes/[id]/prontuario">) {
  return (
    <Suspense fallback={<Skeleton className="h-96" />}>
      <Record {...props} />
    </Suspense>
  );
}

async function Record({ params, searchParams }: PageProps<"/app/pacientes/[id]/prontuario">) {
  const { id } = await params;
  const query = await searchParams;
  if (!UUID.test(id)) notFound();
  const { supabase, active, dentists, linked, blocked } = await requireClinical(id);
  const tz = active.timezone;
  const today = todayInTz(tz);
  const apptParam = sp(query.consulta);

  const [{ data: patient }, { data: anamneses }, { data: entriesData }, issued, { data: appt }, { data: apptsData }, odontogram, table, { data: plansData }, imageRows] = await Promise.all([
    supabase.from("patients").select("*").eq("id", id).eq("clinic_id", active.clinicId).maybeSingle(),
    supabase.from("clinical_anamneses").select("*").eq("patient_id", id).order("created_at", { ascending: false }).limit(20),
    supabase
      .from("clinical_entries")
      .select("*")
      .eq("patient_id", id)
      .order("entry_date", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(1000),
    getIssuedDocuments(supabase, id, tz),
    apptParam && UUID.test(apptParam)
      ? supabase.from("appointments").select("id, starts_at, procedure").eq("id", apptParam).eq("patient_id", id).maybeSingle()
      : Promise.resolve({ data: null }),
    supabase
      .from("appointments")
      .select("id, starts_at, status, procedure, dentists(full_name)")
      .eq("patient_id", id)
      .eq("clinic_id", active.clinicId)
      .order("starts_at", { ascending: false })
      .limit(1000),
    odontogramReady(supabase),
    getProcedures(supabase, active.clinicId),
    supabase.from("treatment_plans").select("*, treatment_plan_items(*)").eq("patient_id", id).order("created_at", { ascending: false }).limit(50),
    getImages(supabase, id),
  ]);
  if (!patient) notFound();
  await supabase.rpc("log_event", {
    p_clinic: active.clinicId,
    p_action: "view",
    p_entity: "medical_record",
    p_entity_id: id,
  });

  const p = patient as Patient;
  const history = (anamneses ?? []) as Anamnesis[];
  const current = history[0];
  const entries = (entriesData ?? []) as Entry[];
  const corrections = new Map<string, Entry[]>();
  for (const e of entries) {
    if (e.amends_id) corrections.set(e.amends_id, [...(corrections.get(e.amends_id) ?? []), e]);
  }
  const appointments = (apptsData ?? []) as unknown as PastAppointment[];
  // Sem o SQL do plano de tratamento, "table" é null e a tela fica como antes.
  const plans = ((plansData ?? []) as (Plan & { treatment_plan_items: PlanItem[] })[]).map((plan) => ({
    plan,
    items: activeItems(plan.treatment_plan_items),
  }));
  // Consultas ainda por fazer: se a conclusão foi desfeita, o registro dela não conta como atendimento.
  const waiting = new Set(appointments.filter((a) => a.status !== "done").map((a) => a.id));
  const effective = effectiveEntries(entries);
  const records = effective
    .filter((e) => e.teeth?.length)
    .map((e) => ({ id: e.id, date: formatDateBR(e.entry_date), dentist: e.dentist_name, teeth: e.teeth! }));
  const age = p.birth_date ? ageOn(p.birth_date, today) : null;
  const startDeciduous = age !== null ? age < 6 : records.length > 0 && records.every((r) => r.teeth.every((m) => isDeciduous(m.tooth)));

  // Consulta que já tem registro aparece uma vez só, pelo registro.
  const recorded = new Set(entries.map((e) => e.appointment_id).filter(Boolean));
  // Imagens do mesmo dia, tipo e dentista viram uma linha só na ficha histórica.
  const images = (imageRows ?? []).filter((i) => !i.voided_at);
  const latest = await toGallery(supabase, id, images.slice(0, LATEST_IMAGES), blocked ? [] : dentists.map((d) => d.id));
  const imageGroups = new Map<string, TimelineItem & { kind: "images" }>();
  for (const i of images) {
    const key = `${i.taken_on}|${i.kind}|${i.dentist_name}`;
    const group = imageGroups.get(key);
    if (group) group.count++;
    else imageGroups.set(key, { kind: "images", date: i.taken_on, at: i.created_at, type: i.kind, dentist: i.dentist_name, count: 1 });
  }
  const closed = appointments.filter((a) => ["done", "no_show", "cancelled"].includes(a.status));
  const timeline: TimelineItem[] = [
    ...entries.map((e) => ({ kind: "entry" as const, date: e.entry_date, at: e.created_at, entry: e })),
    ...closed
      .filter((a) => !recorded.has(a.id))
      .map((a) => ({ kind: "appointment" as const, date: dateInTz(new Date(a.starts_at), tz), at: a.starts_at, appt: a })),
    ...issued.clinical.map((d) => ({ kind: "document" as const, date: dateInTz(new Date(d.created_at), tz), at: d.created_at, doc: d })),
    ...imageGroups.values(),
  ].sort((a, b) => b.date.localeCompare(a.date) || Date.parse(b.at) - Date.parse(a.at));

  // Dias em que o paciente foi atendido: consultas atendidas e registros de atendimento.
  const visits = [
    ...new Set([
      ...appointments.filter((a) => a.status === "done").map((a) => dateInTz(new Date(a.starts_at), tz)),
      ...effective.filter((e) => e.kind === "evolution" && !(e.amends_id && e.appointment_id && waiting.has(e.appointment_id))).map((e) => e.entry_date),
    ]),
  ].sort();
  const next = appointments.filter((a) => (a.status === "scheduled" || a.status === "confirmed") && dateInTz(new Date(a.starts_at), tz) >= today).at(-1);
  const summary = [
    ["Primeiro atendimento", visits.length ? formatDateBR(visits[0]) : "Nenhum"],
    ["Último atendimento", visits.length ? formatDateBR(visits[visits.length - 1]) : "Nenhum"],
    ["Dias atendidos", String(visits.length)],
    ["Faltas", String(appointments.filter((a) => a.status === "no_show").length)],
    ["Próxima consulta", next ? `${formatDateBR(dateInTz(new Date(next.starts_at), tz))} às ${timeInTz(new Date(next.starts_at), tz)}` : "Nenhuma"],
  ];
  const apptDate = appt ? dateInTz(new Date(appt.starts_at), tz) : null;
  const erro = messageFor(sp(query.erro));
  const ok = OK[sp(query.ok) ?? ""];
  const base = `/app/pacientes/${id}`;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link href={base} className="text-sm text-brand hover:underline">
            ‹ Cadastro do paciente
          </Link>
          <h1 className="mt-1 text-2xl font-bold">Prontuário de {p.full_name}</h1>
          <p className="text-sm text-slate-600">
            {[
              age !== null ? `${age} anos` : null,
              p.guardian_name ? `responsável: ${p.guardian_name}` : null,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <ButtonLink href={`${base}/prontuario/imprimir`} variant="secondary" prefetch={false}>
            Imprimir prontuário
          </ButtonLink>
          {!blocked ? (
            <>
              {table ? (
                <ButtonLink href={`${base}/planos/novo`} variant="secondary">
                  Novo plano
                </ButtonLink>
              ) : null}
              <ButtonLink href={`${base}/atestado`} variant="secondary">
                Novo atestado
              </ButtonLink>
              <ButtonLink href={`${base}/receita`}>Nova receita</ButtonLink>
            </>
          ) : null}
        </div>
      </div>

      {erro ? <Alert>{erro}</Alert> : null}
      {ok ? <Alert kind="success">{ok}</Alert> : null}
      {blocked ? <WriteBlocked reason={blocked} role={active.role} linked={linked} /> : null}
      {current?.allergies ? (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          <strong>Alergias:</strong> {current.allergies}
        </div>
      ) : null}

      <dl className="grid grid-cols-2 gap-x-6 gap-y-3 rounded-xl border border-slate-200 bg-white px-6 py-4 text-sm shadow-sm sm:grid-cols-3 lg:grid-cols-5">
        {summary.map(([label, value]) => (
          <div key={label}>
            <dt className="text-xs text-slate-500">{label}</dt>
            <dd className="font-semibold">{value}</dd>
          </div>
        ))}
      </dl>

      <IssuedDocuments documents={issued.all} wide />

      {table ? (
        <Card className="space-y-3">
          <h2 className="font-semibold">Plano de tratamento</h2>
          {plans.length === 0 ? (
            <p className="text-sm text-slate-500">
              Nenhum plano ainda.{blocked ? "" : " Depois da avaliação, monte o plano com as etapas e os valores."}
            </p>
          ) : (
            <ul className="space-y-2">
              {plans.map(({ plan, items }) => (
                <li key={plan.id}>
                  <Link
                    href={`${base}/planos/${plan.id}`}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 px-4 py-3 text-sm hover:bg-slate-50"
                  >
                    <span>
                      <span className="font-medium">{progressText(items)}</span>
                      <span className="block text-slate-500">
                        {formatDateBR(dateInTz(new Date(plan.created_at), tz))} · {plan.dentist_name} · {formatCents(planTotal(plan, items))}
                      </span>
                    </span>
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${PLAN_BADGE[plan.status]}`}>{planStatusLabel(plan)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      ) : null}

      {odontogram ? (
        <Card>
          <h2 className="mb-4 font-semibold">Odontograma</h2>
          <OdontogramView records={records} startDeciduous={startDeciduous} />
        </Card>
      ) : (
        <Notice>
          O odontograma ainda não foi ativado: falta rodar o SQL <strong>20261229000012_odontograma.sql</strong> no Supabase. O
          resto do prontuário funciona normalmente.
        </Notice>
      )}

      {/* Sem o SQL das imagens, imageRows é null e a ficha fica como antes. */}
      {imageRows ? (
        <Card>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-semibold">Imagens e exames{images.length ? ` (${images.length})` : ""}</h2>
            <div className="flex flex-wrap gap-2">
              {images.length ? (
                <ButtonLink href={`${base}/imagens`} variant="secondary" prefetch={false}>
                  Ver todas
                </ButtonLink>
              ) : null}
              {!blocked ? (
                <ButtonLink href={`${base}/imagens#adicionar`} variant="secondary" prefetch={false}>
                  Adicionar imagens
                </ButtonLink>
              ) : null}
            </div>
          </div>
          <Gallery images={latest} patientId={id} limit={LATEST_IMAGES} />
        </Card>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <div className="min-w-0 space-y-6">
          {!blocked ? (
            <Card>
              <h2 id="novo-registro" className="mb-4 scroll-mt-6 font-semibold">
                Novo registro{apptDate ? ` da consulta de ${formatDateBR(apptDate)}` : ""}
              </h2>
              <ActionForm action={saveEntry} confirm={{ title: `Salvar este registro no prontuário de ${p.full_name}?`, message: "Depois de salvo, não pode ser editado nem apagado, só corrigido com um novo registro.", details: [{ label: "Tipo", name: "kind" }, { label: "Data", name: "entry_date" }, { label: "Dentes", name: "teeth_summary" }, { label: odontogram ? "Região" : "Dente", name: "tooth" }, { label: "Procedimento", name: "procedure" }] }} submitLabel="Salvar no prontuário" key={`${entries.length}-${appt?.id ?? ""}`}>
                <input type="hidden" name="patient_id" value={id} />
                {appt ? <input type="hidden" name="appointment_id" value={appt.id} /> : null}
                <DentistPicker dentists={dentists} />
                <div className="grid gap-4 sm:grid-cols-2">
                  <Select label="Tipo" name="kind" defaultValue="evolution">
                    {Object.entries(ENTRY_KINDS)
                      // Com a tela própria do plano, ele não é mais escrito como texto solto.
                      .filter(([k]) => !(table && k === "plan"))
                      .map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </Select>
                  <Field
                    label="Data do atendimento"
                    name="entry_date"
                    type="date"
                    max={today}
                    defaultValue={apptDate && apptDate <= today ? apptDate : today}
                    required
                  />
                  <Field label="Procedimento" name="procedure" maxLength={300} defaultValue={appt?.procedure ?? ""} />
                  <Field
                    label={odontogram ? "Outra região (opcional)" : "Dente ou região"}
                    name="tooth"
                    maxLength={120}
                    placeholder={odontogram ? "Ex.: gengiva, arcada superior" : "Ex.: 36, arcada superior"}
                  />
                </div>
                {odontogram ? <OdontogramField before={records.flatMap((r) => r.teeth)} startDeciduous={startDeciduous} /> : null}
                <Textarea
                  label="Descrição"
                  name="description"
                  rows={5}
                  maxLength={8000}
                  required
                  placeholder="O que foi feito, técnica, materiais, anestésico, orientações"
                  hint="Depois de salvo, o registro não pode ser editado nem apagado. Para corrigir, use “Corrigir” no próprio registro."
                />
              </ActionForm>
            </Card>
          ) : null}

          <section className="space-y-3">
            <div>
              <h2 className="font-semibold">Ficha histórica de atendimento</h2>
              <p className="text-sm text-slate-600">{imageRows ? "Consultas, registros, imagens, receitas e atestados" : "Consultas, registros, receitas e atestados"}, do mais novo ao mais antigo.</p>
            </div>
            {timeline.length === 0 ? (
              <Card>
                <p className="text-sm text-slate-500">Nenhum registro ainda.</p>
              </Card>
            ) : (
              <ol className="space-y-3">
                {timeline.map((item) =>
                  item.kind === "entry" ? (
                    <li key={item.entry.id}>
                      <EntryCard
                        e={item.entry}
                        fixes={corrections.get(item.entry.id) ?? []}
                        patient={p}
                        dentists={dentists}
                        canWrite={!blocked}
                        odontogram={odontogram}
                        startDeciduous={startDeciduous}
                        today={today}
                        tz={tz}
                      />
                    </li>
                  ) : item.kind === "appointment" ? (
                    <li key={item.appt.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm">
                      <span>
                        <Link href={`/app/consultas/${item.appt.id}`} prefetch={false} className="font-semibold hover:underline">
                          {formatDateBR(item.date)} · Consulta às {timeInTz(new Date(item.appt.starts_at), tz)}
                        </Link>
                        <span className="block text-slate-500">
                          {[item.appt.dentists?.full_name, item.appt.procedure].filter(Boolean).join(" · ")}
                        </span>
                      </span>
                      <span className="flex items-center gap-3">
                        {item.appt.status === "done" && !blocked ? (
                          <Link href={`${base}/prontuario?consulta=${item.appt.id}#novo-registro`} className="font-medium text-brand hover:underline">
                            Registrar atendimento
                          </Link>
                        ) : null}
                        <span className={`rounded-full px-2 py-0.5 text-xs ${STATUS_BADGE[item.appt.status]}`}>
                          {STATUS_LABELS[item.appt.status]}
                        </span>
                      </span>
                    </li>
                  ) : item.kind === "images" ? (
                    <li key={`${item.date}-${item.type}-${item.dentist}`} className="rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm">
                      <Link href={`${base}/imagens#dia-${item.date}`} prefetch={false} className="font-semibold hover:underline">
                        {formatDateBR(item.date)} · {IMAGE_KINDS[item.type]}
                        {item.count > 1 ? ` (${item.count} arquivos)` : ""}
                      </Link>
                      <span className="block text-slate-500">{item.dentist}</span>
                    </li>
                  ) : (
                    <li key={item.doc.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm">
                      <span>
                        <Link href={`/app/documentos/${item.doc.id}`} prefetch={false} className="font-semibold hover:underline">
                          {formatDateBR(item.date)} · {DOCUMENT_KINDS[item.doc.kind]}
                        </Link>
                        <span className="block text-slate-500">{item.doc.dentist_name}</span>
                      </span>
                      {item.doc.cancelled_at ? (
                        <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs text-red-700">Cancelado</span>
                      ) : null}
                    </li>
                  ),
                )}
              </ol>
            )}
          </section>
        </div>

        <div className="space-y-6">
          <Card className="space-y-3 text-sm">
            <h2 className="text-base font-semibold">Anamnese</h2>
            {current ? <AnamnesisSummary a={current} tz={tz} /> : <p className="text-slate-500">Ainda não preenchida.</p>}
            {!blocked ? (
              <details open={!current}>
                <summary className="cursor-pointer font-medium text-brand">
                  {current ? "Atualizar anamnese" : "Preencher anamnese"}
                </summary>
                <div className="mt-3">
                  <ActionForm action={saveAnamnesis} confirm={{ title: `Salvar a anamnese de ${p.full_name}?`, message: "Ela vira a versão atual. As anteriores continuam guardadas.", details: [{ label: "Alergias", name: "allergies" }] }} submitLabel="Salvar anamnese" key={current?.id ?? "nova"}>
                    <input type="hidden" name="patient_id" value={id} />
                    {appt ? <input type="hidden" name="appointment_id" value={appt.id} /> : null}
                    <DentistPicker dentists={dentists} />
                    <Textarea label="Queixa principal" name="chief_complaint" rows={2} maxLength={4000} defaultValue={current?.chief_complaint ?? ""} />
                    <Textarea
                      label="Alergias"
                      name="allergies"
                      rows={2}
                      maxLength={2000}
                      required
                      defaultValue={current?.allergies ?? ""}
                      hint="Se não tem, escreva “nega alergias”."
                    />
                    <Textarea label="Medicamentos em uso" name="medications" rows={2} maxLength={2000} defaultValue={current?.medications ?? ""} />
                    <fieldset className="space-y-1.5">
                      <legend className="mb-1 font-medium text-slate-700">Condições de saúde</legend>
                      {CONDITIONS.map((c) => (
                        <label key={c} className="flex items-start gap-2">
                          <input
                            type="checkbox"
                            name="conditions"
                            value={c}
                            defaultChecked={current?.conditions.includes(c)}
                            className="mt-0.5 h-4 w-4 shrink-0"
                          />
                          {c}
                        </label>
                      ))}
                    </fieldset>
                    <Textarea label="Outras informações" name="notes" maxLength={8000} defaultValue={current?.notes ?? ""} />
                  </ActionForm>
                </div>
              </details>
            ) : null}
            {history.length > 1 ? (
              <details>
                <summary className="cursor-pointer text-slate-600">Versões anteriores ({history.length - 1})</summary>
                <div className="mt-3 space-y-4 divide-y divide-slate-100">
                  {history.slice(1).map((a) => (
                    <AnamnesisSummary key={a.id} a={a} tz={tz} />
                  ))}
                </div>
              </details>
            ) : null}
          </Card>
        </div>
      </div>
    </div>
  );
}

function AnamnesisSummary({ a, tz }: { a: Anamnesis; tz: string }) {
  const rows = [
    ["Queixa principal", a.chief_complaint],
    ["Alergias", a.allergies],
    ["Medicamentos em uso", a.medications],
    ["Condições", a.conditions.join(", ")],
    ["Outras informações", a.notes],
  ].filter((r) => r[1]);
  return (
    <div className="space-y-2 pt-2 first:pt-0">
      <dl className="space-y-2">
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt className="text-xs text-slate-500">{label}</dt>
            <dd className="whitespace-pre-wrap break-words">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="text-xs text-slate-500">
        {a.dentist_name}, {formatDateBR(dateInTz(new Date(a.created_at), tz))}
      </p>
    </div>
  );
}

const MARK_BADGE: Record<MarkStatus, string> = {
  done: "border-blue-200 bg-blue-50 text-blue-900",
  todo: "border-red-200 bg-red-50 text-red-800",
  existing: "border-slate-200 bg-slate-100 text-slate-700",
  cleared: "border-slate-200 bg-white text-slate-600",
};

/** Um registro do prontuário na ficha histórica, com a opção de corrigir. */
function EntryCard({
  e,
  fixes,
  patient,
  dentists,
  canWrite,
  odontogram,
  startDeciduous,
  today,
  tz,
}: {
  e: Entry;
  fixes: Entry[];
  patient: Patient;
  dentists: OwnDentist[];
  canWrite: boolean;
  odontogram: boolean;
  startDeciduous: boolean;
  today: string;
  tz: string;
}) {
  return (
    <Card className="p-5">
      <article id={e.id} className="space-y-2 text-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-semibold">
            {formatDateBR(e.entry_date)} · {ENTRY_KINDS[e.kind]}
          </span>
          {fixes.length ? (
            <a href={`#${fixes[0].id}`} className="rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-800">
              Corrigido depois
            </a>
          ) : null}
        </div>
        {e.amends_id ? (
          <p className="text-amber-800">
            <a href={`#${e.amends_id}`} className="underline">
              Correção de um registro anterior
            </a>
            . Motivo: {e.amend_reason}
          </p>
        ) : null}
        {e.tooth || e.procedure ? (
          <p className="text-slate-600">{[e.tooth, e.procedure].filter(Boolean).join(" · ")}</p>
        ) : null}
        {e.teeth?.length ? (
            <ul className="flex flex-wrap gap-1.5">
              {e.teeth.map((m) => (
                <li key={`${m.tooth}-${m.treatment}-${m.status}`} className={`rounded-full border px-2.5 py-0.5 text-xs ${MARK_BADGE[m.status]}`}>
                  <strong>{m.tooth}</strong> {markText(m)} · {STATUS_LABEL[m.status]}
                </li>
              ))}
            </ul>
          ) : null}
          <p className="whitespace-pre-wrap break-words">{e.description}</p>
        <p className="text-xs text-slate-500">
          {e.dentist_name}, {e.dentist_cro} · salvo em {formatDateBR(dateInTz(new Date(e.created_at), tz))} às{" "}
          {timeInTz(new Date(e.created_at), tz)}
        </p>
        {canWrite ? (
          <details>
            <summary className="cursor-pointer text-xs font-medium text-brand">Corrigir</summary>
            <div className="mt-3">
              <ActionForm action={saveEntry} confirm={{ title: `Salvar a correção no prontuário de ${patient.full_name}?`, message: "O registro original continua guardado. A correção não pode ser editada nem apagada.", details: [{ label: "Dentes", name: "teeth_summary" }, { label: "Motivo", name: "amend_reason" }] }} submitLabel="Salvar correção">
                <input type="hidden" name="patient_id" value={patient.id} />
                <input type="hidden" name="amends_id" value={e.id} />
                <input type="hidden" name="kind" value={e.kind} />
                <DentistPicker dentists={dentists} />
                <div className="grid gap-4 sm:grid-cols-3">
                  <Field label="Data" name="entry_date" type="date" max={today} defaultValue={e.entry_date} required />
                  <Field label={odontogram ? "Outra região" : "Dente ou região"} name="tooth" maxLength={120} defaultValue={e.tooth ?? ""} />
                  <Field label="Procedimento" name="procedure" maxLength={300} defaultValue={e.procedure ?? ""} />
                </div>
                {odontogram ? (
                    <OdontogramField before={[]} initial={e.teeth} startDeciduous={startDeciduous} collapsed />
                  ) : null}
                  <Textarea label="Texto correto" name="description" rows={4} maxLength={8000} defaultValue={e.description} required />
                <Field label="Motivo da correção" name="amend_reason" maxLength={500} required />
              </ActionForm>
            </div>
          </details>
        ) : null}
      </article>
    </Card>
  );
}
