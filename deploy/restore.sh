#!/usr/bin/env bash
# Restore a backup (WP7.2; step by step for the owner: docs/OPERATIONS.md §9.4–9.5). Run on the server, as root:
#
#   bash deploy/restore.sh list                 the backups available, off the server and on it
#   bash deploy/restore.sh drill [BACKUP]       the MONTHLY DRILL: restore BACKUP (default: the newest) into a scratch
#                                               database and a scratch folder, check every table's row count and the
#                                               migrations against the backup, start a temporary API on the copy and ask
#                                               it public questions, then delete the copy. The live site is not touched.
#   bash deploy/restore.sh live BACKUP          DISASTER RECOVERY: replace the live database and files with BACKUP.
#                                               Stops the API and the worker, asks you to type RESTORE first.
#
# The backups are encrypted to your public key; the private key (AGE-SECRET-KEY-1…) is never kept on the server. This
# script asks you to paste it, keeps it in memory-backed storage while it runs and deletes it at the end.
# The work runs inside the backup container (deploy/backup/restore-from-backup.sh), with the settings of deploy/.env.
set -euo pipefail
cd "$(dirname "$0")"
COMPOSE="docker compose -f docker-compose.yml"
CHECK_DB=aipolicy_restore_check
CHECK_NAME=aipolicy-restore-check
say()  { printf '\n\033[1m%s\033[0m\n' "$*"; }
die()  { printf '\n\033[31m✗ %s\033[0m\n' "$*"; exit 1; }
ok()   { printf '  ✓ %s\n' "$*"; }
warn() { printf '  ! %s\n' "$*"; }
[ -f .env ] || die "deploy/.env is missing: run this on the server, from the project folder."
[ "$(id -u)" = 0 ] || die "Please run as root (sudo bash deploy/restore.sh …)."

MODE=${1:-}; BACKUP=${2:-}
case "$MODE" in list|drill|live) ;; *) sed -n '2,14p' "$0"; exit 2 ;; esac
case "$BACKUP" in */*|*' '*) die "give the backup's file name as 'list' shows it (no folders)";; esac

if [ "$MODE" = list ]; then exec $COMPOSE run --rm --no-deps -T backup restore-from-backup.sh --list; fi
[ "$MODE" = drill ] && BACKUP=${BACKUP:-latest}
[ -n "$BACKUP" ] || die "name the backup to restore: bash deploy/restore.sh list"
# The database container must be running (it is not stopped by anything here; a restore replaces its contents only).
ENV_FILE="$(pwd)/.env"
. ./runtime-role.sh
start_local_db || die "the database container did not start (lines above)"

# The private key, pasted, in memory-backed storage only.
KEYDIR=$(mktemp -d "$( [ -d /dev/shm ] && echo /dev/shm || echo /tmp )/aipolicy-key-XXXXXX"); chmod 700 "$KEYDIR"
FILES=""; API_STARTED=n; DB_CREATED=n
OWNER_URL=$(grep -m1 '^MIGRATION_DATABASE_URL=' .env | cut -d= -f2- | sed -e "s/^'//" -e "s/'$//")
[ -n "$OWNER_URL" ] || OWNER_URL=$(grep -m1 '^DATABASE_URL=' .env | cut -d= -f2- | sed -e "s/^'//" -e "s/'$//")
# The same server and user, another database name (the part after the last "/", before any "?").
CHECK_URL=$(printf '%s' "$OWNER_URL" | sed -E "s#^(postgres(ql)?://[^/]+/)[^?]*#\\1${CHECK_DB}#")
[ "$CHECK_URL" != "$OWNER_URL" ] || [ "$MODE" = live ] || die "could not work out a scratch database address from MIGRATION_DATABASE_URL (it needs a database name after the last /)"
psql_owner() { $COMPOSE run --rm --no-deps -T backup psql -X -q -v ON_ERROR_STOP=1 -d "$OWNER_URL" "$@"; }
cleanup() {
  rm -rf "$KEYDIR"
  if [ "$API_STARTED" = y ]; then docker rm -f "$CHECK_NAME" >/dev/null 2>&1 || true; fi
  if [ "$DB_CREATED" = y ]; then psql_owner -c "DROP DATABASE IF EXISTS $CHECK_DB WITH (FORCE)" >/dev/null 2>&1 || echo "! Could not delete the scratch database $CHECK_DB; delete it by hand."; fi
  if [ -n "$FILES" ]; then rm -rf "$FILES"; fi
}
trap cleanup EXIT
echo "Paste the backup PRIVATE key (one line, starting AGE-SECRET-KEY-1), then press Enter. It is not shown and not kept."
read -r -s KEY; echo
case "$KEY" in AGE-SECRET-KEY-1*) ;; *) die "that is not an age private key (it starts with AGE-SECRET-KEY-1)";; esac
printf '%s\n' "$KEY" > "$KEYDIR/key.txt"; unset KEY
KEYMOUNT=(-v "$KEYDIR:/key:ro")
T0=$(date +%s)

if [ "$MODE" = drill ]; then
  say "1/4  Scratch database $CHECK_DB and scratch folder"
  psql_owner -c "DROP DATABASE IF EXISTS $CHECK_DB WITH (FORCE)" -c "CREATE DATABASE $CHECK_DB" \
    || die "could not create the scratch database (the database user in MIGRATION_DATABASE_URL needs the right to create databases)"
  DB_CREATED=y
  FILES=$(mktemp -d /var/tmp/aipolicy-restore-check-XXXXXX)
  say "2/4  Restoring $BACKUP and checking it against its manifest"
  $COMPOSE run --rm --no-deps -T "${KEYMOUNT[@]}" -v "$FILES:/restore-files" -e RESTORE_WORK_DIR=/backups backup \
    restore-from-backup.sh --backup "$BACKUP" --identity /key/key.txt --database-url "$CHECK_URL" --storage-dir /restore-files
  say "3/4  Temporary API on the restored copy (not reachable from outside)"
  # Its own database only: MIGRATION_DATABASE_URL is emptied so nothing touches the live database.
  $COMPOSE run -d --no-deps --name "$CHECK_NAME" -e DATABASE_URL="$CHECK_URL" -e MIGRATION_DATABASE_URL= -e HUB_STORAGE_DIR=/restore-files \
    -v "$FILES:/restore-files" api >/dev/null
  API_STARTED=y
  for _ in $(seq 1 60); do
    docker exec "$CHECK_NAME" node -e "fetch('http://127.0.0.1:8787/v1/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))" 2>/dev/null && break
    sleep 3
  done
  say "4/4  Asking the temporary API public questions"
  $COMPOSE run --rm --no-deps -T backup restore-from-backup.sh --smoke-url "http://$CHECK_NAME:8787" \
    || { docker logs --tail 30 "$CHECK_NAME" || true; die "the API on the restored copy did not answer every question (lines above)"; }
  say "✓ Restore drill passed in $(( $(date +%s) - T0 )) s. The scratch copy is deleted now; the live site was not touched."
  echo "  Note it in your drill log: date, backup name, the row total and the time above."
  exit 0
fi

# live
say "DISASTER RECOVERY: the live database and files will be REPLACED by $BACKUP."
echo "  Everything written since that backup is lost. The API and the worker stop until the restore is finished."
read -r -p "  Type RESTORE to continue: " c; [ "$c" = RESTORE ] || die "nothing changed."
say "1/5  Stopping the API and the worker"
$COMPOSE stop api worker
say "2/5  A last backup of the current state, in case you need it (skipped if the database does not answer)"
$COMPOSE run --rm --no-deps -T backup backup.sh manual || echo "! No backup of the current state (lines above). Continuing."
say "3/5  Emptying the live database and restoring $BACKUP"
psql_owner -c "DROP SCHEMA IF EXISTS public CASCADE" -c "CREATE SCHEMA public AUTHORIZATION pg_database_owner" -c "GRANT USAGE ON SCHEMA public TO PUBLIC"
$COMPOSE run --rm --no-deps -T "${KEYMOUNT[@]}" -v aipolicy_hub_storage:/restore-files -e RESTORE_WORK_DIR=/backups backup \
  restore-from-backup.sh --backup "$BACKUP" --identity /key/key.txt --database-url "$OWNER_URL" --storage-dir /restore-files --force
say "4/5  The server's database role again (a restore recreates the tables)"
if grep -q '^MIGRATION_DATABASE_URL=.\+' .env; then $COMPOSE run --rm --no-deps -T api node dist/db-roles-cli.js setup; fi
say "5/5  Starting the API and the worker"
$COMPOSE up -d
for _ in $(seq 1 60); do
  if $COMPOSE exec -T api node -e "fetch('http://127.0.0.1:8787/v1/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))" 2>/dev/null; then
    say "✓ Restored $BACKUP and running again ($(( $(date +%s) - T0 )) s). Check the website and Admin → System health."; exit 0; fi
  sleep 5
done
$COMPOSE logs --tail=30 api
die "the server did not come back after the restore (lines above)."
