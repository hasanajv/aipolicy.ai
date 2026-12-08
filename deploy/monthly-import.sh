#!/usr/bin/env bash
# Load the monthly research files that are new since the last run (docs/HOW-MONTHLY-UPDATES-WORK.md):
#   bash deploy/monthly-import.sh            load what is new
#   bash deploy/monthly-import.sh --dry-run  only list what would be loaded
# bash deploy/update.sh runs it after every update, so a month's files arrive with `git pull`. The monthly research
# session commits checked records as files in api/data/monthly/<YYYY-MM>/ (with manifest.json); it never needs a database
# password. Each file is loaded once (the ledger is in the database); a second run changes nothing. Decision P applies:
# checked records are published as "not yet reviewed by a person" and wait in your review list; the rest is held.
set -euo pipefail
cd "$(dirname "$0")"
docker compose -f docker-compose.yml exec -T api node dist/jobs/monthly-import.js "$@"
