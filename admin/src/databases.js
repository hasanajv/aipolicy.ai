// The databases that have their own workspace in the menu (owner, 25 Nov 2026: "space to manage separately each
// feature, each database separately"; docs/ADMIN-CONTROL-CENTRE.md §12). One entry per database: the menu item it
// belongs to (sections.jsx), the area its records need (api/src/admin/permissions.ts), where its records are managed
// (the existing screen, reused as the workspace's Records tab) and which workspace tabs apply.
//   held     records held by a source check exist only for the observatories and Governance (pub_holds, migration 257)
//   monthly  the monthly update reads it (approval per database for the gated ones, docs/MONTHLY-UPDATE.md §4c)
//   fields   the completeness rule registers its fields (GET /datasets/fields)
//   corrections  correction requests may concern its records (modules/corrections/subjects.ts)
const obs = (id, key, label, extra = {}) => ({ id, key, label, area: 'observatories', records: `#/observatory/${id}`, recordsLabel: 'Records', kind: 'observatory', held: true, monthly: true, fields: true, corrections: true, ...extra });

export const DATABASES = [
  { id: 'bias-registry', key: 'registry', label: 'Bias Registry reports', area: 'reports', records: '#/reports', recordsLabel: 'Case queue', kind: 'registry', held: false, monthly: false, fields: false, corrections: false },
  { id: 'incident-map', key: 'incidents', label: 'Incident Map', area: 'incidents', records: '#/incident-map/cases', recordsLabel: 'Cases', kind: 'native', held: false, monthly: true, fields: true, corrections: true },
  obs('evaluations', 'evaluations', 'Evaluations'),
  obs('accountability', 'accountability', 'Accountability & Remedy'),
  { id: 'law-and-standards', key: 'law', label: 'Law & Standards', area: 'hub', records: '#/hub/records', recordsLabel: 'Records', kind: 'native', held: false, monthly: true, fields: true, corrections: true },
  { id: 'algorithm-register', key: 'register', label: 'Algorithm Register', area: 'hub', records: '#/hub/register', recordsLabel: 'Entries and refresh', kind: 'native', held: false, monthly: true, fields: true, corrections: true },
  obs('enforcement', 'enforcement', 'Enforcement & Litigation'),
  obs('impact-assessments', 'impact', 'Impact Assessments'),
  obs('standards-implementation', 'standards', 'Standards Implementation'),
  { id: 'governance-implementation', key: 'governance', label: 'Governance Implementation', area: 'observatories', records: '#/governance', recordsLabel: 'Indicators and values', kind: 'governance', held: true, monthly: true, fields: true, corrections: true },
  // aipolicy 2.0 Pillar 2 (docs/OBSERVATORIES.md): the two record datasets of the observatories, on the shared scaffold …
  obs('ai-models', 'ai-models', 'AI Models', { corrections: false }),
  obs('research-publications', 'research-publications', 'Research Publications', { corrections: false }),
  // owner decision of 1 Dec 2026 (observatories are products): the dated developments every observatory follows
  obs('observatory-developments', 'observatory-developments', 'Developments', { corrections: false }),
  // step 2 (1 Dec 2026, docs/OBSERVATORIES.md §29–§30): the AI Risk and AI Socioeconomic trackers' own items
  obs('ai-risk-register', 'ai-risk-register', 'AI Risk Register', { corrections: false }),
  obs('ai-security-incidents', 'ai-security-incidents', 'AI Security Incidents', { corrections: false }),
  obs('ai-risk-assessments', 'ai-risk-assessments', 'AI Risk Assessments', { corrections: false }),
  obs('socioeconomic-evidence', 'socioeconomic-evidence', 'Socioeconomic Evidence', { corrections: false }),
  obs('socioeconomic-indicators', 'socioeconomic-indicators', 'Socioeconomic Indicators', { corrections: false }),
  obs('public-opinion-ai', 'public-opinion-ai', 'Public Opinion on AI', { corrections: false }),
  // … and the six intelligence observatories: views over the databases (kind "lens"; their records are published by their
  // own databases, so they have no held records, no fields of their own and no monthly approval of their own)
  ...[['frontier-ai-observatory', 'frontier-ai', 'Frontier AI & Models'], ['ai-safety-observatory', 'ai-safety', 'AI Safety & Alignment'], ['ai-risk-observatory', 'ai-risk', 'AI Risk Intelligence'],
    ['ai-geopolitics-observatory', 'ai-geopolitics', 'AI Geopolitics & Strategy'], ['ai-socioeconomic-observatory', 'ai-socioeconomic', 'AI Socioeconomic Impact'], ['ai-research-observatory', 'ai-research', 'AI Research Intelligence']]
    .map(([id, slug, label]) => ({ id, key: slug, slug, label, area: 'observatories', records: `#/intel-observatory/${slug}`, recordsLabel: 'Trackers', kind: 'lens', held: false, monthly: false, fields: false, corrections: false })),
];
export const databaseById = (id) => DATABASES.find((d) => d.id === id) ?? null;

/**
 * The sub-sections (tabs) of one database, ALWAYS in this order (owner, 25 Nov 2026: "separate sections for each
 * dataset, approvals, updates, rejections"): Overview · Approvals · Updates · Rejected & withdrawn · Records · Sources ·
 * Fields & visibility · Texts & settings · Downloads. As section tabs: t(href, label, area, cap?, need?) — `need`:
 * further areas, all required. The Bias Registry (reports from people, not a records database) has its own list below.
 */
export function workspaceTabs(d, t) {
  if (d.kind === 'registry') return REGISTRY_TABS.map(([k, label]) => t(k ? `#/db/${d.id}/${k}` : `#/db/${d.id}`, label, k ? 'reports' : 'datasets', null, k ? [] : ['reports']));
  const need = [d.area];
  return [
    t(`#/db/${d.id}`, 'Overview', 'datasets', null, need),
    t(`#/db/${d.id}/approvals`, 'Approvals', 'datasets', null, need),
    t(`#/db/${d.id}/updates`, 'Updates', 'datasets', null, need),
    t(`#/db/${d.id}/rejected`, 'Rejected & withdrawn', 'datasets', null, need),
    t(d.records, d.recordsLabel, d.area, d.key === 'governance' ? 'observatories:approve_indicators' : null),
    t(`#/db/${d.id}/sources`, 'Sources', 'sources', null, need),
    d.fields && t(`#/db/${d.id}/fields`, 'Fields & visibility', 'datasets', null, need),
    t(`#/db/${d.id}/settings`, 'Texts & settings', 'datasets', null, need),
    t(`#/db/${d.id}/downloads`, 'Downloads', 'datasets', null, need),
  ].filter(Boolean);
}
/** The Bias Registry's sections: [tab, label]; '' is the Overview. Its case screens are reused (pages/Reports.jsx …). */
export const REGISTRY_TABS = [['', 'Overview'], ['incoming', 'Incoming reports'], ['review', 'In review'], ['approved', 'Approved for public statistics'],
  ['closed', 'Rejected / closed'], ['messages', 'Messages with reporters'], ['public', 'Public summary preview']];
/** Old workspace tab addresses → the new ones (kept working). */
export const OLD_TABS = { held: 'approvals?kind=held', monthly: 'updates', corrections: 'approvals?kind=correction' };
