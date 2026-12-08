#!/usr/bin/env bash
# Update the server to the latest code on GitHub (and apply any change made to deploy/.env):
#   bash deploy/update.sh
set -euo pipefail
cd "$(dirname "$0")"
# The repository is private: GitHub asks for your user name and the access token again (the token is the password).
git -C .. pull --ff-only
# M1.3: staff two-step secrets get their own key. An older deploy/.env has none: add one once (copy deploy/.env to
# the password manager again afterwards). Existing secrets move to it at each person's next sign-in.
if [ -f .env ] && ! grep -q '^STAFF_TOTP_KEYS=.\+' .env; then
  sed -i '/^STAFF_TOTP_KEYS=/d' .env
  echo "STAFF_TOTP_KEYS=1:$(openssl rand -base64 32 | tr -d '\n')" >> .env
  echo "! Added STAFF_TOTP_KEYS to deploy/.env. Copy deploy/.env to your password manager again."
fi
# M6.7: the configuration centre's secrets get their own key. Added once to an older deploy/.env, as above.
if [ -f .env ] && ! grep -q '^CONFIG_SECRETS_KEY=.\+' .env; then
  sed -i '/^CONFIG_SECRETS_KEY=/d' .env
  echo "CONFIG_SECRETS_KEY=1:$(openssl rand -base64 32 | tr -d '\n')" >> .env
  echo "! Added CONFIG_SECRETS_KEY to deploy/.env. Copy deploy/.env to your password manager again."
fi
# Separate database roles (docs/OPERATIONS.md §5.4): an older deploy/.env has the owner as DATABASE_URL. It moves to
# MIGRATION_DATABASE_URL (migrations and backups only) and the server connects as aipolicy_app from now on. If setting
# the role up fails, the previous deploy/.env comes back and the server keeps running as before.
ENV_FILE="$(pwd)/.env"; COMPOSE="docker compose -f docker-compose.yml"
ok()   { echo "✓ $*"; }
warn() { echo "! $*"; }
. ./runtime-role.sh
CONVERTED=n
if [ -f .env ] && convert_env_to_runtime_role; then CONVERTED=y; echo "! deploy/.env now has a separate database role (aipolicy_app). Copy deploy/.env to your password manager again."; fi
# The database on this server (owner decision of 30 Nov 2026): an older deploy/.env gets the db container's password.
if [ -f .env ] && ensure_db_password; then echo "! Added POSTGRES_PASSWORD (the database container) to deploy/.env. Copy deploy/.env to your password manager again."; fi
docker compose -f docker-compose.yml build || true
# The database must answer before the backup below. It also sets the owner's password to POSTGRES_PASSWORD, so a
# deploy/.env put back from the password manager onto a new server works with the new server's database (§9.5).
if ! start_local_db; then
  echo "✗ The database did not start (lines above). Nothing else was started or changed."; exit 1
fi
# WP7.2: a backup of the database and the stored files BEFORE anything can change the database (the runtime-role step
# below and the API/worker apply new migrations). If it fails, nothing is started: the server keeps running the previous
# version on the unchanged database. Details and the emergency override: docs/OPERATIONS.md §9.6.
if [ "${UPDATE_WITHOUT_BACKUP:-}" = "I accept the risk" ]; then
  echo "! UPDATE_WITHOUT_BACKUP is set: updating WITHOUT a backup first."
else
  echo "Backup before the update (database and files; usually under a few minutes)…"
  if ! docker compose -f docker-compose.yml run --rm --no-deps -T backup backup.sh pre-migration; then
    echo "✗ The backup before the update failed (lines above). Nothing was started or migrated: the server still runs the"
    echo "  previous version on the unchanged database. Fix the backup (docs/OPERATIONS.md §9.6), then run bash deploy/update.sh again."
    exit 1
  fi
fi
if ! setup_runtime_role; then
  if [ "$CONVERTED" = y ]; then mv .env.before-runtime-role .env; echo "! The separate database role could not be set up (lines above): kept the single database user. Nothing else changed.";
  else echo "! The database role check failed (lines above). The server starts anyway; see docs/OPERATIONS.md §5.4."; fi
fi
# If the API does not become healthy, "up" fails; the lines further down then show the API's own messages.
docker compose -f docker-compose.yml up -d || true
docker image prune -f >/dev/null || true
for _ in $(seq 1 60); do
  if docker compose -f docker-compose.yml exec -T api node -e "fetch('http://127.0.0.1:8787/v1/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))" 2>/dev/null; then
    echo "✓ Updated and running."
    # New monthly research files that came with this update (api/data/monthly/): loaded once each; nothing new → no change.
    if bash ./monthly-import.sh; then exit 0; fi
    echo "✗ The server is updated and running, but the monthly import stopped (lines above). Fix it, then run bash deploy/monthly-import.sh."
    exit 1; fi
  sleep 5
done
docker compose -f docker-compose.yml logs --tail=30 api
echo "✗ The server did not come back. The lines above show why."; exit 1
