// What the office lookup shows (Monday prompt of 7 Dec 2026, Phase 9 A.2; docs/OFFICE-LOOKUP.md §3). Read-only.
//
// Every statement comes from a published record with its source:
//   * systems: the Global Algorithm Register's live, visible entries of the office, with the PUBLIC coding only (a
//     keyword-rule code is withheld until a person checks it: WITHHELD_RULE); no text rewritten by AI;
//   * rights and where to complain: PUBLISHED Where to turn routes of that country and that level of government only;
//     national routes are not applied to regional or local offices of a federal country (their own region's routes are);
//   * the coverage note: which registers and levels our sources cover; a "does not publish" claim only with a dated check;
//   * letter templates: only those live (both checks passed).
// No rating, score, ranking or judging word: every office page has the same template, lists are alphabetical.
import type { Db } from '../../db.js';
import { PUBLIC_COLS, PUBLIC_JOIN, withPublicCoding } from '../../algorithms/public-coding.js';
import { LEVELS, POLICY_AREAS, AUTOMATION_LEVELS, STATUSES, WITHHELD_RULE, labelOf } from '../../algorithms/constants.js';
import { countryLabel } from './build.js';

/** Countries where national rules do not reach regional and local offices by default (each level has its own law). */
export const FEDERAL = new Set(['AR', 'AT', 'AU', 'BA', 'BE', 'BR', 'CA', 'CH', 'DE', 'ES', 'IN', 'IT', 'MX', 'MY', 'NG', 'PK', 'US']);
export const EU = new Set(['AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IE', 'IT', 'LV', 'LT', 'LU', 'MT', 'NL', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE']);

export interface OfficeRow { id: string; jurisdiction: string; level: string; region: string; name: string; names: { name: string; language: string | null; systems: number }[];
  abbreviations: string[]; parent: string | null; website: string | null; contact_page: string | null; body_type: string | null; systems: number; withdrawn: number;
  sources: string[]; first_seen: string | null; built_at: string; gone_at: string | null }

const OFFICE_COLS = `id, jurisdiction, level, region, name, names, abbreviations, parent, website, contact_page, body_type, systems, withdrawn, sources, first_seen, built_at::text AS built_at, gone_at::text AS gone_at`;

/** The index the website searches (in the reader's browser): offices with a live system, nothing else. */
export async function officeIndex(db: Db) {
  const rows = (await db.query<OfficeRow>(`SELECT ${OFFICE_COLS} FROM ofl_bodies WHERE gone_at IS NULL AND systems > 0 ORDER BY jurisdiction, level, region, lower(name)`)).rows;
  return rows.map((r) => ({ id: r.id, jurisdiction: r.jurisdiction, country_name: countryLabel(r.jurisdiction), level: r.level, level_label: labelOf(LEVELS, r.level), region: r.region,
    name: r.name, names: r.names.map((n) => n.name), abbreviations: r.abbreviations, parent: r.parent, systems: r.systems }));
}

/** Which Where to turn routes apply to an office: its country, and its level of government (see FEDERAL). */
export async function routesFor(db: Db, o: { jurisdiction: string; level: string; region: string }) {
  const rows = (await db.query<Record<string, any>>(`SELECT o.id, o.title, o.country, o.approval_basis, x.subnational_unit, x.authority_name, x.authority_name_original, x.authority_website, x.authority_type,
      x.what_it_covers, x.legal_basis_right, x.legal_basis_law, x.legal_basis_article, x.legal_basis_quote, x.channel, x.complaint_page_url, x.languages_accepted, x.cost,
      x.deadline_to_complain, x.lawyer_needed, x.date_retrieved
    FROM obs_records o JOIN wtt_routes x ON x.id = o.id
    WHERE o.dataset = 'where-to-turn' AND o.state = 'published' AND (o.country = $1 OR ($1 = 'EU' AND o.country = 'EU'))
    ORDER BY lower(coalesce(x.authority_name, o.title)), o.id`, [o.jurisdiction])).rows;
  const regionKey = o.region.trim().toLowerCase();
  const national = (r: any) => !String(r.subnational_unit ?? '').trim();
  const sameRegion = (r: any) => !!regionKey && String(r.subnational_unit ?? '').trim().toLowerCase() === regionKey;
  const local = ['regional', 'local'].includes(o.level);
  const apply = rows.filter((r) => (local ? sameRegion(r) || (national(r) && !FEDERAL.has(o.jurisdiction)) : national(r)));
  const view = (r: any) => ({
    id: r.id, authority: r.authority_name ?? r.title, authority_original: r.authority_name_original, authority_type: r.authority_type, website: r.authority_website,
    covers: r.what_it_covers, right: r.legal_basis_right, law: r.legal_basis_law, article: r.legal_basis_article, quote: r.legal_basis_quote,
    channel: r.channel, complaint_page: r.complaint_page_url, languages: r.languages_accepted, cost: r.cost, deadline: r.deadline_to_complain, lawyer: r.lawyer_needed,
    region: r.subnational_unit || null, checked_on: r.date_retrieved, reviewed_by_person: r.approval_basis === 'person',
  });
  // the national data protection authority, for the "not yet checked" message (only when Where to turn has it)
  const dpa = rows.find((r) => national(r) && r.authority_type === 'data_protection');
  return { routes: apply.map(view), dpa: apply.length ? null : dpa ? { authority: dpa.authority_name ?? dpa.title, website: dpa.authority_website ?? dpa.complaint_page_url, id: dpa.id } : null,
    rule: local && FEDERAL.has(o.jurisdiction) ? 'regional' : local ? 'national_applies' : 'national' };
}

/** The coverage note of a country: computed registers and levels, plus a person's factual note and dated checks. */
export async function coverageFor(db: Db, jurisdiction: string) {
  const r = (await db.query<{ levels: string[]; sources: { id: string; name: string; url: string | null }[]; note: string | null; checks: { claim: string; url: string; checked_on: string }[]; updated_at: string }>(
    `SELECT levels, sources, note, checks, updated_at::text AS updated_at FROM ofl_coverage WHERE jurisdiction = $1`, [jurisdiction])).rows[0];
  if (!r) return null;
  const covered = r.levels.filter((l) => l !== 'other_public');
  const missing = ['national', 'regional', 'local'].filter((l) => !covered.includes(l));
  return {
    levels: covered.map((l) => ({ level: l, label: labelOf(LEVELS, l) })),
    // a level with no register in our sources: "does not publish" only with a dated check of an official site
    not_covered: missing.map((l) => {
      const check = (r.checks ?? []).find((c) => c.claim === `no_list:${l}`);
      return { level: l, label: labelOf(LEVELS, l), text: check ? 'checked_no_list' : 'no_list_found_in_sources', check: check ?? null };
    }),
    sources: [...r.sources].sort((a, b) => a.name.localeCompare(b.name)), note: r.note, updated: r.updated_at.slice(0, 10),
  };
}

/** Live letter templates for an office (by country, level and region). */
export async function templatesFor(db: Db, o: { jurisdiction: string; level: string; region: string }) {
  const rows = (await db.query<Record<string, any>>(`SELECT id, jurisdictions, levels, regions, law, articles, law_url, version_date, languages, check_law, check_translation
    FROM ofl_letter_templates WHERE status = 'live' AND $1 = ANY(jurisdictions) ORDER BY id`, [o.jurisdiction])).rows;
  const region = o.region.trim().toLowerCase();
  // a template is offered only where it has a version in an official language of that country (the English reading aid
  // alone is never enough: "send the official-language version")
  const officialHere = (l: any) => (l.official_in ?? []).includes(o.jurisdiction);
  return rows.filter((t) => (!t.levels.length || t.levels.includes(o.level)) && (!t.regions.length || t.regions.map((x: string) => x.toLowerCase()).includes(region))
      && (t.languages ?? []).some(officialHere))
    .map((t) => ({ id: t.id, law: t.law, articles: t.articles, law_url: t.law_url, version_date: t.version_date,
      languages: (t.languages ?? []).filter((l: any) => officialHere(l) || l.lang === 'en').map((l: any) => ({ lang: l.lang, official: officialHere(l), sentences: l.sentences })),
      checked_on: t.check_law?.date ?? null, translation_checked_on: t.check_translation?.date ?? null }));
}

/** One office page: the office, its published systems, rights, routes, coverage and the letter. */
export async function officeDetail(db: Db, id: string) {
  const o = (await db.query<OfficeRow>(`SELECT ${OFFICE_COLS} FROM ofl_bodies WHERE id = $1`, [id])).rows[0];
  if (!o) return null;
  const forms = o.names.map((n) => n.name);
  const systems = (await db.query<Record<string, any>>(`SELECT s.id, s.name_original, s.name_en, s.description_original, s.status, s.entry_url, s.retrieved_at::text AS retrieved_at, s.first_seen,
      s.withdrawn_at::text AS withdrawn_at, src.name AS source_name, src.url AS source_url, ${PUBLIC_COLS}
    FROM algo_systems s ${PUBLIC_JOIN} JOIN algo_sources src ON src.id = s.source_id
    WHERE s.hidden_at IS NULL AND s.jurisdiction = $1 AND s.level = $2 AND coalesce(btrim(s.subnational_unit), '') = $3 AND btrim(s.public_body) = ANY($4::text[])
    ORDER BY (s.withdrawn_at IS NOT NULL), lower(s.name_original), s.id`, [o.jurisdiction, o.level, o.region, forms])).rows.map(withPublicCoding);
  const [rights, coverage, templates] = await Promise.all([routesFor(db, o), coverageFor(db, o.jurisdiction), templatesFor(db, o)]);
  return {
    office: { id: o.id, name: o.name, names: o.names, abbreviations: o.abbreviations, parent: o.parent, website: o.website, contact_page: o.contact_page,
      jurisdiction: o.jurisdiction, country_name: countryLabel(o.jurisdiction), level: o.level, level_label: labelOf(LEVELS, o.level), region: o.region || null,
      systems: o.systems, withdrawn: o.withdrawn, gone: !!o.gone_at, built: o.built_at.slice(0, 10) },
    systems: systems.map((s) => ({
      id: s.id, name: s.name_original, name_en: s.name_en && s.name_en !== s.name_original ? s.name_en : null, description: s.description_original,
      policy_area: s.policy_area ? { code: s.policy_area, label: labelOf(POLICY_AREAS, s.policy_area) } : null,
      role_in_decisions: s.automation_level ? { code: s.automation_level, label: labelOf(AUTOMATION_LEVELS, s.automation_level) } : null,
      status: labelOf(STATUSES, s.status), source: s.source_name, source_url: s.source_url, entry_url: s.entry_url, last_checked: (s.retrieved_at ?? '').slice(0, 10),
      added: s.first_seen, withdrawn: s.withdrawn_at ? s.withdrawn_at.slice(0, 10) : null,
    })),
    withheld_rule: WITHHELD_RULE,
    rights, coverage, templates,
    how_we_know: {
      systems: { from: 'Global Algorithm Register', date: o.built_at.slice(0, 10) },
      rights: { from: 'Where to turn', date: rights.routes.map((r) => r.checked_on).filter(Boolean).sort().pop() ?? null },
      letter: templates.length ? { from: templates.map((t) => `${t.law}, ${t.articles}`).join('; '), date: templates.map((t) => t.checked_on).filter(Boolean).sort().pop() ?? null } : null,
    },
  };
}

/** Browse: countries → levels → regions with office counts (alphabetical; levels in a fixed order). */
export async function browseCountries(db: Db) {
  const rows = (await db.query<{ jurisdiction: string; level: string; region: string; offices: number; systems: number }>(
    `SELECT jurisdiction, level, region, count(*)::int AS offices, sum(systems)::int AS systems FROM ofl_bodies WHERE gone_at IS NULL AND systems > 0 GROUP BY 1, 2, 3`)).rows;
  const by = new Map<string, { code: string; name: string; offices: number; systems: number; levels: Map<string, { level: string; label: string; offices: number; regions: { region: string; offices: number }[] }> }>();
  for (const r of rows) {
    let c = by.get(r.jurisdiction);
    if (!c) by.set(r.jurisdiction, c = { code: r.jurisdiction, name: countryLabel(r.jurisdiction), offices: 0, systems: 0, levels: new Map() });
    c.offices += r.offices; c.systems += r.systems;
    let l = c.levels.get(r.level);
    if (!l) c.levels.set(r.level, l = { level: r.level, label: labelOf(LEVELS, r.level) ?? r.level, offices: 0, regions: [] });
    l!.offices += r.offices;
    l!.regions.push({ region: r.region, offices: r.offices });
  }
  const order = ['supranational', 'national', 'regional', 'local', 'other_public'];
  return [...by.values()].sort((a, b) => a.name.localeCompare(b.name)).map((c) => ({ ...c,
    levels: [...c.levels.values()].sort((a, b) => order.indexOf(a.level) - order.indexOf(b.level)).map((l) => ({ ...l, regions: l.regions.sort((a, b) => a.region.localeCompare(b.region)) })) }));
}
