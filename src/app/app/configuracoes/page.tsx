import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ConfirmForm } from "@/components/confirm";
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
import { addDays, todayInTz } from "@/lib/time";
import { HOLIDAY_COLUMNS, type Holiday } from "@/lib/holidays";
import { getProcedures } from "@/lib/plans";
import { getRooms } from "@/lib/rooms";
import { ColorPicker } from "./color-picker";
import { deleteClinic, removeLogo, updateBooking, updateClinic, updateClinicName } from "./actions";
import { MAX_DAYS_OPTIONS, NOTICE_OPTIONS, slugify } from "@/lib/booking";
import { siteOrigin } from "@/lib/url";
import { HolidaysCard } from "./holidays-card";
import { LogoUploader } from "./logo-uploader";
import { ProceduresCard } from "./procedures-card";
import { RoomsCard } from "./rooms-card";

const OK: Record<string, string> = {
  salvo: "Configurações salvas.",
  nome: "Nome do consultório salvo.",
  logo: "Logo atualizado.",
  logo_removido: "Logo removido.",
  agendamento: "Agendamento online salvo.",
};

const HOLIDAY_OK: Record<string, string> = {
  feriado_salvo: "Feriado salvo.",
  feriado_excluido: "Feriado excluído. A data voltou a ficar livre na agenda.",
};

const ROOM_OK: Record<string, string> = {
  sala_salva: "Sala salva.",
  sala_excluida: "Sala excluída.",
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
  const [{ data: clinic }, { data: holidays }, rooms, procedures] = await Promise.all([
    supabase
    .from("clinics")
    .select("name, phone, address, logo_path, brand_color, timezone, reminder_template, procedures, booking_enabled, booking_slug, booking_min_notice_hours, booking_max_days, booking_note")
    .eq("id", active.clinicId)
    .single(),
    supabase.from("holidays").select(HOLIDAY_COLUMNS).eq("clinic_id", active.clinicId).limit(1000),
    getRooms(supabase, active.clinicId),
    getProcedures(supabase, active.clinicId),
  ]);
  if (!clinic) redirect("/app");

  const erroCode = sp(params.erro);
  const ano = sp(params.ano);
  // Mensagens dos feriados aparecem junto da lista, que fica no fim da página.
  const holidayMessage = Boolean(ano);
  const roomMessage = sp(params.secao) === "salas";
  const today = todayInTz(active.timezone);
  const thisYear = Number(today.slice(0, 4));
  // Em dezembro já abre no ano seguinte.
  const year = ano && /^\d{4}$/.test(ano) ? Number(ano) : Number(addDays(today, 31).slice(0, 4));
  const erro = holidayMessage || roomMessage ? null : messageFor(erroCode);
  const ok = OK[sp(params.ok) ?? ""];
  const logo = logoUrl(clinic.logo_path);
  const origin = await siteOrigin();
  const slug = clinic.booking_slug ?? slugify(clinic.name);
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
        <h2 className="mb-1 font-semibold">Nome e logo do consultório</h2>
        <p className="mb-4 text-sm text-slate-600">
          O nome aparece no menu, nos lembretes, no agendamento online e nos documentos dos pacientes.
        </p>
        <ConfirmForm
          action={updateClinicName}
          confirm={{ title: "Salvar o nome do consultório?", message: "Vale para toda a equipe e para os pacientes.", details: [{ label: "Nome", name: "name" }] }}
          className="mb-6 flex flex-wrap items-end gap-3"
        >
          <div className="min-w-60 flex-1">
            <Field label="Nome do consultório" name="name" defaultValue={clinic.name} minLength={2} required />
          </div>
          <Button type="submit">Salvar nome</Button>
        </ConfirmForm>
        <h3 className="mb-1 text-sm font-medium text-slate-700">Logo</h3>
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
            <ConfirmForm action={removeLogo} confirm={{ title: "Remover o logo?", message: "O sistema volta a mostrar as iniciais do consultório.", danger: true }}>
              <Button variant="danger">Remover</Button>
            </ConfirmForm>
          ) : null}
        </div>
      </Card>

      <ConfirmForm action={updateClinic} confirm={{ title: "Salvar as configurações do consultório?", message: "Vale para toda a equipe.", details: [{ label: "Telefone", name: "phone" }, { label: "Endereço", name: "address" }, { label: "Fuso horário", name: "timezone" }] }} className="space-y-6">
        <Card className="space-y-4">
          <h2 className="font-semibold">Contato e cor</h2>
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
          {procedures ? null : <label className="block space-y-1">
            <span className="text-sm font-medium text-slate-700">Procedimentos mais comuns</span>
            <textarea name="procedures" rows={6} defaultValue={(clinic.procedures ?? []).join("\n")} className={textarea} />
            <span className="text-xs text-slate-500">Um por linha. Aparecem como sugestão ao marcar uma consulta.</span>
          </label>}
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
      </ConfirmForm>

      {procedures ? (
        <ProceduresCard
          // Remonta com os dados novos depois de salvar.
          key={JSON.stringify(procedures)}
          procedures={procedures}
          ok={sp(params.ok) === "tabela" ? "Tabela de procedimentos salva." : null}
        />
      ) : null}

      {rooms ? (
        <RoomsCard
          rooms={rooms}
          erro={roomMessage ? messageFor(erroCode) : null}
          ok={ROOM_OK[sp(params.ok) ?? ""] ?? null}
        />
      ) : null}

      <HolidaysCard
        holidays={(holidays ?? []) as Holiday[]}
        year={year}
        thisYear={thisYear}
        erro={holidayMessage ? messageFor(erroCode) : null}
        ok={HOLIDAY_OK[sp(params.ok) ?? ""] ?? null}
      />

      <Card className="space-y-4">
        <div id="agendamento-online" className="scroll-mt-6">
          <h2 className="font-semibold">Agendamento online</h2>
          <p className="text-sm text-slate-600">
            Os pacientes escolhem um horário livre por um link e o pedido chega em <strong>Pedidos</strong> para você
            aprovar. Os horários vêm do horário de atendimento de cada dentista, com a duração padrão da consulta dele.
          </p>
        </div>
        {clinic.booking_enabled && clinic.booking_slug ? (
          <div className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900">
            <span className="block text-xs font-medium text-emerald-700">Link para divulgar (WhatsApp, Instagram, Google):</span>
            <a href={`/agendar/${clinic.booking_slug}`} target="_blank" rel="noopener noreferrer" className="font-semibold break-all underline">
              {origin}/agendar/{clinic.booking_slug}
            </a>
          </div>
        ) : null}
        <ConfirmForm action={updateBooking} confirm={{ title: "Salvar o agendamento online?", message: "Vale na hora para os pacientes que abrirem o link.", details: [{ label: "Ligado", name: "booking_enabled" }, { label: "Link", name: "booking_slug" }, { label: "Antecedência", name: "booking_min_notice_hours" }, { label: "Horários até", name: "booking_max_days" }] }} className="space-y-4">
          <label className="flex items-center gap-2 text-sm font-medium">
            <input type="checkbox" name="booking_enabled" defaultChecked={clinic.booking_enabled} className="h-4 w-4" />
            Ligar agendamento online
          </label>
          <Field
            label="Endereço do link"
            name="booking_slug"
            defaultValue={slug}
            pattern="[a-z0-9\-]{3,40}"
            hint={`Fica assim: ${origin}/agendar/${slug}. Use letras minúsculas, números e hífens.`}
            required
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <Select label="Antecedência mínima" name="booking_min_notice_hours" defaultValue={String(clinic.booking_min_notice_hours)}>
              {NOTICE_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </Select>
            <Select label="Mostrar horários até" name="booking_max_days" defaultValue={String(clinic.booking_max_days)}>
              {MAX_DAYS_OPTIONS.map((d) => (
                <option key={d} value={d}>
                  {d} dias à frente
                </option>
              ))}
            </Select>
          </div>
          <label className="block space-y-1">
            <span className="text-sm font-medium text-slate-700">Recado na página (opcional)</span>
            <textarea name="booking_note" rows={2} maxLength={500} defaultValue={clinic.booking_note ?? ""} className={textarea} placeholder="Ex.: Atendemos convênios X e Y. Em caso de urgência, ligue." />
          </label>
          <p className="text-xs text-slate-500">
            Para tirar um dentista do agendamento online, desmarque a opção na página dele em Dentistas.
          </p>
          <Button type="submit">Salvar agendamento online</Button>
        </ConfirmForm>
      </Card>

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
            <ConfirmForm action={deleteClinic} confirm={{ title: `Apagar ${clinic.name} e todos os dados?`, message: "Pacientes, consultas, prontuários, equipe e configurações serão apagados. Não dá para desfazer.", danger: true }} className="mt-3 space-y-3">
              <p className="text-sm text-slate-600">
                Apaga o consultório, a equipe, os dentistas, <strong>todos os pacientes e consultas</strong> e o
                registro de atividades. Não dá para desfazer. Isso inclui
                prontuários, receitas e atestados. <strong>Baixe e guarde os dados antes:</strong> a lei exige guardar o
                prontuário por 20 anos a partir do último registro.
              </p>
              <label className="block space-y-1 text-sm">
                <span>
                  Digite o nome do consultório (<strong>{clinic.name}</strong>) para confirmar
                </span>
                <input name="confirmacao" required autoComplete="off" className="w-full rounded-lg border border-slate-300 px-3 py-2" />
              </label>
              <Button variant="danger">Apagar tudo definitivamente</Button>
            </ConfirmForm>
          </details>
        ) : null}
      </Card>
    </>
  );
}
