# Backup e restauração

O GitHub Actions roda `.github/workflows/backup.yml` todo dia às 3h (Brasília) e guarda tudo, criptografado,
no bucket privado `agenda-do-dente-backup` do Cloudflare R2:

- `banco/`: uma cópia do banco por dia, por 30 dias.
- `exames/`: as imagens dos pacientes. Só vai o que mudou desde a última vez.
- `apagados/<data>/`: imagens que saíram do Supabase (conta encerrada, por exemplo), por 30 dias.

Os logos dos consultórios não entram no backup.

## Configurar (uma vez)

Em **GitHub > Settings > Secrets and variables > Actions**, cadastre:

| Segredo | Onde pegar |
| --- | --- |
| `SP_SUPABASE_DB_URL` | Supabase > **Connect** > Session pooler, com a senha do banco no lugar de `[YOUR-PASSWORD]` |
| `SP_SUPABASE_DB_PASSWORD` | Só a senha do banco, sem mais nada. Se existir, vale no lugar da que está no endereço. Mudou a senha do banco? Troque só aqui |
| `BACKUP_PASSPHRASE` | Invente uma senha longa. **Sem ela, o backup não abre**: guarde num gerenciador de senhas |
| `R2_ENDPOINT`, `R2_KEY_ID`, `R2_SECRET` | Cloudflare > R2 > API Tokens, permissão *Object Read & Write*, só no bucket `agenda-do-dente-backup` |
| `SP_SUPABASE_S3_KEY_ID`, `SP_SUPABASE_S3_SECRET` | Supabase > Storage > configuração S3 > nova chave de acesso |

Depois, em **Actions > Backup > Run workflow**, rode uma vez e confira se os dois trabalhos ficam verdes.
Não troque a `BACKUP_PASSPHRASE` depois: as imagens já copiadas deixariam de abrir.

## Teste mensal

Todo dia 1º, `.github/workflows/testar-recuperacao.yml` baixa a última cópia, recupera num banco temporário e compara
tudo: registros, contas de acesso, permissões e imagens. O sistema no ar não é tocado, e nada é mostrado nos registros
públicos. Se falhar, o GitHub avisa por e-mail. Para testar na hora: **Actions > Testar recuperação > Run workflow**.

## Restaurar de verdade

Precisa de [rclone](https://rclone.org/downloads/), `gpg` e `psql` instalados e dos segredos acima como variáveis de ambiente, sem o `SP_` na frente.

1. Crie um projeto novo e **vazio** no Supabase, com Postgres 17. Não rode as migrações: a cópia já traz tudo.
2. No R2, baixe o arquivo mais novo de `banco/` e abra:
   `gpg -d backup-AAAA-MM-DD.tar.gz.gpg | tar xz` (pede a BACKUP_PASSPHRASE).
3. Recupere o banco: `scripts/restaurar-banco.sh backup "<connection string do projeto novo>"`.
   Voltam os dados, as contas com as mesmas senhas, as permissões e as regras de acesso às imagens.
4. Devolva as imagens, com `SUPABASE_DB_URL`, `SUPABASE_S3_KEY_ID` e `SUPABASE_S3_SECRET` do projeto novo:
   `scripts/backup-r2.sh restaurar`. Ele envia só as que faltam, sem apagar nem trocar nada.
5. Na Vercel, troque as chaves do Supabase pelas do projeto novo e publique de novo.
6. No Supabase novo, refaça as configurações de **Authentication** (endereço do site e e-mails). Elas não ficam no banco.

Não rode os arquivos `.sql` da cópia à mão: na ordem errada, as permissões voltam mais abertas do que deveriam.
Cópias feitas antes de 31/12/2026 às 12h30 (UTC) não têm `regras-armazenamento.sql`, e o passo 3 recusa.
