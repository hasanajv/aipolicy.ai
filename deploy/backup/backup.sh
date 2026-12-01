#!/usr/bin/env bash
# One backup of the aipolicy database and the stored files (WP7.2; docs/OPERATIONS.md §9).
#   backup.sh [daily|manual|pre-migration]
# Runs in the `backup` container (deploy/docker-compose.yml): nightly from scheduler.sh, and from deploy/update.sh
# before the database is migrated ("pre-migration"; the update stops if this fails). By hand:
#   docker compose -f deploy/docker-compose.yml run --rm --no-deps -T backup backup.sh manual
#
# What it does:
#   1. opens one read-only snapshot of the database and, inside it, writes the dump (pg_dump, custom format, compressed)
#      and counts the rows of every table, so the counts match the dump exactly;
#   2. archives the stored files (HUB_STORAGE_DIR: uploaded documents, Hub archive, evidence, exports) as .tar.gz;
#   3. writes manifest.json (row counts, migration state, extensions, SHA-256 and size of both files);
#   4. packs the three into aipolicy-<UTC time>-<kind>.tar and encrypts it with age to the PUBLIC key(s) in
#      BACKUP_AGE_RECIPIENTS (the private key is never on the server), plus a .sha256 file of the encrypted bundle;
#   5. copies both off the server (BACKUP_REMOTE, lib.sh) and checks the copy; applies the retention policy there;
#   6. keeps the newest BACKUP_LOCAL_KEEP (2) bundles on the server and writes the status file the API reads
#      (BACKUP_STATUS_FILE): the System health page and its alert e-mails report a failed or missing backup.
#
# Settings (environment; see deploy/backup.env.example): BACKUP_DATABASE_URL (default MIGRATION_DATABASE_URL, else
# DATABASE_URL), BACKUP_STORAGE_DIR (/hub), BACKUP_DIR (/backups), BACKUP_AGE_RECIPIENTS, BACKUP_REMOTE + RCLONE_CONFIG_*,
# BACKUP_KEEP_DAILY/WEEKLY/MONTHLY/PREMIGRATION (7/4/12/5), BACKUP_LOCAL_KEEP (2), BACKUP_STATUS_FILE.
# Without BACKUP_AGE_RECIPIENTS the bundle is NOT encrypted and therefore never leaves the server (status: "not off-site").
set -Eeuo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
. "$HERE/lib.sh"

KIND=${1:-daily}
case "$KIND" in daily|manual|pre-migration) ;; *) die "usage: backup.sh [daily|manual|pre-migration]" ;; esac
DB_URL=${BACKUP_DATABASE_URL:-${MIGRATION_DATABASE_URL:-${DATABASE_URL:-}}}
STORAGE=${BACKUP_STORAGE_DIR:-/hub}
OUT=${BACKUP_DIR:-/backups}
STATUS=${BACKUP_STATUS_FILE:-}
LOCAL_KEEP=${BACKUP_LOCAL_KEEP:-2}
RECIPIENTS=${BACKUP_AGE_RECIPIENTS:-}
TS=$(date -u +%Y%m%dT%H%M%SZ)
NAME="aipolicy-$TS-$KIND"
STARTED=$(date -u +%FT%TZ)
T0=$(date +%s)
STAGE=configuration
WARNING=""
WORK=""

write_status() {   # write_status <ok|failed> [error]
  [ -n "$STATUS" ] || return 0
  local prev='{}' tmp
  [ -s "$STATUS" ] && prev=$(jq -c 'if type == "object" then . else {} end' "$STATUS" 2>/dev/null | head -n 1)
  jq -e . >/dev/null 2>&1 <<<"$prev" || prev='{}'   # an unreadable earlier file is replaced
  tmp="$STATUS.tmp.$$"
  mkdir -p "$(dirname "$STATUS")"
  jq -n --argjson prev "$prev" --arg status "$1" --arg error "${2:-}" --arg at "$STARTED" --arg kind "$KIND" \
     --arg file "${BUNDLE_NAME:-}" --argjson bytes "${BUNDLE_BYTES:-0}" --argjson secs "$(( $(date +%s) - T0 ))" \
     --arg encrypted "${ENCRYPTED:-false}" --arg offsite "${OFFSITE:-not_configured}" --arg target "$(remote_label)" \
     --arg warning "$WARNING" --argjson kept "${KEPT_OFFSITE:-null}" \
     --arg retention "daily ${BACKUP_KEEP_DAILY:-7}, weekly ${BACKUP_KEEP_WEEKLY:-4}, monthly ${BACKUP_KEEP_MONTHLY:-12}, pre-migration ${BACKUP_KEEP_PREMIGRATION:-5}" '
    ($prev | if type == "object" then . else {} end) as $p
    | { version: 1, last_attempt_at: $at, last_attempt_kind: $kind, last_status: $status,
        last_error: (if $error == "" then null else $error end), target: $target, retention: $retention }
    + (if $status == "ok" then
        { last_success_at: $at, last_success_kind: $kind, last_success_file: $file, last_success_bytes: $bytes,
          last_success_seconds: $secs, encrypted: ($encrypted == "true"), offsite: $offsite, offsite_kept: $kept,
          warning: (if $warning == "" then null else $warning end) }
      else
        { last_success_at: $p.last_success_at, last_success_kind: $p.last_success_kind, last_success_file: $p.last_success_file,
          last_success_bytes: $p.last_success_bytes, last_success_seconds: $p.last_success_seconds, encrypted: $p.encrypted,
          offsite: (if $offsite == "failed" then "failed" else $p.offsite end), offsite_kept: $p.offsite_kept, warning: null }
      end)' > "$tmp" && mv "$tmp" "$STATUS"
}
fail() {
  trap - ERR
  log "FAILED during $STAGE${1:+: $1}"
  write_status failed "failed during $STAGE${1:+: $1}" || true
  exit 1
}
cleanup() {
  [ -n "$WORK" ] && rm -rf "$WORK"
  [ -n "${PSQL_PID:-}" ] && kill "$PSQL_PID" 2>/dev/null || true
  rm -f "$OUT/.$NAME".*.tmp 2>/dev/null || true
}
trap 'fail "command failed (line $LINENO): ${BASH_COMMAND:0:160}"' ERR
trap cleanup EXIT

ssl_setup
[ -n "$DB_URL" ] || { STAGE=configuration; fail "no database address (BACKUP_DATABASE_URL / MIGRATION_DATABASE_URL / DATABASE_URL)"; }
if [ "$(remote_kind)" != none ] && [ -z "$RECIPIENTS" ]; then STAGE=configuration; fail "BACKUP_REMOTE is set but BACKUP_AGE_RECIPIENTS is empty: an unencrypted backup never leaves the server"; fi
if [ -n "$RECIPIENTS" ]; then
  args=()
  for r in ${RECIPIENTS//,/ }; do args+=(-r "$r"); done
  ERR_TXT=$(echo test | age "${args[@]}" 2>&1 >/dev/null) || fail "BACKUP_AGE_RECIPIENTS is not a valid age public key: ${ERR_TXT%%$'\n'*}"
fi
mkdir -p "$OUT"
WORK=$(mktemp -d "$OUT/.work-XXXXXX")
log "start ($KIND): $NAME, files from $STORAGE, off-site target: $(remote_label)"

# 1. One snapshot for the dump and the row counts.
STAGE="database snapshot"
coproc PSQL { trap - ERR EXIT; exec psql -X -q -A -t -v ON_ERROR_STOP=1 -d "$DB_URL" 2>&1; }
printf '%s\n' "BEGIN ISOLATION LEVEL REPEATABLE READ, READ ONLY;" "SELECT pg_export_snapshot();" >&"${PSQL[1]}"
read -r -t 120 SNAP <&"${PSQL[0]}" || fail "no answer from the database"
[[ "$SNAP" =~ ^[0-9A-F]+-[0-9A-F]+-[0-9A-F]+$ ]] || fail "${SNAP:0:200}"
STAGE="database dump"
t=$(date +%s)
pg_dump --snapshot="$SNAP" --no-owner --no-privileges -n public -Fc -Z 6 -f "$WORK/db.dump" "$DB_URL"
DUMP_S=$(( $(date +%s) - t ))
STAGE="row counts"
printf '%s\n' "$DB_FACTS_SQL" >&"${PSQL[1]}"
read -r -t 1800 FACTS <&"${PSQL[0]}" || fail "no answer from the database"
echo "$FACTS" | jq -e '.tables | type == "object"' >/dev/null 2>&1 || fail "${FACTS:0:200}"
printf '%s\n' "COMMIT;" '\q' >&"${PSQL[1]}"
wait "${PSQL_PID:-}" 2>/dev/null || true

# 2. The stored files. A file changing while it is read (GNU tar exit 1) is a warning, not a failure.
STAGE="files archive"
t=$(date +%s)
if [ -d "$STORAGE" ]; then
  set +e; tar -czf "$WORK/storage.tar.gz" -C "$STORAGE" . 2>"$WORK/tar.err"; rc=$?; set -e
  [ "$rc" -le 1 ] || fail "tar: $(head -c 200 "$WORK/tar.err")"
  [ "$rc" -eq 0 ] || WARNING="some stored files changed while they were archived (they are in the next backup)"
  STORAGE_FILES=$(find "$STORAGE" -type f | wc -l)
else
  WARNING="the files folder $STORAGE does not exist: the backup holds the database only"
  tar -czf "$WORK/storage.tar.gz" -T /dev/null; STORAGE_FILES=0
fi
TAR_S=$(( $(date +%s) - t ))

# 3. Manifest.
STAGE=manifest
fact() { sha256sum "$WORK/$1" | cut -d' ' -f1; }
jq -n --argjson facts "$FACTS" --arg created "$STARTED" --arg kind "$KIND" --arg name "$NAME" \
   --arg dump_sha "$(fact db.dump)" --argjson dump_bytes "$(stat -c %s "$WORK/db.dump")" \
   --arg st_sha "$(fact storage.tar.gz)" --argjson st_bytes "$(stat -c %s "$WORK/storage.tar.gz")" --argjson st_files "$STORAGE_FILES" \
   --arg pg_dump "$(pg_dump --version)" --argjson dump_s "$DUMP_S" --argjson tar_s "$TAR_S" '
  { format: 1, name: $name, kind: $kind, created_at: $created, pg_dump: $pg_dump, server_version: $facts.server_version,
    migrations: $facts.migrations, extensions: $facts.extensions, tables: $facts.tables,
    rows_total: ([$facts.tables[]] | add // 0), storage_files: $st_files,
    files: { "db.dump": { bytes: $dump_bytes, sha256: $dump_sha }, "storage.tar.gz": { bytes: $st_bytes, sha256: $st_sha } },
    seconds: { dump: $dump_s, files: $tar_s } }' > "$WORK/manifest.json"

# 4. Bundle, encrypted to the public key(s).
STAGE=encryption
ENCRYPTED=false
if [ -n "$RECIPIENTS" ]; then
  BUNDLE_NAME="$NAME.tar.age"
  tar -cf - -C "$WORK" manifest.json db.dump storage.tar.gz | age "${args[@]}" -o "$OUT/.$NAME.age.tmp"
  mv "$OUT/.$NAME.age.tmp" "$OUT/$BUNDLE_NAME"
  ENCRYPTED=true
else
  BUNDLE_NAME="$NAME.tar"
  tar -cf "$OUT/.$NAME.tar.tmp" -C "$WORK" manifest.json db.dump storage.tar.gz
  mv "$OUT/.$NAME.tar.tmp" "$OUT/$BUNDLE_NAME"
fi
(cd "$OUT" && sha256sum "$BUNDLE_NAME" > "$BUNDLE_NAME.sha256")
BUNDLE_BYTES=$(stat -c %s "$OUT/$BUNDLE_NAME")
rm -rf "$WORK"; WORK=""

# 5. Off the server, checked, then retention there.
OFFSITE=not_configured
if [ "$(remote_kind)" != none ]; then
  STAGE="copy off the server ($(remote_label))"
  t=$(date +%s)
  OFFSITE=failed
  remote_put "$OUT/$BUNDLE_NAME" || fail "upload failed"
  remote_put "$OUT/$BUNDLE_NAME.sha256" || fail "upload failed"
  remote_verify "$OUT/$BUNDLE_NAME" || fail "the copy off the server differs from the bundle"
  OFFSITE=ok
  UP_S=$(( $(date +%s) - t ))
  STAGE="retention off the server"
  set +e
  LIST=$(remote_ls); rc=$?
  set -e
  if [ "$rc" -eq 0 ]; then
    for n in $(printf '%s\n' "$LIST" | retention_delete); do
      remote_rm "$n" && remote_rm "$n.sha256" || WARNING="could not delete the old backup $n off the server"
    done
    KEPT_OFFSITE=$(remote_ls | grep -cE '^aipolicy-.*\.tar\.age$' || true)
  else WARNING="could not list the off-site backups to apply the retention policy"; fi
fi

# 6. On the server: the newest BACKUP_LOCAL_KEEP bundles (with no off-site target: the full retention policy instead).
STAGE="retention on the server"
if [ "$(remote_kind)" = none ]; then
  for n in $(cd "$OUT" && ls -1 | retention_delete); do rm -f "$OUT/$n" "$OUT/$n.sha256"; done
else
  for n in $(cd "$OUT" && ls -1 | grep -E '^aipolicy-[0-9]{8}T[0-9]{6}Z-.*\.tar(\.age)?$' | sort -r | tail -n +"$((LOCAL_KEEP + 1))"); do rm -f "$OUT/$n" "$OUT/$n.sha256"; done
fi
# Files of the older nightly backup (before WP7.2): same ages as before (30 days, 7 days).
find "$OUT" -maxdepth 1 -name 'aipolicy-????-??-??.dump' -mtime +30 -delete 2>/dev/null || true
find "$OUT" -maxdepth 1 -name 'hub-storage-*.tar.gz' -mtime +7 -delete 2>/dev/null || true

STAGE=finished
trap - ERR
write_status ok
log "backup written: $BUNDLE_NAME ($(numfmt --to=iec "$BUNDLE_BYTES" 2>/dev/null || echo "$BUNDLE_BYTES bytes"), $(jq '[.tables[]] | add // 0' <<<"$FACTS") rows, $STORAGE_FILES files, encrypted: $ENCRYPTED, off-site: $OFFSITE${UP_S:+ in ${UP_S}s}, dump ${DUMP_S}s, files ${TAR_S}s, total $(( $(date +%s) - T0 ))s)${WARNING:+; warning: $WARNING}"
