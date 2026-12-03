#!/usr/bin/env bash
# Backup harian Sister-Webchat.
#
# Dipasang sebagai cron job milik user velengio (bukan root).
# Menyimpan dump ke ~/projects/Sister-Webchat/backup/ dan menyalinnya
# ke ~/backups/sister-webchat/ (retensi 30 hari) agar tidak hilang
# bila folder project dihapus.
set -uo pipefail

PROJECT=/home/velengio/projects/Sister-Webchat
OFFSITE=/home/velengio/backups/sister-webchat
LOG=/home/velengio/backups/sister-webchat.log

mkdir -p "$OFFSITE"
cd "$PROJECT" || { echo "$(date -Is) FATAL: project dir hilang" >> "$LOG"; exit 1; }

{
  echo "===== $(date -Is) mulai ====="
  if ! ./scripts/backup.sh "$OFFSITE" 2>&1; then
    echo "$(date -Is) GAGAL backup"
    exit 1
  fi
  # Verifikasi dump bisa dibaca sebelum dianggap sukses
  latest=$(ls -1t "$OFFSITE"/webchat-*.dump 2>/dev/null | head -1)
  if [ -z "$latest" ]; then
    echo "$(date -Is) GAGAL: tidak ada dump"
    exit 1
  fi
  # Verifikasi dump bisa dibaca sebelum dianggap sukses.
  # Catatan: `docker compose exec -T ... < file` tidak andal mengalirkan stdin;
  # pipe lewat `cat` terbukti berhasil.
  if ! cat "$latest" | docker compose exec -T db pg_restore -l >/dev/null 2>&1; then
    echo "$(date -Is) GAGAL: dump tidak terbaca ($latest)"
    exit 1
  fi
  echo "$(date -Is) OK $(basename "$latest") $(du -h "$latest" | cut -f1)"
} >> "$LOG" 2>&1

# Retensi 30 hari untuk salinan offsite (scripts/backup.sh sudah menjaga 14 di project)
ls -1t "$OFFSITE"/webchat-*.dump 2>/dev/null | tail -n +31 | while read -r old; do
  rm -f "$old"
  echo "$(date -Is) hapus $(basename "$old")" >> "$LOG"
done
