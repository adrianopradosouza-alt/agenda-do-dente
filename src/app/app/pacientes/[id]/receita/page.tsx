import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { ActionForm } from "@/components/action-form";
import { DentistPicker, Notice, Textarea } from "@/components/clinical";
import { Card, Skeleton } from "@/components/ui";
import { isPrescription, type DocumentKind, type PrescriptionContent } from "@/lib/clinical";
import { requireClinical } from "@/lib/clinical-access";
import { sp } from "@/lib/form";
import { isManager } from "@/lib/roles";
import { issuePrescription } from "../prontuario/actions";
import { PrescriptionItems } from "./items";

export const metadata = { title: "Nova receita · Agenda do Dente" };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default function ReceitaPage(props: PageProps<"/app/pacientes/[id]/receita">) {
  return (
    <div className="max-w-2xl space-y-6">
      <Suspense fallback={<Skeleton className="h-96" />}>
        <NewPrescription {...props} />
      </Suspense>
    </div>
  );
}

async function NewPrescription({ params, searchParams }: PageProps<"/app/pacientes/[id]/receita">) {
  const { id } = await params;
  const modelo = sp((await searchParams).modelo);
  const { supabase, active, dentists, blocked } = await requireClinical(id);
  const back = `/app/pacientes/${id}/prontuario`;
  if (blocked) redirect(back);

  const [{ data: patient }, { data: clinic }, { data: anamnesis }, { data: base }] = await Promise.all([
    supabase.from("patients").select("full_name, birth_date, sex, address").eq("id", id).eq("clinic_id", active.clinicId).maybeSingle(),
    supabase.from("clinics").select("address, phone").eq("id", active.clinicId).single(),
    supabase
      .from("clinical_anamneses")
      .select("allergies, medications")
      .eq("patient_id", id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    modelo && UUID.test(modelo)
      ? supabase.from("clinical_documents").select("kind, content").eq("id", modelo).eq("patient_id", id).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);
  if (!patient) notFound();
  const previous = base && isPrescription(base.kind as DocumentKind) ? (base.content as PrescriptionContent) : null;
  const clinicReady = Boolean(clinic?.address?.trim());
  const antimicrobialReady = clinicReady && Boolean(clinic?.phone?.trim() && patient.birth_date && patient.sex);

  return (
    <>
      <div>
        <Link href={back} className="text-sm text-brand hover:underline">
          ‹ Prontuário
        </Link>
        <h1 className="mt-1 text-2xl font-bold">Nova receita</h1>
        <p className="text-sm text-slate-600">{patient.full_name}</p>
      </div>

      {anamnesis?.allergies ? (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          <strong>Alergias:</strong> {anamnesis.allergies}
          {anamnesis.medications ? (
            <>
              <br />
              <strong>Em uso:</strong> {anamnesis.medications}
            </>
          ) : null}
        </div>
      ) : (
        <Notice>Este paciente ainda não tem anamnese. Confirme alergias e medicamentos em uso antes de prescrever.</Notice>
      )}

      {!clinicReady ? (
        <Notice>
          Falta o endereço do consultório, obrigatório na receita.{" "}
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
          <ActionForm action={issuePrescription} confirm={{ title: `Emitir esta receita para ${patient.full_name}?`, message: "Depois de emitida, não pode ser editada, só cancelada." }} submitLabel="Emitir receita" pendingLabel="Emitindo...">
            <input type="hidden" name="patient_id" value={id} />
            <DentistPicker dentists={dentists} />
            <fieldset className="space-y-2 text-sm">
              <legend className="mb-1 font-medium text-slate-700">Tipo de receita</legend>
              <label className="flex items-start gap-2">
                <input type="radio" name="kind" value="prescription" defaultChecked={base?.kind !== "antimicrobial" || !antimicrobialReady} className="mt-1" />
                <span>
                  <strong>Comum</strong>, em uma via
                </span>
              </label>
              <label className={`flex items-start gap-2 ${antimicrobialReady ? "" : "text-slate-400"}`}>
                <input
                  type="radio"
                  name="kind"
                  value="antimicrobial"
                  disabled={!antimicrobialReady}
                  defaultChecked={antimicrobialReady && base?.kind === "antimicrobial"}
                  className="mt-1"
                />
                <span>
                  <strong>Antimicrobiano (antibiótico)</strong>, em duas vias e com validade de 10 dias
                </span>
              </label>
              {!antimicrobialReady ? (
                <p className="text-xs text-slate-600">
                  Para antimicrobiano, faltam dados obrigatórios: telefone do consultório, ou data de nascimento e sexo no{" "}
                  <Link href={`/app/pacientes/${id}`} className="text-brand underline">
                    cadastro do paciente
                  </Link>
                  .
                </p>
              ) : null}
            </fieldset>
            <Notice>
              Não use para medicamentos controlados (tarja preta ou receita de controle especial). Eles exigem
              formulário próprio da Anvisa.
            </Notice>
            <PrescriptionItems initial={previous?.items} />
            <Textarea label="Orientações (opcional)" name="notes" maxLength={2000} defaultValue={previous?.notes ?? ""} />
            <p className="text-xs text-slate-500">
              Confira tudo antes de emitir: a receita emitida não pode ser editada, só cancelada.
            </p>
          </ActionForm>
        </Card>
      )}
    </>
  );
}
