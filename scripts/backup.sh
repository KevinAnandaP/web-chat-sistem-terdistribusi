#!/usr/bin/env bash
# Dump database ke folder backup/ di dalam project.
#
#   ./scripts/backup.sh [tujuan]
#   ./scripts/backup.sh /srv/backup
set -euo pipefail

cd "$(dirname "$0")/.."

dest="${1:-backup}"
mkdir -p "$dest"

user="$(grep -E '^POSTGRES_USER=' .env | cut -d= -f2- || true)"
dbname="$(grep -E '^POSTGRES_DB=' .env | cut -d= -f2- || true)"
user="${user:-chat_admin}"
dbname="${dbname:-web_chat}"

file="${dest}/webchat-$(date +%Y%m%d-%H%M%S).dump"

docker compose exec -T db pg_dump -U "$user" -Fc "$dbname" > "$file"
echo "Backup tersimpan: $file ($(du -h "$file" | cut -f1))"

# Simpan 14 backup terakhir.
ls -1t "${dest}"/webchat-*.dump 2>/dev/null | tail -n +15 | while read -r old; do
  rm -f "$old"
  echo "Hapus backup lama: $old"
done
