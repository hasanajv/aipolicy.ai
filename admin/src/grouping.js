// The public structure the admin follows (Monday prompt, Phase 1, 7 Dec 2026; docs/PHASE1-PLAN.md §2): 8 databases in
// four groups and 4 observatories, with the approved names and one-line descriptions (verbatim). Presentation only:
// every dataset id (ds_datasets.id), table and admin route stays as it was; a merged database lists the parts it was
// made from, so nothing becomes unreachable. Observatories are views over records, not databases (OBSERVATORIES.md §0).
// When api/src/modules/datasets/grouping.ts exists it is the single source; keep this file in step with it.

export const DB_GROUPS = [
  { id: 'rules', label: 'The rules' },
  { id: 'systems', label: 'The systems' },
  { id: 'harms', label: 'The harms' },
  { id: 'consequences', label: 'The consequences' },
];

/** parts: [dataset id, label of the part inside the merged database (null = the database itself)] */
export const DATABASES_8 = [
  { n: 1, key: 'law', group: 'rules', name: 'AI Law & Standards Database', oneLine: 'What the rules on AI say, law by law and article by article.',
    parts: [['law-and-standards', null], ['law-provisions', 'Compare article by article'], ['law-provision-matrix', 'Compare article by article'],
      ['law-thresholds', 'Compare article by article: thresholds'], ['law-text-versions', 'Compare article by article: text versions']] },
  { n: 2, key: 'rulesInPractice', group: 'rules', name: 'Rules in Practice Tracker', oneLine: 'Whether the rules are applied: regulators named, deadlines met, guidance issued, duties on the state.',
    parts: [['governance-implementation', 'Governance implementation'], ['standards-implementation', 'Standards implementation'], ['state-duties', 'Duties on the state']] },
  { n: 3, key: 'register', group: 'systems', name: 'Global Algorithm Register', oneLine: 'The AI systems public bodies use, each with its impact assessment where one is published.',
    parts: [['algorithm-register', null], ['impact-assessments', 'Impact assessments']] },
  { n: 4, key: 'evaluations', group: 'systems', name: 'AI Evaluation & Audit Database', oneLine: 'Whether AI systems were tested, and what the tests found.', parts: [['evaluations', null]] },
  // Database 10 (Monday prompt, Phase 2 C, 7 Dec 2026). Removed from the public site on 8 Dec 2026 (owner decision 15: below the
  // publication bar of decision 14); its records stay here, unpublished with the reason. Research may continue.
  { n: 10, key: 'publicProcurement', group: 'systems', name: 'Public AI Procurement Database', oneLine: 'Not public: section below the bar (decision 14), removed under owner decision 15. What governments buy: public contracts and tenders for AI systems.', parts: [['public-procurement', null]] },
  { n: 5, key: 'incidents', group: 'harms', name: 'AI Incident Map', oneLine: 'Documented cases where AI harmed people.', parts: [['incident-map', null]] },
  { n: 6, key: 'registry', group: 'harms', name: 'aipolicy Bias Registry', oneLine: 'What people report to us, as anonymous counts only.', parts: [['bias-registry', null]] },
  { n: 7, key: 'enforcement', group: 'consequences', name: 'AI Enforcement & Litigation Tracker', oneLine: 'What regulators and courts did.', parts: [['enforcement', null]] },
  { n: 8, key: 'accountability', group: 'consequences', name: 'AI Remedy Database', oneLine: 'Whether the people affected got anything back: compensation, a decision reversed, a system withdrawn.', parts: [['accountability', null]] },
  // Database 9 (Monday prompt, Phase 2 A, 7 Dec 2026): approved name and description. Public pages stay hidden until the go-live threshold.
  { n: 9, key: 'whereToTurn', group: 'consequences', name: 'Where to turn', oneLine: 'Who oversees AI where you live, and how to challenge a decision made about you by an automated system.', parts: [['where-to-turn', null]] },
];

export const OBSERVATORIES_4 = [
  { n: 1, key: 'obsvFrontier', name: 'Frontier AI & Commitments Observatory', oneLine: 'What AI companies release and promise.',
    parts: [['frontier-ai-observatory', null], ['ai-models', 'AI models'], ['observatory-developments', 'Developments (all four observatories)'], ['commitments-tracker', 'Commitments Tracker']] },
  { n: 2, key: 'obsvPipeline', name: 'AI Policy Pipeline Observatory', oneLine: 'What governments plan and promise: bills in progress, consultations, national strategies, upcoming deadlines.',
    parts: [['ai-geopolitics-observatory', 'Strategies (geopolitics records)'], ['strategic-measures', 'Strategic measures']] },
  { n: 3, key: 'obsvSafetyRisk', name: 'AI Safety & Risk Observatory', oneLine: 'How serious risks develop.',
    parts: [['ai-safety-observatory', 'Safety'], ['ai-risk-observatory', 'Risk'], ['safety-commitments', 'Safety commitments'], ['safety-frameworks', 'Safety frameworks'],
      ['ai-risk-register', 'Risk register'], ['ai-security-incidents', 'Security incidents'], ['ai-risk-assessments', 'Risk assessments']] },
  { n: 4, key: 'obsvSocio', name: 'AI & Society Observatory', oneLine: "What AI does to people's lives: work, wages, public services, rights.",
    parts: [['ai-socioeconomic-observatory', null], ['socioeconomic-evidence', 'Evidence'], ['socioeconomic-indicators', 'Indicators'], ['public-opinion-ai', 'Public opinion']] },
];

/** Moved into Research & Analysis (not a database or observatory any more). */
export const RESEARCH_PARTS = [['research-publications', 'Research & Analysis: library (Research Publications)'], ['ai-research-observatory', 'Research & Analysis: AI Research Intelligence tool']];

const INDEX = new Map();
for (const [kind, list] of [['database', DATABASES_8], ['observatory', OBSERVATORIES_4]]) {
  for (const e of list) for (const [id, part] of e.parts) INDEX.set(id, { kind, entry: e, part });
}
for (const [id, label] of RESEARCH_PARTS) INDEX.set(id, { kind: 'research', entry: { name: label }, part: null });

/** Where a dataset id sits in the new structure: { kind, entry, part } or null. */
export const placeOf = (id) => INDEX.get(id) ?? null;
/** The name to show for a dataset id: the new database or observatory name, with the part where it was merged. */
export function newName(id, fallback) {
  const p = INDEX.get(id);
  if (!p) return fallback ?? id;
  return (p.part ? `${p.entry.name}: ${p.part}` : p.entry.name) + demoMark(fallback);
}
/** A demo build marks invented names "(demo)", "(sample)" or "(sample figures)"; a renamed label keeps that mark. */
const demoMark = (name) => / \((demo|sample|sample figures)\)$/.exec(name ?? '')?.[0] ?? '';
/** A short column heading: the part's own label inside a merged database, else the database or observatory name. */
export function shortName(id, fallback) {
  const p = INDEX.get(id);
  if (!p) return fallback ?? id;
  return (p.part ?? p.entry.name) + demoMark(fallback);
}
/** A list of datasets (objects with an id under `key`) renamed and put in the 8 + 4 order. */
export const regroup = (list, key = 'id') => (list ?? []).map((d) => ({ ...d, name: newName(d[key], d.name), ...(d.short_name !== undefined ? { short_name: shortName(d[key], d.short_name) } : {}), place: placeLabel(d[key]) }))
  .sort((a, b) => orderOf(a[key]) - orderOf(b[key]));

/** The short heading above a dataset (e.g. "The rules · database 2", "Observatory 3"). */
export function placeLabel(id) {
  const p = INDEX.get(id);
  if (!p) return null;
  if (p.kind === 'database') return `${DB_GROUPS.find((g) => g.id === p.entry.group).label} · database ${p.entry.n}`;
  if (p.kind === 'observatory') return `Observatory ${p.entry.n}`;
  return 'Research & Analysis';
}
/** Sort key so lists follow the 8 + 4 order (unknown ids last, in their own order). */
export function orderOf(id) {
  const p = INDEX.get(id);
  if (!p) return 999;
  const base = p.kind === 'database' ? 0 : p.kind === 'observatory' ? 100 : 200;
  const i = p.entry.parts ? p.entry.parts.findIndex(([x]) => x === id) : 0;
  return base + (p.entry.n ?? 0) * 10 + Math.max(0, i);
}
/** All dataset ids of one entry (for adding up counts). */
export const idsOf = (entry) => [...new Set(entry.parts.map(([id]) => id))];
