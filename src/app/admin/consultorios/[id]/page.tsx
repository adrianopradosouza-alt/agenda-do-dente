import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ConfirmForm } from "@/components/confirm";
import { Button, ButtonLink, Card, Field, Select, Skeleton } from "@/components/ui";
import {
  ADMIN_TZ,
  PAYMENT_METHOD_LABELS,
  getClinic,
  listClinicPayments,
  listTeam,
  renewalBase,
  requirePlatformAdmin,
  situationOf,
} from "@/lib/admin";
import { formatPhone, whatsappLink } from "@/lib/agenda";
import { GRACE_DAYS } from "@/lib/billing";
import { OFFER, YEARLY_TOTAL } from "@/lib/offer";
import { ROLE_LABELS } from "@/lib/roles";
import { addMonths, dateInTz, formatDateBR, todayInTz } from "@/lib/time";
import { registerPayment, saveAccess } from "../../actions";
import { Messages } from "../../messages";
import { Badge, Empty, PaymentList } from "../../parts";
import { PaymentFields } from "./payment-fields";

type Props = PageProps<"/admin/consultorios/[id]">;

export default function ConsultorioPage(props: Props) {
  return (
    <div className="space-y-6">
      <Link href="/admin/consultorios" className="text-sm text-brand hover:underline">
        ‹ Consultórios
      </Link>
      <Suspense fallback={<Skeleton className="h-96" />}>
        <Detail {...props} />
      </Suspense>
    </div>
  );
}

async function Detail({ params, searchParams }: Props) {
  const [{ id }, query, { supabase }] = await Promise.all([params, searchParams, requirePlatformAdmin()]);
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) notFound();
  const [clinic, team, payments] = await Promise.all([
    getClinic(supabase, id),
    listTeam(supabase, id),
    listClinicPayments(supabase, id),
  ]);
  if (!clinic) notFound();

  const today = todayInTz(ADMIN_TZ);
  const situation = situationOf(clinic, today);
  const base = renewalBase(clinic, today);
  const whatsapp = whatsappLink(clinic.phone);
  const day = (iso: string) => formatDateBR(dateInTz(new Date(iso), ADMIN_TZ));
  const price = (reais: number) => reais.toFixed(2).replace(".", ",");

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">{clinic.name}</h1>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-slate-600">
            <Badge situation={situation} />
            {situation.detail}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {whatsapp ? (
            <ButtonLink href={whatsapp} target="_blank" rel="noreferrer" variant="secondary">
              WhatsApp
            </ButtonLink>
          ) : null}
          {clinic.owner_email ? (
            <a
              href={`mailto:${clinic.owner_email}`}
              className="inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 transition hover:bg-slate-50"
            >
              E-mail
            </a>
          ) : null}
        </div>
      </div>
      <Messages params={query} />

      <dl className="grid grid-cols-2 gap-x-4 gap-y-5 rounded-xl border border-slate-200 bg-white p-6 text-sm shadow-sm sm:grid-cols-4">
        <Item label="Cliente desde" value={day(clinic.created_at)} />
        <Item label="Último uso" value={clinic.last_activity_at ? day(clinic.last_activity_at) : "Ainda não usou"} />
        <Item label="Telefone" value={formatPhone(clinic.phone) || "Não informado"} />
        <Item label="Agendamento online" value={clinic.booking_enabled ? "Ligado" : "Desligado"} />
        <Item label="Pacientes" value={clinic.patients} />
        <Item label="Consultas em 30 dias" value={clinic.appointments_30d} />
        <Item label="Dentistas ativos" value={clinic.dentists} />
        <Item label="Pessoas na equipe" value={clinic.members} />
      </dl>

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Card>
          <h2 className="font-semibold">Registrar pagamento</h2>
          <p className="mb-4 text-sm text-slate-600">Libera o acesso na hora, até a data “Pago até”.</p>
          <ConfirmForm
            // A chave muda depois de cada registro, para os valores sugeridos se atualizarem.
            key={`${clinic.plan_status}-${base}-${payments.length}`}
            action={registerPayment}
            confirm={{
              title: `Registrar pagamento de ${clinic.name}?`,
              details: [
                { label: "Plano", name: "plan" },
                { label: "Valor (R$)", name: "amount" },
                { label: "Forma", name: "method" },
                { label: "Pago em", name: "paid_on" },
                { label: "Pago até", name: "covers_until" },
              ],
            }}
            className="space-y-4"
          >
            <input type="hidden" name="clinic_id" value={clinic.id} />
            <PaymentFields
              today={today}
              initial={clinic.last_payment?.plan ?? "monthly"}
              plans={[
                { value: "monthly", label: "Mensal", amount: price(OFFER.monthlyPrice), coversUntil: addMonths(base, 1) },
                { value: "yearly", label: "Anual", amount: price(YEARLY_TOTAL), coversUntil: addMonths(base, 12) },
              ]}
              methods={Object.entries(PAYMENT_METHOD_LABELS).map(([value, label]) => ({ value, label }))}
            />
            <Button>Registrar pagamento</Button>
          </ConfirmForm>
        </Card>

        <Card>
          <h2 className="font-semibold">Acesso e anotações</h2>
          <p className="mb-4 text-sm text-slate-600">
            Para dar mais dias de teste, bloquear ou corrigir datas. Depois do vencimento há {GRACE_DAYS} dias de tolerância.
          </p>
          <ConfirmForm
            key={`${clinic.plan_status}-${clinic.trial_ends_on}-${clinic.paid_until}-${clinic.notes}`}
            action={saveAccess}
            confirm={{
              title: `Alterar o acesso de ${clinic.name}?`,
              message: "O acesso do consultório muda na hora.",
              details: [
                { label: "Situação", name: "plan_status" },
                { label: "Teste até", name: "trial_ends_on" },
                { label: "Pago até", name: "paid_until" },
              ],
            }}
            className="space-y-4"
          >
            <input type="hidden" name="clinic_id" value={clinic.id} />
            <Select label="Situação" name="plan_status" defaultValue={clinic.plan_status}>
              <option value="trial">Em teste</option>
              <option value="active">Ativo (pagante)</option>
              <option value="blocked">Bloqueado</option>
            </Select>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Teste até" name="trial_ends_on" type="date" required defaultValue={clinic.trial_ends_on} />
              <Field label="Pago até" name="paid_until" type="date" defaultValue={clinic.paid_until ?? ""} />
            </div>
            <label className="block space-y-1">
              <span className="text-sm font-medium text-slate-700">Anotações internas</span>
              <textarea
                name="notes"
                rows={3}
                defaultValue={clinic.notes ?? ""}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900 outline-none focus:border-brand focus:ring-2 focus:ring-brand/20"
              />
              <span className="text-xs text-slate-500">Só você vê. O consultório não tem acesso.</span>
            </label>
            <Button variant="secondary">Salvar</Button>
          </ConfirmForm>
        </Card>
      </div>

      <Card className="p-0!">
        <h2 className="border-b border-slate-100 px-4 py-4 font-semibold sm:px-6">Pagamentos</h2>
        {payments.length ? (
          <PaymentList payments={payments} back={`/admin/consultorios/${clinic.id}`} />
        ) : (
          <Empty>Nenhum pagamento registrado.</Empty>
        )}
      </Card>

      <Card className="p-0!">
        <h2 className="border-b border-slate-100 px-4 py-4 font-semibold sm:px-6">Equipe</h2>
        <ul className="divide-y divide-slate-100 text-sm">
          {team.map((m) => (
            <li key={m.email} className="flex flex-wrap items-center justify-between gap-x-4 px-4 py-3 sm:px-6">
              <div className="min-w-0">
                <div className="font-medium">{m.full_name}</div>
                <div className="truncate text-slate-600">{m.email}</div>
              </div>
              <span className="text-slate-500">{ROLE_LABELS[m.role]}</span>
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}

function Item({ label, value }: { label: string; value: string | number }) {
  return (
    <div>
      <dt className="text-slate-500">{label}</dt>
      <dd className="font-semibold">{value}</dd>
    </div>
  );
}
