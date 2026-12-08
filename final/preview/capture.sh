#!/bin/bash
# Track A (8 Dec 2026): a fresh snapshot of every dataset for the preview (make.mjs data, explorer, extra answers and downloads).
# The capture API (api/src/preview.ts on a scratch COPY of the preview database, port 8797) runs with TRUST_PROXY=1,
# RATE_LIMIT_DISABLED=1 and DOWNLOADS_OPEN=1 (so the bulk files can be fetched without an account); on that copy only,
# ds_datasets.public is set true for commitments-tracker, because the preview builds show the Commitments Tracker
# (PUBLIC_FEATURES_ON=commitmentsTracker in rebuild.sh). The result replaces scratchpad/publish3/data-src.
cd /tmp/claude-0/-home-user-aipolicy-ai/f7e7793b-d6d6-5cd2-b4c4-a4a8f9e3c5f6/scratchpad/final/abuild
A=http://localhost:8797
node make.mjs /tmp/claude-0/-home-user-aipolicy-ai/f7e7793b-d6d6-5cd2-b4c4-a4a8f9e3c5f6/scratchpad/publish14/site-build /tmp/claude-0/-home-user-aipolicy-ai/f7e7793b-d6d6-5cd2-b4c4-a4a8f9e3c5f6/scratchpad/trackA/mk $A /tmp/claude-0/-home-user-aipolicy-ai/f7e7793b-d6d6-5cd2-b4c4-a4a8f9e3c5f6/scratchpad/final/cap-all.txt || exit 1
node capture-explorer.mjs $A /tmp/claude-0/-home-user-aipolicy-ai/f7e7793b-d6d6-5cd2-b4c4-a4a8f9e3c5f6/scratchpad/trackA/mk/data/explorer.json || exit 2
node capture-extra.mjs $A /tmp/claude-0/-home-user-aipolicy-ai/f7e7793b-d6d6-5cd2-b4c4-a4a8f9e3c5f6/scratchpad/trackA/mk/data ${1:-} || exit 3
echo CAPTURE DONE
