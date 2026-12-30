# Backup e restauração

O GitHub Actions roda `.github/workflows/backup.yml` todo dia às 3h (Brasília) e guarda um
arquivo criptografado por 30 dias em **Actions > Backup do banco > (execução) > Artifacts**.

**Não inclui** os arquivos do Storage (logos e imagens dos pacientes, bucket `exames`).

## Restaurar

1. Baixe o artifact e descompacte o `.zip`.
2. Descriptografe: `gpg -d backup-AAAA-MM-DD.tar.gz.gpg > backup.tar.gz` (pede a BACKUP_PASSPHRASE).
3. `tar xzf backup.tar.gz`
4. Num projeto Supabase novo (ou o mesmo, vazio), rode com `psql "<connection string>"`:
   `roles.sql`, depois `schema.sql`, depois `auth_data.sql` e `data.sql`
   (com `SET session_replication_role = replica;` antes dos dados).
