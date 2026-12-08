#!/bin/bash
# publish14: rebuild both preview bundles from site/ and compute the update maps against the live bundles (publish13).
set -e
S=/tmp/claude-0/-home-user-aipolicy-ai/f7e7793b-d6d6-5cd2-b4c4-a4a8f9e3c5f6/scratchpad
P=/tmp/claude-0/-home-user-aipolicy-ai/f7e7793b-d6d6-5cd2-b4c4-a4a8f9e3c5f6/scratchpad/publish14
bash $P/rebuild.sh
python3 $P/pack.py $P/website && python3 $P/pack.py $P/app   # keep each preview under the 512-file limit (8 Dec)
cd $P && { [ -d $S/publish13 ] && node difflist.mjs website | head -1 && node difflist.mjs app | head -1 || echo "difflist skipped (publish13 removed 8 Dec; diffpub.py md5 lists are used)"; }
ls $P/app | grep -c news--sample || true
