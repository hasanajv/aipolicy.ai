#!/bin/bash
# Website preview bundle: make.mjs (flat pages + data captured from the API on the released database), then fonts and the
# renames the artifact service needs (no path may start with "_"). Usage: build.sh <site build> <out dir> <capture list>
set -euo pipefail
cd "$(dirname "$0")"
SITE=$1; OUT=$2; CAP=$3; DATA=$4
node make-pages.mjs $SITE $OUT http://localhost:8795 $CAP && rm -rf $OUT/data && cp -r $DATA $OUT/data
node post.mjs $OUT
cp preview-api.js $OUT/
if [ -d "$SITE/images" ]; then mkdir -p $OUT/images && cp -r $SITE/images/. $OUT/images/; rm -f $OUT/images/about/*.jpg; fi
cd $OUT
mv _astro assets
sed -i 's|\./_astro/|./assets/|g' *.html
sed -i 's|"_astro/|"assets/|g' assets/client.*.js
sed -i 's|url(\./|url(./|g' assets/*.css
sed -i 's#\\/_astro\\/#\\/assets\\/#g; s#(v\[12\]|_astro)#(v[12]|assets)#' preview-api.js
if grep -rlE '(^|[^a-z_])_astro/' --include=*.html --include=*.css --include=*.js . | head -3 | grep -q .; then echo "WARNING: _astro references left"; grep -rlE '(^|[^a-z_])_astro/' --include=*.html --include=*.css --include=*.js . | head; fi
node /tmp/claude-0/-home-user-aipolicy-ai/f7e7793b-d6d6-5cd2-b4c4-a4a8f9e3c5f6/scratchpad/final/abuild/film.mjs . && find . -type f | wc -l
