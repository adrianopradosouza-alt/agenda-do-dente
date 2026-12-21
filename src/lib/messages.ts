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
  cannot_remove_owner: "O dono do consultório não pode ser removido.",
  cannot_change_owner_role: "O papel do dono não pode ser alterado.",
  not_allowed: "Você não tem permissão para isso.",
  convite_duplicado: "Já existe um convite pendente para este e-mail.",
  ja_membro: "Esta pessoa já faz parte da equipe.",
  "23P01": "Este dentista já tem uma consulta nesse horário. Escolha outro horário.",
  data_invalida: "Data ou horário inválido.",
  paciente_obrigatorio: "Escolha ou cadastre um paciente.",
  horario_invalido: "Horário inválido: o fim precisa ser depois do início.",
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
  erro: "Algo deu errado. Tente novamente.",
};

export function messageFor(code: string | undefined | null): string | null {
  if (!code) return null;
  return MESSAGES[code] ?? MESSAGES.erro;
}

/** Extrai um código conhecido de um erro do Supabase/Postgres. */
export function errorCode(error: { code?: string; message?: string } | null | undefined): string {
  if (!error) return "erro";
  if (error.code && MESSAGES[error.code]) return error.code;
  const fromMessage = Object.keys(MESSAGES).find((k) => error.message?.includes(k));
  return fromMessage ?? "erro";
}
