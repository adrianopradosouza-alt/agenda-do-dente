#!/usr/bin/env bash
# Recupera uma cópia do banco num projeto Supabase VAZIO.
#   restaurar-banco.sh <pasta da cópia> <connection string>
# Se algo falhar, nada fica pela metade: tudo entra numa transação só.
set -euo pipefail
dir=$1; url=$2
work=$(mktemp -d); trap 'rm -rf "$work"' EXIT

if [ "$(psql "$url" -XAtc "select count(*) from pg_tables where schemaname = 'public'")" != 0 ]; then
  echo "::error::O banco de destino já tem tabelas. Use um projeto novo, vazio."; exit 1
fi
if [ ! -s "$dir/regras-armazenamento.sql" ]; then
  echo "::error::A cópia não tem as regras de acesso às imagens (regras-armazenamento.sql). Use uma cópia mais nova."; exit 1
fi

# Do armazenamento, só voltam os "buckets". A lista de arquivos (storage.objects) é refeita quando as imagens são
# enviadas de novo: se voltasse antes, o Supabase diria que os arquivos já estão lá.
awk '
  /^COPY "(storage|supabase_functions)"\./ && !/^COPY "storage"\."buckets" / { skip = 1 }
  /^SELECT pg_catalog.setval\(.*"(storage|supabase_functions)"\./ { next }
  !skip { print }
  /^\\\.$/ { skip = 0 }
' "$dir/data.sql" > "$work/data.sql"

# Um projeto novo libera, para qualquer visitante, tudo o que for criado em "public". Tira isso antes:
# assim valem só as permissões que estão na cópia, que no fim devolve também o padrão do projeto.
cat > "$work/antes.sql" <<'SQL'
alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated, service_role;
alter default privileges for role postgres in schema public revoke all on sequences from anon, authenticated, service_role;
alter default privileges for role postgres in schema public revoke all on functions from anon, authenticated, service_role;
SQL

# Os erros podem citar dados de pacientes: vão para um arquivo, e a tela mostra só o resumo.
if ! psql "$url" -Xq -v ON_ERROR_STOP=1 -v VERBOSITY=terse --single-transaction \
  -f "$dir/roles.sql" -f "$work/antes.sql" -f "$dir/schema.sql" -f "$work/data.sql" -f "$dir/regras-armazenamento.sql" \
  >/dev/null 2>"$work/erros.txt"; then
  if [ -n "${MOSTRAR_ERROS:-}" ]; then cat "$work/erros.txt" >&2; fi
  where=$(grep -m1 -oE '(roles|antes|schema|data|regras-armazenamento)\.sql:[0-9]+: ERROR' "$work/erros.txt" || true)
  echo "::error::A restauração falhou (${where:-sem conexão}). Para ver o erro completo no seu computador, rode com MOSTRAR_ERROS=1."; exit 1
fi
echo "Banco restaurado."
