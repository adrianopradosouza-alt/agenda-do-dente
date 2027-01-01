import Link from "next/link";
import { LEGAL, LegalPage, SUBPROCESSORS } from "@/components/legal";

export const metadata = {
  title: "Política de privacidade · Agenda do Dente",
  alternates: { canonical: "/privacidade" },
};

export default function PrivacidadePage() {
  return (
    <LegalPage title="Política de privacidade">
      <p>
        Esta política explica como o Agenda do Dente, oferecido por {LEGAL.empresa} ({LEGAL.documento}),
        trata dados pessoais, conforme a Lei Geral de Proteção de Dados (LGPD, Lei 13.709/2018).
      </p>

      <h2>1. Papéis de cada um</h2>
      <ul>
        <li>
          <strong>Dados de quem usa o sistema</strong> (dono, dentistas e recepção): {LEGAL.empresa} é o{" "}
          <strong>controlador</strong>.
        </li>
        <li>
          <strong>Dados de pacientes</strong>: cada consultório é o <strong>controlador</strong> e decide como
          os dados são usados. {LEGAL.empresa} é <strong>operador</strong>: trata esses dados apenas para
          prestar o serviço, seguindo as instruções do consultório e o{" "}
          <Link href="/contrato-de-dados" className="text-brand underline">
            contrato de tratamento de dados
          </Link>
          .
        </li>
      </ul>

      <h2>2. Quais dados tratamos</h2>
      <ul>
        <li>Equipe: nome, e-mail, senha (guardada criptografada) e papel no consultório.</li>
        <li>
          Pacientes: nome, telefone, e-mail, data de nascimento, observações e histórico de consultas (data,
          dentista, procedimento e situação). Procedimentos e observações podem revelar dados de saúde, que a
          LGPD considera <strong>dados sensíveis</strong> (art. 5º, II).
        </li>
        <li>
          Prontuário, quando o consultório usa essa função: anamnese (alergias, medicamentos e condições de saúde),
          registros de atendimento, radiografias, fotos e outros exames, receitas e atestados, além de CPF, sexo, endereço e responsável legal do paciente.
          São <strong>dados sensíveis</strong> e só os dentistas, o dono(a) e quem tem o login ligado a um cadastro de dentista os veem.
        </li>
        <li>
          Pedidos de agendamento online: nome, celular, e-mail (opcional), motivo da consulta (opcional) e horário
          pedido, enviados pelo próprio paciente na página do consultório e vistos apenas pela equipe dele.
        </li>
        <li>
          Pagamentos dos pacientes, quando o consultório usa a área financeira: valores combinados, parcelas,
          recebimentos e formas de pagamento. Não guardamos número de cartão nem dados bancários.
        </li>
        <li>
          Assinatura do consultório: valor, data e forma de pagamento. Na compra pela Hotmart, recebemos dela também o nome,
          o e-mail e o código da compra, para liberar o acesso. Não recebemos o número do cartão.
        </li>
        <li>Aceite dos termos, desta política e do contrato de dados: quem aceitou, qual versão e quando.</li>
        <li>Registro de atividades: quem acessou, criou, alterou, exportou ou excluiu dados, e quando.</li>
        <li>Registro de acesso: data, hora e endereço IP de cada entrada no sistema, por 6 meses (Marco Civil da Internet, art. 15).</li>
      </ul>

      <h2>3. Para que usamos e com qual base legal</h2>
      <ul>
        <li>
          Operar a agenda e o cadastro de pacientes do consultório. Para dados de saúde, a base normalmente é a{" "}
          <strong>tutela da saúde</strong>, em procedimento realizado por profissionais de saúde (art. 11, II,
          &quot;f&quot;); para os demais dados, a execução do atendimento contratado pelo paciente (art. 7º, V).
          A base é definida pelo consultório, como controlador.
        </li>
        <li>Permitir o login e a gestão da equipe: execução do contrato com o consultório (art. 7º, V).</li>
        <li>
          Manter a segurança e o registro de atividades: cumprimento de obrigação legal e legítimo interesse
          (art. 7º, II e IX; art. 37).
        </li>
      </ul>
      <p>Não vendemos dados, não usamos dados de pacientes para publicidade e não os compartilhamos para outros fins.</p>

      <h2>4. Com quem compartilhamos</h2>
      <p>Usamos estes fornecedores (suboperadores) para manter o sistema funcionando:</p>
      <ul>
        {SUBPROCESSORS.map((s) => (
          <li key={s.name}>
            <strong>{s.name}</strong>: {s.what} ({s.where}).
          </li>
        ))}
      </ul>
      <p>
        Quem assina pela Hotmart faz a compra no site dela, que trata os dados do pagamento como controladora, segundo a
        política de privacidade dela. Nenhum dado de paciente é enviado à Hotmart.
      </p>
      <p>
        Alguns ficam fora do Brasil. Nesses casos, a transferência internacional se apoia em cláusulas
        contratuais de proteção de dados oferecidas por esses fornecedores (art. 33 da LGPD). Fora isso, só
        compartilhamos dados por ordem judicial ou exigência legal.
      </p>

      <h2>5. Segurança</h2>
      <ul>
        <li>Os dados de cada consultório ficam isolados no banco; uma clínica não enxerga a outra.</li>
        <li>Cada pessoa da equipe tem login próprio e um papel com permissões definidas.</li>
        <li>Toda a comunicação é criptografada (HTTPS) e as senhas são guardadas criptografadas.</li>
        <li>As cópias de segurança diárias são criptografadas e guardadas por 30 dias.</li>
        <li>O consultório pode ver no sistema quem acessou ou alterou cada dado.</li>
      </ul>

      <h2>6. Incidentes de segurança</h2>
      <p>
        Se houver um incidente que possa trazer risco ou dano relevante, avisaremos os consultórios afetados
        em até 2 dias úteis depois de tomar conhecimento, com as informações necessárias para que eles comuniquem os titulares e a ANPD, quando
        for o caso (art. 48).
      </p>

      <h2>7. Por quanto tempo guardamos</h2>
      <ul>
        <li>Enquanto o consultório usar o serviço.</li>
        <li>
          Pedidos de agendamento online recusados ou que não foram respondidos são apagados automaticamente 90
          dias depois. Pedidos aprovados viram cadastro de paciente e consulta do consultório.
        </li>
        <li>
          Quando o dono encerra a conta pelo sistema, os dados do consultório são apagados na hora do banco principal e somem
          das cópias de segurança em até 30 dias. O login de cada pessoa (e-mail e senha) é apagado a pedido, pelo e-mail abaixo.
          O registro do aceite dos termos é mantido como prova do contrato.
        </li>
        <li>
          Prontuários têm prazo legal de guarda de no mínimo 20 anos a partir do último registro (Lei 13.787/2018).
          Por isso, o sistema não deixa excluir um paciente com prontuário antes desse prazo. Quem encerra a conta
          deve baixar os dados antes e continuar guardando os prontuários.
        </li>
        <li>
          Pacientes com pagamentos registrados nos últimos 5 anos também não são excluídos, porque os registros
          fazem parte das contas do consultório.
        </li>
      </ul>

      <h2>8. Direitos dos titulares</h2>
      <p>
        Você pode pedir confirmação de tratamento, acesso, correção, anonimização, portabilidade, exclusão e
        informações sobre compartilhamento, entre outros direitos do art. 18 da LGPD.
      </p>
      <ul>
        <li>
          <strong>Pacientes</strong> devem fazer o pedido ao próprio consultório. O sistema permite exportar
          todos os dados de um paciente e excluí-los definitivamente, exceto o prontuário e os pagamentos dentro dos prazos de guarda. Se o pedido chegar a nós, encaminhamos ao
          consultório.
        </li>
        <li>
          <strong>Usuários do sistema</strong> podem corrigir seus dados no próprio sistema ou escrever para{" "}
          {LEGAL.email}. Respondemos em até 15 dias.
        </li>
      </ul>

      <h2>9. Contato e encarregado</h2>
      <p>
        Para assuntos de privacidade e proteção de dados, fale com o encarregado pelo e-mail {LEGAL.email}.
        Você também pode reclamar à Autoridade Nacional de Proteção de Dados (ANPD).
      </p>

      <h2>10. Alterações</h2>
      <p>Podemos atualizar esta política. Mudanças relevantes serão avisadas dentro do sistema.</p>
    </LegalPage>
  );
}
