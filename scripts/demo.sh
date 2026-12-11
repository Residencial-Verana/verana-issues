#!/usr/bin/env bash
# Shows the app from this computer at a public ngrok address, for a demo before the paid hosting exists.
# Needs the local Supabase running (npx supabase start) and ngrok signed in (ngrok config add-authtoken ...).
# Anyone with the address reaches the app, and the seed's codes are public: stop it (Ctrl+C) after the demo.
set -euo pipefail
cd "$(dirname "$0")/.."
PORT=3100

ngrok http "$PORT" --log stdout > /tmp/verana-ngrok.log &
NGROK=$!
trap 'kill $NGROK ${NEXT:-} 2>/dev/null' EXIT

# Free accounts get one fixed address; read it from the agent before building, since it goes into the QR codes.
for _ in $(seq 1 30); do
  # Until the agent is up, curl fails: keep waiting instead of stopping the script.
  URL=$(curl -s http://127.0.0.1:4040/api/tunnels 2>/dev/null | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{console.log(JSON.parse(s).tunnels[0].public_url)}catch{}})' || true)
  [ -n "$URL" ] && break
  sleep 1
done
[ -n "${URL:-}" ] || { echo "ngrok did not start; see /tmp/verana-ngrok.log"; exit 1; }

export NEXT_PUBLIC_SITE_URL="$URL" NEXT_PUBLIC_SUPABASE_THROUGH_APP=1
npm run build
npx next start -p "$PORT" &
NEXT=$!
echo
echo "Verana está en $URL"
wait $NEXT
