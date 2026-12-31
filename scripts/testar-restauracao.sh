#!/usr/bin/env bash
# Prova que o backup abre e volta inteiro: baixa a última cópia do R2, recupera num banco temporário (nesta máquina,
# com o Supabase local) e compara tudo. Só lê o R2, e não usa as chaves do sistema no ar.
# Os registros do GitHub Actions são públicos: nada de nomes, quantidades ou conteúdo na tela.
# Variáveis: R2_ENDPOINT, R2_KEY_ID, R2_SECRET, BACKUP_PASSPHRASE
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
URL=postgresql://postgres:postgres@127.0.0.1:54322/postgres
umask 077
work=$(mktemp -d)
clean() {
  (cd "$work/projeto" 2>/dev/null && supabase stop --no-backup >/dev/null 2>&1) || true
  rm -rf "$work"
}
trap clean EXIT

"$here/backup-r2.sh" baixar "$work"
pass=$(printf %s "$BACKUP_PASSPHRASE" | sed -z -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//')
gpg --batch --quiet --pinentry-mode loopback --passphrase-fd 3 -d "$work/banco.gpg" 3<<<"$pass" 2>/dev/null > "$work/banco.tar.gz" \
  || { echo "::error::A cópia não abriu com a BACKUP_PASSPHRASE cadastrada"; exit 1; }
tar xzf "$work/banco.tar.gz" -C "$work"
echo "Cópia baixada e aberta com a senha."

mkdir "$work/projeto"
cd "$work/projeto"
supabase init </dev/null >/dev/null 2>&1
supabase db start >"$work/inicio.txt" 2>&1 || { echo "::error::O banco temporário não iniciou"; tail -5 "$work/inicio.txt"; exit 1; }

"$here/restaurar-banco.sh" "$work/backup" "$URL"
"$here/copiar-banco.sh" "$URL" "$work/restaurado" >"$work/copia.txt" 2>&1 || { echo "::error::Não consegui reler o banco restaurado"; exit 1; }
python3 "$here/comparar-copias.py" "$work/backup" "$work/restaurado"

# Cada imagem da ficha precisa existir na cópia, com o tamanho certo, e abrir.
psql "$URL" -XAtF $'\t' -c "select path, bytes from public.clinical_images union all select thumb_path, null from public.clinical_images where thumb_path is not null" > "$work/esperadas.tsv"
python3 "$here/conferir-imagens.py" "$work/esperadas.tsv" "$work/imagens.tsv" > "$work/amostra.txt"
if [ -s "$work/amostra.txt" ]; then
  "$here/backup-r2.sh" amostra "$work/amostra.txt" "$work/exames"
  python3 "$here/conferir-imagens.py" --abrir "$work/amostra.txt" "$work/exames"
fi
echo "Recuperação testada: o backup está completo e abre."
