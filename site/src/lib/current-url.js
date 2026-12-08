// The current address of a page whose old address moved in the Phase 1 regrouping (content/redirects-2026-12.json). Old
// addresses still forward, but a link the API serves with an old address (a dataset's page_url) is shown with the new one,
// so no click passes through a forward page (final review 8 Dec 2026).
import R from '../content/redirects-2026-12.json';
const TO = Object.fromEntries((R.forwards ?? []).map((f) => [f.from, f.to]));
export const currentUrl = (u) => (u && TO[u]) || u;
