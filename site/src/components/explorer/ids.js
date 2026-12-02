// The databases that have a full explorer (components/explorer/adapters.js ADAPTERS): kept apart so that a card grid can
// show "Explore all records →" without loading the explorer.
export const EXPLORABLE = ['enforcement', 'evaluations', 'impact-assessments', 'standards-implementation', 'accountability', 'research-publications',
  'law-and-standards', 'algorithm-register', 'incident-map', 'governance-implementation', 'law-provisions', 'state-duties'];
/** "Show what exists first" (owner, 2 Dec 2026): does a tracker's codebook have a "not yet assessed / checked" state? Such a
 *  tracker opens on "Evidence first" (the API's sort=content) and sets those rows apart. */
export const NOT_YET = ['not_assessed', 'not_yet_assessed', 'not_checked', 'not_yet_checked'];
export const hasNotYet = (def) => (def?.fields ?? []).some((f) => f.kind === 'enum' && Object.keys(f.codebook ?? {}).some((k) => NOT_YET.includes(k)));
