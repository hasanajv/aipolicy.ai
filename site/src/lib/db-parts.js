// The parts of the merged databases (Phase 1 regrouping, owner 7 Dec 2026): read from content/arms/databases.json
// `cards.items[id].parts`, for the part row on each part's page (components/ds/PartNav.astro).
import DB from '../content/arms/databases.json';

/** { of, items } for the PartNav of a merged database: its default part first (when it has one), then its parts. */
export function dbParts(id) {
  const w = DB.cards.items[id];
  const items = [...(w.partsLabel ? [{ label: w.partsLabel, href: w.page }] : []), ...(w.parts ?? []).map((p) => ({ label: p.label, href: p.href, liveWhen: p.liveWhen }))];
  return { of: w.name, items };
}
