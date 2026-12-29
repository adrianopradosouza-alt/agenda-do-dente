import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Notice } from "@/components/clinical";
import { PrintButton } from "@/components/print-button";
import { Skeleton } from "@/components/ui";
import { formatPhone } from "@/lib/agenda";
import { logoUrl } from "@/lib/branding";
import { formatCpf } from "@/lib/clinical";
import { METHOD_LABELS, requireFinance, requireUuid, type Payment } from "@/lib/finance";
import { formatCents } from "@/lib/money";
import { formatDateBR, todayInTz } from "@/lib/time";

export const metadata = { title: "Comprovante de pagamento · Agenda do Dente" };

export default function ComprovantePage(props: PageProps<"/app/financeiro/comprovante/[id]">) {
  return (
    <Suspense fallback={<Skeleton className="h-96" />}>
      <Sheet {...props} />
    </Suspense>
  );
}

type Row = Payment & { charges: { description: string; patients: { full_name: string; cpf: string | null } } };

async function Sheet({ params }: PageProps<"/app/financeiro/comprovante/[id]">) {
  const { id } = await params;
  requireUuid(id);
  const { supabase, active } = await requireFinance();
  const [{ data }, { data: clinic }] = await Promise.all([
    supabase
      .from("charge_payments")
      .select("*, charges(description, patients(full_name, cpf))")
      .eq("id", id)
      .eq("clinic_id", active.clinicId)
      .eq("kind", "payment")
      .is("voided_at", null)
      .maybeSingle(),
    supabase.from("clinics").select("name, phone, address").eq("id", active.clinicId).single(),
  ]);
  if (!data || !clinic) notFound();
  const p = data as Row;
  const patient = p.charges.patients;
  const logo = logoUrl(active.logoPath);

  return (
    <div className="mx-auto max-w-3xl space-y-6 print:max-w-none print:space-y-0">
      <style>{"@page{size:A4;margin:16mm}"}</style>
      <div className="space-y-4 print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link href={`/app/financeiro/cobrancas/${p.charge_id}`} className="text-sm text-brand hover:underline">
            ‹ Voltar à cobrança
          </Link>
          <PrintButton />
        </div>
        <Notice>
          Este comprovante não tem valor fiscal. Dentista que atende como pessoa física emite o recibo pelo{" "}
          <a href="https://www.gov.br/receitafederal/pt-br/assuntos/orientacao-tributaria/auditoria-fiscal/conformidade/perguntas-e-respostas-receita-saude" target="_blank" rel="noopener noreferrer" className="font-semibold underline">
            Receita Saúde
          </a>
          . Confirme com seu contador.
        </Notice>
      </div>
      <section className="space-y-8 bg-white p-10 text-sm text-black shadow-sm print:p-0 print:shadow-none">
        <header className="flex items-center gap-4 border-b border-slate-400 pb-4">
          {logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logo} alt="" className="h-14 w-auto max-w-40 object-contain" />
          ) : null}
          <div>
            <p className="text-base font-bold">{clinic.name}</p>
            {clinic.address ? <p>{clinic.address}</p> : null}
            {clinic.phone ? <p>Telefone: {formatPhone(clinic.phone)}</p> : null}
          </div>
        </header>
        <h1 className="text-center text-lg font-bold uppercase tracking-wide">Comprovante de pagamento</h1>
        <dl className="space-y-2">
          {[
            ["Paciente", patient.full_name + (patient.cpf ? `, CPF ${formatCpf(patient.cpf)}` : "")],
            ["Referente a", p.charges.description],
            ["Data do pagamento", formatDateBR(p.paid_on)],
            ["Forma", METHOD_LABELS[p.method]],
          ].map(([label, value]) => (
            <div key={label} className="flex gap-2">
              <dt className="font-bold">{label}:</dt>
              <dd className="min-w-0 break-words">{value}</dd>
            </div>
          ))}
        </dl>
        <p className="flex items-baseline justify-between border-y border-slate-400 py-3">
          <span className="text-base font-bold">Valor recebido</span>
          <span className="text-xl font-bold tabular-nums">{formatCents(p.amount_cents)}</span>
        </p>
        <p className="text-xs">
          Emitido em {formatDateBR(todayInTz(active.timezone))}. Documento sem valor fiscal: não substitui o recibo do Receita Saúde nem a nota fiscal.
        </p>
      </section>
    </div>
  );
}
