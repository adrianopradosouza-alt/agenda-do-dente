import Link from "next/link";
import { LEGAL, LegalPage } from "@/components/legal";

export const metadata = { title: "Termos de uso · Agenda do Dente" };

export default function TermosPage() {
  return (
    <LegalPage title="Termos de uso">
      <p>
        Estes termos regulam o uso do Agenda do Dente, sistema de agenda para consultórios
        odontológicos oferecido por {LEGAL.empresa} ({LEGAL.documento}). Ao criar uma conta, você
        concorda com eles.
      </p>
      <h2>1. O serviço</h2>
      <p>
        O Agenda do Dente permite que consultórios organizem consultas, pacientes, dentistas e equipe.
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
      <h2>5. Privacidade</h2>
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
      <h2>6. Encerramento</h2>
      <p>
        O dono pode baixar todos os dados e encerrar a conta a qualquer momento em Configurações, ou
        pedir pelo e-mail {LEGAL.email}. Podemos suspender contas que violem estes termos ou estejam com
        pagamento em atraso.
      </p>
      <h2>7. Alterações e foro</h2>
      <p>
        Podemos atualizar estes termos e avisaremos sobre mudanças relevantes. Fica eleito o foro da
        comarca de {LEGAL.cidade}.
      </p>
    </LegalPage>
  );
}
