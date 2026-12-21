import { LEGAL, LegalPage } from "@/components/legal";

export const metadata = { title: "Política de privacidade · Agenda do Dente" };

export default function PrivacidadePage() {
  return (
    <LegalPage title="Política de privacidade">
      <p>
        Esta política explica como o Agenda do Dente, oferecido por {LEGAL.empresa} (CNPJ{" "}
        {LEGAL.cnpj}), trata dados pessoais, conforme a Lei Geral de Proteção de Dados (LGPD, Lei
        13.709/2018).
      </p>
      <h2>1. Quem é responsável pelos dados</h2>
      <ul>
        <li>
          <strong>Dados da equipe</strong> (nome, e-mail e senha de quem usa o sistema): {LEGAL.empresa}{" "}
          é o controlador.
        </li>
        <li>
          <strong>Dados de pacientes</strong> cadastrados por um consultório: o consultório é o
          controlador, e {LEGAL.empresa} atua como operador, tratando esses dados apenas para prestar o
          serviço, conforme as instruções do consultório.
        </li>
      </ul>
      <h2>2. Quais dados tratamos</h2>
      <ul>
        <li>Equipe: nome, e-mail, senha (guardada de forma criptografada), papel no consultório.</li>
        <li>
          Pacientes: nome, telefone, e-mail, data de nascimento, observações e histórico de consultas
          (data, dentista, procedimento e situação). Algumas dessas informações podem ser dados de
          saúde, que a LGPD considera sensíveis.
        </li>
        <li>Dados técnicos de acesso, como endereço IP e data e hora, para segurança.</li>
      </ul>
      <h2>3. Para que usamos</h2>
      <p>
        Exclusivamente para operar a agenda do consultório, permitir o login da equipe, manter a
        segurança do sistema e cumprir obrigações legais. Não vendemos dados nem os usamos para
        publicidade.
      </p>
      <h2>4. Com quem compartilhamos</h2>
      <p>
        Usamos provedores de infraestrutura em nuvem para hospedar o sistema e o banco de dados
        (Supabase e Vercel), que podem armazenar dados fora do Brasil, com garantias contratuais de
        proteção. Não compartilhamos dados com outros terceiros, salvo por ordem legal.
      </p>
      <h2>5. Segurança</h2>
      <p>
        Os dados de cada consultório ficam isolados e só podem ser acessados por sua equipe. O acesso
        é protegido por senha e a comunicação é criptografada (HTTPS).
      </p>
      <h2>6. Por quanto tempo guardamos</h2>
      <p>
        Enquanto o consultório usar o serviço. Após o encerramento da conta, os dados são excluídos em
        até 90 dias, exceto quando a lei exigir guarda por mais tempo.
      </p>
      <h2>7. Seus direitos</h2>
      <p>
        Você pode pedir confirmação, acesso, correção, portabilidade ou exclusão dos seus dados, entre
        outros direitos do art. 18 da LGPD. Pacientes devem fazer o pedido ao próprio consultório;
        nós ajudaremos o consultório a atendê-lo. Contato: {LEGAL.email}.
      </p>
      <h2>8. Alterações</h2>
      <p>Podemos atualizar esta política e avisaremos sobre mudanças relevantes.</p>
    </LegalPage>
  );
}
