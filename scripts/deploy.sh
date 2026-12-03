#!/usr/bin/env bash
# Deploy / update aplikasi di server ini.
#
#   ./scripts/deploy.sh            # pull, build, restart
#   ./scripts/deploy.sh --no-pull  # build ulang tanpa git pull
#
# Hanya menyentuh service milik project ini (sister-webchat-app, sister-webchat-db).
set -euo pipefail

cd "$(dirname "$0")/.."

if [ ! -f .env ]; then
  echo "Berkas .env tidak ditemukan. Salin dari .env.example lalu isi nilainya:" >&2
  echo "  cp .env.example .env" >&2
  exit 1
fi

# Pastikan variabel wajib terisi, supaya compose tidak start dengan secret kosong.
missing=0
for key in JWT_SECRET POSTGRES_PASSWORD; do
  value="$(grep -E "^${key}=" .env | cut -d= -f2- || true)"
  if [ -z "$value" ]; then
    echo "Variabel ${key} di .env masih kosong." >&2
    missing=1
  fi
done
if [ "$missing" -ne 0 ]; then
  exit 1
fi

if [ "${1:-}" != "--no-pull" ]; then
  echo "==> git pull"
  git pull --ff-only
fi

echo "==> build & start"
docker compose up -d --build

echo "==> menunggu aplikasi sehat"
app_port="$(grep -E '^APP_PORT=' .env | cut -d= -f2- || true)"
app_port="${app_port:-3050}"

for i in $(seq 1 30); do
  if curl -fsS "http://127.0.0.1:${app_port}/api/health" >/dev/null 2>&1; then
    echo "==> aplikasi sehat di port ${app_port}"
    curl -s "http://127.0.0.1:${app_port}/api/health"
    echo
    docker compose ps
    exit 0
  fi
  sleep 3
done

echo "Aplikasi tidak sehat setelah 90 detik. Log terakhir:" >&2
docker compose logs --tail 40 app >&2
exit 1
