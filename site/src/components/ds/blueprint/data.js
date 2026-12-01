// The Blueprint's data: wording from content/blueprint.json (DRAFT), the four arms and what is live from
// content/architecture.json, hidden features left out (content/features.json). Build time and browser.
import B from '../../../content/blueprint.json';
import A from '../../../content/architecture.json';
import { shown, hiddenHref, pick, on } from '../../../lib/features.js';

const recordLayer = A.layers.find((l) => l.id === 'record');
/** Whether item `i` of the shared-record layer is live (architecture.json is the one source of statuses). */
const liveFrom = (i) => recordLayer?.items?.[i]?.status === 'live' && shown(recordLayer.items[i]);

export const ARM_IDS = ['databases', 'observatories', 'research', 'publications'];

export function blueprintData() {
  const arms = ARM_IDS.map((id) => {
    const a = A.arms.find((x) => x.id === id);
    return { id, name: a.name, color: a.color, live: a.status === 'live', href: a.href, text: a.text, ...B.arms[id] };
  });
  const uses = B.uses.filter((u) => shown(u) && !hiddenHref(u.href));
  const cabinets = B.archive.cabinets.map((c) => ({ ...c, live: liveFrom(c.from) }));
  const levels = B.levels.map((l) => {
    let items = l.items ?? [];
    if (l.k === 1) items = B.sources.map((s) => ({ label: s.list }));
    if (l.k === 3) items = items.map((it) => ({ label: it.label, live: liveFrom(it.from) }));
    if (l.k === 4) items = arms.map((a) => ({ label: a.name, live: a.live, count: a.id }));
    if (l.k === 5) items = uses.map((u) => ({ label: u.label, live: true }));
    return { ...l, items };
  });
  // The AI switch of the checking hall: drawn off, or on once AI-written content operates (two wordings, lib/features.js pick).
  const hall = { ...B.hall, aiOff: pick(B.hall.aiOff), aiOn: on('aiWriting') };
  return { ...B, hall, arms, uses, cabinets, levels };
}
