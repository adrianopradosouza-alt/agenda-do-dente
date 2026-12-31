#!/usr/bin/env bash
# Tira uma cópia do banco.  copiar-banco.sh <connection string> <pasta>
set -euo pipefail
url=$1; dir=$2
mkdir -p "$dir"
supabase db dump --db-url "$url" -f "$dir/roles.sql" --role-only
supabase db dump --db-url "$url" -f "$dir/schema.sql"
# Já inclui as contas de acesso (auth) e a lista de "buckets" (storage).
supabase db dump --db-url "$url" -f "$dir/data.sql" --use-copy --data-only
psql "$url" -XAt -v ON_ERROR_STOP=1 -f "$(dirname "$0")/regras-armazenamento.sql" -o "$dir/regras-armazenamento.sql"

# Uma cópia sem o principal não serve: melhor falhar do que guardar.
for table in patients clinical_images; do
  grep -q "CREATE TABLE.*\"$table\"" "$dir/schema.sql" || { echo "::error::A cópia do banco não tem a tabela $table"; exit 1; }
done
grep -q '^COPY "auth"."users" ' "$dir/data.sql" || { echo "::error::A cópia do banco não tem as contas de acesso"; exit 1; }
grep -q 'exames_select' "$dir/regras-armazenamento.sql" || { echo "::error::A cópia do banco não tem as regras de acesso às imagens"; exit 1; }
echo "Cópia tirada e conferida."
