#!/usr/bin/env bash
# Starts the app in the background whenever the codespace starts, whether or not an editor is
# open (on a phone there often isn't one). Safe to run more than once. Log: /tmp/findmemusic.log
set -uo pipefail
cd "$(dirname "$0")/.."
LOG=/tmp/findmemusic.log

if (echo > /dev/tcp/127.0.0.1/3000) 2>/dev/null; then
  echo "findmemusic is already running on port 3000."
  exit 0
fi

{
  echo "=== Starting findmemusic $(date) ==="
  [ -x node_modules/.bin/next ] || npm ci
  [ -f .env.local ] || SKIP_INSTALL=1 bash .devcontainer/setup.sh
  for _ in $(seq 1 60); do
    (echo > /dev/tcp/127.0.0.1/5432) 2>/dev/null && break
    sleep 1
  done
  DATABASE_URL=postgres://crate:crate@localhost:5432/crate npm run db:migrate
} >> "$LOG" 2>&1

setsid nohup npm run dev >> "$LOG" 2>&1 < /dev/null &
for _ in $(seq 1 90); do
  if (echo > /dev/tcp/127.0.0.1/3000) 2>/dev/null; then
    echo "findmemusic is running. Open the Ports tab, or the forwarded address for port 3000."
    exit 0
  fi
  sleep 1
done
echo "findmemusic didn't start within 90 seconds. See $LOG"
tail -20 "$LOG"
