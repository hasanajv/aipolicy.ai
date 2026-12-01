// The databases that have their own workspace in the menu (owner, 25 Nov 2026: "space to manage separately each
// feature, each database separately"; docs/ADMIN-CONTROL-CENTRE.md §12). One entry per database: the menu item it
// belongs to (sections.jsx), the area its records need (api/src/admin/permissions.ts), where its records are managed
// (the existing screen, reused as the workspace's Records tab) and which workspace tabs apply.
//   held     records held by a source check exist only for the observatories and Governance (pub_holds, migration 257)
//   monthly  the monthly update reads it (approval per database for the gated ones, docs/MONTHLY-UPDATE.md §4c)
//   fields   the completeness rule registers its fields (GET /datasets/fields)
//   corrections  correction requests may concern its records (modules/corrections/subjects.ts)
//
// DERIVED from the Target Registry (api/src/modules/targets/registry.ts; technical backbone review of 1 Dec 2026, §2.1): one
// entry per registry target that has an admin workspace, in registry order. Add a database or tracker there, not here.
import { ADMIN_WORKSPACES } from '../../api/src/modules/targets/registry.ts';

export const DATABASES = ADMIN_WORKSPACES.map((w) => ({ ...w }));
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
