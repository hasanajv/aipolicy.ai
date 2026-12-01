# shellcheck shell=bash
# Shared helpers of the backup scripts (sourced by backup.sh, restore-from-backup.sh, scheduler.sh). docs/OPERATIONS.md §9.
# Everything is configured through environment variables (deploy/.env on the server); no value is ever stored here.
#
#   BACKUP_REMOTE   where the encrypted backups go off the server:
#                     an rclone destination "<remote>:<bucket or folder>", the remote defined only by
#                     RCLONE_CONFIG_<REMOTE>_* variables (for example RCLONE_CONFIG_OFFSITE_TYPE=s3), or
#                     an absolute folder path (a mounted disk; also what the local rehearsal uses), or
#                     empty: backups stay on this server only, unencrypted, and the health page warns.

# rclone is configured only through RCLONE_CONFIG_<REMOTE>_* variables: no config file (and no notice about a missing one).
export RCLONE_CONFIG=${RCLONE_CONFIG:-/dev/null}

log()  { printf '%s %s: %s\n' "$(date -u +%FT%TZ)" "${LOG_NAME:-backup}" "$*" >&2; }
die()  { log "ERROR: $*"; exit 1; }

# PostgreSQL over TLS: the bundled Supabase root (api/certs, mounted at /certs) plus the system roots, as before.
ssl_setup() {
  if [ -d /certs ] && [ -z "${PGSSLROOTCERT:-}" ]; then
    cat /certs/*.crt /etc/ssl/certs/ca-certificates.crt > /tmp/aipolicy-ca.pem 2>/dev/null && export PGSSLROOTCERT=/tmp/aipolicy-ca.pem
  fi
}

remote_kind() {
  local r=${BACKUP_REMOTE:-}
  if [ -z "$r" ]; then echo none; elif [ "${r#/}" != "$r" ]; then echo path; else echo rclone; fi
}
# A label for logs and the status file: never the credentials (they live in RCLONE_CONFIG_* variables, not in BACKUP_REMOTE).
remote_label() {
  case "$(remote_kind)" in none) echo "not configured" ;; path) echo "folder ${BACKUP_REMOTE}" ;; rclone) echo "rclone remote ${BACKUP_REMOTE%%:*}:" ;; esac
}
remote_join() { case "$BACKUP_REMOTE" in *:|*/) printf '%s%s' "$BACKUP_REMOTE" "$1" ;; *) printf '%s/%s' "$BACKUP_REMOTE" "$1" ;; esac; }

remote_put() {   # remote_put <local file>
  case "$(remote_kind)" in
    path) mkdir -p "$BACKUP_REMOTE" && cp "$1" "$BACKUP_REMOTE/.$(basename "$1").part" && mv "$BACKUP_REMOTE/.$(basename "$1").part" "$BACKUP_REMOTE/$(basename "$1")" ;;
    rclone) rclone copyto --retries 5 --low-level-retries 10 "$1" "$(remote_join "$(basename "$1")")" ;;
    *) return 1 ;;
  esac
}
remote_verify() {   # remote_verify <local file>: the copy off the server has the same size (and hash where the target offers one)
  local f=$1 n; n=$(basename "$1")
  case "$(remote_kind)" in
    path) cmp -s "$f" "$BACKUP_REMOTE/$n" ;;
    rclone) rclone check --one-way --include "/$n" "$(dirname "$f")" "$BACKUP_REMOTE" >/dev/null 2>&1 ;;
    *) return 1 ;;
  esac
}
remote_ls() {   # file names in the target, one per line
  case "$(remote_kind)" in
    path) [ -d "$BACKUP_REMOTE" ] && (cd "$BACKUP_REMOTE" && ls -1) ;;
    rclone) rclone lsf --files-only "$BACKUP_REMOTE" ;;
  esac
}
remote_get() {   # remote_get <name> <local folder>
  case "$(remote_kind)" in
    path) cp "$BACKUP_REMOTE/$1" "$2/$1" ;;
    rclone) rclone copyto --retries 5 "$(remote_join "$1")" "$2/$1" ;;
    *) return 1 ;;
  esac
}
remote_rm() {
  case "$(remote_kind)" in
    path) rm -f "$BACKUP_REMOTE/$1" ;;
    rclone) rclone deletefile "$(remote_join "$1")" ;;
  esac
}

# Retention ("grandfather-father-son"), read from stdin (file names), writes the names to DELETE to stdout.
# Bundles are named aipolicy-<YYYYMMDDTHHMMSSZ>-<daily|manual|pre-migration>.tar.age. Daily and manual backups share one
# policy: the newest backup of each of the last BACKUP_KEEP_DAILY days (7), of the last BACKUP_KEEP_WEEKLY ISO weeks
# (4) and of the last BACKUP_KEEP_MONTHLY months (12) is kept; a backup kept by any rule stays. Pre-migration backups:
# the newest BACKUP_KEEP_PREMIGRATION (5). A name that does not follow the pattern is never deleted.
retention_delete() {
  local daily=${BACKUP_KEEP_DAILY:-7} weekly=${BACKUP_KEEP_WEEKLY:-4} monthly=${BACKUP_KEEP_MONTHLY:-12} pre=${BACKUP_KEEP_PREMIGRATION:-5}
  grep -E '^aipolicy-[0-9]{8}T[0-9]{6}Z-(daily|manual|pre-migration)\.tar(\.age)?$' | sort -r | {
    declare -A D=() W=() M=(); local nd=0 nw=0 nm=0 np=0 name ts kind day wk mo keep
    while read -r name; do
      ts=${name#aipolicy-}; ts=${ts%%Z-*}; kind=${name#aipolicy-*Z-}; kind=${kind%%.tar*}; day=${ts:0:8}
      if [ "$kind" = pre-migration ]; then np=$((np + 1)); [ "$np" -le "$pre" ] || echo "$name"; continue; fi
      keep=n
      if [ -z "${D[$day]:-}" ] && [ "$nd" -lt "$daily" ]; then D[$day]=1; nd=$((nd + 1)); keep=y; fi
      wk=$(date -u -d "$day" +%G-%V); mo=${day:0:6}
      if [ -z "${W[$wk]:-}" ] && [ "$nw" -lt "$weekly" ]; then W[$wk]=1; nw=$((nw + 1)); keep=y; fi
      if [ -z "${M[$mo]:-}" ] && [ "$nm" -lt "$monthly" ]; then M[$mo]=1; nm=$((nm + 1)); keep=y; fi
      [ "$keep" = y ] || echo "$name"
    done
  }
}

# Exact row counts of every table of the public schema, the extensions and the migration state, as one JSON line.
# Run inside the backup's snapshot (backup.sh) or on a restored database (restore-from-backup.sh) and compared.
DB_FACTS_SQL="SELECT json_build_object(
  'tables', (SELECT coalesce(json_object_agg(t, n ORDER BY t), '{}'::json) FROM (
     SELECT c.relname AS t, (xpath('/row/n/text()', query_to_xml(format('SELECT count(*) AS n FROM public.%I', c.relname), false, true, '')))[1]::text::bigint AS n
     FROM pg_class c JOIN pg_namespace s ON s.oid = c.relnamespace
     WHERE s.nspname = 'public' AND c.relkind IN ('r','p') AND NOT c.relispartition) x),
  'extensions', (SELECT coalesce(json_agg(extname ORDER BY extname), '[]'::json) FROM pg_extension WHERE extname <> 'plpgsql'),
  'migrations', (SELECT json_build_object('count', count(*), 'last', max(version)) FROM schema_migrations),
  'server_version', current_setting('server_version'));"
