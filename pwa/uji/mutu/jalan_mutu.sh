#!/bin/bash
# Jalankan uji mutu. Di GitHub Actions: MUTU_AI_ASLI=1 + ANTHROPIC_API_KEY/GEMINI_API_KEY dari Secrets (AI asli, data contoh).
# Lokal tanpa MUTU_AI_ASLI: AI tiruan (hanya untuk mengecek skrip ujinya sendiri).
set -e
DIR="$(cd "$(dirname "$0")" && pwd)"; PWA="$DIR/../.."
STATE=/tmp/lifi-mutu-state; ENVF=/tmp/lifi-mutu.env; PORT=${PORT:-8797}
rm -rf "$STATE" /tmp/mock-log.jsonl; mkdir -p /tmp/lifi-uji

# Kunci Google palsu (kalender tiruan di mock); dibuat baru tiap kali, tidak pernah disimpan
openssl genrsa -out /tmp/lifi-mutu-sa.pem 2048 2>/dev/null
SA=$(python3 -c 'import json;print(json.dumps({"client_email":"uji@uji.iam","private_key":open("/tmp/lifi-mutu-sa.pem").read(),"token_uri":"http://127.0.0.1:8790/token"}))')

{
  echo "NOTION_TOKEN=token-palsu"; echo "NOTION_BASE=http://127.0.0.1:8790"
  echo "LIFI_SANDI=sandi-uji-123"; echo "LIFI_SANDI_IBU=sandi-ibu-123"
  echo "LIFI_SESI_RAHASIA=rahasia-uji-minimal-32-karakter-abcdefghij"
  echo "PUSH_HOST_UJI=127.0.0.1"; echo "GITHUB_API_BASE=http://127.0.0.1:8790"; echo "LIFI_GITHUB_TOKEN=token-palsu"
  echo "GCAL_ID=uji@kalender"; echo "GCAL_BASE=http://127.0.0.1:8790"; echo "GOOGLE_SA_JSON='$SA'"
  if [ "$MUTU_AI_ASLI" = "1" ]; then
    echo "ANTHROPIC_API_KEY=$ANTHROPIC_API_KEY"; echo "GEMINI_API_KEY=kunci-palsu"; echo "GEMINI_API_KEY_TEMAN=kunci-palsu"
  else
    echo "ANTHROPIC_API_KEY=kunci-palsu"; echo "ANTHROPIC_BASE=http://127.0.0.1:8790"
    echo "GEMINI_API_KEY=kunci-palsu"; echo "GEMINI_API_KEY_TEMAN=kunci-palsu"; echo "GEMINI_BASE=http://127.0.0.1:8790"
  fi
} > "$ENVF"
chmod 600 "$ENVF"

cd "$DIR" && (setsid nohup python3 mock_mutu.py > /tmp/mock-mutu.log 2>&1 < /dev/null &)
cd "$PWA"
npx wrangler d1 migrations apply DB --local --persist-to "$STATE" </dev/null >/dev/null 2>&1
(setsid nohup npx wrangler dev --port "$PORT" --persist-to "$STATE" --env-file "$ENVF" > /tmp/wrangler-mutu.log 2>&1 < /dev/null &)
for i in $(seq 1 60); do curl -s "localhost:$PORT/api/sesi" >/dev/null && break; sleep 1; done
cd "$DIR" && LIFI_URL="http://localhost:$PORT" python3 uji_mutu.py && KODE=0 || KODE=$?
rm -f "$ENVF" /tmp/lifi-mutu-sa.pem
pkill -f "wrangler dev --port $PORT" || true; pkill -f mock_mutu.py || true
exit $KODE
