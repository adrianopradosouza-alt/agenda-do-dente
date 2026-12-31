#!/usr/bin/env bash
# Muda o sistema para outro projeto do Supabase (outra região). O projeto atual só é lido, nunca alterado.
#   mudar-servidor.sh verificar   testa as chaves e diz se dá para copiar. Não grava nada.
#   mudar-servidor.sh copiar      copia banco, exames e logos para o projeto novo, que precisa estar vazio, e confere tudo
#   mudar-servidor.sh conferir    compara os dois de novo e envia os arquivos que faltarem
# Os registros do GitHub Actions são públicos: nada de nomes, quantidades ou conteúdo na tela.
# Variáveis: SUPABASE_DB_URL, SUPABASE_DB_PASSWORD, SUPABASE_S3_KEY_ID, SUPABASE_S3_SECRET (projeto atual)
#            e as mesmas quatro começando por SP_ (projeto novo). REGIAO_NOVA: padrão sa-east-1, São Paulo.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
RCLONE=${RCLONE:-rclone}
REGION=${REGIAO_NOVA:-sa-east-1}
mode=${1:-}
case "$mode" in verificar|copiar|conferir) ;; *) echo "Uso: $0 verificar | copiar | conferir"; exit 1;; esac
fail() { echo "::error::$1"; exit 1; }
umask 077
work=$(mktemp -d); trap 'rm -rf "$work"' EXIT

trim() { local v=${1#"${1%%[![:space:]]*}"}; printf %s "${v%"${v##*[![:space:]]}"}"; }
missing=""
for name in SUPABASE_DB_URL SUPABASE_S3_KEY_ID SUPABASE_S3_SECRET SP_SUPABASE_DB_URL SP_SUPABASE_S3_KEY_ID SP_SUPABASE_S3_SECRET; do
  export "$name=$(trim "${!name:-}")"
  [ -n "${!name}" ] || missing="$missing $name"
done

# URL_TESTE_* e S3_TESTE_* só existem para testar o script com dois Supabase locais.
address() { python3 "$here/endereco-banco.py"; }
[ -n "$SUPABASE_DB_URL" ] || fail "Falta o segredo SUPABASE_DB_URL"
old=${URL_TESTE_ATUAL:-$(address)}
echo "::add-mask::$old"
q() { psql "$1" -XAtq -v ON_ERROR_STOP=1 -c "$2" 2>/dev/null; }

q "$old" "select 1" >/dev/null || fail "Não consegui entrar no banco atual"
if [ "$(q "$old" "select to_regclass('public.clinic_closures') is not null and to_regclass('public.access_log') is not null and to_regclass('public.legal_acceptances') is not null")" = t ]; then
  echo "Banco atual: acesso certo e estrutura em dia."
else
  fail "Banco atual: falta rodar o último arquivo SQL antes da cópia"
fi

[ -z "$missing" ] || fail "Faltam segredos em Settings > Secrets and variables > Actions:$missing (veja docs/mudar-servidor.md)"
new=${URL_TESTE_NOVO:-$(SUPABASE_DB_URL=$SP_SUPABASE_DB_URL SUPABASE_DB_PASSWORD=${SP_SUPABASE_DB_PASSWORD:-} address)}
echo "::add-mask::$new"
[ "$old" != "$new" ] || fail "O projeto novo é o mesmo que o atual"
ref() { sed -E 's#.*//postgres\.([a-z0-9]+):.*#\1#' <<<"$1"; }
region() { sed -E 's#.*@aws-[0-9]+-([a-z0-9-]+)\.pooler\..*#\1#' <<<"$1"; }
if [ -z "${URL_TESTE_NOVO:-}" ]; then
  [ "$(ref "$old")" != "$(ref "$new")" ] || fail "O projeto novo é o mesmo que o atual"
  [ "$(region "$new")" = "$REGION" ] || fail "O projeto novo não está em São Paulo ($REGION)"
fi
if ! error=$(psql "$new" -XAtqc "select 1" 2>&1 >/dev/null); then
  # A mensagem do banco cita o endereço: só o motivo vai para a tela.
  case "$error" in
    *assword*|*SASL*) fail "O banco novo recusou a senha. Confira SP_SUPABASE_DB_PASSWORD";;
    *enant*|*"not found"*) fail "O endereço do banco novo não foi reconhecido. Copie de novo o Session pooler em SP_SUPABASE_DB_URL";;
    *ircuit*|*"too many"*) fail "O Supabase bloqueou o acesso por alguns minutos, depois de muitas senhas erradas. Espere e rode de novo";;
    *imeout*|*"timed out"*|*refused*|*translate*) fail "O banco novo não respondeu. Confira se o projeto está ativo";;
    *) fail "Não consegui entrar no banco novo, por outro motivo";;
  esac
fi
[ "$(q "$old" "show server_version_num" | cut -c1-2)" = "$(q "$new" "show server_version_num" | cut -c1-2)" ] \
  || fail "O banco novo tem outra versão do Postgres"

export RCLONE_CONFIG=/dev/null RCLONE_LOG_LEVEL=ERROR
remote() { # nome, endereço, região, chave, segredo
  local p="RCLONE_CONFIG_$1"
  export "${p}_TYPE=s3" "${p}_PROVIDER=Other" "${p}_FORCE_PATH_STYLE=true" "${p}_NO_CHECK_BUCKET=true" \
    "${p}_ENDPOINT=$2" "${p}_REGION=$3" "${p}_ACCESS_KEY_ID=$4" "${p}_SECRET_ACCESS_KEY=$5"
}
remote ATUAL "${S3_TESTE_ATUAL:-https://$(ref "$old").storage.supabase.co/storage/v1/s3}" "${S3_TESTE_REGIAO:-$(region "$old")}" "$SUPABASE_S3_KEY_ID" "$SUPABASE_S3_SECRET"
remote NOVO "${S3_TESTE_NOVO:-https://$(ref "$new").storage.supabase.co/storage/v1/s3}" "${S3_TESTE_REGIAO:-$(region "$new")}" "$SP_SUPABASE_S3_KEY_ID" "$SP_SUPABASE_S3_SECRET"
# As mensagens do rclone citam os arquivos: ficam fora da tela.
rc() { "$RCLONE" "$@" 2>"$work/rclone.txt"; }
rc lsf atual: >"$work/buckets-atual.txt" || fail "As chaves de arquivos do projeto atual não funcionaram"
rc lsf novo: >/dev/null || fail "As chaves de arquivos do projeto novo não funcionaram"
buckets=$(sed 's#/$##' "$work/buckets-atual.txt")
grep -qx exames <<<"$buckets" || fail "Não achei os exames no projeto atual"
echo "Projeto novo: acesso certo, na região esperada."

empty=$(q "$new" "select (select count(*) from pg_tables where schemaname = 'public') = 0 and (select count(*) from auth.users) = 0 and (select count(*) from storage.objects) = 0")
if [ "$mode" = verificar ]; then
  if [ "$empty" = t ]; then echo "Projeto novo vazio. Pronto para copiar."; else echo "::warning::O projeto novo já tem dados."; fi
  exit 0
fi

dump() { "$here/copiar-banco.sh" "$1" "$2" >"$work/$3.txt" 2>&1 || fail "Não consegui ler o banco ($3)"; }
if [ "$mode" = copiar ]; then
  [ "$empty" = t ] || fail "O projeto novo já tem dados. Nada foi alterado."
  dump "$old" "$work/antes" atual
  "$here/restaurar-banco.sh" "$work/antes" "$new"
else
  [ "$empty" = f ] || fail "O projeto novo está vazio. Rode a opção copiar antes."
fi

for bucket in $buckets; do
  # Só acrescenta: não apaga nem troca nada no projeto novo.
  rc copy "atual:$bucket" "novo:$bucket" --ignore-existing || fail "A cópia dos arquivos parou no meio. Rode a opção conferir."
  rc check "atual:$bucket" "novo:$bucket" --download >/dev/null || fail "Os arquivos do projeto novo não são iguais aos do atual"
done
echo "Exames e logos: todos copiados, com conteúdo idêntico."

# Lê o banco atual de novo: assim também aparece o que alguém mudou durante a cópia.
dump "$old" "$work/atual" atual & a=$!
dump "$new" "$work/novo" novo & b=$!
wait $a && wait $b || fail "Não consegui reler os bancos"
python3 "$here/comparar-copias.py" "$work/atual" "$work/novo" --sem-sessoes \
  || fail "Os dois bancos não estão iguais. Se alguém usou o sistema durante a cópia, é por isso. Não troque o sistema ainda."
echo "Tudo igual nos dois projetos. Pode trocar o sistema para o projeto novo."
