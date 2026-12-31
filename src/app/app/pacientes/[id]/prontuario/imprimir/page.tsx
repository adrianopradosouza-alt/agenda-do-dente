import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Arches, Legend, OdontogramDefs, Tooth, lookOf } from "@/components/odontogram/tooth";
import { PrintButton } from "@/components/print-button";
import { Skeleton } from "@/components/ui";
import { formatPhone } from "@/lib/agenda";
import { ENTRY_KINDS, SEX_LABELS, formatCpf, type Anamnesis, type Entry } from "@/lib/clinical";
import { requireClinical } from "@/lib/clinical-access";
import { fetchAll } from "@/lib/export";
import { IMAGE_KINDS, teethText } from "@/lib/images";
import { getImages } from "@/lib/images-server";
import { effectiveEntries, isDeciduous, marksSummary, mouthState } from "@/lib/odontogram";
import { dateInTz, formatDateBR, timeInTz, todayInTz } from "@/lib/time";
import type { Patient } from "../../../fields";

export const metadata = { title: "Prontuário para impressão · Agenda do Dente" };

export default function ImprimirProntuarioPage(props: PageProps<"/app/pacientes/[id]/prontuario/imprimir">) {
  return (
    <Suspense fallback={<Skeleton className="h-96" />}>
      <Sheet {...props} />
    </Suspense>
  );
}

async function Sheet({ params }: PageProps<"/app/pacientes/[id]/prontuario/imprimir">) {
  const { id } = await params;
  const { supabase, active } = await requireClinical(id);
  const tz = active.timezone;
  const [{ data: patient }, { data: clinic }, { data: anamnesis }] = await Promise.all([
    supabase.from("patients").select("*").eq("id", id).eq("clinic_id", active.clinicId).maybeSingle(),
    supabase.from("clinics").select("name, phone, address").eq("id", active.clinicId).single(),
    supabase
      .from("clinical_anamneses")
      .select("*")
      .eq("patient_id", id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);
  if (!patient) notFound();
  const entries = await fetchAll<Entry>((from, to) =>
    supabase
      .from("clinical_entries")
      .select("*")
      .eq("patient_id", id)
      .order("entry_date")
      .order("created_at")
      .range(from, to),
  );
  const images = ((await getImages(supabase, id)) ?? []).filter((i) => !i.voided_at).reverse();
  const mouth = mouthState(effectiveEntries(entries).flatMap((e) => e.teeth ?? []));
  const marked = Object.keys(mouth).map(Number);
  await supabase.rpc("log_event", {
    p_clinic: active.clinicId,
    p_action: "export",
    p_entity: "medical_record",
    p_entity_id: id,
  });

  const p = patient as Patient;
  const a = anamnesis as Anamnesis | null;
  const personal = [
    ["Nascimento", p.birth_date ? formatDateBR(p.birth_date) : null],
    ["Sexo", p.sex ? SEX_LABELS[p.sex] : null],
    ["CPF", formatCpf(p.cpf)],
    ["Telefone", formatPhone(p.phone)],
    ["Endereço", p.address],
    ["Responsável legal", p.guardian_name],
  ].filter((r) => r[1]);
  const health = a
    ? [
        ["Queixa principal", a.chief_complaint],
        ["Alergias", a.allergies],
        ["Medicamentos em uso", a.medications],
        ["Condições de saúde", a.conditions.join(", ")],
        ["Outras informações", a.notes],
      ].filter((r) => r[1])
    : [];

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <style>{"@page{size:A4;margin:16mm}"}</style>
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link href={`/app/pacientes/${id}/prontuario`} className="text-sm text-brand hover:underline">
          ‹ Voltar ao prontuário
        </Link>
        <PrintButton />
      </div>
      <div className="space-y-6 bg-white p-8 text-sm text-black shadow-sm print:p-0 print:shadow-none">
        <header className="border-b border-slate-400 pb-3">
          <p className="font-bold">{clinic?.name}</p>
          <p>{[clinic?.address, formatPhone(clinic?.phone)].filter(Boolean).join(" · ")}</p>
          <h1 className="mt-4 text-xl font-bold">Prontuário odontológico</h1>
          <p>Impresso em {formatDateBR(todayInTz(tz))}</p>
        </header>
        <Rows title={p.full_name} rows={personal} />
        {a ? (
          <Rows title={`Anamnese (${formatDateBR(dateInTz(new Date(a.created_at), tz))}, ${a.dentist_name}, ${a.dentist_cro})`} rows={health} />
        ) : null}
        {marked.length ? (
          <section className="break-inside-avoid space-y-3">
            <h2 className="font-bold">Odontograma</h2>
            <OdontogramDefs />
            {[false, true]
              .filter((deciduous) => marked.some((t) => isDeciduous(t) === deciduous))
              .map((deciduous) => (
                <Arches key={String(deciduous)} deciduous={deciduous} print>
                  {(t) => (
                    <>
                      <Tooth tooth={t} look={lookOf(mouth[t])} className="mx-auto w-full max-w-10" />
                      <span className="block text-center text-[10px] font-semibold">{t}</span>
                    </>
                  )}
                </Arches>
              ))}
            <Legend />
          </section>
        ) : null}
        {images.length ? (
          <section>
            <h2 className="mb-2 font-bold">Imagens e exames guardados no sistema</h2>
            <ul className="space-y-1">
              {images.map((i) => (
                <li key={i.id} className="break-inside-avoid break-words">
                  {[formatDateBR(i.taken_on), IMAGE_KINDS[i.kind], teethText(i.teeth), i.dentist_name].filter(Boolean).join(" · ")}
                  {i.notes ? <span className="block whitespace-pre-wrap">{i.notes}</span> : null}
                </li>
              ))}
            </ul>
          </section>
        ) : null}
        <section>
          <h2 className="mb-2 font-bold">Registros clínicos</h2>
          {entries.length === 0 ? <p>Nenhum registro.</p> : null}
          <div className="space-y-4">
            {entries.map((e) => (
              <article key={e.id} className="break-inside-avoid border-t border-slate-300 pt-3">
                <p className="font-semibold">
                  {formatDateBR(e.entry_date)} · {ENTRY_KINDS[e.kind]}
                  {e.tooth ? ` · ${e.tooth}` : ""}
                  {e.procedure ? ` · ${e.procedure}` : ""}
                </p>
                {e.amends_id ? (
                  <p className="italic">
                    Correção do registro de {formatDateBR(entries.find((x) => x.id === e.amends_id)?.entry_date ?? e.entry_date)}.
                    Motivo: {e.amend_reason}
                  </p>
                ) : null}
                {e.teeth?.length ? <p>Dentes: {marksSummary(e.teeth)}.</p> : null}
                <p className="whitespace-pre-wrap break-words">{e.description}</p>
                <p className="mt-1 text-xs">
                  Salvo por {e.dentist_name}, {e.dentist_cro}, em {formatDateBR(dateInTz(new Date(e.created_at), tz))} às{" "}
                  {timeInTz(new Date(e.created_at), tz)}
                </p>
                <div className="mt-8 grid grid-cols-2 gap-10 text-center text-xs">
                  <p className="border-t border-black pt-1">Cirurgião(ã)-dentista</p>
                  <p className="border-t border-black pt-1">Paciente ou responsável legal</p>
                </div>
              </article>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}

function Rows({ title, rows }: { title: string; rows: (string | null)[][] }) {
  return (
    <section>
      <h2 className="mb-1 font-bold">{title}</h2>
      {rows.map(([label, value]) => (
        <p key={label} className="whitespace-pre-wrap break-words">
          <span className="font-semibold">{label}:</span> {value}
        </p>
      ))}
    </section>
  );
}
