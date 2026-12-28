import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { Alert, Button, Field, Skeleton } from "@/components/ui";
import { formatPhone } from "@/lib/agenda";
import type { BookingPage } from "@/lib/booking";
import { isHexColor, logoUrl } from "@/lib/branding";
import { qs, sp } from "@/lib/form";
import { messageFor } from "@/lib/messages";
import { createPublicClient } from "@/lib/supabase/public";
import { WEEKDAYS_SHORT, addDays, dateInTz, formatDateLong, isDateStr, timeInTz, weekdayOf } from "@/lib/time";
import { requestBooking } from "./actions";

export const metadata: Metadata = {
  title: "Agendar consulta",
  robots: { index: false, follow: false },
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DAYS_PER_PAGE = 14;

export default function AgendarPage(props: PageProps<"/agendar/[slug]">) {
  return (
    <main className="min-h-screen bg-slate-50 px-4 py-8">
      <div className="mx-auto max-w-2xl">
        <Suspense fallback={<Skeleton className="h-96" />}>
          <Booking {...props} />
        </Suspense>
        <p className="mt-8 text-center text-xs text-slate-400">
          Agendamento por{" "}
          <Link href="/" className="hover:underline">
            Agenda do Dente
          </Link>
        </p>
      </div>
    </main>
  );
}

async function Booking({ params, searchParams }: PageProps<"/agendar/[slug]">) {
  const { slug } = await params;
  const q = await searchParams;
  const supabase = createPublicClient();
  const { data } = await supabase.rpc("booking_page", { p_slug: slug });
  if (!data) {
    return (
      <Box>
        <h1 className="mb-2 text-lg font-semibold">Agendamento indisponível</h1>
        <p className="text-slate-700">
          Este link não existe ou o consultório desligou o agendamento online. Confira o endereço ou fale com o
          consultório.
        </p>
      </Box>
    );
  }
  const page = data as BookingPage;
  const tz = page.timezone;
  const brand = isHexColor(page.brand_color) ? page.brand_color : "#0f766e";
  const logo = logoUrl(page.logo_path);
  const lastDay = addDays(page.today, page.max_days);
  const base = `/agendar/${encodeURIComponent(slug)}`;

  const dentist =
    page.dentists.length === 1 ? page.dentists[0] : page.dentists.find((d) => d.id === sp(q.dentista));
  const diaParam = sp(q.dia);
  const dia = isDateStr(diaParam) && diaParam >= page.today && diaParam <= lastDay ? diaParam : null;
  const horaParam = sp(q.hora);
  const hora = horaParam && !Number.isNaN(Date.parse(horaParam)) ? horaParam : null;
  const erro = messageFor(sp(q.erro));
  const enviado = sp(q.enviado) === "1";

  const header = (
    <>
      <style>{`:root{--brand:${brand}}`}</style>
      <div className="mb-6 flex items-center gap-4">
        {logo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={logo} alt="" className="h-14 w-auto max-w-40 object-contain" />
        ) : null}
        <div>
          <h1 className="text-xl font-bold text-slate-900">{page.name}</h1>
          <p className="text-sm text-slate-600">
            {[page.address, formatPhone(page.phone)].filter(Boolean).join(" · ") || "Agendar consulta"}
          </p>
        </div>
      </div>
    </>
  );

  if (enviado) {
    return (
      <>
        {header}
        <Box>
          <h2 className="mb-2 text-lg font-semibold text-emerald-800">Pedido enviado!</h2>
          <p className="text-slate-700">
            {hora && dentist ? (
              <>
                Você pediu <strong>{formatDateLong(dateInTz(new Date(hora), tz)).toLowerCase()}, às {timeInTz(new Date(hora), tz)}</strong>, com{" "}
                {dentist.full_name}.{" "}
              </>
            ) : null}
            O consultório vai conferir e <strong>confirmar com você pelo WhatsApp</strong>. O horário só está garantido
            depois dessa confirmação.
          </p>
        </Box>
      </>
    );
  }

  if (page.dentists.length === 0) {
    return (
      <>
        {header}
        <Box>
          <p className="text-slate-700">No momento não há horários disponíveis para agendamento online. Entre em contato com o consultório.</p>
        </Box>
      </>
    );
  }

  return (
    <>
      {header}
      {page.note ? <div className="mb-4 rounded-lg bg-white p-4 text-sm text-slate-700 shadow-sm">{page.note}</div> : null}
      {erro ? (
        <div className="mb-4">
          <Alert>{erro}</Alert>
        </div>
      ) : null}

      {page.dentists.length > 1 ? (
        <Box title="1. Escolha o profissional">
          <div className="flex flex-wrap gap-2">
            {page.dentists.map((d) => (
              <Link
                key={d.id}
                href={`${base}${qs({ dentista: d.id })}`}
                className={chip(dentist?.id === d.id)}
              >
                {d.full_name}
              </Link>
            ))}
          </div>
        </Box>
      ) : null}

      {dentist ? (
        <Days
          base={base}
          dentistId={dentist.id}
          weekdays={dentist.weekdays}
          blockedDays={dentist.blocked_days ?? []}
          today={page.today}
          lastDay={lastDay}
          selected={dia}
          from={sp(q.de)}
          step={page.dentists.length > 1 ? 2 : 1}
        />
      ) : null}

      {dentist && dia ? (
        <Suspense fallback={<Skeleton className="h-32" />}>
          <Slots slug={slug} base={base} dentistId={dentist.id} dia={dia} tz={tz} selected={hora} step={page.dentists.length > 1 ? 3 : 2} />
        </Suspense>
      ) : null}

      {dentist && dia && hora ? (
        <Box id="dados" title={`${page.dentists.length > 1 ? 4 : 3}. Seus dados`}>
          <p className="mb-4 rounded-lg bg-slate-50 p-3 text-sm text-slate-700">
            {formatDateLong(dia)}, às <strong>{timeInTz(new Date(hora), tz)}</strong>, com {dentist.full_name}.
          </p>
          <form action={requestBooking} className="space-y-4">
            <input type="hidden" name="slug" value={slug} />
            <input type="hidden" name="dentista" value={dentist.id} />
            <input type="hidden" name="dia" value={dia} />
            <input type="hidden" name="hora" value={hora} />
            <div aria-hidden className="absolute -left-[9999px]">
              <label>
                Não preencha
                <input name="site" tabIndex={-1} autoComplete="off" />
              </label>
            </div>
            <Field label="Nome completo" name="nome" autoComplete="name" minLength={2} maxLength={160} required />
            <Field label="Celular (WhatsApp)" name="celular" type="tel" autoComplete="tel" placeholder="(11) 91234-5678" required />
            <Field label="E-mail (opcional)" name="email" type="email" autoComplete="email" maxLength={200} />
            <label className="block space-y-1">
              <span className="text-sm font-medium text-slate-700">Motivo da consulta (opcional)</span>
              <textarea
                name="obs"
                rows={2}
                maxLength={500}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-slate-900 outline-none focus:border-brand focus:ring-2 focus:ring-brand/20"
              />
            </label>
            <label className="flex items-start gap-2 text-sm text-slate-700">
              <input type="checkbox" name="aceite" required className="mt-0.5 h-4 w-4" />
              <span>
                Autorizo o consultório a usar meus dados para marcar a consulta e falar comigo sobre ela. Veja a{" "}
                <Link href="/privacidade" target="_blank" className="text-brand underline">
                  política de privacidade
                </Link>
                .
              </span>
            </label>
            <Button type="submit" className="w-full sm:w-auto">
              Pedir este horário
            </Button>
          </form>
        </Box>
      ) : null}
    </>
  );
}

function Days(props: {
  base: string;
  dentistId: string;
  weekdays: number[];
  blockedDays: string[];
  today: string;
  lastDay: string;
  selected: string | null;
  from: string | undefined;
  step: number;
}) {
  const start = isDateStr(props.from) && props.from >= props.today && props.from <= props.lastDay ? props.from : props.today;
  const days: string[] = [];
  for (let i = 0; i < DAYS_PER_PAGE; i++) {
    const d = addDays(start, i);
    if (d > props.lastDay) break;
    if (props.weekdays.includes(weekdayOf(d)) && !props.blockedDays.includes(d)) days.push(d);
  }
  const prev = start > props.today ? addDays(start, -DAYS_PER_PAGE) : null;
  const next = addDays(start, DAYS_PER_PAGE) <= props.lastDay ? addDays(start, DAYS_PER_PAGE) : null;
  return (
    <Box title={`${props.step}. Escolha o dia`}>
      {days.length === 0 ? <p className="mb-3 text-sm text-slate-500">Sem atendimento nestes dias.</p> : null}
      <div className="grid grid-cols-4 gap-2 sm:grid-cols-7">
        {days.map((d) => (
          <Link
            key={d}
            href={`${props.base}${qs({ dentista: props.dentistId, dia: d, de: start === props.today ? null : start })}`}
            className={`${chip(props.selected === d)} flex flex-col items-center px-2`}
          >
            <span className="text-xs">{WEEKDAYS_SHORT[weekdayOf(d)]}</span>
            <span className="font-semibold">{d.slice(8, 10)}/{d.slice(5, 7)}</span>
          </Link>
        ))}
      </div>
      <div className="mt-3 flex justify-between text-sm">
        {prev ? (
          <Link href={`${props.base}${qs({ dentista: props.dentistId, de: prev < props.today ? props.today : prev })}`} className="text-brand hover:underline">
            ‹ Dias anteriores
          </Link>
        ) : (
          <span />
        )}
        {next ? (
          <Link href={`${props.base}${qs({ dentista: props.dentistId, de: next })}`} className="text-brand hover:underline">
            Próximos dias ›
          </Link>
        ) : null}
      </div>
    </Box>
  );
}

async function Slots(props: { slug: string; base: string; dentistId: string; dia: string; tz: string; selected: string | null; step: number }) {
  if (!UUID_RE.test(props.dentistId)) return null;
  const supabase = createPublicClient();
  const { data } = await supabase.rpc("booking_slots", { p_slug: props.slug, p_dentist: props.dentistId, p_day: props.dia });
  const slots = ((data ?? []) as string[]).map((s) => new Date(s).toISOString());
  const selected = props.selected ? new Date(props.selected).toISOString() : null;
  return (
    <Box title={`${props.step}. Escolha o horário · ${formatDateLong(props.dia).toLowerCase()}`}>
      {slots.length === 0 ? (
        <p className="text-sm text-slate-500">Não há horários livres neste dia. Escolha outro dia.</p>
      ) : (
        <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
          {slots.map((s) => (
            <Link
              key={s}
              href={`${props.base}${qs({ dentista: props.dentistId, dia: props.dia, hora: s })}#dados`}
              className={`${chip(selected === s)} text-center`}
            >
              {timeInTz(new Date(s), props.tz)}
            </Link>
          ))}
        </div>
      )}
    </Box>
  );
}

function Box({ id, title, children }: { id?: string; title?: string; children: ReactNode }) {
  return (
    <section id={id} className="mb-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      {title ? <h2 className="mb-3 font-semibold text-slate-900">{title}</h2> : null}
      {children}
    </section>
  );
}

function chip(active: boolean): string {
  return `rounded-lg border px-3 py-2 text-sm transition ${
    active ? "border-brand bg-brand text-white" : "border-slate-300 bg-white text-slate-800 hover:border-brand"
  }`;
}
