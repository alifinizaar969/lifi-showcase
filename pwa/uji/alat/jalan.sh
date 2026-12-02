#!/bin/bash
# Uji lokal: hidupkan server tiruan + wrangler dev (8787), tunggu siap, jalankan satu skrip uji.
# Pakai (dari mana saja): pwa/uji/alat/jalan.sh ui/regresi_ui.py      (path relatif terhadap pwa/uji)
# Untuk semua uji sekaligus dari keadaan bersih: python3 pwa/uji/alat/semua.py
set -e
DIR="$(cd "$(dirname "$0")" && pwd)"; UJI="$DIR/.."; PWA="$DIR/../.."
[ -f "$PWA/.dev.vars" ] || { echo "Buat pwa/.dev.vars dari pwa/uji/.dev.vars.uji.contoh dulu"; exit 1; }
pgrep -f "[m]ock.py" >/dev/null || (cd "$DIR" && setsid nohup python3 mock.py > /tmp/mock.log 2>&1 < /dev/null &)
pgrep -f "[m]ockpush.py" >/dev/null || (cd "$DIR" && setsid nohup python3 mockpush.py > /tmp/mockpush.log 2>&1 < /dev/null &)
pgrep -f "[w]rangler dev" >/dev/null || (cd "$PWA" && npx wrangler d1 migrations apply DB --local </dev/null >/dev/null 2>&1; setsid nohup npx wrangler dev --port 8787 --test-scheduled > /tmp/wrangler.log 2>&1 < /dev/null &)
for i in $(seq 1 40); do curl -s localhost:8787/api/sesi >/dev/null && break; sleep 1; done
# skrip uji memakai path relatif terhadap pwa/uji (mis. ../.dev.vars), jadi selalu dijalankan dari sana
cd "$UJI" && python3 "$@"
