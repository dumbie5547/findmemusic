#!/usr/bin/env bash
# Runs once when the codespace is created: installs packages, writes a demo .env.local with
# fresh random secrets, and sets up the database tables. The app then starts in demo mode.
set -euo pipefail

[ "${SKIP_INSTALL:-}" = 1 ] || npm ci

if [ ! -f .env.local ]; then
  cat > .env.local <<ENV
DATABASE_URL=postgres://crate:crate@localhost:5432/crate
# Demo mode: Spotify is simulated. Remove this line and fill in the Spotify settings to use real Spotify.
DEMO_MODE=1
SPOTIFY_CLIENT_ID=
SPOTIFY_REDIRECT_URI=
SESSION_SECRET=$(openssl rand -base64 32)
TOKEN_KEY=$(openssl rand -base64 32)
CRON_SECRET=$(openssl rand -hex 24)
ENV
fi

for _ in $(seq 1 30); do
  (echo > /dev/tcp/localhost/5432) 2>/dev/null && break
  sleep 1
done

DATABASE_URL=postgres://crate:crate@localhost:5432/crate npm run db:migrate
