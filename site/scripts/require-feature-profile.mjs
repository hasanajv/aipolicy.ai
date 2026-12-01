// Deploy safety (owner decision 1 Dec 2026, "Launch configuration"; docs/ACTIVATION-CHECKLIST.md "Feature profiles").
// features.json has a default profile ("launch") so that `astro dev` and previews work without a setting. A build that
// can be published must never fall back to it: a deployment before the launch day would then show the launch features
// (Ask aipolicy, the Bias Registry intake, pricing, …) as operating. So `npm run build` and `npm run build:app` run
// this first, and it stops the build unless PUBLIC_FEATURE_PROFILE is set explicitly (launch or prelaunch), in the
// build environment or in one of the .env files Astro reads for a production build. It also refuses the review switch
// PUBLIC_FEATURES_ALL=1 on a deploy host (Netlify, CI), where it would publish every feature.
import fs from 'node:fs';

const CONFIG = JSON.parse(fs.readFileSync(new URL('../src/content/features.json', import.meta.url), 'utf8'));
const fromFiles = {};
for (const name of ['.env.production.local', '.env.local', '.env.production', '.env']) {
  let text = ''; try { text = fs.readFileSync(new URL(`../${name}`, import.meta.url), 'utf8'); } catch { continue; }
  for (const m of text.matchAll(/^\s*(PUBLIC_FEATURE_PROFILE)\s*=\s*["']?([^"'#\r\n]*)["']?/gm)) fromFiles[m[1]] ??= m[2].trim();
}
const profile = String(process.env.PUBLIC_FEATURE_PROFILE ?? fromFiles.PUBLIC_FEATURE_PROFILE ?? '').trim();
const names = Object.keys(CONFIG.profiles ?? {});
const stop = (lines) => { console.error(`\n✗ require-feature-profile: ${lines.join('\n  ')}\n`); process.exit(1); };

if (!profile) stop([
  'PUBLIC_FEATURE_PROFILE is not set, so this build would silently use the default profile',
  `("${CONFIG.defaultProfile}") and could publish features that do not operate yet. Set it explicitly:`,
  '  PUBLIC_FEATURE_PROFILE=prelaunch npm run build   # any deployment before the launch day',
  '  PUBLIC_FEATURE_PROFILE=launch npm run build      # the launch day and after (docs/ACTIVATION-CHECKLIST.md, "Launch day")',
  'On Netlify: Site configuration → Environment variables → add PUBLIC_FEATURE_PROFILE (docs/LAUNCH-CHECKLIST.md, step 5.1).',
]);
if (!names.includes(profile)) stop([`PUBLIC_FEATURE_PROFILE="${profile}" is not a profile of content/features.json (${names.join(', ')}).`]);

const deployHost = process.env.NETLIFY === 'true' || process.env.CI === 'true' || !!process.env.CONTEXT;
if (process.env.PUBLIC_FEATURES_ALL === '1' && deployHost) stop([
  'PUBLIC_FEATURES_ALL=1 shows every feature and skips the public-build check. It is for a local review preview only',
  'and must not be set on a deploy host (Netlify, CI).',
]);
console.log(`✓ require-feature-profile: PUBLIC_FEATURE_PROFILE=${profile} (set explicitly)`);
