/** Traduz códigos de erro (do Supabase ou nossos) para mensagens ao usuário. */
const MESSAGES: Record<string, string> = {
  invalid_credentials: "E-mail ou senha incorretos.",
  email_not_confirmed: "Confirme seu e-mail antes de entrar. Verifique sua caixa de entrada.",
  user_already_exists: "Já existe uma conta com este e-mail. Tente entrar.",
  weak_password: "Senha fraca. Use pelo menos 8 caracteres.",
  over_email_send_rate_limit: "Muitos e-mails enviados. Aguarde alguns minutos e tente de novo.",
  campos_obrigatorios: "Preencha todos os campos.",
  senhas_diferentes: "As senhas não conferem.",
  link_invalido: "Link inválido ou expirado. Tente novamente.",
  invite_not_found: "Convite não encontrado.",
  invite_already_used: "Este convite já foi usado.",
  invite_expired: "Este convite expirou. Peça um novo ao consultório.",
  invite_email_mismatch: "Este convite foi enviado para outro e-mail. Entre com o e-mail convidado.",
  ja_tem_consultorio:
    "Sua conta já está ligada a um consultório. Para entrar em outro, peça um convite para um e-mail diferente.",
  cannot_remove_owner: "O dono do consultório não pode ser removido.",
  cannot_change_owner_role: "O papel do dono não pode ser alterado.",
  not_allowed: "Você não tem permissão para isso.",
  convite_duplicado: "Já existe um convite pendente para este e-mail.",
  ja_membro: "Esta pessoa já faz parte da equipe.",
  "23P01": "Este dentista já tem uma consulta nesse horário. Escolha outro horário.",
  sala_ocupada: "Esta sala já tem uma consulta nesse horário. Escolha outra sala ou outro horário.",
  sala_sem_nome: "Dê um nome para a sala.",
  sala_repetida: "Já existe uma sala com esse nome.",
  sala_em_uso:
    "Esta sala já tem consultas, então não pode ser excluída. Para ela não aparecer mais ao agendar, desmarque “Disponível para novos agendamentos”.",
  data_invalida: "Data ou horário inválido.",
  paciente_obrigatorio: "Escolha ou cadastre um paciente.",
  horario_invalido: "Horário inválido: o fim precisa ser depois do início.",
  turnos_sobrepostos: "Os dois turnos do mesmo dia não podem se sobrepor.",
  feriado_bloqueado:
    "Essa data é feriado e está bloqueada para este dentista. Para atender, use “Desbloquear feriado” em Dentistas.",
  nao_e_feriado: "Essa data não é feriado, então já está liberada na agenda.",
  feriado_invalido: "Preencha o nome e a data do feriado.",
  feriado_repetido: "Já existe um feriado cadastrado nessa data.",
  nao_encontrado: "Registro não encontrado.",
  aceite_obrigatorio: "Para criar a conta, aceite os termos de uso e a política de privacidade.",
  signup_disabled: "Novos cadastros estão fechados no momento.",
  logo_vazio: "Escolha um arquivo de imagem para o logo.",
  logo_formato: "O logo precisa ser PNG, JPG ou WEBP.",
  logo_grande: "O logo precisa ter no máximo 1 MB.",
  logo_falhou: "Não foi possível enviar o logo. Tente de novo.",
  same_password: "A nova senha precisa ser diferente da anterior.",
  confirmacao_invalida: "A confirmação não confere. Digite exatamente o texto pedido.",
  agendamento_indisponivel: "O agendamento online deste consultório não está disponível no momento.",
  horario_indisponivel: "Esse horário acabou de ser ocupado. Escolha outro, por favor.",
  telefone_invalido: "Informe um celular válido com DDD.",
  pedidos_demais: "Você já tem pedidos aguardando confirmação. Aguarde o retorno do consultório.",
  aceite_obrigatorio_paciente: "Para enviar o pedido, autorize o uso dos seus dados pelo consultório.",
  pedido_ja_decidido: "Este pedido já foi aprovado ou recusado.",
  link_invalido_slug: "O endereço precisa ter de 3 a 40 letras minúsculas, números ou hífens.",
  slug_em_uso: "Esse endereço já está em uso por outro consultório. Escolha outro.",
  sem_acesso_clinico: "Só dentistas e o dono(a) do consultório podem ver o prontuário.",
  cro_obrigatorio: "Falta o número do CRO no cadastro do dentista.",
  odontograma_invalido: "Não foi possível ler as marcações do odontograma. Confira os dentes e tente de novo.",
  odontograma_sem_sql: "O odontograma ainda não foi ativado no banco de dados. Remova os dentes marcados para salvar só o texto.",
  data_futura: "A data do registro não pode ser no futuro.",
  alergias_obrigatorio: "Preencha o campo de alergias. Se o paciente não tem, escreva “nega alergias”.",
  consultorio_incompleto: "Preencha o endereço e o telefone do consultório em Configurações. Eles são obrigatórios no documento.",
  paciente_incompleto: "Receita de antimicrobiano exige a data de nascimento e o sexo do paciente. Preencha no cadastro dele.",
  receita_vazia: "Inclua pelo menos um medicamento (máximo de 15).",
  item_incompleto: "Preencha nome, quantidade e modo de usar de todos os medicamentos.",
  dias_invalidos: "Informe a quantidade de dias de afastamento, de 1 a 365.",
  cid_invalido: "CID inválido. Use o formato K04.0.",
  cid_sem_autorizacao: "O CID só pode aparecer com autorização do paciente. Marque a autorização ou deixe o CID em branco.",
  atestado_sem_resposta: "Antes de concluir, marque se o paciente deseja atestado.",
  acompanhante_obrigatorio: "Informe o nome do acompanhante.",
  documento_ja_cancelado: "Este documento já estava cancelado.",
  prontuario_guarda_legal:
    "Este paciente tem prontuário, que a lei manda guardar por 20 anos a partir do último registro. Ele não pode ser excluído, mas você pode arquivá-lo.",
  cpf_invalido: "CPF inválido. Confira os números.",
  cro_invalido: "CRO inválido. Informe o número e o estado.",
  procedimento_repetido: "Há dois procedimentos com o mesmo nome. Deixe só um deles.",
  procedimento_sem_nome: "Dê um nome para cada procedimento.",
  procedimento_removido: "Um dos procedimentos foi excluído da tabela. Recarregue a página e escolha outro.",
  plano_vazio: "Inclua pelo menos uma etapa no plano.",
  plano_sem_valor: "Informe o valor de todas as etapas. Use 0,00 se a etapa não for cobrada.",
  plano_sem_pontos: "Marque os pontos do dente em cada etapa que precisa deles.",
  plano_invalido: "Não foi possível ler as etapas do plano. Confira os campos e tente de novo.",
  plano_encerrado: "Este plano já foi encerrado ou concluído.",
  plano_ja_aprovado: "Este plano já foi aceito pelo paciente.",
  desconto_invalido: "O desconto precisa ser um valor entre zero e a soma das etapas.",
  sessoes_insuficientes: "O número de sessões precisa ser maior que o de sessões já feitas.",
  etapa_em_andamento: "Uma etapa que já teve atendimento não pode sair do plano.",
  etapa_com_consulta: "Há consulta marcada para esta etapa do plano. Cancele ou altere a consulta antes.",
  etapa_indisponivel: "Esta etapa não está disponível: já foi concluída, saiu do plano ou todas as sessões já têm consulta marcada.",
  motivo_obrigatorio: "Escolha a etapa do plano ou o motivo do atendimento sem plano. Em “Outro motivo”, escreva qual é.",
  atendimento_ja_registrado: "Este atendimento já foi concluído.",
  consulta_concluida: "O dentista já concluiu este atendimento. Para mudar, ele precisa usar “Desfazer conclusão”.",
  consulta_nao_ativa: "Reabra a consulta antes de concluir.",
  valor_invalido: "Informe um valor válido, como 47,00.",
  vencimento_invalido: "A data “Pago até” precisa ser depois do pagamento.",
  erro: "Algo deu errado. Tente novamente.",
};

export function messageFor(code: string | undefined | null): string | null {
  if (!code) return null;
  return MESSAGES[code] ?? MESSAGES.erro;
}

/** Extrai um código conhecido de um erro do Supabase/Postgres. */
export function errorCode(error: { code?: string; message?: string } | null | undefined): string {
  if (!error) return "erro";
  // Mesmo código do conflito de dentista: o que muda é a regra do banco que barrou.
  if (error.message?.includes("appointments_room_no_overlap")) return "sala_ocupada";
  if (error.code && MESSAGES[error.code]) return error.code;
  const fromMessage = Object.keys(MESSAGES).find((k) => error.message?.includes(k));
  return fromMessage ?? "erro";
}
