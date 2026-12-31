#!/usr/bin/env bash
# Guarda as cópias de segurança no Cloudflare R2, num bucket privado.
#   backup-r2.sh imagens          copia as imagens dos pacientes (bucket "exames" do Supabase), criptografadas
#   backup-r2.sh restaurar        devolve ao Supabase as imagens que faltam lá
#   backup-r2.sh banco <arquivo>  guarda o backup do banco, já criptografado, por 30 dias
#   backup-r2.sh baixar <pasta>   baixa a última cópia do banco e a lista das imagens guardadas (só leitura)
#   backup-r2.sh amostra <lista> <pasta>  baixa e descriptografa as imagens da lista (só leitura)
#
# Imagens:
# Só vai o que mudou desde a última vez. O que sair do Supabase vai para "apagados/<data>" e some
# da cópia depois de 30 dias, o prazo da política de privacidade.
#
# Variáveis: SUPABASE_DB_URL, SUPABASE_S3_KEY_ID, SUPABASE_S3_SECRET, R2_ENDPOINT, R2_KEY_ID, R2_SECRET, BACKUP_PASSPHRASE
# Opcionais: RCLONE (caminho do programa), SUPABASE_S3_ENDPOINT, SUPABASE_S3_REGION, R2_BUCKET
set -euo pipefail

RCLONE=${RCLONE:-rclone}
BUCKET=${R2_BUCKET:-agenda-do-dente-backup}

# Um espaço ou uma quebra de linha colados junto com a chave estragam o acesso: tira das pontas.
for name in SUPABASE_DB_URL SUPABASE_S3_KEY_ID SUPABASE_S3_SECRET R2_ENDPOINT R2_KEY_ID R2_SECRET BACKUP_PASSPHRASE; do
  value=${!name:-}
  value=${value#"${value%%[![:space:]]*}"}
  export "$name=${value%"${value##*[![:space:]]}"}"
done

# O repositório é público, e os registros do GitHub Actions também: nada de listar arquivos na tela.
export RCLONE_CONFIG=/dev/null RCLONE_LOG_LEVEL=ERROR
export RCLONE_CONFIG_R2_TYPE=s3 RCLONE_CONFIG_R2_PROVIDER=Cloudflare RCLONE_CONFIG_R2_REGION=auto RCLONE_CONFIG_R2_NO_CHECK_BUCKET=true
export RCLONE_CONFIG_R2_ENDPOINT="$R2_ENDPOINT" RCLONE_CONFIG_R2_ACCESS_KEY_ID="$R2_KEY_ID" RCLONE_CONFIG_R2_SECRET_ACCESS_KEY="$R2_SECRET"

if [ "${1:-}" = "banco" ]; then
  "$RCLONE" copyto "$2" "r2:$BUCKET/banco/$(basename "$2")"
  "$RCLONE" delete "r2:$BUCKET/banco" --min-age 30d
  echo "Backup do banco guardado."
  exit 0
fi

# Criptografa o conteúdo. Os nomes ficam legíveis: são só códigos, sem dados do paciente.
export RCLONE_CONFIG_COFRE_TYPE=crypt RCLONE_CONFIG_COFRE_REMOTE="r2:$BUCKET"
export RCLONE_CONFIG_COFRE_FILENAME_ENCRYPTION=off RCLONE_CONFIG_COFRE_DIRECTORY_NAME_ENCRYPTION=false
RCLONE_CONFIG_COFRE_PASSWORD=$(printf %s "$BACKUP_PASSPHRASE" | "$RCLONE" obscure -)
export RCLONE_CONFIG_COFRE_PASSWORD

if [ "${1:-}" = "baixar" ]; then
  names=$("$RCLONE" lsf --files-only "r2:$BUCKET/banco")
  last=$(grep -E '^backup-[0-9]{4}-[0-9]{2}-[0-9]{2}\.tar\.gz\.gpg$' <<<"$names" | sort | tail -1 || true)
  day=${last:7:10}
  if [ -z "$last" ]; then echo "::error::Não há cópia do banco no R2"; exit 1; fi
  if [[ "$day" < "$(date -u -d '2 days ago' +%Y-%m-%d)" ]]; then echo "::error::A última cópia do banco é de $day: o backup diário parou"; exit 1; fi
  "$RCLONE" copyto "r2:$BUCKET/banco/$last" "$2/banco.gpg"
  "$RCLONE" lsf -R --files-only --format ps --separator $'\t' cofre: | sed -n 's/^exames\///p' > "$2/imagens.tsv"
  echo "Última cópia do banco: $day."
  exit 0
fi
if [ "${1:-}" = "amostra" ]; then
  "$RCLONE" copy cofre:exames "$3" --files-from "$2"
  exit 0
fi

# O projeto e a região já estão no endereço do banco: postgres.<projeto>:<senha>@aws-0-<região>.pooler.supabase.com
if [ -z "${SUPABASE_S3_ENDPOINT:-}" ]; then
  if [[ ! "$SUPABASE_DB_URL" =~ //postgres\.([a-z0-9]+): ]]; then
    echo "::error::SUPABASE_DB_URL precisa ser a connection string do Session pooler (veja docs/backup.md)"; exit 1
  fi
  SUPABASE_S3_ENDPOINT="https://${BASH_REMATCH[1]}.storage.supabase.co/storage/v1/s3"
  if [[ ! "$SUPABASE_DB_URL" =~ @aws-[0-9]+-([a-z0-9-]+)\.pooler\.supabase\.com ]]; then
    echo "::error::Não achei a região em SUPABASE_DB_URL. Use a connection string do Session pooler."; exit 1
  fi
  SUPABASE_S3_REGION=${BASH_REMATCH[1]}
fi

export RCLONE_CONFIG_ORIGEM_TYPE=s3 RCLONE_CONFIG_ORIGEM_PROVIDER=Other RCLONE_CONFIG_ORIGEM_FORCE_PATH_STYLE=true
export RCLONE_CONFIG_ORIGEM_ENDPOINT="$SUPABASE_S3_ENDPOINT" RCLONE_CONFIG_ORIGEM_REGION="${SUPABASE_S3_REGION:-us-east-1}"
export RCLONE_CONFIG_ORIGEM_ACCESS_KEY_ID="$SUPABASE_S3_KEY_ID" RCLONE_CONFIG_ORIGEM_SECRET_ACCESS_KEY="$SUPABASE_S3_SECRET"
if [ "${1:-}" = "restaurar" ]; then
  # Devolve ao Supabase só o que falta lá. Não apaga nem troca nada.
  "$RCLONE" copy cofre:exames origem:exames --ignore-existing
  echo "Imagens que faltavam: restauradas."
  exit 0
fi
if [ "${1:-}" != "imagens" ]; then echo "Uso: $0 imagens | restaurar | banco <arquivo>"; exit 1; fi

# Sem "|| true": se a chave estiver errada, para aqui, antes de mexer na cópia.
now=$("$RCLONE" lsf -R --files-only origem:exames | wc -l)
copy=$("$RCLONE" lsf -R --files-only cofre:)
saved=$(grep -c '^exames/' <<<"$copy" || true)
echo "Arquivos no Supabase: $now. Na cópia: $saved."
if [ "$now" -eq 0 ] && [ "$saved" -gt 0 ]; then
  echo "::error::O Supabase não devolveu nenhuma imagem, mas a cópia tem $saved. Nada foi alterado: confira antes."; exit 1
fi

today=$(date -u +%Y-%m-%d)
if [ "$now" -gt 0 ]; then
  "$RCLONE" sync origem:exames cofre:exames --backup-dir "cofre:apagados/$today" --size-only
  "$RCLONE" check origem:exames cofre:exames --size-only --one-way
fi

limit=$(date -u -d "30 days ago" +%Y-%m-%d)
# Uma falha aqui também derruba o backup: ele nunca pode terminar como "concluído" sem ter falado com o R2.
folders=$("$RCLONE" lsf --dirs-only cofre:)
days=""
if grep -q '^apagados/' <<<"$folders"; then days=$("$RCLONE" lsf --dirs-only cofre:apagados); fi
for day in $days; do
  day=${day%/}
  if [[ "$day" =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}$ && "$day" < "$limit" ]]; then "$RCLONE" purge "cofre:apagados/$day"; fi
done
echo "Backup das imagens concluído."
