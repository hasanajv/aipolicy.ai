#!/usr/bin/env bash
# First data load on a new server. Run once, after deploy/setup.sh has finished:
#   bash deploy/first-data.sh
#
# It loads the DATA BASELINE (api/data/baseline/<date>/, written from the preview database with
# `npm run data:bundle -- export`): everything the previews show, with the same states — published, published and
# awaiting your review ("not yet reviewed by a person", decision P), held for review, in review, dropped. That is the
# November 2026 data (Intelligence Hub snapshot and its source checks, Global Algorithm Register, AI Incident Map,
# observatories' initial collections, Provision Matrix, state duties, the first-release approvals of 1 Dec 2026) and
# everything researched since (December research, Phases 1 to 10 of the Monday prompt, owner decision Q): record
# versions, dataset snapshots, the monthly series (ts_points), index editions and challenges, risk-profile links,
# Commitments status history, bill stages, debate pages and key-text cards, the public-office index with its change log
# and coverage notes, letter templates with their check status, and the correction trail. The Research Lab study is a
# draft, as in the previews.
#
# It never carries people's accounts, sessions, API keys, stored secrets, usage counters or the preview's job queues
# (the manifest lists what is left out and why). Nothing is e-mailed, no AI is called, nothing is fetched from the web,
# no feature switch changes. Then it loads any monthly research files committed since the baseline
# (deploy/monthly-import.sh). Safe to run again: a database that already holds the baseline is left as it is.
set -euo pipefail
cd "$(dirname "$0")"
say() { printf '\n\033[1m%s\033[0m\n' "$*"; }
die() { printf '\n\033[31m✗ %s\033[0m\n' "$*"; exit 1; }
in_api() { docker compose -f docker-compose.yml exec -T api "$@"; }

in_api node -e "fetch('http://127.0.0.1:8787/v1/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))" 2>/dev/null \
  || die "The server is not running. Run bash deploy/setup.sh first (or bash deploy/update.sh)."

# The newest baseline in the image (folders are named by date, YYYY-MM-DD).
BASELINE="$(in_api sh -c 'ls -d data/baseline/*/ 2>/dev/null | sort | tail -n 1' | tr -d '\r' | sed 's:/$::')"
[ -n "$BASELINE" ] || die "No data baseline in the server image (api/data/baseline/). Run bash deploy/update.sh to get the latest code."

say "1/3  Data baseline ${BASELINE#data/baseline/}: every dataset as the previews show it (about a minute)"
in_api node dist/jobs/data-bundle.js load "$BASELINE" || die "The baseline could not be loaded. Nothing was changed (the load is all or nothing); the lines above say why."

say "2/3  Check: rows per table, baseline against this database (they must be the same)"
in_api node dist/jobs/data-bundle.js counts "$BASELINE" | tail -n 1 || die "The counts differ from the baseline (lines above)."

say "3/3  Monthly research files committed since the baseline (each is loaded once)"
bash ./monthly-import.sh || die "The monthly import stopped (lines above). The baseline is loaded; run bash deploy/monthly-import.sh again once fixed."

say "Done."
echo "  Website and app: the published records show as in the previews. Features behind a switch stay off."
echo "  Admin panel → Monthly update → \"Published, awaiting your review\": the records published under decision P."
echo "  Each database's review list: the held records, each with its reason."
echo "  The staff accounts are only those made on this server (bash deploy/setup.sh, npm run admin:create)."
