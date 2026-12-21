import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Alert, Button, ButtonLink, Card, Field, Select, Skeleton } from "@/components/ui";
import {
  BRAND_PRESETS,
  DEFAULT_BRAND,
  DEFAULT_REMINDER,
  REMINDER_PLACEHOLDERS,
  TIMEZONES,
  fillReminder,
  logoUrl,
} from "@/lib/branding";
import { formatPhone } from "@/lib/agenda";
import { sp } from "@/lib/form";
import { messageFor } from "@/lib/messages";
import { isManager } from "@/lib/roles";
import { requireClinic } from "@/lib/session";
import { ColorPicker } from "./color-picker";
import { deleteClinic, removeLogo, updateClinic } from "./actions";
import { LogoUploader } from "./logo-uploader";

const OK: Record<string, string> = {
  salvo: "Configurações salvas.",
  logo: "Logo atualizado.",
  logo_removido: "Logo removido.",
};

const textarea =
  "w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900 outline-none focus:border-brand focus:ring-2 focus:ring-brand/20";

export default function ConfiguracoesPage({ searchParams }: PageProps<"/app/configuracoes">) {
  return (
    <div className="max-w-3xl space-y-6">
      <h1 className="text-2xl font-bold">Configurações do consultório</h1>
      <Suspense fallback={<Skeleton className="h-96" />}>
        <Settings searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Settings({ searchParams }: { searchParams: PageProps<"/app/configuracoes">["searchParams"] }) {
  const params = await searchParams;
  const { supabase, active } = await requireClinic();
  if (!isManager(active.role)) redirect("/app");
  const { data: clinic } = await supabase
    .from("clinics")
    .select("name, phone, address, logo_path, brand_color, timezone, reminder_template, procedures")
    .eq("id", active.clinicId)
    .single();
  if (!clinic) redirect("/app");

  const erro = messageFor(sp(params.erro));
  const ok = OK[sp(params.ok) ?? ""];
  const logo = logoUrl(clinic.logo_path);
  const example = fillReminder(clinic.reminder_template, {
    paciente: "Maria",
    data: "segunda-feira, 4 de janeiro",
    hora: "09:30",
    dentista: "Dra. Ana",
    consultorio: clinic.name,
    endereco: clinic.address ?? "",
  });

  return (
    <>
      {erro ? <Alert>{erro}</Alert> : null}
      {ok ? <Alert kind="success">{ok}</Alert> : null}

      <Card>
        <h2 className="mb-1 font-semibold">Logo</h2>
        <p className="mb-4 text-sm text-slate-600">Aparece no topo do sistema. Pode ser PNG, JPG, WEBP ou SVG; imagens grandes são reduzidas automaticamente. Prefira fundo transparente ou branco.</p>
        <div className="flex flex-wrap items-center gap-6">
          <div className="grid h-20 w-40 place-items-center rounded-lg border border-dashed border-slate-300 bg-slate-50">
            {logo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={logo} alt="Logo atual" className="max-h-16 max-w-36 object-contain" />
            ) : (
              <span className="text-xs text-slate-400">Sem logo</span>
            )}
          </div>
          <LogoUploader clinicId={active.clinicId} />
          {logo ? (
            <form action={removeLogo}>
              <Button variant="danger">Remover</Button>
            </form>
          ) : null}
        </div>
      </Card>

      <form action={updateClinic} className="space-y-6">
        <Card className="space-y-4">
          <h2 className="font-semibold">Identidade</h2>
          <Field label="Nome do consultório" name="name" defaultValue={clinic.name} minLength={2} required />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Telefone" name="phone" type="tel" defaultValue={formatPhone(clinic.phone)} />
            <Field label="Endereço" name="address" defaultValue={clinic.address ?? ""} placeholder="Rua, número, bairro, cidade" />
          </div>
          <div>
            <span className="mb-2 block text-sm font-medium text-slate-700">Cor principal</span>
            <ColorPicker name="brand_color" defaultValue={clinic.brand_color ?? DEFAULT_BRAND} presets={BRAND_PRESETS} />
          </div>
        </Card>

        <Card className="space-y-4">
          <h2 className="font-semibold">Agenda</h2>
          <Select label="Fuso horário" name="timezone" defaultValue={clinic.timezone}>
            {TIMEZONES.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </Select>
          <label className="block space-y-1">
            <span className="text-sm font-medium text-slate-700">Procedimentos mais comuns</span>
            <textarea name="procedures" rows={6} defaultValue={(clinic.procedures ?? []).join("\n")} className={textarea} />
            <span className="text-xs text-slate-500">Um por linha. Aparecem como sugestão ao marcar uma consulta.</span>
          </label>
        </Card>

        <Card className="space-y-4">
          <h2 className="font-semibold">Mensagem de lembrete (WhatsApp)</h2>
          <label className="block space-y-1">
            <span className="text-sm font-medium text-slate-700">Texto</span>
            <textarea
              name="reminder_template"
              rows={4}
              defaultValue={clinic.reminder_template ?? DEFAULT_REMINDER}
              className={textarea}
            />
            <span className="text-xs text-slate-500">
              Pode usar: {REMINDER_PLACEHOLDERS.join(" ")}. Elas são trocadas pelos dados da consulta.
            </span>
          </label>
          <div className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900">
            <span className="block text-xs font-medium text-emerald-700">Exemplo com o texto salvo:</span>
            {example}
          </div>
        </Card>

        <Button type="submit">Salvar configurações</Button>
      </form>

      <Card className="space-y-4">
        <div>
          <h2 className="font-semibold">Privacidade e dados (LGPD)</h2>
          <p className="text-sm text-slate-600">
            O consultório é o controlador dos dados dos pacientes. Aqui você acompanha quem acessou os
            dados, baixa uma cópia completa e pode encerrar a conta.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <ButtonLink href="/app/configuracoes/atividades" variant="secondary">
            Registro de atividades
          </ButtonLink>
          <ButtonLink href="/app/configuracoes/exportar" variant="secondary" prefetch={false}>
            Baixar todos os dados
          </ButtonLink>
          <ButtonLink href="/privacidade" variant="secondary" target="_blank">
            Política de privacidade
          </ButtonLink>
          <ButtonLink href="/contrato-de-dados" variant="secondary" target="_blank">
            Contrato de tratamento de dados
          </ButtonLink>
        </div>
        {active.role === "owner" ? (
          <details className="rounded-lg border border-red-200 p-3">
            <summary className="cursor-pointer text-sm font-medium text-red-700">Encerrar conta e apagar todos os dados</summary>
            <form action={deleteClinic} className="mt-3 space-y-3">
              <p className="text-sm text-slate-600">
                Apaga o consultório, a equipe, os dentistas, <strong>todos os pacientes e consultas</strong> e o
                registro de atividades. Não dá para desfazer. Baixe os dados antes, se precisar guardá-los.
              </p>
              <label className="block space-y-1 text-sm">
                <span>
                  Digite o nome do consultório (<strong>{clinic.name}</strong>) para confirmar
                </span>
                <input name="confirmacao" required autoComplete="off" className="w-full rounded-lg border border-slate-300 px-3 py-2" />
              </label>
              <Button variant="danger">Apagar tudo definitivamente</Button>
            </form>
          </details>
        ) : null}
      </Card>
    </>
  );
}
