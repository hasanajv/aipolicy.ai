#!/bin/bash
# aipolicy introduction film: one command re-renders everything the site uses (Phase 7, 8 Dec 2026).
#
#   bash design/film/render-all.sh                 build the data, check, render, encode, install
#   bash design/film/render-all.sh --if-changed    the same, but only when film-data.json or the film page changed
#                                                  (stored checksum design/film/.render-sum; the monthly update uses this)
#   bash design/film/render-all.sh --check-only    data + check mode + contact sheets, nothing rendered or replaced
#
# Steps: 1. source/build-film-data.mjs (film-data.json from the site's files)  2. check mode (?check=1) for every
# variant, cut and orientation; stops if any text runs outside its box or overlaps  3. contact sheets (one labelled
# still per beat) for both variants, landscape and vertical  4. frames (Playwright, window.seek per frame, 30 fps),
# music (source/music.py, synthesised to the edit) and encodes (ffmpeg)  5. captions from the same timeline and text
# 6. the replaced files are moved to design/film/archive/<date>/, then the new ones are installed under the same names.
# Work files go to $FILM_OUT (default: a temporary folder), never into the site's build folders.
set -euo pipefail
HERE=$(cd "$(dirname "$0")" && pwd); SRC=$HERE/source; ROOT=$(cd "$HERE/../.." && pwd)
OUT=${FILM_OUT:-$(mktemp -d -t aipolicy-film-XXXX)}; mkdir -p "$OUT/build"
MODE=${1:-}
SITE_VARIANT=${FILM_SITE_VARIANT:-$(node -e "console.log(require('$ROOT/site/src/content/features.json').defaultProfile === 'prelaunch' ? 'pre' : 'launch')")}

node "$SRC/build-film-data.mjs"
SUM=$(cat "$SRC/film-data.json" "$SRC/intro-v3.html" "$SRC/music.py" | sha256sum | cut -c1-16)
if [ "$MODE" = --if-changed ] && [ -f "$HERE/.render-sum" ] && [ "$(cat "$HERE/.render-sum")" = "$SUM" ]; then echo "film: unchanged ($SUM), nothing rendered"; exit 0; fi

cd "$OUT"
# ---- 2 + 3: check mode and contact sheets
mkdir -p "$HERE/checks" "$HERE/contact-sheets"
fail=0
for v in pre launch; do
  for co in "main land" "short land" "main vert"; do
    set -- $co; c=$1; o=$2; d=build/chk-$v-$c-$o
    node "$SRC/render.cjs" check $v $c $o $d
    cp $d/check-$v-$c-$o.json "$HERE/checks/"
    n=$(python3 -c "import json;print(len(json.load(open('$d/check-$v-$c-$o.json'))['problems']))")
    [ "$n" = 0 ] || { echo "CHECK FAILED: $v $c $o: $n problems (see checks/check-$v-$c-$o.json)"; fail=1; }
    if [ $c = main ]; then
      cols=4; [ $o = vert ] && cols=6
      ffmpeg -v error -y -pattern_type glob -i "$d/b*.jpg" -vf "scale=$([ $o = vert ] && echo 360 || echo 640):-1,tile=${cols}x6:padding=6:margin=6:color=0x161A22" -frames:v 1 "$HERE/contact-sheets/contact-$([ $v = pre ] && echo prelaunch || echo launch)-$o.jpg"
    fi
  done
done
[ $fail = 0 ] || { echo "film: a check failed; the old film stays in place"; exit 1; }
[ "$MODE" = --check-only ] && { echo "film: checks passed; contact sheets in design/film/contact-sheets/"; exit 0; }

# ---- 4: frames, music, encodes (landscape; the vertical cut is checked and pictured, not published)
COL="scale=out_color_matrix=bt709:in_range=pc:out_range=tv,format=yuv420p"
TAG="-colorspace bt709 -color_primaries bt709 -color_trc bt709"
mkdir -p out
for v in launch pre; do
  for c in main short; do
    [ $v = pre ] && [ $c = short ] && continue          # the pre-launch set has no 60-second cut on the site
    d=build/frames-$v-$c
    node "$SRC/render.cjs" frames $v $c land $d 0/3 & node "$SRC/render.cjs" frames $v $c land $d 1/3 & node "$SRC/render.cjs" frames $v $c land $d 2/3 & wait
    python3 "$SRC/music.py" $v $c > /dev/null
    read n dur <<< "$(python3 -c "import json;f=json.load(open('build/film-$v-$c.json'));print(round(f['total']*f['fps']), f['total'])")"
    in="-framerate 30 -i $d/f%05d.jpg"; mus="-i build/music-$v-$c.wav"
    vb=$(python3 -c "print(int(min(1100, 14*8192/$dur - 104)))")       # each web file under 15 MB
    if [ $c = main ]; then
      ffmpeg -v error -y $in -frames:v $n -vf $COL $TAG -c:v libx264 -preset slow -profile:v high -b:v ${vb}k -pass 1 -passlogfile build/x264-$v -an -f null /dev/null
      ffmpeg -v error -y $in $mus -frames:v $n -vf $COL $TAG -c:v libx264 -preset slow -profile:v high -b:v ${vb}k -pass 2 -passlogfile build/x264-$v -movflags +faststart -c:a aac -b:a 96k -ar 48000 -shortest out/$v-1080p.mp4
      ffmpeg -v error -y $in $mus -frames:v $n -vf "scale=1280:720:flags=lanczos,$COL" $TAG -c:v libx264 -preset slow -profile:v high -crf 23 -maxrate $((vb*2/3))k -bufsize $((vb*3))k -movflags +faststart -c:a aac -b:a 96k -ar 48000 -shortest out/$v-720p.mp4
      ffmpeg -v error -y $in $mus -frames:v $n -vf $COL $TAG -c:v libvpx-vp9 -b:v $((vb*85/100))k -crf 36 -row-mt 1 -cpu-used 4 -c:a libopus -b:a 80k -ar 48000 -shortest out/$v-1080p.webm
      # poster: the opening brand card (logo and "Fair AI, for all.", before the word changes)
      pf=$(python3 -c "import json;f=json.load(open('build/film-$v-main.json'));b=[x for x in f['timeline'] if x['id']=='b1'][0];print(round((b['start']+(b['end']-b['start'])*0.4)*30))")
      ffmpeg -v error -y -i $d/$(printf 'f%05d.jpg' $pf) -q:v 2 out/$v-poster.jpg
      pv=$(ls build/chk-$v-main-vert/b*-b1.jpg | head -1); ffmpeg -v error -y -i "$pv" -q:v 2 out/$v-poster-vertical.jpg
      if [ $v = "$SITE_VARIANT" ]; then
        # the silent hero loop: the four arms and the databases (beats a0 + d1), 720p, as long as before
        read ls le <<< "$(python3 -c "import json;f=json.load(open('build/film-$v-main.json'));t={x['id']:x for x in f['timeline']};print(round(t['a0']['start']*30), round(t['d1']['end']*30))")"
        ffmpeg -v error -y -start_number $ls -framerate 30 -i $d/f%05d.jpg -frames:v $((le-ls)) -vf "scale=1280:720:flags=lanczos,$COL" $TAG -c:v libx264 -preset slow -profile:v high -crf 27 -movflags +faststart -an out/$v-loop.mp4
      fi
    else
      ffmpeg -v error -y $in $mus -frames:v $n -vf $COL $TAG -c:v libx264 -preset slow -profile:v high -crf 21 -maxrate 2000k -bufsize 4000k -movflags +faststart -c:a aac -b:a 96k -ar 48000 -shortest out/$v-60s.mp4
    fi
    rm -r "$d"
    echo "film: encoded $v $c"
  done
done

# ---- 5: captions from the same timeline and on-screen text
python3 "$SRC/captions.py" > /dev/null

# ---- 6: archive what is replaced, then install under the same names (no page link changes)
A="$HERE/archive/$(date +%F)"; mkdir -p "$A/site-video" "$A/prelaunch"
V="$ROOT/site/public/video"; P="$HERE/prelaunch"
for f in "$V"/aipolicy-intro*; do [ -e "$A/site-video/$(basename "$f")" ] || cp -p "$f" "$A/site-video/"; done
for f in "$P"/*; do [ -e "$A/prelaunch/$(basename "$f")" ] || cp -p "$f" "$A/prelaunch/"; done
s=$SITE_VARIANT; sname=$([ $s = pre ] && echo prelaunch || echo launch)
cp out/$s-1080p.mp4 "$V/aipolicy-intro.mp4"; cp out/$s-720p.mp4 "$V/aipolicy-intro-720p.mp4"; cp out/$s-1080p.webm "$V/aipolicy-intro.webm"
cp out/$s-poster.jpg "$V/aipolicy-intro-poster.jpg"; cp out/$s-loop.mp4 "$V/aipolicy-intro-loop.mp4"
[ -f out/$s-60s.mp4 ] && cp out/$s-60s.mp4 "$V/aipolicy-intro-60s.mp4"
cp $sname/captions-$sname.vtt "$V/aipolicy-intro.en.vtt"; cp $sname/captions-$sname-60s.vtt "$V/aipolicy-intro-60s.en.vtt"
cp out/pre-1080p.mp4 "$P/intro-prelaunch-1080p.mp4"; cp out/pre-1080p.webm "$P/intro-prelaunch-1080p.webm"; cp out/pre-720p.mp4 "$P/intro-prelaunch-720p.mp4"
cp out/pre-poster.jpg "$P/poster-prelaunch.jpg"; cp out/pre-poster-vertical.jpg "$P/poster-prelaunch-vertical.jpg"
cp prelaunch/captions-prelaunch.vtt "$P/captions-prelaunch.vtt"; cp prelaunch/captions-prelaunch-60s.vtt "$P/captions-prelaunch-60s.vtt"
cp build/film-*.json "$HERE/checks/" 2>/dev/null || true
echo "$SUM" > "$HERE/.render-sum"
echo "film: rendered and installed ($SUM); site variant $SITE_VARIANT; work files in $OUT"
