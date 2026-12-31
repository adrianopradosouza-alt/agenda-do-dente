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
| `SUPABASE_DB_URL` | Supabase > **Connect** > Session pooler, com a senha do banco no lugar de `[YOUR-PASSWORD]` |
| `SUPABASE_DB_PASSWORD` | Só a senha do banco, sem mais nada. Se existir, vale no lugar da que está no endereço. Mudou a senha do banco? Troque só aqui |
| `BACKUP_PASSPHRASE` | Invente uma senha longa. **Sem ela, o backup não abre**: guarde num gerenciador de senhas |
| `R2_ENDPOINT`, `R2_KEY_ID`, `R2_SECRET` | Cloudflare > R2 > API Tokens, permissão *Object Read & Write*, só no bucket `agenda-do-dente-backup` |
| `SUPABASE_S3_KEY_ID`, `SUPABASE_S3_SECRET` | Supabase > Storage > configuração S3 > nova chave de acesso |

Depois, em **Actions > Backup > Run workflow**, rode uma vez e confira se os dois trabalhos ficam verdes.
Não troque a `BACKUP_PASSPHRASE` depois: as imagens já copiadas deixariam de abrir.

## Restaurar o banco

1. No R2, baixe o arquivo mais novo de `banco/`.
2. Descriptografe: `gpg -d backup-AAAA-MM-DD.tar.gz.gpg > backup.tar.gz` (pede a BACKUP_PASSPHRASE).
3. `tar xzf backup.tar.gz`
4. Num projeto Supabase novo (ou o mesmo, vazio), rode com `psql "<connection string>"`:
   `roles.sql`, depois `schema.sql`, depois `auth_data.sql` e `data.sql`
   (com `SET session_replication_role = replica;` antes dos dados).

## Restaurar as imagens

Com o [rclone](https://rclone.org/downloads/) instalado e os mesmos segredos como variáveis de ambiente:
`scripts/backup-r2.sh restaurar`. Ele envia só as imagens que faltam no Supabase, sem apagar nem trocar nada.
Num projeto novo, crie antes o bucket privado `exames` (a migração `20261230000017_imagens.sql` faz isso, e depois rode a `20261231000019_limite_imagens.sql`).
