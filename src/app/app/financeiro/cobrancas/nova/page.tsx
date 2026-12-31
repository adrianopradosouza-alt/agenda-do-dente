import Link from "next/link";
import { Suspense } from "react";
import { ActionForm } from "@/components/action-form";
import { Alert, Button, Card, Skeleton } from "@/components/ui";
import { formatPhone } from "@/lib/agenda";
import { isUuid, requireFinance } from "@/lib/finance";
import { namePattern, searchTerm, sp } from "@/lib/form";
import { NO_PLAN_REASONS, getProcedures, isNoPlanReason } from "@/lib/plans";
import { dateInTz, formatDateBR, todayInTz } from "@/lib/time";
import { createCharge } from "../../actions";
import { InstallmentFields } from "../../parts";
import { ValueFields } from "./value-fields";

export const metadata = { title: "Nova cobrança · Agenda do Dente" };

export default function NovaCobrancaPage(props: PageProps<"/app/financeiro/cobrancas/nova">) {
  return (
    <div className="max-w-xl space-y-6">
      <div>
        <Link href="/app/financeiro/receber" className="text-sm text-brand hover:underline">
          ‹ A receber
        </Link>
        <h1 className="mt-1 text-2xl font-bold">Nova cobrança</h1>
        <p className="text-sm text-slate-600">Para consultas sem plano e valores avulsos. O plano de tratamento gera a cobrança sozinho no aceite.</p>
      </div>
      <Suspense fallback={<Skeleton className="h-96" />}>
        <Create {...props} />
      </Suspense>
    </div>
  );
}

async function Create({ searchParams }: PageProps<"/app/financeiro/cobrancas/nova">) {
  const params = await searchParams;
  const { supabase, active } = await requireFinance();
  const tz = active.timezone;
  const patientId = sp(params.paciente);
  const appointmentId = sp(params.consulta);

  if (isUuid(patientId)) {
    const [{ data: patient }, { data: appt }, procedures] = await Promise.all([
      supabase.from("patients").select("id, full_name").eq("id", patientId).eq("clinic_id", active.clinicId).maybeSingle(),
      isUuid(appointmentId)
        ? supabase.from("appointments").select("id, starts_at, procedure, no_plan_reason").eq("id", appointmentId).eq("patient_id", patientId).maybeSingle()
        : Promise.resolve({ data: null }),
      getProcedures(supabase, active.clinicId),
    ]);
    if (!patient) return <Alert>Paciente não encontrado.</Alert>;
    const reason = isNoPlanReason(appt?.no_plan_reason) && appt.no_plan_reason !== "other" ? NO_PLAN_REASONS[appt.no_plan_reason] : "";
    return (
      <Card className="space-y-4">
        <div className="rounded-lg bg-slate-50 px-4 py-3">
          <p className="text-xs text-slate-500">Paciente</p>
          <p className="font-semibold">{patient.full_name}</p>
          {appt ? <p className="text-sm text-slate-600">Consulta de {formatDateBR(dateInTz(new Date(appt.starts_at), tz))}</p> : null}
        </div>
        <ActionForm
          action={createCharge}
          confirm={{
            title: `Criar a cobrança de ${patient.full_name}?`,
            details: [
              { label: "Descrição", name: "descricao" },
              { label: "Valor", name: "valor" },
              { label: "Pagamento", name: "parcelas" },
              { label: "Vencimento", name: "vencimento" },
            ],
          }}
          submitLabel="Criar cobrança"
        >
          <input type="hidden" name="patient_id" value={patient.id} />
          {appt ? <input type="hidden" name="appointment_id" value={appt.id} /> : null}
          <ValueFields procedures={procedures ?? []} description={(appt?.procedure ?? reason).slice(0, 160)} />
          <InstallmentFields firstDue={todayInTz(tz)} />
          <p className="text-xs text-slate-500">Se o paciente já pagou, crie a cobrança e registre o recebimento na próxima tela.</p>
        </ActionForm>
      </Card>
    );
  }

  const busca = (sp(params.busca) ?? "").trim();
  const term = searchTerm(busca);
  const { data: results } = term
    ? await supabase
        .from("patients")
        .select("id, full_name, phone")
        .eq("clinic_id", active.clinicId)
        .is("archived_at", null)
        .filter("full_name", "imatch", namePattern(term))
        .order("full_name")
        .limit(20)
    : { data: null };
  return (
    <Card className="space-y-4">
      <h2 className="font-semibold">Quem é o paciente?</h2>
      <form className="flex gap-2">
        <input name="busca" defaultValue={busca} placeholder="Nome" aria-label="Nome do paciente" autoFocus className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2" />
        <Button variant="secondary">Buscar</Button>
      </form>
      {results?.length ? (
        <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
          {results.map((p) => (
            <li key={p.id}>
              <Link href={`/app/financeiro/cobrancas/nova?paciente=${p.id}`} className="flex justify-between gap-2 px-4 py-2.5 hover:bg-slate-50">
                <span className="font-medium">{p.full_name}</span>
                <span className="text-sm text-slate-500">{formatPhone(p.phone)}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : term ? (
        <p className="text-sm text-slate-500">Nenhum paciente encontrado.</p>
      ) : null}
    </Card>
  );
}
