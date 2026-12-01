// Feature profiles (owner decision 1 Dec 2026, "Launch configuration"; content/features.json `profiles`).
// One build-time setting decides every switch: PUBLIC_FEATURE_PROFILE=launch|prelaunch (default: features.json
// `defaultProfile`). Single features can be overridden for one build with PUBLIC_FEATURES_ON / PUBLIC_FEATURES_OFF
// (comma-separated keys; OFF wins). Pure function, shared by the site (src/lib/features.js) and the post-build scripts
// (scripts/features-lib.mjs) so both always agree. An unknown profile or key stops the build: a typing mistake must
// never publish a feature by accident, or hide one.
const list = (v) => String(v ?? '').split(',').map((s) => s.trim()).filter(Boolean);

/** { profile, switches: { key: boolean } } for a features.json object and an environment (PUBLIC_* values). */
export function resolveProfile(config, env = {}) {
  const profiles = config.profiles ?? { prelaunch: { on: [] } };
  const profile = String(env.PUBLIC_FEATURE_PROFILE || config.defaultProfile || 'prelaunch').trim();
  if (!profiles[profile]) throw new Error(`PUBLIC_FEATURE_PROFILE="${profile}" is not a profile of content/features.json (${Object.keys(profiles).join(', ')})`);
  const known = (keys, where) => { for (const k of keys) if (!config.features[k]) throw new Error(`${where}: "${k}" is not a feature of content/features.json`); return keys; };
  const inProfile = new Set(known(profiles[profile].on ?? [], `profiles.${profile}.on`));
  const forceOn = new Set(known(list(env.PUBLIC_FEATURES_ON), 'PUBLIC_FEATURES_ON'));
  const forceOff = new Set(known(list(env.PUBLIC_FEATURES_OFF), 'PUBLIC_FEATURES_OFF'));
  const switches = {};
  for (const [key, f] of Object.entries(config.features)) switches[key] = forceOff.has(key) ? false : forceOn.has(key) || inProfile.has(key) || f.on === true;
  return { profile, switches };
}
