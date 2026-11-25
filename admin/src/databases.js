// The databases that have their own workspace in the menu (owner, 25 Nov 2026: "space to manage separately each
// feature, each database separately"; docs/ADMIN-CONTROL-CENTRE.md §12). One entry per database: the menu item it
// belongs to (sections.jsx), the area its records need (api/src/admin/permissions.ts), where its records are managed
// (the existing screen, reused as the workspace's Records tab) and which workspace tabs apply.
//   held     records held by a source check exist only for the observatories and Governance (pub_holds, migration 257)
//   monthly  the monthly update reads it (approval per database for the gated ones, docs/MONTHLY-UPDATE.md §4c)
//   fields   the completeness rule registers its fields (GET /datasets/fields)
//   corrections  correction requests may concern its records (modules/corrections/subjects.ts)
// The AI Procurement & Vendor Database is retired (migration 256): it has no menu item; its screens stay reachable from
// Sources & data → All observatories, and it returns here when the owner re-enables it.
const obs = (id, key, label, extra = {}) => ({ id, key, label, area: 'observatories', records: `#/observatory/${id}`, recordsLabel: 'Records', kind: 'observatory', held: true, monthly: true, fields: true, corrections: true, ...extra });

export const DATABASES = [
  { id: 'bias-registry', key: 'registry', label: 'Bias Registry', area: 'reports', records: '#/reports', recordsLabel: 'Case queue', kind: 'registry', held: false, monthly: false, fields: false, corrections: false },
  { id: 'incident-map', key: 'incidents', label: 'Incident Map', area: 'incidents', records: '#/incident-map/cases', recordsLabel: 'Cases', kind: 'native', held: false, monthly: true, fields: true, corrections: true },
  obs('evaluations', 'evaluations', 'Evaluations'),
  obs('accountability', 'accountability', 'Accountability & Remedy'),
  { id: 'law-and-standards', key: 'law', label: 'Law & Standards', area: 'hub', records: '#/hub/records', recordsLabel: 'Records', kind: 'native', held: false, monthly: true, fields: true, corrections: true },
  { id: 'algorithm-register', key: 'register', label: 'Algorithm Register', area: 'hub', records: '#/hub/register', recordsLabel: 'Entries and refresh', kind: 'native', held: false, monthly: true, fields: true, corrections: true },
  obs('enforcement', 'enforcement', 'Enforcement & Litigation'),
  obs('procurement', 'procurement', 'Procurement & Vendors', { retired: true }),
  obs('impact-assessments', 'impact', 'Impact Assessments'),
  obs('standards-implementation', 'standards', 'Standards Implementation'),
  { id: 'governance-implementation', key: 'governance', label: 'Governance Implementation', area: 'observatories', records: '#/governance', recordsLabel: 'Indicators and values', kind: 'governance', held: true, monthly: true, fields: true, corrections: true },
];
export const databaseById = (id) => DATABASES.find((d) => d.id === id) ?? null;

/** The workspace tabs of one database, as section tabs: [href, label, area, cap?, need?]. `need`: further areas, all required. */
export function workspaceTabs(d, t) {
  const need = [d.area];
  return [
    t(`#/db/${d.id}`, 'Overview', 'datasets', null, need),
    t(d.records, d.recordsLabel, d.area, d.key === 'governance' ? 'observatories:approve_indicators' : null),
    d.held && t(`#/db/${d.id}/held`, 'Held for review', 'observatories', null, need),
    d.monthly && t(`#/db/${d.id}/monthly`, 'Monthly updates', 'datasets', null, need),
    d.kind !== 'registry' && t(`#/db/${d.id}/sources`, 'Sources', 'sources', null, need),
    d.fields && t(`#/db/${d.id}/fields`, 'Fields & visibility', 'datasets', null, need),
    d.corrections && t(`#/db/${d.id}/corrections`, 'Corrections', 'dashboard', null, need),
    t(`#/db/${d.id}/downloads`, 'Downloads', 'datasets', null, need),
    t(`#/db/${d.id}/settings`, 'Texts & settings', 'datasets', null, need),
  ].filter(Boolean);
}
