import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ActionForm } from "@/components/action-form";
import { DentistPicker, Textarea, WriteBlocked } from "@/components/clinical";
import { Alert, ButtonLink, Card, Field, Select, Skeleton } from "@/components/ui";
import {
  CONDITIONS,
  DOCUMENT_KINDS,
  ENTRY_KINDS,
  ageOn,
  type Anamnesis,
  type ClinicalDocument,
  type Entry,
} from "@/lib/clinical";
import { requireClinical } from "@/lib/clinical-access";
import { sp } from "@/lib/form";
import { messageFor } from "@/lib/messages";
import { dateInTz, formatDateBR, timeInTz, todayInTz } from "@/lib/time";
import type { Patient } from "../../fields";
import { saveAnamnesis, saveEntry } from "./actions";

const OK: Record<string, string> = {
  anamnese: "Anamnese salva.",
  registro: "Registro salvo no prontuário.",
  correcao: "Correção salva. O registro original continua guardado.",
};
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

  const [{ data: patient }, { data: anamneses }, { data: entriesData }, { data: docs }, { data: appt }] = await Promise.all([
    supabase.from("patients").select("*").eq("id", id).eq("clinic_id", active.clinicId).maybeSingle(),
    supabase.from("clinical_anamneses").select("*").eq("patient_id", id).order("created_at", { ascending: false }).limit(20),
    supabase
      .from("clinical_entries")
      .select("*")
      .eq("patient_id", id)
      .order("entry_date", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(1000),
    supabase
      .from("clinical_documents")
      .select("id, kind, created_at, cancelled_at, dentist_name")
      .eq("patient_id", id)
      .order("created_at", { ascending: false })
      .limit(200),
    apptParam && UUID.test(apptParam)
      ? supabase.from("appointments").select("id, starts_at, procedure").eq("id", apptParam).eq("patient_id", id).maybeSingle()
      : Promise.resolve({ data: null }),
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
  const documents = (docs ?? []) as Pick<ClinicalDocument, "id" | "kind" | "created_at" | "cancelled_at" | "dentist_name">[];
  const corrections = new Map<string, Entry[]>();
  for (const e of entries) {
    if (e.amends_id) corrections.set(e.amends_id, [...(corrections.get(e.amends_id) ?? []), e]);
  }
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
              p.birth_date ? `${ageOn(p.birth_date, today)} anos` : null,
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

      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <div className="min-w-0 space-y-6">
          {!blocked ? (
            <Card>
              <h2 className="mb-4 font-semibold">Novo registro</h2>
              <ActionForm action={saveEntry} confirm={{ title: `Salvar este registro no prontuário de ${p.full_name}?`, message: "Depois de salvo, não pode ser editado nem apagado, só corrigido com um novo registro.", details: [{ label: "Tipo", name: "kind" }, { label: "Data", name: "entry_date" }, { label: "Dente", name: "tooth" }, { label: "Procedimento", name: "procedure" }] }} submitLabel="Salvar no prontuário" key={entries.length}>
                <input type="hidden" name="patient_id" value={id} />
                {appt ? <input type="hidden" name="appointment_id" value={appt.id} /> : null}
                <DentistPicker dentists={dentists} />
                <div className="grid gap-4 sm:grid-cols-2">
                  <Select label="Tipo" name="kind" defaultValue="evolution">
                    {Object.entries(ENTRY_KINDS).map(([k, label]) => (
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
                  <Field label="Dente ou região" name="tooth" maxLength={120} placeholder="Ex.: 36, arcada superior" />
                  <Field label="Procedimento" name="procedure" maxLength={300} defaultValue={appt?.procedure ?? ""} />
                </div>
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
            <h2 className="font-semibold">Histórico clínico</h2>
            {entries.length === 0 ? (
              <Card>
                <p className="text-sm text-slate-500">Nenhum registro ainda.</p>
              </Card>
            ) : (
              entries.map((e) => {
                const fixes = corrections.get(e.id) ?? [];
                return (
                  <Card key={e.id} className="p-5">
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
                      <p className="whitespace-pre-wrap break-words">{e.description}</p>
                      <p className="text-xs text-slate-500">
                        {e.dentist_name}, {e.dentist_cro} · salvo em {formatDateBR(dateInTz(new Date(e.created_at), tz))} às{" "}
                        {timeInTz(new Date(e.created_at), tz)}
                      </p>
                      {!blocked ? (
                        <details>
                          <summary className="cursor-pointer text-xs font-medium text-brand">Corrigir</summary>
                          <div className="mt-3">
                            <ActionForm action={saveEntry} confirm={{ title: `Salvar a correção no prontuário de ${p.full_name}?`, message: "O registro original continua guardado. A correção não pode ser editada nem apagada.", details: [{ label: "Motivo", name: "amend_reason" }] }} submitLabel="Salvar correção">
                              <input type="hidden" name="patient_id" value={id} />
                              <input type="hidden" name="amends_id" value={e.id} />
                              <input type="hidden" name="kind" value={e.kind} />
                              <DentistPicker dentists={dentists} />
                              <div className="grid gap-4 sm:grid-cols-3">
                                <Field label="Data" name="entry_date" type="date" max={today} defaultValue={e.entry_date} required />
                                <Field label="Dente ou região" name="tooth" maxLength={120} defaultValue={e.tooth ?? ""} />
                                <Field label="Procedimento" name="procedure" maxLength={300} defaultValue={e.procedure ?? ""} />
                              </div>
                              <Textarea label="Texto correto" name="description" rows={4} maxLength={8000} defaultValue={e.description} required />
                              <Field label="Motivo da correção" name="amend_reason" maxLength={500} required />
                            </ActionForm>
                          </div>
                        </details>
                      ) : null}
                    </article>
                  </Card>
                );
              })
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

          <Card>
            <h2 className="mb-3 font-semibold">Receitas e atestados</h2>
            {documents.length === 0 ? (
              <p className="text-sm text-slate-500">Nenhum documento emitido.</p>
            ) : (
              <ul className="space-y-2">
                {documents.map((d) => (
                  <li key={d.id}>
                    <Link
                      href={`/app/documentos/${d.id}`}
                      prefetch={false}
                      className="block rounded-lg border border-slate-200 p-3 text-sm hover:bg-slate-50"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium">{DOCUMENT_KINDS[d.kind]}</span>
                        {d.cancelled_at ? (
                          <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs text-red-700">Cancelado</span>
                        ) : null}
                      </div>
                      <div className="text-slate-500">
                        {formatDateBR(dateInTz(new Date(d.created_at), tz))} · {d.dentist_name}
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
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
