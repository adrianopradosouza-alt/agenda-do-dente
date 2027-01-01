# Agenda do Dente

Agenda de pacientes para pequenos consultórios odontológicos. Vários consultórios usam o mesmo sistema, e os dados de cada um ficam isolados no banco (Row Level Security do Supabase).

**Stack:** Next.js 16 (App Router) + Supabase (Auth, Postgres e Storage), publicado na Vercel. Banco, arquivos e páginas rodam em São Paulo (`sa-east-1` e `gru1`, em `vercel.json`).

**Documentação:** [arquitetura e regras do código](docs/arquitetura.md) · [backup e restauração](docs/backup.md) · [mudança de servidor](docs/mudar-servidor.md) · [acesso ao painel Admin](docs/acesso-admin.md) · [venda pela Hotmart](docs/hotmart.md) · [e-mails de acesso](docs/emails-supabase.md)

## Contas e equipe

- Cadastro e login por e-mail e senha, com confirmação de e-mail.
- Cadastro do consultório: quem cria vira **dono(a)**.
- Equipe: convites por link (enviado por WhatsApp ou e-mail, sem custo), papéis **Administrador(a)**, **Dentista** e **Recepção**, troca de papel e remoção.
- Cada usuário tem um único consultório.
- Edição dos dados do consultório.

## Agenda

- Pacientes: cadastro, busca por nome ou telefone, histórico de consultas, arquivamento.
- Dentistas: cor, duração padrão da consulta e horário de atendimento semanal (até 2 turnos por dia). O dentista com login ligado ao cadastro define o próprio horário; dono e administrador alteram o de todos.
- Agenda por dia (uma coluna por dentista) e por semana, com filtro para ver todos os dentistas ou só um. Clicar num horário livre marca a consulta (na semana, com um dentista escolhido).
- Feriados: os nacionais já vêm prontos e os locais são cadastrados em Configurações, todos editáveis. A data fica bloqueada para todos os dentistas e no agendamento online; cada dentista pode desbloquear a própria agenda em Dentistas > Desbloquear feriado (dono e administrador, a de qualquer um).
- Consultas: marcar, remarcar, confirmar, atendida, falta, cancelar. O banco impede duas consultas no mesmo horário para o mesmo dentista.
- Salas (opcional): dono e administrador criam e nomeiam em Configurações. Ao marcar, editar ou aprovar um pedido online, dá para escolher uma sala livre no horário. O banco impede duas consultas na mesma sala ao mesmo tempo. Sala com consultas não é excluída, só desativada. Sem a migração `20261229000013`, o sistema funciona sem salas.
- Toda alteração feita no sistema abre uma janela de confirmação antes de gravar (`src/components/confirm.tsx`). Formulários novos da área logada devem usar `ConfirmForm` ou `ActionForm`.
- Botão que abre o WhatsApp com a mensagem de lembrete pronta.
- Pedido online aprovado: usa o cadastro existente só quando o celular e o primeiro nome são iguais. Senão, cria um cadastro novo, porque famílias dividem o mesmo número (migração `20261231000018`).

## Prontuário, receitas e atestados

- **Prontuário:** anamnese com versões e registros de atendimento por data, dente e procedimento. Nada é editado nem apagado: correção é um novo registro ligado ao original. Tem versão para impressão com espaço para as assinaturas do dentista e do paciente.
- **Ficha histórica:** na mesma tela do prontuário, reúne em ordem de data as consultas (atendidas, faltas e canceladas), os registros, as receitas e os atestados, com um resumo no topo.
- **Documentos emitidos:** no topo do prontuário e no cadastro do paciente, junta receitas, atestados, declarações e planos de tratamento (cada versão aceita e a que aguarda aceite), incluindo os cancelados. Quem não vê o prontuário não vê essa lista.
- **Odontograma:** permanentes e de leite, numeração FDI. Em cada registro o dentista marca o dente, os pontos (oclusal/incisal, mesial, distal, vestibular, lingual/palatina e raiz), o tratamento e se foi tratado, está a tratar ou já existia. As marcações ficam no próprio registro (`clinical_entries.teeth`) e o estado atual é calculado do histórico em `src/lib/odontogram.ts`. Sem a migração `20261229000012`, a tela funciona sem o odontograma.
- **Imagens e exames:** radiografias, fotos e laudos em PDF, com data, tipo, dentes e observação. Abre em tela cheia com zoom, giro, negativo, brilho e contraste (só na visualização) e compara duas lado a lado. Radiografia é guardada como veio; foto comum é reduzida no envio para cerca de 500 KB. Cada arquivo tem até 5 MB e cada consultório, 2 GB no total, com aviso em 80% (migração `20261231000019`; o total fica em `exam_storage_limit()`). Ficam no bucket privado `exames`, e cada abertura confere a permissão. Nada é apagado: imagem errada é retirada com motivo. Não abre DICOM. Sem a migração `20261230000017`, a ficha funciona sem as imagens. O backup diário inclui esses arquivos (`docs/backup.md`).
- **Receitas:** comum (uma via) e de antimicrobiano (duas vias, validade de 10 dias). Não emite receita de medicamento controlado.
- **Atestados:** afastamento, comparecimento e acompanhante. CID só com autorização do paciente. Ao concluir a consulta, o dentista responde se o paciente deseja atestado; com "Sim", o formulário abre já preenchido.
- **Quem vê:** dono(a), dentistas e quem tem o login ligado a um dentista. **Quem escreve:** só o dentista com login ligado ao cadastro e CRO preenchido.
- **Guarda:** paciente com prontuário não pode ser excluído antes de 20 anos do último registro (Lei 13.787/2018).
- O sistema não assina documentos: imprima e assine à mão, ou assine o PDF com certificado ICP-Brasil.

## Plano de tratamento

- **Tabela de procedimentos e valores:** em Configurações, com o tratamento que cada um marca no odontograma. Mudar um valor não altera planos já montados.
- **Montagem:** no prontuário, "Novo plano". O dentista escolhe procedimento e dentes, ajusta valor, sessões, ordem e desconto, e o total soma na tela.
- **Documento:** lista as etapas e mostra só o valor total, com espaço para as assinaturas.
- **Aceite:** guarda uma versão fixa em `treatment_plan_versions`, entra na ficha e marca os dentes "a tratar". Mudar etapas, dentes ou valores pede novo aceite; as versões anteriores continuam guardadas.
- **Agendamento:** toda consulta nova aponta para uma etapa aceita ou tem o motivo de não ter plano (avaliação, urgência, retorno ou outro).
- **Conclusão:** `conclude_appointment()` atualiza consulta, ficha, odontograma e plano de uma vez. "Desfazer conclusão" gera uma correção na ficha, sem apagar o registro.
- **Quem vê:** o plano e os valores dele seguem as regras do prontuário. A recepção recebe só o nome da etapa e as sessões, pela função `plan_steps()`; a tabela de valores é visível para toda a equipe.
- Sem a migração `20261229000014`, o sistema funciona como antes, sem planos.

## Financeiro

- **Cobranças:** o aceite do plano cria a cobrança, à vista ou em parcelas mensais. Consultas sem plano e valores avulsos são cobrados em "Nova cobrança". Planos aceitos antes desta área aparecem na ficha do paciente, com o botão para criar a cobrança.
- **Recebimentos:** abatem as parcelas na ordem e podem ser parciais. Engano é estornado com motivo, nunca apagado. O comprovante impresso não tem valor fiscal.
- **Plano alterado e aceito de novo:** o total é ajustado, o que foi pago não muda e o que falta é dividido outra vez. Se o novo total for menor que o pago, a diferença vira crédito, que pode ser devolvido.
- **Plano encerrado antes do fim:** a cobrança fica "A revisar" e sai dos atrasos até o dono(a) ou administrador(a) definir o valor. O sistema sugere a soma das etapas concluídas.
- **Despesas e resumo do mês:** entradas e saídas contam pela data do pagamento.
- **Gráfico do faturamento:** no resumo, divide o que entrou por procedimento, dentista ou forma de pagamento. O período começa no mês da tela e pode ser trocado por 3 meses, 12 meses, ano ou datas escolhidas. O pagamento de um plano é repartido entre as etapas, na proporção do valor de cada uma, pela versão que valia no dia do registro. Etapa sem dentista escolhido conta para o responsável pelo plano. Sem a migração `20261229000016`, mostra só o mês, por forma de pagamento.
- **Quem vê:** dono(a) e administrador(a), tudo. Recepção vê cobranças e recebimentos, registra pagamentos e parcela, mas não muda valores, não estorna e não vê despesas nem o resumo. Como ela precisa ler os recebimentos para trabalhar, a soma do mês fica fora das telas dela, mas não é um segredo garantido pelo banco. Dentista vê só a situação de cada paciente, sem a lista de recebimentos.
- Paciente com pagamentos nos últimos 5 anos não pode ser excluído, só arquivado.
- As regras estão nas funções de `20261229000015_financeiro.sql`. Sem essa migração, o sistema funciona como antes, sem o financeiro.

## Painel do administrador da plataforma (`/admin`)

Para quem vende o sistema, não para o administrador de um consultório.

- **Visão geral:** pagantes, testes, receita mensal estimada, recebido no mês e quem precisa de contato.
- **Consultórios:** busca, filtro por situação e a ficha de cada um, com uso, equipe, pagamentos, acesso e anotações internas.
- **Pagamentos:** registro manual do que foi recebido, por mês. Registrar libera o acesso; cancelar um registro devolve o vencimento anterior.
- **Hotmart:** o pagamento aprovado da assinatura anual libera 1 ano de acesso sozinho, e o reembolso encerra. Configuração em `/admin/hotmart`; passo a passo em [docs/hotmart.md](docs/hotmart.md). Sem a migração `20261231000022`, só o registro manual funciona.
- O painel mostra só a quantidade de pacientes e consultas, nunca os dados deles.
- **Verificação em duas etapas:** além da senha, pede o código de um aplicativo autenticador, que vale por 12 horas em cada aparelho. O banco faz a mesma exigência. Como ligar e o que fazer se perder o celular: [docs/acesso-admin.md](docs/acesso-admin.md). Sem a migração `20261231000021`, o painel abre só com a senha.
- Acesso: só quem está na tabela `platform_admins`. Para incluir alguém, no SQL Editor: `insert into platform_admins (user_id) select id from auth.users where email = 'pessoa@exemplo.com';`

## Segurança e LGPD

- **Aceite dos termos:** `legal_acceptances` guarda quem aceitou, a versão e a data. Mudou o texto ou a lista de fornecedores? Troque `atualizado` e `versao` em `src/components/legal.tsx`: todos recebem um aviso no sistema até aceitar de novo.
- **Baixar imagens:** ZIP em partes de até 150 MB, por paciente (na ficha) ou do consultório (Configurações). Com a conta suspensa, dono e administrador ainda baixam os dados e, se virem o prontuário, as imagens.
- **Encerramento:** apaga na hora os dados e os arquivos. Se sobrar algum arquivo, só quem encerrou consegue vê-lo e apagá-lo.
- **Papéis:** ninguém muda o próprio papel, e o administrador não liga o próprio login a um dentista: quem libera o prontuário é o dono(a).
- **Registro de acesso:** `access_log` guarda data, hora e IP de cada entrada por 6 meses.
- **CSP:** a página só carrega scripts, imagens e conexões do próprio site e do Supabase (`next.config.ts`). Serviço externo novo precisa entrar na lista.
- Os registros e as regras de papéis e de encerramento dependem da migração `20261231000020`. Sem ela, o sistema funciona como antes.

## Marca do sistema

- A marca do Agenda do Dente fica no topo do menu, nas telas de entrada, na página de vendas e no rodapé do agendamento online. É fixa: não muda com o logo nem com a cor do consultório.
- Arquivos em `public/marca/`, usados por `src/components/brand.tsx`. Os ícones do navegador e da tela inicial são `src/app/favicon.ico`, `icon.svg`, `apple-icon.png` e `manifest.ts`.
- Receitas, atestados e planos impressos levam só o logo do consultório.

## Configurar o Supabase

1. Crie um projeto em <https://supabase.com/dashboard>.
2. Em **SQL Editor**, rode todos os arquivos de `supabase/migrations/`, na ordem dos números. Em atualizações, rode o SQL novo **antes** de publicar o código.
3. Em **Authentication > URL Configuration**:
   - **Site URL:** a URL do app (em desenvolvimento, `http://localhost:3000`).
   - **Redirect URLs:** adicione `http://localhost:3000/**`, `https://agendadodente.com.br/**` e `https://agenda-do-dente.vercel.app/**` (endereço antigo, ainda no ar).
4. Copie `.env.example` para `.env.local` e preencha com **Project URL** e **Publishable key** (Project Settings > API).

5. Em **Authentication > Emails**, configure um SMTP próprio e cole os modelos de `docs/emails-supabase.md`. O e-mail embutido do Supabase só entrega para a equipe do projeto (2 por hora).
6. Só depois de testar o envio, ligue **Confirm email** em **Authentication > Sign In / Providers > Email**. Contas criadas antes já contam como confirmadas e continuam entrando.

## Rodar localmente

```bash
npm install
npm run dev
```

Abra <http://localhost:3000>.

## Testes do banco

Os arquivos de `supabase/tests/` verificam o isolamento entre consultórios e as regras de papéis. Rode num banco de teste vazio, com todas as migrações aplicadas. Eles criam dados: nunca use o banco de produção.

## Estrutura

O mapa das pastas, as tabelas do banco e as regras para mudar o código estão em [docs/arquitetura.md](docs/arquitetura.md).
