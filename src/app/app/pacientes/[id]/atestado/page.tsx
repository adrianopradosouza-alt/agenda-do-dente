import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { ActionForm } from "@/components/action-form";
import { DentistPicker, Notice, Textarea } from "@/components/clinical";
import { Card, Skeleton } from "@/components/ui";
import { requireClinical } from "@/lib/clinical-access";
import { isManager } from "@/lib/roles";
import { todayInTz } from "@/lib/time";
import { issueCertificate } from "../prontuario/actions";
import { CertificateFields } from "./fields";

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

async function NewCertificate({ params }: PageProps<"/app/pacientes/[id]/atestado">) {
  const { id } = await params;
  const { supabase, active, dentists, blocked } = await requireClinical(id);
  const back = `/app/pacientes/${id}/prontuario`;
  if (blocked) redirect(back);
  const [{ data: patient }, { data: clinic }] = await Promise.all([
    supabase.from("patients").select("full_name").eq("id", id).eq("clinic_id", active.clinicId).maybeSingle(),
    supabase.from("clinics").select("address").eq("id", active.clinicId).single(),
  ]);
  if (!patient) notFound();

  return (
    <>
      <div>
        <Link href={back} className="text-sm text-brand hover:underline">
          ‹ Prontuário
        </Link>
        <h1 className="mt-1 text-2xl font-bold">Novo atestado</h1>
        <p className="text-sm text-slate-600">{patient.full_name}</p>
      </div>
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
          <ActionForm action={issueCertificate} submitLabel="Emitir" pendingLabel="Emitindo...">
            <input type="hidden" name="patient_id" value={id} />
            <DentistPicker dentists={dentists} />
            <CertificateFields today={todayInTz(active.timezone)} />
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
