set -e
S=/tmp/claude-0/-home-user-aipolicy-ai/f7e7793b-d6d6-5cd2-b4c4-a4a8f9e3c5f6/scratchpad; P=$S/publish14
cd /home/user/aipolicy.ai/design_handoff_aipolicy_site/site
rm -rf $P/site-build $P/website $P/app-build $P/app $P/pre-build
export PREVIEW_ON=commitmentsTracker   # Track A (8 Dec 2026): the Commitments Tracker (484 published promises) is in the preview builds
chk() { PUBLIC_FEATURES_ON=$PREVIEW_ON node scripts/check-public-build.mjs "$@" | tail -1; node scripts/check-no-internal.mjs $1 | tail -1; node scripts/check-direction-words.mjs $1 | tail -1; }
# website (launch)
PUBLIC_FEATURES_ON=$PREVIEW_ON PUBLIC_FEATURE_PROFILE=launch PUBLIC_NEWS_DESIGN_PREVIEW=1 PUBLIC_API_BASE=same-origin npx astro build --outDir $P/site-build > $P/astro-build.log 2>&1; tail -1 $P/astro-build.log
PUBLIC_FEATURES_ON=$PREVIEW_ON node scripts/drop-hidden-pages.mjs $P/site-build | tail -1
echo "-- launch checks"; chk $P/site-build --design-preview
bash $S/final/abuild/build-app.sh $P/site-build $P/website x $S/publish3/data-src > $P/website-build.log 2>&1; tail -1 $P/website-build.log
[ -d $P/website/video ] || { mkdir -p $P/website/video; cp $S/publish13/website/video/* $P/website/video/; }; cp ../site/public/video/aipolicy-intro-loop.mp4 $P/website/video/ 2>/dev/null || cp /home/user/aipolicy.ai/design_handoff_aipolicy_site/site/public/video/aipolicy-intro-loop.mp4 $P/website/video/
# prelaunch (checks only)
if [ "$SKIP_PRE" != 1 ]; then
PUBLIC_FEATURE_PROFILE=prelaunch PUBLIC_API_BASE=same-origin npx astro build --outDir $P/pre-build > $P/pre-build.log 2>&1; tail -1 $P/pre-build.log
node scripts/drop-hidden-pages.mjs $P/pre-build | tail -1
echo "-- prelaunch checks"; PREVIEW_ON= chk $P/pre-build
fi
# app
PUBLIC_APP=1 PUBLIC_FEATURES_ON=$PREVIEW_ON PUBLIC_FEATURE_PROFILE=launch PUBLIC_NEWS_DESIGN_PREVIEW=1 PUBLIC_API_BASE=same-origin npx astro build --outDir $P/app-build > $P/app-astro-build.log 2>&1; tail -1 $P/app-astro-build.log
PUBLIC_FEATURES_ON=$PREVIEW_ON node scripts/drop-hidden-pages.mjs $P/app-build | tail -1
node scripts/app-postbuild.mjs $P/app-build | tail -1
echo "-- app checks"; chk $P/app-build --design-preview
bash $S/final/abuild/build-app.sh $P/app-build $P/app x $S/publish3/data-src > $P/app-build.log 2>&1; tail -1 $P/app-build.log
# the app home shows the film too (owner, 2 Dec 2026): the same video files as the website bundle
mkdir -p $P/app/video && cp $P/website/video/aipolicy-intro-720p.mp4 $P/website/video/aipolicy-intro-poster.jpg $P/website/video/aipolicy-intro.en.vtt $P/website/video/aipolicy-intro-loop.mp4 $P/app/video/
cp $P/phone.html $P/app/phone.html   # the phone-frame view of the app (owner, 2 Dec 2026)
