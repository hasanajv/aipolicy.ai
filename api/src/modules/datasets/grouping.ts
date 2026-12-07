// The public grouping of the platform (Phase 1 of the Monday prompt of 7 Dec 2026; docs/PHASE1-PLAN.md §2): 8 databases
// in 4 groups and 4 observatories, with the approved names and one-line descriptions, verbatim. This file is the single
// source of the grouping for the API: the dataset registry (intelligence/datasets.ts), the observatory listing, the
// coverage report, the search labels and the monthly update all read it.
//
// Presentation layer only. Every member keeps its own table, its record IDs, its ds_datasets id, its API slug and its
// record addresses; nothing is merged or deleted. A merged database is one entry whose `members` are the old datasets,
// each shown as a part (section or filter) of the new page. Observatories stay views over records (docs/OBSERVATORIES.md
// §0): an entry lists the old observatory slugs and draws it is made from.
//
// Shared code (not a dataset module): it imports nothing, so any module may read it (scripts/check-boundaries.mjs).

export type DatabaseGroupKey = 'rules' | 'systems' | 'harms' | 'consequences';
export interface DatabaseGroup { key: DatabaseGroupKey; heading: string; position: number }
/** The four group headings of the Databases page, in this order. */
export const DATABASE_GROUPS: readonly DatabaseGroup[] = [
  { key: 'rules', heading: 'The rules', position: 1 },
  { key: 'systems', heading: 'The systems', position: 2 },
  { key: 'harms', heading: 'The harms', position: 3 },
  { key: 'consequences', heading: 'The consequences', position: 4 },
];

export interface DatabaseMember {
  /** ds_datasets id of the old dataset (kept). */
  id: string;
  /** the part (section or filter, `?part=`) of the new page that shows it; null for the database's main records */
  part: string | null;
  /** the old dataset's own name, used as the part's label */
  label: string;
  /** shown only while its feature operates (Duties on the state: feature stateDuties) */
  feature?: string;
  /** the part's own page inside the new database, when its index page moved (docs/REDIRECTS-2026-12.md); record,
   *  method and codebook pages keep their old addresses (ds_datasets.page_url stays as their base) */
  page?: string;
}
export interface DatabaseEntry {
  key: string; number: number; group: DatabaseGroupKey; name: string; one_line: string;
  /** the new page; old addresses forward to it (docs/REDIRECTS-2026-12.md) */
  page: string;
  members: readonly DatabaseMember[];
  /** stays hidden until it operates (content rule 1) */
  hidden_until_operates?: boolean;
}

/** The 8 databases (names and descriptions approved, Phase 1). */
export const DATABASES: readonly DatabaseEntry[] = [
  { key: 'law-and-standards', number: 1, group: 'rules', name: 'AI Law & Standards Database', one_line: 'What the rules on AI say, law by law and article by article.',
    page: '/intelligence-hub/law-and-standards/',
    members: [
      { id: 'law-and-standards', part: null, label: 'Global AI Law & Standards Database' },
      { id: 'law-provisions', part: 'compare', label: 'AI Law Provision Matrix' },
    ] },
  { key: 'rules-in-practice', number: 2, group: 'rules', name: 'Rules in Practice Tracker', one_line: 'Whether the rules are applied: regulators named, deadlines met, guidance issued, duties on the state.',
    page: '/rules-in-practice/',
    members: [
      { id: 'governance-implementation', part: 'governance', label: 'AI Governance Implementation Database', page: '/rules-in-practice/' },
      { id: 'standards-implementation', part: 'standards', label: 'Standards Implementation Tracker', page: '/rules-in-practice/standards/' },
      { id: 'state-duties', part: 'state-duties', label: 'Duties on the state', feature: 'stateDuties' },
    ] },
  { key: 'algorithm-register', number: 3, group: 'systems', name: 'Global Algorithm Register', one_line: 'The AI systems public bodies use, each with its impact assessment where one is published.',
    page: '/intelligence-hub/algorithm-register/',
    members: [
      { id: 'algorithm-register', part: null, label: 'Global Algorithm Register' },
      { id: 'impact-assessments', part: 'impact-assessments', label: 'AI Impact Assessment Registry', page: '/intelligence-hub/algorithm-register/impact-assessments/' },
    ] },
  { key: 'evaluations', number: 4, group: 'systems', name: 'AI Evaluation & Audit Database', one_line: 'Whether AI systems were tested, and what the tests found.',
    page: '/evaluations/', members: [{ id: 'evaluations', part: null, label: 'AI System Evaluation & Audit Database' }] },
  { key: 'incident-map', number: 5, group: 'harms', name: 'AI Incident Map', one_line: 'Documented cases where AI harmed people.',
    page: '/registry/incident-map/', members: [{ id: 'incident-map', part: null, label: 'AI Incident Map' }] },
  { key: 'bias-registry', number: 6, group: 'harms', name: 'aipolicy Bias Registry', one_line: 'What people report to us, as anonymous counts only.',
    page: '/registry/', members: [{ id: 'bias-registry', part: null, label: 'aipolicy Bias Registry' }], hidden_until_operates: true },
  { key: 'enforcement', number: 7, group: 'consequences', name: 'AI Enforcement & Litigation Tracker', one_line: 'What regulators and courts did.',
    page: '/enforcement/', members: [{ id: 'enforcement', part: null, label: 'AI Enforcement & Litigation Tracker' }] },
  { key: 'accountability', number: 8, group: 'consequences', name: 'AI Remedy Database', one_line: 'Whether the people affected got anything back: compensation, a decision reversed, a system withdrawn.',
    page: '/accountability/', members: [{ id: 'accountability', part: null, label: 'AI Accountability & Remedy Database' }] },
];

/** A draw of an old observatory (definitions.ts) that a new observatory shows. */
export interface ObservatoryDraw { slug: string; draw: string }
export interface ObservatoryPart {
  id: string; label: string;
  /** the old observatory slugs (API /v1/observatories/<slug>) whose whole view this part shows */
  slugs?: readonly string[];
  /** single draws of an old observatory, when only part of it moves here */
  draws?: readonly ObservatoryDraw[];
  /** observatory trackers (old slug + tracker key) shown here */
  trackers?: readonly ObservatoryDraw[];
  /** shown only while its feature operates */
  feature?: string;
}
export interface ObservatoryEntry {
  key: string; number: number; name: string; short: string; one_line: string; page: string;
  /** the ds_datasets row that holds its public texts (kept; renamed by migration 375 where the observatory maps 1:1) */
  row: string;
  /** every old observatory slug it is made from, wholly or in part */
  from: readonly string[];
  parts: readonly ObservatoryPart[];
}

/** The 4 observatories (names and descriptions approved, Phase 1). */
export const OBSERVATORIES: readonly ObservatoryEntry[] = [
  { key: 'frontier-ai-commitments', number: 1, name: 'Frontier AI & Commitments Observatory', short: 'Frontier AI & Commitments', one_line: 'What AI companies release and promise.',
    page: '/observatories/frontier-ai-commitments/', row: 'frontier-ai-observatory', from: ['frontier-ai', 'ai-geopolitics'],
    parts: [
      { id: 'models', label: 'Frontier AI & Models', slugs: ['frontier-ai'] },
      { id: 'export-controls', label: 'Chips and export controls', draws: [{ slug: 'ai-geopolitics', draw: 'instruments' }],
        trackers: [{ slug: 'ai-geopolitics', draw: 'export_controls' }, { slug: 'ai-geopolitics', draw: 'thresholds' }] },
    ] },
  { key: 'policy-pipeline', number: 2, name: 'AI Policy Pipeline Observatory', short: 'AI Policy Pipeline',
    one_line: 'What governments plan and promise: bills in progress, consultations, national strategies, upcoming deadlines.',
    page: '/observatories/policy-pipeline/', row: 'ai-geopolitics-observatory', from: ['ai-geopolitics'],
    parts: [
      // owner decision 7 Dec 2026: the international agreements are shown here too, as a view of AI Law & Standards records
      { id: 'strategies', label: 'National AI strategies and action plans', draws: [{ slug: 'ai-geopolitics', draw: 'strategies' }, { slug: 'ai-geopolitics', draw: 'agreements' }] },
      { id: 'deadlines', label: 'Upcoming deadlines', feature: 'stateDuties' },
      { id: 'changes', label: 'What changed' },
    ] },
  { key: 'safety-risk', number: 3, name: 'AI Safety & Risk Observatory', short: 'AI Safety & Risk', one_line: 'How serious risks develop.',
    page: '/observatories/safety-risk/', row: 'ai-safety-observatory', from: ['ai-safety', 'ai-risk'],
    parts: [
      { id: 'safety', label: 'AI Safety & Alignment', slugs: ['ai-safety'] },
      { id: 'risk', label: 'AI Risk Intelligence', slugs: ['ai-risk'] },
    ] },
  { key: 'ai-society', number: 4, name: 'AI & Society Observatory', short: 'AI & Society', one_line: 'What AI does to people\'s lives: work, wages, public services, rights.',
    page: '/observatories/ai-society/', row: 'ai-socioeconomic-observatory', from: ['ai-socioeconomic'],
    parts: [{ id: 'society', label: 'AI Socioeconomic Impact', slugs: ['ai-socioeconomic'] }] },
];

/** What moves into Research & Analysis (no longer a database or an observatory). Names are the existing ones. */
export const RESEARCH_PLACES: readonly { key: string; name: string; page: string; members: readonly string[]; from?: readonly string[] }[] = [
  { key: 'research-library', name: 'Research Publications', page: '/research/library/', members: ['research-publications'] },
  { key: 'research-intelligence', name: 'AI Research Intelligence', page: '/research/intelligence/', members: [], from: ['ai-research'] },
];

/** Geopolitics records that fit neither observatory 1 nor 2: stored, not shown, listed for the owner's decision.
 *  Owner decision 7 Dec 2026: the international agreements (draw `agreements`) moved to the AI Policy Pipeline Observatory;
 *  no draw stays hidden. Strategic measures of the track "investment" stay hidden (placeOf) until INVESTMENTS_PUBLIC_RULE. */
export const HIDDEN_GEOPOLITICS = 'hidden-geopolitics';
export const HIDDEN_GEOPOLITICS_DRAWS: readonly ObservatoryDraw[] = [];

/** Old observatory slug → the new observatory (or research place) that shows it as a whole; ai-geopolitics is split. */
const SLUG_HOME: Record<string, string> = {
  'frontier-ai': 'frontier-ai-commitments', 'ai-safety': 'safety-risk', 'ai-risk': 'safety-risk', 'ai-socioeconomic': 'ai-society',
  'ai-geopolitics': 'policy-pipeline', 'ai-research': 'research-intelligence',
};
/** The observatory record datasets (obs_records.dataset) and where their records are shown. */
const RECORD_DATASET_HOME: Record<string, string> = {
  'ai-models': 'frontier-ai-commitments', 'commitments-tracker': 'frontier-ai-commitments',   // Commitments Tracker (Phase 2 B, 7 Dec 2026)
  'safety-commitments': 'safety-risk', 'safety-frameworks': 'safety-risk',
  'ai-risk-register': 'safety-risk', 'ai-security-incidents': 'safety-risk', 'ai-risk-assessments': 'safety-risk',
  'socioeconomic-evidence': 'ai-society', 'socioeconomic-indicators': 'ai-society', 'public-opinion-ai': 'ai-society',
  'research-publications': 'research-library',
};

export const databaseByKey = (key: string) => DATABASES.find((d) => d.key === key) ?? null;
/** The new database a dataset id (ds_datasets id) belongs to, or null. */
export const databaseOf = (id: string) => DATABASES.find((d) => d.members.some((m) => m.id === id)) ?? null;
export const memberOf = (id: string) => databaseOf(id)?.members.find((m) => m.id === id) ?? null;
/** The public page of a dataset under the new grouping: its part's page where its index page moved, else `own`. */
export const pageOf = (id: string, own: string | null) => memberOf(id)?.page ?? own;
export const groupOf = (id: string) => { const d = databaseOf(id); return d ? DATABASE_GROUPS.find((g) => g.key === d.group)! : null; };
export const observatoryByKey = (key: string) => OBSERVATORIES.find((o) => o.key === key) ?? null;
/** The new observatory an old observatory slug (or its ds_datasets row id) is shown in, wholly or in its main part. */
export function observatoryOfSlug(slugOrRow: string): ObservatoryEntry | null {
  const slug = slugOrRow.replace(/-observatory$/, '');
  return observatoryByKey(SLUG_HOME[slug] ?? '') ?? null;
}
/** The research place an old dataset or observatory slug moved to, or null. */
export const researchPlaceOf = (idOrSlug: string) =>
  RESEARCH_PLACES.find((p) => p.members.includes(idOrSlug) || (p.from ?? []).includes(idOrSlug.replace(/-observatory$/, ''))) ?? null;

/** The display name of a dataset id under the new grouping: the database's name when the id is its only member, else its own. */
export function displayName(id: string, own: string): string {
  const d = databaseOf(id);
  return d && d.members.length === 1 ? d.name : own;
}

/**
 * Where a dataset's records are shown under the new grouping: a database key, an observatory key, a research place key,
 * or HIDDEN_GEOPOLITICS. `observatory` (observatory-developments) and `track` (strategic-measures) refine the split
 * records. Unknown datasets return their own id (counted as such, never dropped).
 */
export function placeOf(dataset: string, o: { observatory?: string | null; track?: string | null } = {}): string {
  const db = databaseOf(dataset);
  if (db) return db.key;
  if (dataset === 'observatory-developments') {
    if (!o.observatory || o.observatory === 'ai-geopolitics' || o.observatory === '(none)') return HIDDEN_GEOPOLITICS;
    return SLUG_HOME[o.observatory] ?? HIDDEN_GEOPOLITICS;
  }
  if (dataset === 'strategic-measures') return o.track === 'threshold' || o.track === 'export_control' ? 'frontier-ai-commitments' : HIDDEN_GEOPOLITICS;
  return RECORD_DATASET_HOME[dataset] ?? researchPlaceOf(dataset)?.key ?? dataset;
}

/**
 * The name and address under which a dataset is linked (e.g. an observatory's "Related in our databases"): a database's
 * main records under the database's name and page; a part under its own label and its part page (or its own page when its
 * index page did not move); a dataset that moved to Research & Analysis under that place's page. `own` is the fallback.
 */
export function databaseLink(id: string, own: { label: string; href: string }): { label: string; href: string } {
  const db = databaseOf(id);
  const m = db?.members.find((x) => x.id === id);
  if (db && m) return m.part === null ? { label: db.name, href: db.page } : { label: m.label, href: m.page ?? own.href };
  const r = RESEARCH_PLACES.find((p) => p.members.includes(id));
  return r ? { label: r.name, href: r.page } : own;
}

/** Whether an old observatory's own developments (observatory-developments, column `observatory`) are held back from
 *  public view: true for AI Geopolitics, whose developments fit neither observatory 1 nor 2 (stored, not shown). */
export const developmentsHidden = (slug: string) => placeOf('observatory-developments', { observatory: slug }) === HIDDEN_GEOPOLITICS;

/** The part of a new observatory that shows an old observatory's tracker (by old slug and tracker key), or null when the
 *  old observatory is shown whole (its first part naming the slug). */
export function partOfTracker(slug: string, tracker: string): { observatory: ObservatoryEntry; part: ObservatoryPart } | null {
  for (const o of OBSERVATORIES) for (const p of o.parts) {
    if ((p.trackers ?? []).some((t) => t.slug === slug && t.draw === tracker)) return { observatory: o, part: p };
  }
  for (const o of OBSERVATORIES) for (const p of o.parts) if ((p.slugs ?? []).includes(slug)) return { observatory: o, part: p };
  return null;
}

/** The grouping as the public API returns it (GET /v1/datasets, GET /v1/observatories). */
export function publicGrouping() {
  return {
    database_groups: DATABASE_GROUPS.map((g) => ({ ...g, databases: DATABASES.filter((d) => d.group === g.key).map((d) => ({
      key: d.key, number: d.number, name: d.name, one_line: d.one_line, page: d.page,
      parts: d.members.map((m) => ({ dataset: m.id, part: m.part, label: m.label })), ...(d.hidden_until_operates ? { hidden_until_operates: true } : {}) })) })),
    observatories: OBSERVATORIES.map((o) => ({ key: o.key, number: o.number, name: o.name, short: o.short, one_line: o.one_line, page: o.page, from: o.from,
      parts: o.parts.map((p) => ({ id: p.id, label: p.label, ...(p.slugs ? { slugs: p.slugs } : {}), ...(p.draws ? { draws: p.draws } : {}),
        ...(p.trackers ? { trackers: p.trackers.map((t) => ({ slug: t.slug, tracker: t.draw })) } : {}) })) })),
    research: RESEARCH_PLACES.map((p) => ({ key: p.key, name: p.name, page: p.page })),
  };
}
