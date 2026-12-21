# Agenda do Dente

Agenda de pacientes para pequenos consultórios odontológicos. Vários consultórios usam o mesmo sistema, e os dados de cada um ficam isolados no banco (Row Level Security do Supabase).

**Stack:** Next.js 16 (App Router) + Supabase (Auth e Postgres).

## O que já existe (passo 1)

- Cadastro e login por e-mail e senha, com confirmação de e-mail.
- Cadastro do consultório: quem cria vira **dono(a)**.
- Equipe: convites por link (enviado por WhatsApp ou e-mail, sem custo), papéis **Administrador(a)**, **Dentista** e **Recepção**, troca de papel e remoção.
- Um usuário pode participar de mais de um consultório e alternar entre eles.
- Edição dos dados do consultório.

## Agenda (passo 2)

- Pacientes: cadastro, busca por nome ou telefone, histórico de consultas, arquivamento.
- Dentistas: cor, duração padrão da consulta e horário de atendimento semanal (até 2 turnos por dia).
- Agenda por dia (uma coluna por dentista) e por semana (um dentista), clicando num horário livre para marcar.
- Consultas: marcar, remarcar, confirmar, atendida, falta, cancelar. O banco impede duas consultas no mesmo horário para o mesmo dentista.
- Botão que abre o WhatsApp com a mensagem de lembrete pronta.

## Configurar o Supabase

1. Crie um projeto em <https://supabase.com/dashboard>.
2. Em **SQL Editor**, rode, nesta ordem, os arquivos de `supabase/migrations/` (`...0001_base_multiconsultorio.sql`, depois `...0002_agenda.sql`).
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

`supabase/tests/rls_base.sql` e `supabase/tests/rls_agenda.sql` verificam o isolamento entre consultórios e as regras de papéis. Rode num banco de teste com a migração aplicada.

## Estrutura

- `src/proxy.ts`: renova a sessão e protege `/app` e `/onboarding`.
- `src/lib/session.ts`: usuário logado, consultórios dele e consultório ativo.
- `src/app/(auth)`: entrar e cadastro.
- `src/app/onboarding`: criação do consultório.
- `src/app/app`: área logada (painel, equipe, consultório).
- `src/app/convite/[token]`: aceite de convite.
- `supabase/migrations`: esquema do banco e políticas de acesso.
