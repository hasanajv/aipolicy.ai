#!/usr/bin/env bash
# First data load on a new server. Run once, after deploy/setup.sh has finished:
#   bash deploy/first-data.sh
# It loads the Intelligence Hub research snapshot (2026-11) with its stored source checks, publishes the entries whose
# check passed, loads the Global Algorithm Register (the Hub's second database, snapshot 2026-11), loads the AI Incident
# Map of the Bias Registry (snapshot 2026-11; every case in review, none public), loads and publishes the initial
# collections of the observatories (Enforcement & Litigation, Impact Assessments, Evaluations, Standards
# Implementation, Accountability & Remedy, Governance Implementation: what passed the independent source check of
# 24 November 2026 is published, the rest is held for a re-check), and creates the two Research Lab studies as DRAFTS.
# Nothing is e-mailed, no AI is called, nothing is fetched from the web, and no study is launched. Safe to run again:
# everything that is already there is skipped.
set -euo pipefail
cd "$(dirname "$0")"
say() { printf '\n\033[1m%s\033[0m\n' "$*"; }
die() { printf '\n\033[31m✗ %s\033[0m\n' "$*"; exit 1; }
in_api() { docker compose -f docker-compose.yml exec -T api "$@"; }

in_api node -e "fetch('http://127.0.0.1:8787/v1/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))" 2>/dev/null \
  || die "The server is not running. Run bash deploy/setup.sh first (or bash deploy/update.sh)."
BY="${1:-}"
if [ -z "$BY" ]; then read -r -p "  Your name (recorded as the person who created the study drafts): " BY; fi
[ -n "$BY" ] || BY="first data load"

say "1/8  Intelligence Hub: research snapshot 2026-11 (entries arrive as proposals; nothing is public yet)"
in_api node dist/intel/snapshot.js | grep -v '^    ' || die "The snapshot could not be imported."
say "2/8  Intelligence Hub: the stored source checks for that snapshot"
in_api node dist/intel/verify-export.js import || die "The source checks could not be imported."
say "3/8  Intelligence Hub: publish what passed its check (the rest waits for an editor in the admin panel)"
in_api node dist/intel/snapshot-publish.js || die "Publishing stopped."
say "4/8  Intelligence Hub: the Global Algorithm Register, snapshot 2026-11 (9,821 systems from 36 official sources)"
in_api node dist/algorithms/import.js || die "The Algorithm Register could not be imported."
say "5/8  Bias Registry: the AI Incident Map, snapshot 2026-11 (every case arrives IN REVIEW; nothing is public until you publish it)"
in_api node dist/incidents/import.js || die "The AI Incident Map could not be imported."
say "6/8  Observatories: the initial collections (published by the owner's decision of 24 November 2026 after the source check; the rest is held)"
in_api node dist/jobs/initial-collections-cli.js || die "The initial collections of the observatories could not be published."
say "7/8  Research Lab: the two studies, as drafts"
in_api node dist/experiments/import-study-cli.js data/studies/module-2-conjoint.json --by "$BY"
in_api node dist/experiments/import-study-cli.js data/studies/module-3-inbox.json --by "$BY"
say "8/8  Data release 2026-12-01: Provision Matrix, observatory trackers, news digest, verification verdicts, first-release approvals"
LIVE_FLAG=""; [ "${DATA_RELEASE_NO_LIVE:-0}" = "1" ] && LIVE_FLAG="--no-live"
in_api env AI_ENABLED=0 node dist/jobs/data-release.js --apply data/releases/2026-12-01.json $LIVE_FLAG \
  || die "The data release stopped (dry run). Nothing was approved; see the report above."
echo "  Dry run done: the approvals above are what the first release will contain; everything else stays in review for a person."
read -r -p "  Record these first-release approvals now (AI-checked basis, owner decision of 1 Dec 2026)? Type yes: " OK
if [ "$OK" = "yes" ]; then
  in_api env AI_ENABLED=0 node dist/jobs/data-release.js --apply data/releases/2026-12-01.json $LIVE_FLAG --confirm-approvals \
    --only verification-import,first-release-matrix-b1,first-release-matrix-b2,first-release-trackers,news-first-release,close-first-release,checks \
    || die "The first-release approvals stopped."
else echo "  Not approved: run the same command with --confirm-approvals when you are ready."; fi

say "Done."
echo "  Intelligence Hub: open the website's Intelligence Hub, and the admin panel → Intelligence Hub → Verification for the held entries."
echo "  Algorithm Register: admin panel → Intelligence Hub → Algorithm Register shows the snapshot and the monthly refresh."
echo "  Incident Map: admin panel → Bias Reports → Incident Map. Every case is in review: open the review queue, check each case and publish it. Nothing shows on the website before that."
echo "  Observatories: the published records are on the website; the held ones are in the admin panel → Review (Records held by a source check)."
echo "  Studies: admin panel → Research → Experiments. Both are drafts: they need your texts confirmed, a review and a launch."
echo "  Data release: admin panel → Law & Standards → Provision Matrix (cells left in review), → Verification queue (the two candidate records),"
echo "    each observatory's Approvals tab (tracker items left in review), AI Policy News → Daily runs (today's five wait for your one-click approval)."
