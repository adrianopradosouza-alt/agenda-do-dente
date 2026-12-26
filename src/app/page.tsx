import type { Metadata } from "next";
import { Gabarito } from "next/font/google";
import Link from "next/link";
import type { ReactNode } from "react";
import { BookingDemo } from "@/components/landing/booking-demo";
import { StickyCta } from "@/components/landing/sticky-cta";
import { LEGAL } from "@/components/legal";
import { Logo } from "@/components/ui";
import { whatsappLink } from "@/lib/agenda";
import { messageFor } from "@/lib/messages";
import { OFFER, YEARLY_SAVINGS } from "@/lib/offer";

const gabarito = Gabarito({ variable: "--font-gabarito", subsets: ["latin"] });

const title = "Agenda do Dente: agenda e prontuário para consultório odontológico";
const description = `O paciente marca pelo celular e você só aprova. Agenda, prontuário, receitas, atestados e lembretes pelo WhatsApp em 1 clique por R$ ${OFFER.monthlyPrice} por mês. Teste ${OFFER.trialDays} dias grátis.`;

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/" },
  openGraph: { title, description, url: "/", locale: "pt_BR", type: "website", siteName: "Agenda do Dente" },
  twitter: { card: "summary_large_image" },
};

const TRY = `Testar ${OFFER.trialDays} dias grátis`;
const contact = whatsappLink(OFFER.whatsapp, "Olá! Vi a página do Agenda do Dente e quero tirar uma dúvida.");
const focus = "focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-current";
const wrap = "mx-auto max-w-6xl px-5 sm:px-8";
const h2 = "font-display text-3xl leading-tight font-bold tracking-tight text-balance sm:text-4xl";

export default function Home() {
  return (
    <div className={`${gabarito.variable} bg-white text-tinta`}>
      <header className={`${wrap} flex items-center justify-between gap-4 py-4`}>
        <Logo />
        <nav aria-label="Principal" className="flex items-center gap-6 text-sm font-semibold">
          <a href="#rotina" className={`hidden hover:underline md:inline ${focus}`}>Como funciona</a>
          <a href="#preco" className={`hidden hover:underline md:inline ${focus}`}>Preço</a>
          <a href="#duvidas" className={`hidden hover:underline md:inline ${focus}`}>Dúvidas</a>
          <Link href="/entrar" className={`inline-flex min-h-11 items-center hover:underline ${focus}`}>Entrar</Link>
        </nav>
      </header>

      <main>
        <section className="bg-porcelana">
          <div className={`${wrap} grid gap-10 py-10 sm:py-14 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:items-center lg:gap-14 lg:py-16`}>
            <div>
              <h1 className="font-display text-[2.6rem] leading-[1.02] font-extrabold tracking-tight text-balance sm:text-6xl lg:text-[3.2rem]">
                <span className="block">Seu paciente marca pelo celular.</span> <span className="block">Você só aprova.</span>
              </h1>
              <p className="mt-5 max-w-lg text-lg leading-relaxed">
                Agenda, prontuário, receitas e atestados num só sistema para consultórios odontológicos pequenos, com
                pedidos de consulta pelo seu link e lembretes no WhatsApp em 1 clique.
              </p>
              <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-3">
                <TryButton />
                <WhatsAppLink>Tirar dúvida no WhatsApp</WhatsAppLink>
              </div>
              <p className="mt-4 text-sm">
                Sem cartão de crédito. Depois do teste, R$ {OFFER.monthlyPrice} por mês para o consultório inteiro.
              </p>
            </div>
            <BookingDemo />
          </div>
        </section>

        <section id="rotina" className={`${wrap} py-16 sm:py-24`}>
          <h2 className={`${h2} max-w-2xl`}>Um dia de consultório com a agenda em ordem</h2>
          <ol className="mt-10 sm:mt-14">
            <Moment time="08:00" title="Todo mundo abre a mesma agenda">
              <p>
                Recepção e dentistas veem o dia lado a lado, cada profissional com sua cor e seu horário de atendimento.
                Funciona no navegador do computador e do celular, sem instalar nada.
              </p>
              <DayView />
            </Moment>
            <Moment time="11:20" title="O horário ocupado não aceita outro paciente">
              <p>
                O telefone toca, chega gente no balcão e duas pessoas marcam ao mesmo tempo. O sistema não deixa o mesmo
                dentista ter duas consultas no mesmo horário e avisa na hora.
              </p>
              <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-red-800">{messageFor("23P01")}</div>
            </Moment>
            <Moment time="14:00" title="Prontuário, receita e atestado na ficha do paciente">
              <p>
                O dentista abre a ficha, vê as alergias em destaque e registra o atendimento. Receitas e atestados saem
                dali prontos para imprimir ou salvar em PDF. A recepção não vê o prontuário.
              </p>
              <PatientRecord />
            </Moment>
            <Moment time="17:00" title="Os lembretes de amanhã já estão escritos">
              <p>
                A lista traz quem tem consulta no dia seguinte. A recepção clica em Enviar, o WhatsApp do consultório abre
                com a mensagem pronta e o sistema marca quem já recebeu.
              </p>
              <Reminders />
            </Moment>
            <Moment time="21:00" title="O consultório fechou, mas o link continua recebendo pedidos" last>
              <p>
                O paciente lembra do dente à noite, abre o link no seu Instagram ou WhatsApp e pede um horário livre. O
                horário fica reservado até você aprovar ou recusar.
              </p>
              <div className="rounded-xl bg-cera p-4">
                <p className="text-sm">O link do seu consultório</p>
                <p className="mt-1 font-semibold break-words">agenda-do-dente.vercel.app<wbr />/agendar/seu-consultorio</p>
              </div>
            </Moment>
          </ol>
        </section>

        <section id="preco" className="bg-jaleco text-white">
          <div className={`${wrap} grid gap-12 py-16 sm:py-24 lg:grid-cols-2 lg:gap-20`}>
            <div>
              <h2 className={h2}>Um plano só, para o consultório inteiro</h2>
              <p className="mt-8 flex flex-wrap items-end gap-x-3 font-display">
                <span className="text-7xl leading-none font-extrabold tracking-tight sm:text-8xl">R$ {OFFER.monthlyPrice}</span>
                <span className="pb-1 text-2xl font-bold">por mês</span>
              </p>
              <p className="mt-6 max-w-md rounded-xl bg-white/10 p-4 text-lg leading-relaxed">
                <strong>Ou R$ {OFFER.yearlyPrice} por ano.</strong> Você economiza R$ {YEARLY_SAVINGS} em relação a pagar
                mês a mês.
              </p>
              <p className="mt-5 max-w-md text-lg leading-relaxed">
                Coloque na conta quanto vale uma consulta perdida por esquecimento e compare.
              </p>
              <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
                <TryButton onDark />
                <WhatsAppLink>Falar no WhatsApp</WhatsAppLink>
              </div>
              <p className="mt-4 text-sm">{OFFER.trialDays} dias para testar com tudo liberado, sem cartão de crédito.</p>
            </div>
            <dl className="space-y-5 leading-relaxed lg:pt-2">
              <Included name="Agenda por dia e por semana">Uma coluna por dentista, e basta clicar num horário livre para marcar.</Included>
              <Included name="Agendamento online">Link próprio do consultório, e cada pedido passa pela sua aprovação.</Included>
              <Included name="Lembretes no WhatsApp">Mensagem pronta com o seu texto, enviada do número do consultório.</Included>
              <Included name="Pacientes e histórico">Busca por nome ou telefone e todas as consultas na ficha.</Included>
              <Included name="Prontuário">Anamnese, alergias em destaque e registros por data que não mudam depois de salvos.</Included>
              <Included name="Receitas e atestados">Receita comum e de antibiótico, atestado e declaração de comparecimento.</Included>
              <Included name="Equipe com permissões">Convide dentistas e recepção por link, cada um com seu acesso.</Included>
              <Included name="A cara do seu consultório">Seu logo e sua cor na agenda e na página do paciente.</Included>
              <Included name="Ferramentas para a LGPD">Registro de quem acessou cada ficha e exportação dos dados do paciente.</Included>
            </dl>
          </div>
        </section>

        <section id="duvidas" className={`${wrap} grid gap-8 py-16 sm:py-24 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]`}>
          <h2 className={h2}>Perguntas antes de testar</h2>
          <div className="border-b border-slate-300">
            <Question q="A receita e o atestado já saem assinados?">
              Não. Você imprime e assina à mão, ou salva em PDF e assina com o seu certificado digital ICP-Brasil. A
              receita serve para medicamentos comuns e antibióticos, não para medicamentos controlados.
            </Question>
            <Question q="Quem consegue ver o prontuário?">
              Só os dentistas e o dono do consultório. A recepção cuida da agenda e do cadastro, sem acesso às informações
              clínicas.
            </Question>
            <Question q="Tem odontograma, radiografias ou financeiro?">
              Não. No prontuário, o dente ou a região é anotado em texto. Se você precisa de odontograma, de anexar
              radiografias ou de controle de caixa, ele ainda não é a melhor escolha.
            </Question>
            <Question q="O lembrete é enviado sozinho?">
              Não. Alguém da equipe clica em Enviar para cada paciente e o WhatsApp abre com a mensagem pronta. A mensagem
              sai do número do seu consultório e não há cobrança por envio.
            </Question>
            <Question q="O paciente pode marcar sem eu saber?">
              Não. Ele envia um pedido, e a consulta só entra na agenda quando você aprova. Você também pode desligar o
              agendamento online quando quiser.
            </Question>
            <Question q="O que acontece quando o teste termina?">
              Se quiser continuar, você escolhe pagar R$ {OFFER.monthlyPrice} por mês ou R$ {OFFER.yearlyPrice} por ano. Se não quiser, o acesso é pausado e
              nada é cobrado, porque o teste não pede cartão.
            </Question>
            <Question q="Os dados dos meus pacientes ficam separados dos outros consultórios?">
              Sim. Só entra quem você convidar para a sua equipe. O tratamento dos dados está descrito no{" "}
              <Link href="/contrato-de-dados" className="font-semibold text-brand underline underline-offset-4">contrato de dados</Link>.
            </Question>
            <Question q="E se eu quiser sair?">
              O dono do consultório pode baixar todos os dados e encerrar a conta nas Configurações, sem pedir para ninguém.
            </Question>
          </div>
        </section>

        <section className="bg-cera">
          <div className={`${wrap} grid gap-10 py-16 sm:py-20 lg:grid-cols-2 lg:gap-20`}>
            <div>
              <h2 className={h2}>Comece pela agenda de amanhã</h2>
              <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-3">
                <TryButton />
                <WhatsAppLink>Prefiro conversar antes</WhatsAppLink>
              </div>
            </div>
            <ol className="list-decimal space-y-4 pl-6 text-lg leading-relaxed marker:font-display marker:font-bold">
              <li>Crie a conta com e-mail e senha e dê o nome do consultório.</li>
              <li>Cadastre os dentistas e o horário de atendimento de cada um.</li>
              <li>Marque as próximas consultas e mande o link para os pacientes.</li>
            </ol>
          </div>
        </section>
      </main>

      <footer className={`${wrap} flex flex-wrap items-center justify-between gap-x-8 gap-y-3 py-8 pb-24 text-sm md:pb-8`}>
        <div>
          <Logo />
          <p className="mt-3">{LEGAL.empresa}, {LEGAL.documento}, {LEGAL.cidade}</p>
          <a href={`mailto:${LEGAL.email}`} className={`inline-flex min-h-11 items-center underline underline-offset-4 ${focus}`}>
            {LEGAL.email}
          </a>
        </div>
        <div className="flex flex-wrap gap-x-6">
          <Link href="/termos" className={`inline-flex min-h-11 items-center hover:underline ${focus}`}>Termos de uso</Link>
          <Link href="/privacidade" className={`inline-flex min-h-11 items-center hover:underline ${focus}`}>Privacidade</Link>
          <Link href="/contrato-de-dados" className={`inline-flex min-h-11 items-center hover:underline ${focus}`}>Contrato de dados</Link>
        </div>
      </footer>
      <StickyCta label={TRY} price={`R$ ${OFFER.monthlyPrice} por mês`} />
    </div>
  );
}

function TryButton({ onDark = false }: { onDark?: boolean }) {
  return (
    <Link
      href="/cadastro"
      data-cta
      className={`inline-flex min-h-14 items-center rounded-xl px-7 text-lg font-bold transition-colors focus-visible:outline-3 focus-visible:outline-offset-3 ${
        onDark
          ? "bg-cera text-tinta hover:bg-white focus-visible:outline-white"
          : "bg-brand text-white hover:bg-brand-dark focus-visible:outline-brand"
      }`}
    >
      {TRY}
    </Link>
  );
}

function WhatsAppLink({ children }: { children: ReactNode }) {
  if (!contact) return null;
  return (
    <a
      href={contact}
      target="_blank"
      rel="noopener noreferrer"
      className={`inline-flex min-h-11 items-center font-semibold underline underline-offset-4 ${focus}`}
    >
      {children}
    </a>
  );
}

/** Um horário do dia: a hora fica na régua, o texto e a tela ao lado. */
function Moment({ time, title, children, last = false }: { time: string; title: string; children: [ReactNode, ReactNode]; last?: boolean }) {
  const [text, visual] = children;
  return (
    <li className="grid gap-x-10 border-t-2 border-tinta pt-4 sm:grid-cols-[8rem_minmax(0,1fr)]">
      <time className="font-display text-3xl font-bold text-brand tabular-nums">{time}</time>
      <div className={`grid gap-6 pt-2 sm:pt-0 lg:grid-cols-2 lg:gap-12 ${last ? "" : "pb-12 sm:pb-16"}`}>
        <div>
          <h3 className="font-display text-2xl leading-snug font-bold text-balance">{title}</h3>
          <div className="mt-3 max-w-prose text-lg leading-relaxed">{text}</div>
        </div>
        <div className="lg:pt-1">{visual}</div>
      </div>
    </li>
  );
}

const DENTISTS = [
  { name: "Dra. Ana", color: "#0f766e", rows: ["Marcos Lima", null, "Júlia Reis", "Paulo Nunes"] },
  { name: "Dr. Bruno", color: "#7c3aed", rows: [null, "Rita Alves", "Caio Melo", null] },
];

function DayView() {
  return (
    <div role="img" aria-label="Exemplo da agenda do dia, com uma coluna para cada dentista" className="grid grid-cols-[3.25rem_1fr_1fr] rounded-xl border border-slate-300 text-sm">
      <span />
      {DENTISTS.map((d) => (
        <span key={d.name} className="flex items-center gap-2 border-l border-slate-200 px-2 py-2 font-semibold">
          <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: d.color }} />
          {d.name}
        </span>
      ))}
      {["08:00", "08:30", "09:00", "09:30"].map((time, i) => (
        <div key={time} className="contents">
          <span className="border-t border-slate-200 px-2 py-2.5 text-slate-600 tabular-nums">{time}</span>
          {DENTISTS.map((d) => (
            <span key={d.name} className="min-w-0 border-t border-l border-slate-200 p-1">
              {d.rows[i] ? (
                <span className="block truncate rounded-md px-2 py-1.5 font-medium" style={{ background: `${d.color}1f` }}>
                  {d.rows[i]}
                </span>
              ) : null}
            </span>
          ))}
        </div>
      ))}
    </div>
  );
}

function PatientRecord() {
  return (
    <div role="img" aria-label="Exemplo da ficha de um paciente, com alergia em destaque e o último registro do prontuário" className="rounded-xl border border-slate-300 p-4 text-sm">
      <p className="font-display text-lg font-bold">Júlia Reis</p>
      <p className="mt-2 rounded-md bg-cera px-3 py-2 font-semibold">Alergias: penicilina</p>
      <p className="mt-4 font-semibold">Dente 36, restauração</p>
      <p className="text-slate-600">Dra. Ana, 12/01/2027</p>
      <div className="mt-4 flex flex-wrap gap-2 font-semibold">
        <span className="rounded-lg border border-slate-400 px-3 py-1.5">Nova receita</span>
        <span className="rounded-lg border border-slate-400 px-3 py-1.5">Novo atestado</span>
      </div>
    </div>
  );
}

function Reminders() {
  const rows = [
    { time: "08:30", name: "Rita Alves", sent: true },
    { time: "09:00", name: "Caio Melo", sent: false },
    { time: "10:30", name: "Sônia Prado", sent: false },
  ];
  return (
    <div role="img" aria-label="Exemplo da lista de lembretes, com um paciente já avisado e dois para enviar" className="rounded-xl border border-slate-300 text-sm">
      {rows.map((r, i) => (
        <div key={r.name} className={`flex min-h-14 items-center gap-3 px-4 ${i ? "border-t border-slate-200" : ""}`}>
          <span className="font-semibold tabular-nums">{r.time}</span>
          <span className="flex-1">{r.name}</span>
          {r.sent ? (
            <span className="text-slate-600">Lembrete enviado</span>
          ) : (
            <span className="rounded-lg bg-emerald-700 px-3 py-1.5 font-semibold text-white">Enviar</span>
          )}
        </div>
      ))}
    </div>
  );
}

function Included({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div>
      <dt className="font-display text-xl font-bold">{name}</dt>
      <dd className="text-white/85">{children}</dd>
    </div>
  );
}

function Question({ q, children }: { q: string; children: ReactNode }) {
  return (
    <details className="group border-t border-slate-300">
      <summary className={`flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 py-3 text-lg font-semibold [&::-webkit-details-marker]:hidden ${focus}`}>
        {q}
        <span aria-hidden className="text-2xl leading-none font-normal text-brand group-open:rotate-45">+</span>
      </summary>
      <p className="max-w-prose pb-5 text-lg leading-relaxed">{children}</p>
    </details>
  );
}
