import Link from "next/link";
import { Suspense } from "react";
import { ConfirmForm } from "@/components/confirm";
import { Alert, Button, Card, Field, Select, Skeleton } from "@/components/ui";
import { ADMIN_TZ, formatCents, getHotmart, listClinics, requirePlatformAdmin, type HotmartPurchase } from "@/lib/admin";
import { HOTMART_PATH } from "@/lib/hotmart";
import { formatDateBR } from "@/lib/time";
import { siteOrigin } from "@/lib/url";
import { linkHotmartPurchase, saveHotmart } from "../actions";
import { Messages } from "../messages";
import { Empty } from "../parts";

const RESULTS: Record<string, string> = {
  liberado: "acesso liberado",
  aguardando_cadastro: "pagamento guardado, esperando o cliente criar a conta",
  conferir: "pagamento recebido, falta você conferir abaixo",
  repetido: "aviso repetido, nada mudou",
  acesso_encerrado: "acesso encerrado",
  reembolso_registrado: "reembolso registrado",
  sem_efeito: "não muda o acesso",
};

const REVIEW: Record<string, string> = {
  renovacao_cedo: "Nova cobrança da mesma assinatura com menos de 300 dias. Pode ser parcela ou plano mensal. Vincule só se ela der direito a mais 1 ano.",
  sem_valor: "O aviso veio sem valor em reais. Registre o pagamento na ficha do consultório.",
};

export default function HotmartPage({ searchParams }: PageProps<"/admin/hotmart">) {
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Hotmart</h1>
      <Suspense fallback={<Skeleton className="h-96" />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Content({ searchParams }: { searchParams: PageProps<"/admin/hotmart">["searchParams"] }) {
  const params = await searchParams;
  const { supabase } = await requirePlatformAdmin();
  const [data, clinics, origin] = await Promise.all([getHotmart(supabase), listClinics(supabase), siteOrigin()]);
  if (!data) return <Alert>Falta rodar a migração 20261231000022_hotmart.sql no Supabase.</Alert>;

  const s = data.settings;
  const waiting = data.purchases.filter((p) => p.status === "approved" && !p.used);
  const rest = data.purchases.filter((p) => !waiting.includes(p));

  return (
    <>
      <Messages params={params} />
      <Card className="space-y-4">
        <div>
          <h2 className="font-semibold">Ligação com a Hotmart</h2>
          <p className="text-sm text-slate-600">
            {s?.has_token
              ? "Ligada. Cada pagamento aprovado do produto abaixo libera 1 ano de acesso."
              : "Desligada. Preencha os dois campos para começar a receber os pagamentos."}
          </p>
        </div>
        <div className="space-y-1 text-sm">
          <div className="font-medium text-slate-700">Endereço para colar no webhook da Hotmart</div>
          <code className="block overflow-x-auto rounded-lg bg-slate-100 px-3 py-2 select-all">{`${origin}${HOTMART_PATH}`}</code>
        </div>
        <ConfirmForm
          action={saveHotmart}
          confirm={{
            title: "Salvar a ligação com a Hotmart?",
            message: "Só os pagamentos deste produto vão liberar acesso.",
            details: [{ label: "ID do produto", name: "product_id" }],
          }}
          className="space-y-4"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="ID do produto"
              name="product_id"
              inputMode="numeric"
              pattern="[0-9]+"
              required
              defaultValue={s?.product_id ?? ""}
              hint="Só o número, como aparece na Hotmart."
            />
            <Field
              label="Hottok"
              name="hottok"
              type="password"
              autoComplete="off"
              required={!s?.has_token}
              hint={s?.has_token ? "Já salvo. Preencha só para trocar." : "Código secreto da sua conta, na tela do webhook da Hotmart."}
            />
          </div>
          <Button>Salvar</Button>
        </ConfirmForm>
        {s?.last_event && s.last_event_at ? (
          <p className="border-t border-slate-100 pt-4 text-sm text-slate-600">
            Último aviso em{" "}
            {new Date(s.last_event_at).toLocaleString("pt-BR", { timeZone: ADMIN_TZ, dateStyle: "short", timeStyle: "short" })}:{" "}
            <strong>{s.last_event}</strong>,{" "}
            {s.last_result === "outro_produto"
              ? `ignorado porque é do produto ${s.last_product || "sem número"}. No teste enviado pela Hotmart isso é normal.`
              : `${RESULTS[s.last_result ?? ""] ?? s.last_result}.`}
          </p>
        ) : null}
      </Card>

      <Card className="p-0!">
        <div className="border-b border-slate-100 px-4 py-4 sm:px-6">
          <h2 className="font-semibold">Pagos, sem acesso liberado</h2>
          <p className="text-sm text-slate-600">
            Quem ainda não criou a conta recebe o acesso sozinho ao se cadastrar com o e-mail da compra. Vincule à mão só quem
            usou outro e-mail.
          </p>
        </div>
        {waiting.length ? (
          <ul className="divide-y divide-slate-100 text-sm">
            {waiting.map((p) => (
              <li key={p.transaction} className="space-y-3 px-4 py-4 sm:px-6">
                <Purchase p={p} />
                {p.review ? <p className="rounded-lg bg-amber-50 px-3 py-2 text-amber-900">{REVIEW[p.review]}</p> : null}
                {p.amount_cents ? (
                  <ConfirmForm
                    action={linkHotmartPurchase}
                    confirm={{
                      title: "Vincular esta compra?",
                      message: "O consultório ganha 1 ano de acesso. A mesma compra não pode ser usada de novo.",
                      details: [{ label: "Consultório", name: "clinic_id" }],
                    }}
                    className="flex flex-wrap items-end gap-3"
                  >
                    <input type="hidden" name="transaction" value={p.transaction} />
                    <div className="min-w-0 flex-1 basis-60">
                      <Select label="Consultório" name="clinic_id" required defaultValue="">
                        <option value="" disabled>
                          Escolha
                        </option>
                        {clinics.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name} ({c.owner_email ?? "sem dono"})
                          </option>
                        ))}
                      </Select>
                    </div>
                    <Button variant="secondary">Vincular</Button>
                  </ConfirmForm>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <Empty>Nenhum pagamento esperando.</Empty>
        )}
      </Card>

      <Card className="p-0!">
        <h2 className="border-b border-slate-100 px-4 py-4 font-semibold sm:px-6">Últimas compras</h2>
        {rest.length ? (
          <ul className="divide-y divide-slate-100 text-sm">
            {rest.map((p) => (
              <li key={p.transaction} className="px-4 py-3 sm:px-6">
                <Purchase p={p} />
              </li>
            ))}
          </ul>
        ) : (
          <Empty>As compras aparecem aqui assim que a Hotmart avisar.</Empty>
        )}
      </Card>
    </>
  );
}

function Purchase({ p }: { p: HotmartPurchase }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
      <span className="w-24 text-slate-500">{formatDateBR(p.paid_on)}</span>
      <div className="min-w-0 flex-1 basis-56">
        <div className="font-medium">{p.buyer_name || p.buyer_email || "Comprador sem nome"}</div>
        <div className="break-words text-slate-600">
          {p.buyer_email} · {p.transaction}
        </div>
        {p.clinic_id ? (
          <Link href={`/admin/consultorios/${p.clinic_id}`} className="text-brand hover:underline">
            {p.clinic_name}
          </Link>
        ) : null}
      </div>
      <span className={`font-semibold tabular-nums ${p.status === "refunded" ? "text-slate-400 line-through" : ""}`}>
        {p.amount_cents ? formatCents(p.amount_cents) : "Sem valor"}
      </span>
      {p.status === "refunded" ? <span className="text-xs text-slate-500">Devolvido</span> : null}
    </div>
  );
}
