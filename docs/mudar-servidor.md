# Mudar os dados para São Paulo

O Supabase não troca a região de um projeto: é preciso criar outro e copiar tudo. O projeto atual só é lido e fica
guardado até a mudança estar conferida.

## 1. Preparar o projeto novo

1. Crie um projeto no Supabase com a região **South America (São Paulo)**, `sa-east-1`. A senha do banco deve ter só
   letras e números. Não rode nenhum SQL nele: a cópia traz tudo.
2. No GitHub, em **Settings > Secrets and variables > Actions**, crie quatro segredos novos, sem mexer nos atuais:

| Segredo | Onde pegar, no projeto novo |
| --- | --- |
| `SP_SUPABASE_DB_URL` | **Connect** > Session pooler. Cole como está, com `[YOUR-PASSWORD]` |
| `SP_SUPABASE_DB_PASSWORD` | Só a senha do banco |
| `SP_SUPABASE_S3_KEY_ID`, `SP_SUPABASE_S3_SECRET` | Storage > configuração S3 > nova chave de acesso |

3. Refaça as configurações que não ficam no banco: **Authentication > URL Configuration** (os mesmos endereços do projeto
   atual), SMTP do Brevo, modelos de e-mail (`docs/emails-supabase.md`) e **Confirm email**.
4. Em **Actions > Mudar servidor**, rode `verificar`. Não grava nada.

## 2. Copiar e trocar, sem ninguém usando o sistema

1. Rode `copiar`. Ele copia o banco, as contas com as mesmas senhas, os exames e os logos, e compara tudo.
2. Na Vercel, troque `NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` pelas do projeto novo.
3. Faça o merge do pull request da troca. Numa publicação só, ele:
   - faz o site usar o projeto novo e rodar em São Paulo (`gru1`). Com o banco no Brasil e o site nos Estados Unidos,
     cada página ficaria mais lenta;
   - passa o backup diário para os segredos `SP_`;
   - corrige o local dos dados nos textos legais. Todos recebem o aviso para aceitar de novo.
4. Entre no sistema, abra uma ficha com imagem e rode **Actions > Backup** e **Testar recuperação**.

Todos precisam entrar de novo, com a mesma senha. Os links de agendamento não mudam.

## Se algo der errado

- **Antes da troca:** nada mudou no sistema. Se a cópia parar nos arquivos, rode `conferir`. Se alguém usou o sistema
  durante a cópia, os bancos ficam diferentes: recrie o projeto novo e copie outra vez.
- **Depois da troca:** dá para voltar às chaves antigas na Vercel e publicar de novo, mas o que foi cadastrado no projeto
  novo não volta junto.

Só apague o projeto antigo depois de uns dias de uso normal. Enquanto ele existir, os dados continuam também nos
Estados Unidos.
