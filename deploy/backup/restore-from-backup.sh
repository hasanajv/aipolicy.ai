#!/usr/bin/env bash
# Restore one backup made by backup.sh into a database and a files folder, and prove it is complete (WP7.2;
# docs/OPERATIONS.md §9). On the server, use deploy/restore.sh: it runs this inside the backup container.
#
#   restore-from-backup.sh --backup <NAME|latest|/path/to/bundle> --database-url <URL> --storage-dir <DIR>
#                          [--identity <age private key file>] [--smoke-url <API base>] [--force] [--list]
#
#   --backup        a bundle name in the off-site target (BACKUP_REMOTE) or on this server (BACKUP_DIR), "latest"
#                   (newest one off-site, else on the server), or a path to a bundle file.
#   --identity      the age PRIVATE key file (needed for .tar.age). It is the owner's key and is never kept on the server:
#                   deploy/restore.sh asks for it and removes it again at the end.
#   --database-url  the database to fill. It must be empty (no table in the public schema) unless --force is given
#                   (then every object of the backup replaces the existing one: pg_restore --clean).
#   --storage-dir   the folder for the stored files. It must be empty unless --force.
#   --smoke-url     after the restore, ask an API started on the restored database (e.g. http://127.0.0.1:8787) a few
#                   public questions; each must answer 200.
#                   The API must be started AFTER the restore (it would otherwise create empty tables first), so the
#                   usual order is: restore without --smoke-url, start an API on the restored database, then run
#                   this script again with only --smoke-url (it then checks the API answers and nothing else).
#   --list          list the backups available (off-site and on this server) and stop.
#
# Checks, in this order; any failure stops with exit code 1 and a line saying what differed:
#   SHA-256 of the bundle (its .sha256 file), SHA-256 of the dump and the files archive (manifest), migration count and
#   last migration, the row count of every table (all equal to the manifest, which was counted inside the backup's own
#   snapshot), the number of files, and the API answers.
set -Eeuo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
LOG_NAME=restore
. "$HERE/lib.sh"
ssl_setup

BACKUP="" IDENTITY="" URL="" DIR="" SMOKE="" FORCE=n LIST=n FAILS=0
while [ $# -gt 0 ]; do
  case "$1" in
    --backup) BACKUP=$2; shift 2 ;;
    --identity) IDENTITY=$2; shift 2 ;;
    --database-url) URL=$2; shift 2 ;;
    --storage-dir) DIR=$2; shift 2 ;;
    --smoke-url) SMOKE=${2%/}; shift 2 ;;
    --force) FORCE=y; shift ;;
    --list) LIST=y; shift ;;
    *) die "unknown argument $1 (see the top of this file)" ;;
  esac
done
OUT=${BACKUP_DIR:-/backups}
say() { printf '%s restore: %s\n' "$(date -u +%FT%TZ)" "$*"; }
bundles() { grep -E '^aipolicy-[0-9]{8}T[0-9]{6}Z-[a-z-]+\.tar(\.age)?$' | sort -r || true; }

if [ "$LIST" = y ]; then
  echo "Off the server ($(remote_label)):"; { remote_ls 2>/dev/null || true; } | bundles | sed 's/^/  /'
  echo "On this server ($OUT):"; { ls -1 "$OUT" 2>/dev/null || true; } | bundles | sed 's/^/  /'
  exit 0
fi
SMOKE_OK=0 SMOKE_N=0
smoke() {   # public questions to an API running on the restored database; each must answer 200
  [ -n "$SMOKE" ] || return 0
  local p r
  for p in /v1/health /v1/datasets '/v1/search?q=data%20protection' /v1/intel/records /v1/algorithms/systems /v1/observatories /v1/analysis/meta /v1/news/all; do
    SMOKE_N=$((SMOKE_N + 1))
    r=$(curl -s -o /dev/null -w '%{http_code} %{time_total}' --max-time 60 "$SMOKE$p" || echo "000 0")
    if [ "${r%% *}" = 200 ]; then SMOKE_OK=$((SMOKE_OK + 1)); say "  API $p: 200 (${r#* } s)"; else say "  API FAILED $p: ${r%% *}"; FAILS=$((FAILS + 1)); fi
  done
}
if [ -n "$SMOKE" ] && [ -z "$BACKUP" ]; then
  smoke; say "API check: $SMOKE_OK/$SMOKE_N answered 200"; [ "$FAILS" -eq 0 ] || exit 1; exit 0
fi
[ -n "$BACKUP" ] && [ -n "$URL" ] && [ -n "$DIR" ] || die "--backup, --database-url and --storage-dir are required"

T0=$(date +%s)
WORK=$(mktemp -d "${RESTORE_WORK_DIR:-${TMPDIR:-/tmp}}/aipolicy-restore-XXXXXX")
trap 'rm -rf "$WORK"' EXIT
step() { STEP_T=$(date +%s); say "$*"; }
took() { echo $(( $(date +%s) - STEP_T )); }

# 1. Fetch.
step "1/6 fetching $BACKUP"
if [ -f "$BACKUP" ]; then
  FILE=$BACKUP; [ -f "$BACKUP.sha256" ] && cp "$BACKUP.sha256" "$WORK/"
else
  NAME=$BACKUP
  if [ "$NAME" = latest ]; then
    NAME=$({ remote_ls 2>/dev/null || true; } | bundles | head -n 1)
    [ -n "$NAME" ] || NAME=$({ ls -1 "$OUT" 2>/dev/null || true; } | bundles | head -n 1)
    [ -n "$NAME" ] || die "no backup found off-site or in $OUT"
  fi
  if [ -f "$OUT/$NAME" ]; then cp "$OUT/$NAME" "$WORK/"; [ -f "$OUT/$NAME.sha256" ] && cp "$OUT/$NAME.sha256" "$WORK/"
  else remote_get "$NAME" "$WORK" || die "cannot fetch $NAME from $(remote_label)"; remote_get "$NAME.sha256" "$WORK" || true; fi
  FILE=$WORK/$NAME
fi
BASE=$(basename "$FILE")
SUM_FILE=$WORK/$BASE.sha256
if [ -f "$SUM_FILE" ]; then
  [ "$(cut -d' ' -f1 "$SUM_FILE")" = "$(sha256sum "$FILE" | cut -d' ' -f1)" ] || die "the bundle's SHA-256 does not match its .sha256 file: damaged in transit or storage"
  say "  bundle checksum ok"
else say "  WARNING: no .sha256 file next to the bundle; checking the contents only"; fi
FETCH_S=$(took); BUNDLE_BYTES=$(stat -c %s "$FILE")

# 2. Decrypt and unpack.
step "2/6 decrypting and unpacking ($(numfmt --to=iec "$BUNDLE_BYTES" 2>/dev/null || echo "$BUNDLE_BYTES bytes"))"
mkdir -p "$WORK/x"
case "$BASE" in
  *.tar.age) [ -n "$IDENTITY" ] && [ -r "$IDENTITY" ] || die "this backup is encrypted: give the private key file with --identity"
             age -d -i "$IDENTITY" "$FILE" | tar -xf - -C "$WORK/x" || die "could not decrypt the bundle: wrong private key, or the file is damaged" ;;
  *.tar)     tar -xf "$FILE" -C "$WORK/x" ;;
  *)         die "not a backup bundle: $BASE" ;;
esac
[ "$FILE" = "$WORK/$BASE" ] && rm -f "$FILE"   # room on the disk
M=$WORK/x/manifest.json
[ -f "$M" ] || die "the bundle has no manifest.json"
for f in db.dump storage.tar.gz; do
  [ "$(jq -r --arg f "$f" '.files[$f].sha256' "$M")" = "$(sha256sum "$WORK/x/$f" | cut -d' ' -f1)" ] || die "$f does not match the SHA-256 in the manifest"
done
say "  $(jq -r '"backup \(.name), made \(.created_at) (\(.kind)); \(.rows_total) rows in \(.tables | length) tables, \(.storage_files) files, last migration \(.migrations.last)"' "$M")"
DECRYPT_S=$(took)

# 3. The target must be empty (or --force).
step "3/6 checking the target"
TABLES_NOW=$(psql -X -q -A -t -v ON_ERROR_STOP=1 -d "$URL" -c "SELECT count(*) FROM pg_tables WHERE schemaname = 'public'")
if [ "$TABLES_NOW" != 0 ] && [ "$FORCE" != y ]; then die "the target database already has $TABLES_NOW tables; use a fresh database, or --force to replace them"; fi
mkdir -p "$DIR"
if [ -n "$(ls -A "$DIR" 2>/dev/null)" ] && [ "$FORCE" != y ]; then die "the files folder $DIR is not empty; use an empty folder, or --force"; fi

# 4. Database: the extensions first (a dump of the public schema does not create them), then everything in one transaction.
step "4/6 restoring the database"
for e in $(jq -r '.extensions[]' "$M"); do
  psql -X -q -v ON_ERROR_STOP=1 -d "$URL" -c "CREATE EXTENSION IF NOT EXISTS \"$e\"" >/dev/null 2>&1 || say "  WARNING: extension $e is not available on this server (the app works without it; a restore that needs it fails next)"
done
CLEAN=(); [ "$FORCE" = y ] && [ "$TABLES_NOW" != 0 ] && CLEAN=(--clean --if-exists)
# The dump of the public schema contains "CREATE SCHEMA public", which every database already has: skip that one entry.
pg_restore -l "$WORK/x/db.dump" | grep -vE '^[0-9]+; [0-9]+ [0-9]+ SCHEMA - public ' > "$WORK/toc.list"
pg_restore --no-owner --no-privileges --exit-on-error --single-transaction "${CLEAN[@]}" -L "$WORK/toc.list" -d "$URL" "$WORK/x/db.dump"
# pg_restore does not gather planner statistics: without them the first hours run on bad plans (measured: the Register's
# first page 0.85 s instead of 0.4 s). One ANALYZE fixes that.
psql -X -q -v ON_ERROR_STOP=1 -d "$URL" -c "ANALYZE" >/dev/null
DB_S=$(took)
rm -f "$WORK/x/db.dump"

# 5. Files.
step "5/6 restoring the files into $DIR"
tar -xzf "$WORK/x/storage.tar.gz" -C "$DIR"
FILES_NOW=$(find "$DIR" -type f | wc -l)
FILES_S=$(took)

# 6. Verify.
step "6/6 verifying"
ACTUAL=$(psql -X -q -A -t -v ON_ERROR_STOP=1 -d "$URL" -c "$DB_FACTS_SQL")
MIG=$(jq -n --slurpfile m "$M" --argjson a "$ACTUAL" '$m[0].migrations == $a.migrations')
if [ "$MIG" = true ]; then say "  migrations: $(jq -r '"\(.migrations.count) applied, last \(.migrations.last)"' <<<"$ACTUAL") — equal to the backup"
else say "  MISMATCH migrations: backup $(jq -c .migrations "$M"), restored $(jq -c .migrations <<<"$ACTUAL")"; FAILS=$((FAILS + 1)); fi
DIFF=$(jq -n -r --slurpfile m "$M" --argjson a "$ACTUAL" '
  ($m[0].tables) as $b | ($a.tables) as $r
  | ([$b | keys[] as $k | select($r[$k] != $b[$k]) | "  MISMATCH table \($k): backup \($b[$k]), restored \($r[$k] // "missing")"]
     + [$r | keys[] as $k | select($b | has($k) | not) | "  MISMATCH table \($k): not in the backup"]) | .[]')
if [ -z "$DIFF" ]; then say "  row counts: $(jq '.tables | length' <<<"$ACTUAL") tables, $(jq '[.tables[]] | add // 0' <<<"$ACTUAL") rows — every table equal to the backup"
else echo "$DIFF"; FAILS=$((FAILS + $(grep -c MISMATCH <<<"$DIFF"))); fi
WANT_FILES=$(jq -r '.storage_files' "$M")
if [ "$FILES_NOW" -ge "$WANT_FILES" ]; then say "  files: $FILES_NOW (backup: $WANT_FILES)"; else say "  MISMATCH files: backup $WANT_FILES, restored $FILES_NOW"; FAILS=$((FAILS + 1)); fi
smoke
VERIFY_S=$(took)
TOTAL=$(( $(date +%s) - T0 ))
say "timings (s): fetch $FETCH_S, decrypt+unpack $DECRYPT_S, database $DB_S, files $FILES_S, verify $VERIFY_S, total $TOTAL"
if [ "$FAILS" -gt 0 ]; then say "RESTORE CHECK FAILED: $FAILS difference(s) above"; exit 1; fi
say "RESTORE CHECK PASSED: $(jq -r .name "$M") — $(jq '[.tables[]] | add // 0' <<<"$ACTUAL") rows in $(jq '.tables | length' <<<"$ACTUAL") tables and $FILES_NOW files equal to the backup${SMOKE:+, API answered $SMOKE_OK/$SMOKE_N}"
