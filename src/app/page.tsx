import type { Metadata } from "next";
import { Gabarito } from "next/font/google";
import Link from "next/link";
import type { ReactNode } from "react";
import { BookingDemo } from "@/components/landing/booking-demo";
import { Devices, Screen } from "@/components/landing/devices";
import { StickyCta } from "@/components/landing/sticky-cta";
import concluirCelular from "@/components/landing/telas/celular/concluir.webp";
import faturamentoCelular from "@/components/landing/telas/celular/faturamento.webp";
import feriadoBloqueadoCelular from "@/components/landing/telas/celular/feriado-bloqueado.webp";
import feriadoLiberadoCelular from "@/components/landing/telas/celular/feriado-liberado.webp";
import galeriaCelular from "@/components/landing/telas/celular/galeria.webp";
import lembretesCelular from "@/components/landing/telas/celular/lembretes.webp";
import odontogramaCelular from "@/components/landing/telas/celular/odontograma.webp";
import planoCelular from "@/components/landing/telas/celular/plano.webp";
import prontuarioCelular from "@/components/landing/telas/celular/prontuario.webp";
import radiografiaNegativoCelular from "@/components/landing/telas/celular/radiografia-negativo.webp";
import radiografiaCelular from "@/components/landing/telas/celular/radiografia.webp";
import receitaCelular from "@/components/landing/telas/celular/receita.webp";
import concluir from "@/components/landing/telas/concluir.webp";
import faturamento from "@/components/landing/telas/faturamento.webp";
import feriado from "@/components/landing/telas/feriado.webp";
import galeria from "@/components/landing/telas/galeria.webp";
import lembretes from "@/components/landing/telas/lembretes.webp";
import odontograma from "@/components/landing/telas/odontograma.webp";
import plano from "@/components/landing/telas/plano.webp";
import prontuario from "@/components/landing/telas/prontuario.webp";
import radiografiaNegativo from "@/components/landing/telas/radiografia-negativo.webp";
import radiografia from "@/components/landing/telas/radiografia.webp";
import receita from "@/components/landing/telas/receita.webp";
import { LEGAL } from "@/components/legal";
import { Logo } from "@/components/ui";
import { whatsappLink } from "@/lib/agenda";
import { OFFER, installmentsText, monthlyEquivalent, paymentText, reais } from "@/lib/offer";
import { TESTIMONIALS } from "@/lib/testimonials";

const gabarito = Gabarito({ variable: "--font-gabarito", subsets: ["latin"] });

const YEARLY = reais(OFFER.yearlyPrice);

const title = "Agenda do Dente: agenda, prontuário e financeiro para consultório odontológico";
const description = `O paciente marca pelo celular e você só aprova. Agenda, prontuário, odontograma, plano de tratamento e financeiro por ${YEARLY} por ano, à vista. Teste ${OFFER.trialDays} dias grátis.`;

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/" },
  openGraph: { title, description, url: "/", locale: "pt_BR", type: "website", siteName: "Agenda do Dente" },
  twitter: { card: "summary_large_image" },
};

const TRY = `Testar ${OFFER.trialDays} dias grátis`;
const BUY = "Comprar plano anual";
const contact = whatsappLink(OFFER.whatsapp, "Olá! Vi a página do Agenda do Dente e quero tirar uma dúvida.");
/** Só um e-mail do domínio aparece em destaque. Enquanto LEGAL.email for outro, ele fica apenas no rodapé. */
const domainEmail = LEGAL.email.endsWith("@agendadodente.com.br") ? LEGAL.email : null;
const focus = "focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-current";
const wrap = "mx-auto max-w-6xl px-5 sm:px-8";
const half = "(min-width: 1152px) 620px, (min-width: 1024px) 55vw, 92vw";
const h2 = "font-display text-3xl leading-tight font-bold tracking-tight text-balance sm:text-4xl";

export default function Home() {
  return (
    <div className={`${gabarito.variable} bg-white text-tinta`}>
      <header className={`${wrap} flex items-center justify-between gap-4 py-4`}>
        <Logo />
        <nav aria-label="Principal" className="flex items-center gap-6 text-sm font-semibold">
          <a href="#diferenciais" className={`hidden hover:underline md:block ${focus}`}>Diferenciais</a>
          <a href="#rotina" className={`hidden hover:underline md:block ${focus}`}>Funções</a>
          <a href="#preco" className={`hidden hover:underline md:block ${focus}`}>Preço</a>
          <a href="#duvidas" className={`hidden hover:underline md:block ${focus}`}>Dúvidas</a>
          <Link href="/entrar" className={`inline-flex min-h-11 items-center rounded-lg border border-brand px-5 text-brand hover:bg-brand/10 ${focus}`}>
            Entrar
          </Link>
        </nav>
      </header>

      <main>
        <section className="bg-porcelana">
          <div className={`${wrap} pt-8 pb-12 sm:pt-12 sm:pb-16`}>
            <div className="grid gap-x-14 gap-y-5 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-end">
              <div>
                <p className="mb-3 text-lg font-bold text-brand">Para dentistas e consultórios odontológicos</p>
                <h1 className="font-display text-[2.6rem] leading-[1.02] font-extrabold tracking-tight text-balance sm:text-6xl">
                  <span className="block">Seu paciente marca pelo celular.</span> <span className="block">Você só aprova.</span>
                </h1>
              </div>
              <div>
                <p className="text-lg leading-relaxed">
                  Agenda, prontuário, radiografias, odontograma, plano de tratamento e financeiro num só sistema, para o consultório
                  inteiro.
                </p>
                <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-3">
                  <TryButton />
                  <BuyButton />
                  <WhatsAppLink>Tirar dúvida no WhatsApp</WhatsAppLink>
                </div>
                <p className="mt-3 text-sm">O teste não pede cartão. Depois, {YEARLY} por ano à vista ou {installmentsText()}.</p>
                <p className="mt-2 text-sm font-semibold">{paymentText()}</p>
              </div>
            </div>
            <div className="mx-auto mt-10 max-w-5xl sm:mt-12">
              <Devices />
            </div>
          </div>
        </section>

        <Testimonials />

        <section id="diferenciais" className={`${wrap} py-16 sm:py-24`}>
          <h2 className={`${h2} max-w-3xl`}>Três coisas que uma agenda comum não faz por você</h2>

          <div className="mt-12 grid gap-8 lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)] lg:gap-14">
            <Difference title="Nenhum paciente entra na agenda sem o seu sim">
              O paciente escolhe entre os horários livres e o horário fica reservado. A consulta só vale quando você
              aprova, e a mensagem de confirmação já vem escrita. Experimente: escolha um horário.
            </Difference>
            <div id="demonstracao"><BookingDemo /></div>
          </div>

          <div className="mt-20 grid gap-8 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-center lg:gap-14">
            <Difference title="Conclua o atendimento uma vez e três lugares ficam em dia" className="lg:order-2">
              Marque o que foi feito e salve. A ficha do paciente ganha o registro, o odontograma muda e o plano de
              tratamento avança para a próxima etapa. Ninguém digita a mesma coisa três vezes.
            </Difference>
            <div>
              <Screen src={odontograma} phone={odontogramaCelular} sizes={half} alt="Odontograma com dentes tratados, a tratar e já restaurados" className="ml-auto sm:max-w-[92%]" />
              <Screen
                src={concluir}
                phone={concluirCelular}
                sizes="(min-width: 1152px) 300px, 55vw"
                alt="Janela de concluir atendimento, com as etapas do plano feitas no dia"
                className="relative mt-4 sm:-mt-3 sm:max-w-[48%] shadow-[0_18px_30px_-12px_rgba(18,49,46,0.45)]"
              />
            </div>
          </div>

          <div className="mt-16 grid gap-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-center lg:gap-14">
            <Difference title="Feriado fecha a agenda sozinho, e abre só para quem for trabalhar">
              Os feriados nacionais já vêm bloqueados e você acrescenta os da sua cidade. Se um dentista vai atender
              naquele dia, desbloqueie só para ele. Os outros continuam de folga.
            </Difference>
            <div className="hidden sm:block">
              <Screen src={feriado} sizes={half} alt="Agenda de 7 de setembro: bloqueada para a Dra. Ana e desbloqueada para o Dr. Bruno, que tem duas consultas" />
            </div>
            <div className="space-y-4 sm:hidden">
              <Screen src={feriadoBloqueadoCelular} sizes="92vw" alt="Agenda da Dra. Ana fechada no feriado de 7 de setembro, com o botão Desbloquear" />
              <Screen src={feriadoLiberadoCelular} sizes="92vw" alt="Agenda do Dr. Bruno desbloqueada no mesmo feriado, com duas consultas" />
            </div>
          </div>
        </section>

        <section id="imagens" className="bg-tinta text-white">
          <div className={`${wrap} py-16 sm:py-24`}>
            <div className="grid gap-x-14 gap-y-5 lg:grid-cols-2 lg:items-end">
              <h2 className={h2}>Radiografias e fotos na ficha, prontas para o diagnóstico</h2>
              <p className="max-w-prose text-lg leading-relaxed">
                Abra a radiografia em tela cheia, aproxime, inverta para negativo e ajuste brilho e contraste. Se precisar,
                abra duas imagens lado a lado para comparar.
              </p>
            </div>
            <div className="mt-10 grid gap-5 sm:mt-12 lg:grid-cols-2">
              <Screen src={radiografia} phone={radiografiaCelular} sizes={half} alt="Radiografia periapical em tela cheia, com botões de zoom, giro, negativo, brilho e contraste" />
              <Screen src={radiografiaNegativo} phone={radiografiaNegativoCelular} sizes={half} alt="A mesma radiografia aproximada e em negativo" />
            </div>
            <div className="mt-10 grid gap-8 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-center lg:gap-14">
              <Screen src={galeria} phone={galeriaCelular} sizes={half} alt="Galeria de imagens do paciente, com radiografias e um exame em PDF, organizados por tipo e data" />
              <ul className="space-y-5 text-lg leading-relaxed">
                <li><strong className="block font-display text-xl">Tire a foto pelo celular</strong> Ela vai direto para a ficha. No computador, arraste os arquivos.</li>
                <li><strong className="block font-display text-xl">Ache pelo dente ou pelo tipo</strong> Cada imagem fica com data, dente e observação.</li>
                <li><strong className="block font-display text-xl">Só dentistas e o dono veem</strong> A recepção não abre as imagens.</li>
              </ul>
            </div>
            <p className="mt-8 text-sm text-white/80">
              Radiografias:{" "}
              <a href="https://zenodo.org/records/24033967" target="_blank" rel="noopener noreferrer" className={`underline underline-offset-4 ${focus}`}>
                RCT-PEARL (Rasnayake et al.)
              </a>
              ,{" "}
              <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer" className={`underline underline-offset-4 ${focus}`}>
                CC BY 4.0
              </a>
              , recortadas e com ajustes de exibição. Paciente e datas são fictícios.
            </p>
          </div>
        </section>

        <section id="rotina" className="bg-porcelana">
          <div className={`${wrap} py-16 sm:py-24`}>
            <h2 className={`${h2} max-w-2xl`}>Um dia de consultório com tudo no mesmo lugar</h2>
            <ol className="mt-10 sm:mt-14">
              <Moment time="08:00" title="O dentista abre a ficha e vê o que importa">
                <p>
                  Alergias em destaque, histórico, documentos emitidos e o plano em andamento. Os registros ficam por data e
                  não mudam depois de salvos. A recepção não vê o prontuário.
                </p>
                <Screen src={prontuario} phone={prontuarioCelular} sizes={half} alt="Prontuário de uma paciente, com alergia em destaque, resumo, documentos e plano de tratamento" />
              </Moment>
              <Moment time="10:30" title="O orçamento vira um plano com etapas e valores">
                <p>
                  Monte o plano com a sua tabela de preços, dê desconto e imprima para o paciente assinar. Cada etapa tem um
                  botão Agendar, e você vê o que já foi feito e o que falta.
                </p>
                <Screen src={plano} phone={planoCelular} sizes="(min-width: 640px) 420px, 92vw" alt="Plano de tratamento com quatro etapas, valores, desconto e valor total" className="max-w-[26rem]" />
              </Moment>
              <Moment time="14:00" title="Receita e atestado saem prontos para imprimir">
                <p>
                  Os dados do paciente, do dentista e do consultório entram sozinhos. Imprima ou salve em PDF, e a cópia fica
                  guardada na ficha.
                </p>
                <Screen src={receita} phone={receitaCelular} sizes={half} alt="Receita com o cabeçalho do consultório, os dados do paciente e o medicamento" />
              </Moment>
              <Moment time="17:00" title="Os lembretes de amanhã já estão escritos">
                <p>
                  A lista traz quem tem consulta no dia seguinte. Com um clique, o WhatsApp do consultório abre com a
                  mensagem pronta para a recepção conferir e enviar. Os lembretes que você já abriu ficam marcados na lista.
                </p>
                <Screen src={lembretes} phone={lembretesCelular} sizes={half} alt="Lista de lembretes do dia seguinte, com cinco consultas e a situação de cada lembrete" />
              </Moment>
              <Moment time="18:30" title="Você fecha o dia sabendo de onde veio o dinheiro" last>
                <p>
                  Cobranças, recebimentos e despesas ficam no financeiro. O gráfico mostra quanto entrou por procedimento, por
                  dentista ou por forma de pagamento.
                </p>
                <Screen src={faturamento} phone={faturamentoCelular} sizes={half} alt="Gráfico do faturamento do mês dividido por procedimento" />
              </Moment>
            </ol>
          </div>
        </section>

        <section id="preco" className="bg-jaleco text-white">
          <div className={`${wrap} grid gap-12 py-16 sm:py-24 lg:grid-cols-2 lg:gap-20`}>
            <div>
              <h2 className={h2}>Tudo incluído, para o consultório inteiro</h2>
              <p className="mt-8 font-display">
                <span className="block text-7xl leading-none font-extrabold tracking-tight sm:text-8xl">{YEARLY}</span>
                <span className="mt-3 block text-2xl font-bold">por ano, à vista</span>
              </p>
              <p className="mt-2 text-lg">equivale a {monthlyEquivalent()} por mês, para o consultório inteiro</p>
              <p className="mt-6 max-w-md rounded-xl bg-white/10 p-4 text-lg leading-relaxed">
                <strong>Ou {installmentsText()}.</strong> O pagamento é feito na Hotmart.
              </p>
              <p className="mt-5 max-w-md text-lg leading-relaxed">
                O preço é por consultório: não aumenta quando você cadastra outro dentista ou
                chama mais gente para a equipe.
              </p>
              <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
                <TryButton onDark />
                <BuyButton onDark />
                <WhatsAppLink>Falar no WhatsApp</WhatsAppLink>
              </div>
              <p className="mt-4 max-w-md font-semibold">{paymentText()}</p>
              <p className="mt-3 max-w-md text-sm leading-relaxed">
                O teste dura {OFFER.trialDays} dias, com tudo liberado e sem cartão de crédito.
                {OFFER.yearlyCheckout
                  ? " Para comprar direto, pague na Hotmart e use o mesmo e-mail para criar sua conta. O acesso de 1 ano é liberado quando o pagamento é confirmado."
                  : null}
              </p>
            </div>
            <dl className="space-y-5 leading-relaxed lg:pt-2">
              <Included name="Agenda por dia e por semana">Horário próprio de cada dentista, salas e bloqueio de horário duplicado.</Included>
              <Included name="Agendamento online">Link do consultório para o Instagram e o WhatsApp, com a sua aprovação.</Included>
              <Included name="Lembretes no WhatsApp">Mensagem com o seu texto, enviada do número do consultório.</Included>
              <Included name="Prontuário e odontograma">Anamnese, alergias, dentes permanentes e de leite, face por face.</Included>
              <Included name="Imagens e exames">Radiografias, fotos e laudos em PDF, com zoom e comparação.</Included>
              <Included name="Plano de tratamento">Etapas, sessões, desconto e documento para o paciente aceitar.</Included>
              <Included name="Receitas e atestados">Receita comum e de antibiótico, atestado e declaração de comparecimento.</Included>
              <Included name="Financeiro">Cobranças, recebimentos, despesas e gráfico do faturamento.</Included>
              <Included name="Equipe com permissões">Convide dentistas e recepção por link, cada um com seu acesso.</Included>
              <Included name="A cara do seu consultório">Seu logo e sua cor na agenda e na página do paciente.</Included>
              <Included name="Ferramentas para a LGPD">Registro de quem acessou cada ficha e exportação dos dados do paciente.</Included>
            </dl>
          </div>
        </section>

        <section id="seguranca" className="bg-porcelana">
          <div className={`${wrap} py-14 sm:py-16`}>
            <h2 className={h2}>Os dados dos seus pacientes, protegidos</h2>
            <dl className="mt-8 grid gap-x-10 gap-y-6 leading-relaxed sm:grid-cols-2 lg:grid-cols-4">
              <Safety name="Separados por consultório">Um consultório não vê os dados do outro.</Safety>
              <Safety name="Acesso por permissão">Cada pessoa tem o próprio login e só vê o que o papel dela permite.</Safety>
              <Safety name="Registro de acesso">Você consulta quem abriu, alterou ou exportou os dados, e quando.</Safety>
              <Safety name="Seus dados vão com você">O dono baixa tudo, inclusive as imagens, antes de sair.</Safety>
            </dl>
            <p className="mt-8 max-w-prose leading-relaxed">
              Tratamos os dados conforme a LGPD, a lei brasileira de proteção de dados. As regras estão na{" "}
              <Link href="/privacidade" className={`font-semibold text-brand underline underline-offset-4 ${focus}`}>política de privacidade</Link> e no{" "}
              <Link href="/contrato-de-dados" className={`font-semibold text-brand underline underline-offset-4 ${focus}`}>contrato de dados</Link>.
            </p>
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
            <Question q="Quais imagens posso guardar na ficha?">
              Radiografias, fotos e laudos em JPG, PNG, WEBP ou PDF, com até 5 MB por arquivo. Fotos da boca e do rosto podem
              ter até 20 MB, porque o sistema reduz o tamanho sozinho. Cada consultório tem 2 GB, o que dá cerca de 2 mil
              imagens de 1 MB, e a tela avisa quando chega a 80%. Com o espaço cheio, as imagens guardadas continuam abrindo,
              mas não entram novas. Tomografia em formato DICOM precisa ser exportada como imagem ou PDF.
            </Question>
            <Question q="Pago a mais por dentista ou por secretária?">
              Não. O preço é do consultório inteiro, com todas as funções desta página.
            </Question>
            <Question q="O lembrete é enviado sozinho?">
              Não. Alguém da equipe abre a mensagem de cada paciente, já escrita, e toca em enviar no WhatsApp. A mensagem
              sai do número do seu consultório e não há cobrança por envio.
            </Question>
            <Question q="O paciente pode marcar sem eu saber?">
              Não. Ele envia um pedido, e a consulta só entra na agenda quando você aprova. Você também pode desligar o
              agendamento online quando quiser.
            </Question>
            {OFFER.yearlyCheckout ? (
              <Question q="Posso comprar direto, sem fazer o teste?">
                Sim. Toque em{" "}
                <a href={OFFER.yearlyCheckout} className="font-semibold text-brand underline underline-offset-4">{BUY}</a>, pague na
                Hotmart e crie sua conta com o mesmo e-mail da compra. O acesso de 1 ano é liberado quando o pagamento é
                confirmado.
              </Question>
            ) : null}
            <Question q="O que acontece quando o teste termina?">
              Se quiser continuar, você assina o plano anual na Hotmart: {YEARLY} à vista ou {installmentsText()}. Se não quiser, o
              acesso é pausado e nada é cobrado, porque o teste não pede cartão.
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
                <BuyButton />
                <WhatsAppLink>Prefiro conversar antes</WhatsAppLink>
              </div>
              <p className="mt-4 text-sm font-semibold">{paymentText()}</p>
            </div>
            <ol className="list-decimal space-y-4 pl-6 text-lg leading-relaxed marker:font-display marker:font-bold">
              <li>Crie a conta com e-mail e senha e confirme pelo link que enviamos para o seu e-mail.</li>
              <li>Dê o nome do consultório e cadastre os dentistas, cada um com seu horário.</li>
              <li>Marque as próximas consultas e mande o link para os pacientes.</li>
            </ol>
            <div className="border-t border-tinta/25 pt-8 text-lg leading-relaxed lg:col-span-2">
              <h3 className="font-display text-xl font-bold">Quem está por trás</h3>
              <p className="mt-2">
                {LEGAL.responsavel} é o responsável pelo Agenda do Dente, da {LEGAL.empresa}, em {LEGAL.cidade}.
              </p>
              {contact || domainEmail ? (
                <p className="mt-1 flex flex-wrap items-center gap-x-6">
                  <WhatsAppLink>Falar no WhatsApp</WhatsAppLink>
                  {domainEmail ? (
                    <a href={`mailto:${domainEmail}`} className={`inline-flex min-h-11 items-center font-semibold underline underline-offset-4 ${focus}`}>
                      {domainEmail}
                    </a>
                  ) : null}
                </p>
              ) : null}
            </div>
          </div>
        </section>
      </main>

      <footer className={`${wrap} flex flex-wrap items-center justify-between gap-x-8 gap-y-3 py-8 pb-24 text-sm md:pb-8`}>
        <div>
          <Logo />
          <p className="mt-3">{LEGAL.empresa}, {LEGAL.documento}, {LEGAL.cidade}</p>
          <div className="flex flex-wrap items-center gap-x-6">
            <a href={`mailto:${LEGAL.email}`} className={`inline-flex min-h-11 items-center underline underline-offset-4 ${focus}`}>
              {LEGAL.email}
            </a>
            <WhatsAppLink>WhatsApp</WhatsAppLink>
          </div>
        </div>
        <div className="flex flex-wrap gap-x-6">
          <Link href="/termos" className={`inline-flex min-h-11 items-center hover:underline ${focus}`}>Termos de uso</Link>
          <Link href="/privacidade" className={`inline-flex min-h-11 items-center hover:underline ${focus}`}>Privacidade</Link>
          <Link href="/contrato-de-dados" className={`inline-flex min-h-11 items-center hover:underline ${focus}`}>Contrato de dados</Link>
        </div>
      </footer>
      <StickyCta label={TRY} price={`${YEARLY} por ano`} buyLabel={BUY} buyHref={OFFER.yearlyCheckout} />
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

/** Compra direta do plano anual na Hotmart, sem passar pelo teste. */
function BuyButton({ onDark = false }: { onDark?: boolean }) {
  if (!OFFER.yearlyCheckout) return null;
  return (
    <a
      href={OFFER.yearlyCheckout}
      className={`inline-flex min-h-14 items-center rounded-xl border-2 px-7 text-lg font-bold transition-colors ${focus} ${
        onDark ? "border-white text-white hover:bg-white/10" : "border-brand text-brand hover:bg-brand/10"
      }`}
    >
      {BUY}
    </a>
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

function Difference({ title, children, className = "" }: { title: string; children: ReactNode; className?: string }) {
  return (
    <div className={className}>
      <h3 className="font-display text-2xl leading-snug font-bold text-balance sm:text-[1.75rem]">{title}</h3>
      <p className="mt-4 max-w-prose text-lg leading-relaxed">{children}</p>
    </div>
  );
}

/** Um horário do dia: a hora fica na régua, o texto e a tela ao lado. */
function Moment({ time, title, children, last = false }: { time: string; title: string; children: [ReactNode, ReactNode]; last?: boolean }) {
  const [text, visual] = children;
  return (
    <li className="grid gap-x-10 border-t-2 border-tinta pt-4 sm:grid-cols-[8rem_minmax(0,1fr)]">
      <time className="font-display text-3xl font-bold text-brand tabular-nums">{time}</time>
      <div className={`grid gap-6 pt-2 sm:pt-0 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-12 ${last ? "" : "pb-12 sm:pb-16"}`}>
        <div>
          <h3 className="font-display text-2xl leading-snug font-bold text-balance">{title}</h3>
          <div className="mt-3 max-w-prose text-lg leading-relaxed">{text}</div>
        </div>
        <div className="lg:pt-1">{visual}</div>
      </div>
    </li>
  );
}

/** Depoimentos reais. Sem nenhum em src/lib/testimonials.ts, a seção não existe na página. */
function Testimonials() {
  if (TESTIMONIALS.length === 0) return null;
  return (
    <section aria-labelledby="depoimentos" className={`${wrap} pt-16 sm:pt-24`}>
      <h2 id="depoimentos" className={h2}>Quem já usa no consultório</h2>
      <div className="mt-8 grid gap-8 md:grid-cols-2 lg:grid-cols-3">
        {TESTIMONIALS.map((t) => (
          <figure key={t.name} className="border-t-2 border-tinta pt-4">
            <blockquote className="text-lg leading-relaxed">“{t.quote}”</blockquote>
            <figcaption className="mt-3">
              <strong className="block">{t.name}</strong> {t.clinic}, {t.city}
            </figcaption>
          </figure>
        ))}
      </div>
    </section>
  );
}

function Safety({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div>
      <dt className="font-display text-xl font-bold">{name}</dt>
      <dd className="mt-1">{children}</dd>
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
