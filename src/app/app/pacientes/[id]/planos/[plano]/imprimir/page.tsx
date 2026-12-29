import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PrintButton } from "@/components/print-button";
import { Notice } from "@/components/clinical";
import { Skeleton } from "@/components/ui";
import { formatPhone } from "@/lib/agenda";
import { logoUrl } from "@/lib/branding";
import { formatCpf } from "@/lib/clinical";
import { sp } from "@/lib/form";
import { formatCents } from "@/lib/money";
import { itemLabel, planTotal, type PlanVersion, type VersionItem } from "@/lib/plans";
import { formatDateBR, todayInTz } from "@/lib/time";
import { loadPlan } from "../../load";

export const metadata = { title: "Plano de tratamento para impressão · Agenda do Dente" };

export default function ImprimirPlanoPage(props: PageProps<"/app/pacientes/[id]/planos/[plano]/imprimir">) {
  return (
    <Suspense fallback={<Skeleton className="h-96" />}>
      <Sheet {...props} />
    </Suspense>
  );
}

type Doc = Pick<PlanVersion, "dentist_name" | "dentist_cro" | "total_cents" | "notes" | "snapshot"> & { items: VersionItem[] };

/** Documento entregue ao paciente: lista as etapas e mostra só o valor total, nunca o de cada uma. */
async function Sheet({ params, searchParams }: PageProps<"/app/pacientes/[id]/planos/[plano]/imprimir">) {
  const { id, plano } = await params;
  const query = await searchParams;
  const { supabase, active, plan: found, items } = await loadPlan(id, plano);
  const plan = found!;
  const asked = sp(query.versao);
  // Sem alteração pendente, o que vale é a última versão aceita.
  const number = asked && /^\d{1,4}$/.test(asked) ? Number(asked) : plan.status === "draft" ? null : plan.version;

  let version: PlanVersion | null = null;
  let doc: Doc;
  if (number) {
    const { data } = await supabase.from("treatment_plan_versions").select("*").eq("plan_id", plano).eq("number", number).maybeSingle();
    if (!data) notFound();
    version = data as PlanVersion;
    doc = version;
  } else {
    const [{ data: patient }, { data: clinic }] = await Promise.all([
      supabase.from("patients").select("full_name, cpf, guardian_name").eq("id", id).single(),
      supabase.from("clinics").select("name, phone, address").eq("id", active.clinicId).single(),
    ]);
    if (!patient || !clinic) notFound();
    doc = { ...plan, total_cents: planTotal(plan, items), items, snapshot: { patient, clinic } };
  }
  await supabase.rpc("log_event", { p_clinic: active.clinicId, p_action: "export", p_entity: "treatment_plans", p_entity_id: plano });

  const { patient, clinic } = doc.snapshot;
  const logo = logoUrl(active.logoPath);
  const date = version ? version.accepted_on : todayInTz(active.timezone);

  return (
    <div className="mx-auto max-w-3xl space-y-6 print:max-w-none print:space-y-0">
      <style>{"@page{size:A4;margin:16mm}"}</style>
      <div className="space-y-4 print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link href={`/app/pacientes/${id}/planos/${plano}`} className="text-sm text-brand hover:underline">
            ‹ Voltar ao plano
          </Link>
          <PrintButton />
        </div>
        {version ? null : (
          <Notice>Depois que o paciente assinar, volte ao plano e use “Registrar aceite”.</Notice>
        )}
      </div>
      <section className="flex min-h-[900px] flex-col bg-white p-10 text-sm text-black shadow-sm print:min-h-[255mm] print:p-0 print:shadow-none">
        <header className="flex items-center gap-4 border-b border-slate-400 pb-4">
          {logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logo} alt="" className="h-14 w-auto max-w-40 object-contain" />
          ) : null}
          <div>
            <p className="text-base font-bold">{clinic.name}</p>
            {clinic.address ? <p>{clinic.address}</p> : null}
            {clinic.phone ? <p>Telefone: {formatPhone(clinic.phone)}</p> : null}
            <p>
              {doc.dentist_name}, cirurgião(ã)-dentista, {doc.dentist_cro}
            </p>
          </div>
        </header>
        <div className="flex-1 space-y-6 py-8">
          <h1 className="text-center text-lg font-bold uppercase tracking-wide">Plano de tratamento</h1>
          <div>
            <p>
              <strong>Paciente:</strong> {patient.full_name}
              {patient.cpf ? `, CPF ${formatCpf(patient.cpf)}` : ""}
            </p>
            {patient.guardian_name ? (
              <p>
                <strong>Responsável legal:</strong> {patient.guardian_name}
              </p>
            ) : null}
            <p>
              <strong>Data:</strong> {formatDateBR(date)}
            </p>
          </div>
          <div>
            <h2 className="mb-2 font-bold">Procedimentos propostos</h2>
            <ol className="list-decimal space-y-1.5 pl-6">
              {doc.items.map((i) => (
                <li key={i.id} className="break-inside-avoid pl-1">
                  {itemLabel(i)}
                </li>
              ))}
            </ol>
          </div>
          <p className="flex items-baseline justify-between border-y border-slate-400 py-3">
            <span className="text-base font-bold">Valor total do tratamento</span>
            <span className="text-xl font-bold tabular-nums">{formatCents(doc.total_cents)}</span>
          </p>
          {doc.notes ? (
            <div>
              <h2 className="font-bold">Observações</h2>
              <p className="whitespace-pre-wrap">{doc.notes}</p>
            </div>
          ) : null}
        </div>
        <footer className="break-inside-avoid space-y-16">
          <p>
            Recebi as explicações sobre os procedimentos acima e aceito este plano de tratamento e o valor total.
            {version ? ` Aceite registrado em ${formatDateBR(version.accepted_on)}, por ${version.accepted_by}.` : ""}
          </p>
          <div className="grid grid-cols-2 gap-10 text-center text-xs">
            <p className="border-t border-black pt-1">
              <span className="block text-sm font-semibold">{patient.guardian_name ?? patient.full_name}</span>
              {patient.guardian_name ? "Responsável legal" : "Paciente ou responsável legal"}
            </p>
            <p className="border-t border-black pt-1">
              <span className="block text-sm font-semibold">{doc.dentist_name}</span>
              Cirurgião(ã)-dentista · {doc.dentist_cro}
            </p>
          </div>
          {version ? null : <p>Data da assinatura: ____/____/________</p>}
        </footer>
      </section>
    </div>
  );
}
