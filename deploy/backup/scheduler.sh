#!/usr/bin/env bash
# The `backup` container's main process (WP7.2): one backup a night at BACKUP_TIME (HHMM, UTC; default 0130, as before).
# A failed night is written to the status file by backup.sh (System health page, alert e-mail); the loop goes on.
set -u
HERE=$(cd "$(dirname "$0")" && pwd)
. "$HERE/lib.sh"
AT=${BACKUP_TIME:-0130}
[[ "$AT" =~ ^([01][0-9]|2[0-3])[0-5][0-9]$ ]] || { log "BACKUP_TIME must be HHMM (UTC), e.g. 0130; using 0130"; AT=0130; }
log "scheduler: one backup a night at $AT UTC; off-site target: $(remote_label); encrypted: $([ -n "${BACKUP_AGE_RECIPIENTS:-}" ] && echo yes || echo 'no (stays on this server)')"
last=""
while true; do
  if [ "$(date -u +%H%M)" = "$AT" ] && [ "$last" != "$(date -u +%F)" ]; then
    last=$(date -u +%F)
    "$HERE/backup.sh" daily || log "the nightly backup failed (see the lines above; the System health page shows it)"
  fi
  sleep 20
done
