# Arquitetura

Para quem vai mexer no código. O que cada função faz está no [README](../README.md); a cópia de segurança, em
[backup.md](backup.md); os e-mails de acesso, em [emails-supabase.md](emails-supabase.md).

## Visão geral

```
navegador ──> Next.js na Vercel ──> Supabase (Auth, Postgres 17, Storage)
                                        │
              GitHub Actions ───────────┴──> Cloudflare R2 (cópia diária, criptografada)
```

- **Next.js 16** (App Router, com `cacheComponents`), React 19 e Tailwind 4. Leia o `AGENTS.md` antes de escrever código:
  esta versão mudou em relação ao que se encontra em tutoriais.
- **Supabase** guarda tudo. Não há outro servidor nem fila. O app usa só a chave pública e a sessão da pessoa, nunca a
  chave de serviço. Quem decide o que cada um pode ler e gravar é o banco.
- **Sem cobrança automática e sem envio automático de WhatsApp.** O pagamento é registrado em `/admin`, e os botões abrem
  o WhatsApp com o texto pronto.

Variáveis de ambiente: só `NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (`.env.example`).

## Regras que não podem quebrar

1. **A permissão fica no banco.** Esconder um botão ajuda quem usa, mas não protege. Tabela nova precisa de Row Level
   Security, `revoke all` para `anon` e `authenticated`, e `grant` só do necessário.
2. **Todo dado de consultório tem `clinic_id`**, e a política confere se a pessoa é daquele consultório.
3. **Nada clínico é editado nem apagado.** Correção é um registro novo ligado ao original. Documento emitido é cancelado
   com motivo, e imagem é retirada com motivo.
4. **Dinheiro é inteiro, em centavos** (colunas `*_cents`, `src/lib/money.ts`). Recebimento errado é estornado, não apagado.
5. **Datas são as do consultório**, pelo fuso dele (`src/lib/time.ts` e `clinic_today()` no banco), não as do servidor.
6. **Toda alteração pede confirmação.** Formulários da área logada usam `ConfirmForm` ou `ActionForm`.
7. **Erro mostrado é erro traduzido.** O banco lança um código curto (`feriado_bloqueado`), e `src/lib/messages.ts` tem o texto.

## Onde está cada coisa

| Pasta ou arquivo | O que tem |
| --- | --- |
| `src/proxy.ts` | Renova a sessão e protege `/app` e `/onboarding` |
| `src/app/page.tsx`, `termos`, `privacidade`, `contrato-de-dados` | Páginas públicas |
| `src/app/(auth)`, `src/app/auth` | Cadastro, entrada, senha e confirmação de e-mail |
| `src/app/onboarding`, `convite/[token]` | Criação do consultório e aceite de convite |
| `src/app/agendar/[slug]` | Agendamento online, sem login |
| `src/app/app` | Área logada. Uma pasta por item do menu, com as ações em `actions.ts` |
| `src/app/admin` | Painel de quem vende o sistema |
| `src/app/suspenso` | Tela de acesso suspenso |
| `src/lib/session.ts` | Pessoa logada e o consultório dela (`requireUser`, `requireClinic`) |
| `src/lib/clinical-access.ts` | Porta de entrada das telas do prontuário (`requireClinical`) |
| `src/lib/billing.ts`, `offer.ts` | Regras de teste, vencimento e tolerância; preços da página de vendas |
| `src/lib/export.ts`, `export-images.ts`, `zip.ts` | Exportação dos dados (JSON) e das imagens (ZIP em partes) |
| `src/lib/legal-acceptance.ts`, `src/components/legal.tsx` | Aceite dos termos e a versão em vigor |
| `src/components/confirm.tsx`, `action-form.tsx` | Janela de confirmação e formulários |
| `supabase/migrations`, `supabase/tests` | Esquema, políticas e funções; testes de permissão |
| `scripts`, `.github/workflows` | Cópia de segurança e teste mensal de recuperação |

## Banco de dados

### Tabelas

| Área | Tabelas |
| --- | --- |
| Consultório e equipe | `clinics`, `clinic_members`, `clinic_invites` |
| Agenda | `patients`, `dentists`, `working_hours`, `appointments`, `rooms`, `holidays`, `holiday_unlocks`, `booking_requests` |
| Prontuário | `clinical_anamneses`, `clinical_entries`, `clinical_documents`, `clinical_images` |
| Plano de tratamento | `clinic_procedures`, `treatment_plans`, `treatment_plan_items`, `treatment_plan_versions`, `treatment_plan_sessions` |
| Financeiro | `charges`, `charge_installments`, `charge_payments`, `charge_changes`, `expenses` |
| Plataforma | `platform_admins`, `platform_payments`, `platform_clinic_notes`, `audit_log` |
| Segurança e LGPD | `legal_acceptances` (aceites), `access_log` (entradas, por 6 meses), `clinic_closures` (contas encerradas) |

Arquivos: bucket `logos` e bucket privado `exames`. A abertura de um exame passa por
`src/app/app/pacientes/[id]/imagens/[imagem]/route.ts`, que confere a permissão.

### Quem pode o quê

As políticas usam estas funções:

| Função | Responde |
| --- | --- |
| `is_clinic_member(clinic)` | É da equipe? |
| `has_clinic_role(clinic, papéis)` | Tem um destes papéis? |
| `can_view_clinical(clinic)` | Pode ler o prontuário? Dono(a), dentista ou login ligado a dentista ativo |
| `can_write_clinical(clinic, dentist)` | Pode escrever por este dentista? Só o login ligado ao cadastro, com CRO |
| `can_manage_finance(clinic)` | Administra o financeiro? Dono(a) e administrador(a) |
| `can_receive(clinic)` | Pode registrar recebimentos? Os de cima e a recepção |
| `can_use_exam_file(nome, ação)` | Pode abrir ou enviar este arquivo? |
| `is_platform_admin()` | É administrador da plataforma? |

### Como se grava

| Dados | Caminho |
| --- | --- |
| Agenda, pacientes, dentistas, salas, feriados, tabela de valores, despesas | Direto na tabela, com as políticas conferindo |
| Prontuário, documentos e imagens | Só `insert`. Cancelar e retirar passam por `cancel_clinical_document` e `void_clinical_image` |
| Planos de tratamento | Só por função: `save_treatment_plan`, `accept_plan_with_terms`, `cancel_treatment_plan` |
| Conclusão da consulta | `conclude_appointment` e `undo_conclusion`, que mudam consulta, ficha e plano juntos |
| Cobranças e recebimentos | Só por função: `create_charge`, `charge_plan`, `update_charge`, `register_payment`, `void_payment` |
| Agendamento online | Só por função: `booking_page`, `booking_slots`, `booking_request`, `booking_approve`, `booking_reject` |
| Painel da plataforma | Só por função: `admin_*` |
| Aceites e registro de acesso | Só por função: `accept_legal`, `log_access` |

Outras garantias do banco: duas consultas não ocupam o mesmo dentista ou a mesma sala (restrição de exclusão em
`appointments`); paciente com prontuário ou pagamentos recentes não é excluído (`protect_medical_record`,
`protect_patient_payments`); ninguém muda o próprio papel nem se dá acesso ao prontuário (`guard_self_role`,
`guard_self_dentist_link`); alterações entram no `audit_log` com os nomes dos campos, sem o conteúdo.

## Mudar o banco

1. Crie um arquivo novo em `supabase/migrations/`, com o próximo número. Nunca edite um que já foi publicado.
2. Escreva ou ajuste o teste em `supabase/tests/`. Cubra quem **não** pode, não só quem pode.
3. Rode as migrações e o teste em um banco vazio de teste. Os testes criam dados, então nunca use o banco de produção.
4. No pull request, diga que há SQL para rodar **antes** do merge.
5. Tabela com dados de paciente? Inclua em `src/lib/export.ts` e confira `delete_clinic` e a exclusão do paciente.

O código publicado pode chegar antes do SQL. Por isso, as áreas mais novas tratam a falta da migração e escondem a função
em vez de quebrar a tela. Mantenha esse cuidado.

Serviço externo novo (script, imagem ou conexão) só carrega se entrar na lista de `Content-Security-Policy`, em
`next.config.ts`.

## Publicar

O merge em `main` publica na Vercel. Antes, rode `npm run lint` e `npm run build`. Não há testes automáticos do app no
GitHub: só a cópia de segurança e o teste de recuperação rodam lá.

Este repositório é público. Não inclua segredos, dados de clientes nem capturas de telas reais.
