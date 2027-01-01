import Link from "next/link";
import { LEGAL, LegalPage } from "@/components/legal";
import { GRACE_DAYS } from "@/lib/billing";
import { OFFER, reais } from "@/lib/offer";

export const metadata = {
  title: "Termos de uso · Agenda do Dente",
  alternates: { canonical: "/termos" },
};

export default function TermosPage() {
  return (
    <LegalPage title="Termos de uso">
      <p>
        Estes termos regulam o uso do Agenda do Dente, sistema de agenda, prontuário e financeiro para consultórios
        odontológicos oferecido por {LEGAL.empresa} ({LEGAL.documento}). Ao criar uma conta, você
        concorda com eles.
      </p>
      <h2>1. O serviço</h2>
      <p>
        O Agenda do Dente permite que consultórios organizem consultas, pacientes, prontuários, imagens, documentos,
        cobranças, dentistas e equipe.
        Cada consultório tem seus dados separados e só pode ser acessado pelas pessoas que ele
        convidar.
      </p>
      <h2>2. Contas e responsabilidades</h2>
      <ul>
        <li>Você é responsável por manter sua senha em sigilo e pelas ações feitas com sua conta.</li>
        <li>
          O dono ou administrador do consultório decide quem tem acesso e com qual papel, e deve
          remover quem não trabalha mais no consultório.
        </li>
        <li>
          O consultório é responsável pelos dados de pacientes que cadastra, incluindo ter base legal
          para tratá-los e informar os pacientes, conforme a Lei Geral de Proteção de Dados (Lei
          13.709/2018).
        </li>
      </ul>
      <h2>3. Uso permitido</h2>
      <p>
        É proibido usar o sistema para atividades ilegais, tentar acessar dados de outros
        consultórios, ou prejudicar o funcionamento do serviço.
      </p>
      <h2>4. Disponibilidade</h2>
      <p>
        Trabalhamos para manter o sistema disponível, mas podem ocorrer interrupções para manutenção
        ou por falhas de terceiros. Recomendamos que o consultório mantenha meios alternativos de
        contato com seus pacientes.
      </p>
      <h2>5. Prontuário, receitas e assinatura</h2>
      <p>
        O sistema não assina documentos. Receitas e atestados só valem depois de assinados
        pelo dentista, à mão ou com certificado digital ICP-Brasil. O prontuário do sistema não dispensa o consultório de
        imprimir e assinar, ou assinar digitalmente, os registros que a lei e o Conselho de Odontologia exigem. O conteúdo
        clínico é responsabilidade do profissional.
      </p>
      <h2>6. Teste, preço e pagamento</h2>
      <p>
        O teste é gratuito por {OFFER.trialDays} dias e não pede cartão. Depois, o uso custa {reais(OFFER.yearlyPrice)} por
        ano à vista, por consultório. Parcelado no cartão, o total inclui os juros mostrados na página de pagamento. O plano
        anual é vendido pela Hotmart, que processa o pagamento: o acesso é liberado depois que ela confirma o pagamento, e a
        assinatura se renova a
        cada ano, pelo valor mostrado na compra, até você cancelar na Hotmart. Compra devolvida, dentro da garantia informada
        na Hotmart ou por contestação no cartão, encerra o acesso pago. Se o pagamento atrasar mais de{" "}
        {GRACE_DAYS} dias, o acesso é suspenso até ser regularizado, e o dono ou administrador continua podendo baixar os dados.
        Mudanças de preço são avisadas dentro do sistema e não alteram o período já pago.
      </p>
      <h2>7. Privacidade</h2>
      <p>
        O tratamento de dados pessoais está descrito na nossa{" "}
        <Link href="/privacidade" className="text-brand underline">
          Política de privacidade
        </Link>
        . O tratamento dos dados de pacientes, em que o consultório é controlador e nós somos operador,
        segue o{" "}
        <Link href="/contrato-de-dados" className="text-brand underline">
          contrato de tratamento de dados
        </Link>
        , que faz parte destes termos.
      </p>
      <h2>8. Encerramento</h2>
      <p>
        O dono pode baixar todos os dados e encerrar a conta a qualquer momento em Configurações, ou
        pedir pelo e-mail {LEGAL.email}. Podemos suspender contas que violem estes termos ou estejam com
        pagamento em atraso.
      </p>
      <h2>9. Alterações e foro</h2>
      <p>
        Podemos atualizar estes termos e avisaremos sobre mudanças relevantes. Fica eleito o foro da
        comarca de {LEGAL.cidade}.
      </p>
    </LegalPage>
  );
}
