import Link from "next/link";
import { LEGAL, LegalPage, SUBPROCESSORS } from "@/components/legal";

export const metadata = {
  title: "Contrato de tratamento de dados · Agenda do Dente",
  alternates: { canonical: "/contrato-de-dados" },
};

export default function ContratoDadosPage() {
  return (
    <LegalPage title="Contrato de tratamento de dados pessoais">
      <p>
        Este contrato faz parte dos{" "}
        <Link href="/termos" className="text-brand underline">
          termos de uso
        </Link>{" "}
        e regula o tratamento de dados pessoais de pacientes que o <strong>Consultório</strong> (controlador)
        cadastra no Agenda do Dente, operado por {LEGAL.empresa}, {LEGAL.documento} (<strong>Operador</strong>),
        nos termos dos arts. 37 a 40 da LGPD. Ele é aceito quando o dono cria o consultório no sistema.
      </p>

      <h2>1. Objeto e instruções</h2>
      <p>
        O Operador trata os dados apenas para prestar o serviço de agenda, prontuário, guarda de imagens e exames, emissão de receitas e atestados e controle financeiro, conforme as funções do sistema e as
        instruções do Consultório, e não os usa para nenhuma outra finalidade.
      </p>

      <h2>2. Dados e titulares</h2>
      <p>
        Titulares: pacientes e equipe do Consultório. Dados: identificação (inclusive CPF, sexo e
        responsável legal) e contato, data de nascimento, observações, histórico de consultas e, quando o Consultório usa
        essas funções, prontuário odontológico, radiografias, fotos e outros exames, receitas e atestados, que são dados de saúde (dados sensíveis), além de valores combinados, parcelas e pagamentos.
      </p>

      <h2>3. Obrigações do Consultório</h2>
      <ul>
        <li>Ter base legal para tratar os dados e informar os pacientes sobre o tratamento.</li>
        <li>Cadastrar apenas os dados necessários e mantê-los corretos.</li>
        <li>Controlar quem da equipe tem acesso e remover quem não trabalha mais no consultório.</li>
        <li>Responder aos pedidos dos pacientes, usando as ferramentas de exportação e exclusão do sistema.</li>
        <li>
          Guardar o prontuário pelo prazo legal, de no mínimo 20 anos a partir do último registro (Lei 13.787/2018),
          inclusive depois de deixar o sistema, baixando os dados antes de encerrar a conta.
        </li>
      </ul>

      <h2>4. Obrigações do Operador</h2>
      <ul>
        <li>Manter medidas de segurança técnicas e administrativas adequadas (art. 46).</li>
        <li>Garantir confidencialidade de quem tiver acesso aos dados.</li>
        <li>Manter registro das atividades de tratamento (art. 37), disponível ao Consultório no sistema.</li>
        <li>Comunicar ao Consultório, em até 2 dias úteis depois de tomar conhecimento, qualquer incidente de segurança que o afete.</li>
        <li>Ajudar o Consultório a atender pedidos de titulares e da ANPD.</li>
      </ul>

      <h2>5. Suboperadores</h2>
      <p>O Consultório autoriza o uso destes suboperadores, que seguem obrigações equivalentes:</p>
      <ul>
        {SUBPROCESSORS.map((s) => (
          <li key={s.name}>
            <strong>{s.name}</strong>: {s.what} ({s.where}).
          </li>
        ))}
      </ul>
      <p>Novos suboperadores serão informados com antecedência dentro do sistema.</p>

      <h2>6. Transferência internacional</h2>
      <p>
        Parte da infraestrutura fica fora do Brasil. A transferência se apoia em cláusulas contratuais de
        proteção de dados dos fornecedores (art. 33).
      </p>

      <h2>7. Fim do contrato</h2>
      <p>
        O Consultório pode baixar todos os seus dados, inclusive as imagens, a qualquer momento em Configurações, mesmo com a conta suspensa. Ao encerrar a conta
        pelo sistema, os dados são apagados na hora e saem das cópias de segurança em até 30 dias. Se a conta
        ficar suspensa por falta de pagamento por mais de 180 dias, o Operador poderá apagar os dados, depois de
        avisar o Consultório por e-mail com 30 dias de antecedência.
      </p>

      <h2>8. Contato</h2>
      <p>Assuntos sobre este contrato: {LEGAL.email}.</p>
    </LegalPage>
  );
}
