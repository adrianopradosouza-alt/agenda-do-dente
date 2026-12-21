# Agenda do Dente

Agenda de pacientes para pequenos consultórios odontológicos. Vários consultórios usam o mesmo sistema, e os dados de cada um ficam isolados no banco (Row Level Security do Supabase).

**Stack:** Next.js 16 (App Router) + Supabase (Auth e Postgres).

## O que já existe (passo 1)

- Cadastro e login por e-mail e senha, com confirmação de e-mail.
- Cadastro do consultório: quem cria vira **dono(a)**.
- Equipe: convites por link (enviado por WhatsApp ou e-mail, sem custo), papéis **Administrador(a)**, **Dentista** e **Recepção**, troca de papel e remoção.
- Um usuário pode participar de mais de um consultório e alternar entre eles.
- Edição dos dados do consultório.

## Configurar o Supabase

1. Crie um projeto em <https://supabase.com/dashboard>.
2. Em **SQL Editor**, rode o conteúdo de `supabase/migrations/20261221000001_base_multiconsultorio.sql`.
3. Em **Authentication > URL Configuration**:
   - **Site URL:** a URL do app (em desenvolvimento, `http://localhost:3000`).
   - **Redirect URLs:** adicione `http://localhost:3000/**` e a URL de produção com `/**`.
4. Copie `.env.example` para `.env.local` e preencha com **Project URL** e **Publishable key** (Project Settings > API).

> O e-mail embutido do Supabase tem limite baixo de envios por hora. Para produção, configure um SMTP próprio em Authentication > Emails.

## Rodar localmente

```bash
npm install
npm run dev
```

Abra <http://localhost:3000>.

## Testes do banco

`supabase/tests/rls_base.sql` verifica o isolamento entre consultórios e as regras de papéis. Rode num banco de teste com a migração aplicada.

## Estrutura

- `src/proxy.ts`: renova a sessão e protege `/app` e `/onboarding`.
- `src/lib/session.ts`: usuário logado, consultórios dele e consultório ativo.
- `src/app/(auth)`: entrar e cadastro.
- `src/app/onboarding`: criação do consultório.
- `src/app/app`: área logada (painel, equipe, consultório).
- `src/app/convite/[token]`: aceite de convite.
- `supabase/migrations`: esquema do banco e políticas de acesso.
