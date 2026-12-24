#!/usr/bin/env bash
# Run in a disposable checkout. Never point this test at a deployed app.
set -euo pipefail
export NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54678
export NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_localtest
export APP_ORIGIN=http://127.0.0.1:34678
if [[ "${1:-}" != "--built" ]]; then
  npm run build
fi
node scripts/catalogue-fixture.mjs --serve &
fixture=$!
node_modules/.bin/next start -p 34678 -H 127.0.0.1 &
server=$!
trap 'kill "$fixture" "$server" 2>/dev/null || true' EXIT
for i in {1..150}; do
  kill -0 "$fixture" "$server"
  if curl -sf -X POST -d '{}' "$NEXT_PUBLIC_SUPABASE_URL/rest/v1/rpc/catalogue_page" >/dev/null &&
     curl -sf "$APP_ORIGIN" >/dev/null; then
    node scripts/catalogue-browser.mjs
    exit 0
  fi
  sleep 1
done
echo 'Local catalogue failed to start' >&2
exit 1
