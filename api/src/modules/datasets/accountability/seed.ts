// First CANDIDATES of the AI Accountability & Remedy Observatory from what the platform already holds and from official
// pages checked by hand (M3.22). Two written rules, no AI; a second run creates nothing new and never changes a candidate a
// person has touched.
//
// 1. Institution pages (sources.ts INSTITUTION_PAGES): the complaint or help pages of data protection authorities, ombuds
//    institutions and equality bodies — most of them institutions the platform already registers as sources or names as
//    authorities in Enforcement records — each checked with one request on 23 Nov 2026. A candidate holds the institution
//    as the page names it (with the page as its source), the kind of mechanism read from the page title ("page title" until
//    a person confirms it), and the PRACTICAL availability "procedure documented by the institution" with the page as its
//    source and the date of the check — the page is the institution's own; it is not evidence that the route works well.
//    A page whose text could not be read (rendered by a script) gives "not assessed". Never filled: the legal basis, who may
//    use the route, time limits, costs, outcomes, languages, accessibility, evidence of use.
// 2. Law & Standards records (legal instruments in force, adopted or partially applicable, published, with an official
//    address) whose summary NAMES a right to an explanation, human review or intervention, contestation, objection, opt-out,
//    access, a complaint, recourse or redress (written keyword rules). One candidate per record and kind. The legal basis is
//    "named, not yet quoted" with the record's official address as its source — our record's summary is AI-assisted research
//    and is never the legal basis: it is written in the review note for the person, who quotes the provision from the
//    official text. Each candidate carries a PROPOSED HAS_LEGAL_BASIS link to the record (two signals: the record is the
//    candidate's origin, and its official address is the legal-basis source); a person confirms it.
// Reads the Law & Standards Database and the entity registry in SQL only (module rule R1).
import type { Db } from '../../../db.js';
import { createRecord, type Actor } from '../../observatory/store.js';
import type { ObsSource } from '../../observatory/types.js';
import { ACCOUNTABILITY, TYPE } from './definition.js';
import { INSTITUTION_PAGES, PAGES_CHECKED_ON } from './sources.js';

export const PAGE_ACTOR: Actor = { name: 'accountability seed (official institution pages)', kind: 'system' };
export const LAW_ACTOR: Actor = { name: 'accountability seed (from the Law & Standards Database)', kind: 'system' };

/** The institution's entity, where exactly one canonical entity of an authority kind has the same folded name in the country. */
async function entityOf(db: Db, names: string[], country: string) {
  const r = (await db.query<{ id: string }>(`SELECT DISTINCT coalesce(e.merged_into, e.id) AS id FROM ent_entities e
    WHERE e.status NOT IN ('merged','rejected') AND e.type IN ('AUTH','INST','DEPT','ORG') AND (e.country = $2 OR e.country IS NULL)
      AND aip_fold(btrim(e.name)) = ANY (SELECT aip_fold(btrim(x)) FROM unnest($1::text[]) x)`, [names, country])).rows;
  return r.length === 1 ? r[0]!.id : null;
}

export async function seedFromInstitutionPages(db: Db) {
  const stats = { pages: INSTITUTION_PAGES.length, created: 0, existing: 0, documented: 0, not_assessed: 0, with_entity: 0, failed: [] as { key: string; error: string }[] };
  for (const p of INSTITUTION_PAGES) {
    const key = `institution-page:${p.key}`;
    if ((await db.query(`SELECT 1 FROM obs_records WHERE key = $1`, [key])).rows.length) { stats.existing++; continue; }
    const readable = !p.note?.includes('rendered by a script');
    const entity = await entityOf(db, [p.institution, ...p.aliases], p.country);
    const sources: ObsSource[] = [{ url: p.url, title: p.title, publisher: p.institution, source_type: 'institution_page', role: 'establishes_status', date: PAGES_CHECKED_ON, language: p.language,
      supports: 'the institution and the route it documents', source_id: p.sourceId, origin: 'seed:institution-page' }];
    const note = [
      `Candidate from the official page of ${p.institution} (${p.url}), checked with one request on ${PAGES_CHECKED_ON}: ${readable ? `it answered with the title “${p.title}”` : 'the address answered, but its text is rendered by a script and was not read'}. Licence of the page: ${p.licence}.`,
      p.note ?? '',
      'The kind of mechanism was read from the page title: confirm it. Record the legal basis the page or the law names (quoted from the official text, with its address), and, each quoted with its source or marked not stated: who may use the route, the procedure, time limits, costs, human review, appeal rights, possible outcomes, languages and accessibility.',
      readable ? 'The practical availability is "procedure documented by the institution": the page is the institution’s own description, not evidence that the route works well. Evidence of use (complaints received, decisions) only from a source with its period, such as an annual report.'
        : 'The practical availability stays "not assessed" until a person has read the page.',
      'Confirm or reject the proposed links to Enforcement records and Incident Map cases.',
    ].filter(Boolean).join(' ');
    try {
      const r = await createRecord(db, ACCOUNTABILITY, {
        key, origin: 'seed:institution-page', origin_ref: p.key,
        methodNote: `from the official page of ${p.institution} (address checked on ${PAGES_CHECKED_ON}); not yet reviewed for the observatory`,
        fields: {
          title: `${p.institution} — ${TYPE[p.type]?.label ?? 'mechanism'}`.slice(0, 300), country: p.country,
          mechanism_type: p.type, type_basis: 'page_title',
          institution_status: 'named', institution_name: p.institution, institution_entity_id: entity, institution_kind: p.kind, institution_source: p.url,
          ...(readable ? { practical_status: 'documented_procedure', practical_text: `Official page titled “${p.title}”.`, practical_source: p.url, practical_checked_on: PAGES_CHECKED_ON } : { practical_status: 'not_assessed' }),
          guidance_url: p.url, guidance_language: p.language,
          status_as_of: PAGES_CHECKED_ON, review_note: note,
          selection_basis: `institution page: written list of official complaint and help pages, checked on ${PAGES_CHECKED_ON} (${p.sourceId})`,
        },
        seedMatch: { institution_entity_id: 'same_name' },
        sources,
      }, PAGE_ACTOR);
      if (r.created) { stats.created++; if (readable) stats.documented++; else stats.not_assessed++; if (entity) stats.with_entity++; } else stats.existing++;
    } catch (e) { stats.failed.push({ key: p.key, error: (e as Error).message.slice(0, 200) }); }
  }
  return stats;
}

/** Written keyword rules on a Law & Standards summary: the kinds of mechanism it NAMES (each match one candidate). */
export const LAW_RULES: [RegExp, string][] = [
  [/\b(explain|explanations?)\b/i, 'right_to_explanation'],
  [/\bhuman (review|intervention|reconsideration)\b/i, 'human_review'],
  [/\b(contest|object to)\b/i, 'contest_or_object'],
  [/\bopt[- ]?out\b/i, 'opt_out'],
  [/\b(access (and correction )?rights?|access and correction|right of access)\b/i, 'access_to_information'],
  [/\b(lodge|file) a complaint\b/i, 'administrative_complaint'],
  [/\b(recourse|redress)\b/i, 'other'],
];
export const kindsNamed = (summary: string) => [...new Set(LAW_RULES.filter(([re]) => re.test(summary)).map(([, k]) => k))];

export async function seedFromLawRecords(db: Db) {
  const rows = (await db.query<any>(`SELECT r.id::text AS id, r.title, r.country, r.status, r.summary, r.official_url, r.updated_at FROM intel_records r
    WHERE r.deleted_at IS NULL AND r.merged_into IS NULL AND r.state = 'published' AND r.kind IN ('legal','agreement') AND r.status IN ('in_force','adopted','partially_applicable')
      AND r.official_url ~ '^https?://' AND r.summary IS NOT NULL ORDER BY r.id`)).rows;
  const stats = { considered: rows.length, records: 0, created: 0, existing: 0, by_type: {} as Record<string, number>, failed: [] as { id: string; error: string }[] };
  for (const l of rows) {
    const kinds = kindsNamed(String(l.summary));
    if (!kinds.length) continue;
    stats.records++;
    for (const k of kinds) {
      const key = `law-and-standards:${l.id}:${k}`;
      if ((await db.query(`SELECT 1 FROM obs_records WHERE key = $1`, [key])).rows.length) { stats.existing++; continue; }
      const country = /^[A-Z]{2,3}$/.test(l.country ?? '') ? l.country : null;
      const sources: ObsSource[] = [{ url: l.official_url, title: `${l.title} — official address`, source_type: 'official_legal_text', role: 'establishes_status', supports: 'the law that names the mechanism', origin: 'seed:law-and-standards' }];
      const note = [
        `Candidate from Law & Standards record ${l.id} (“${l.title}”). Its summary — AI-assisted research, not the law — says: “${String(l.summary).slice(0, 600)}”. A written keyword rule read “${TYPE[k]?.label ?? k}” from it.`,
        'The legal basis is only NAMED: read the official text at the address cited, quote the provision (article or section, with its text) and correct the kind of mechanism; reject the candidate if the law does not provide it.',
        'A right in law is not evidence that it is available or effective in practice: the practical availability stays "not assessed" until another source (an official guidance page, an annual report with its period) shows it.',
        'Record, each quoted with its source or marked not stated: who may use it, the procedure, time limits, costs, human review, appeal rights and possible outcomes. Confirm the link to the Law & Standards record.',
      ].join(' ');
      try {
        const r = await createRecord(db, ACCOUNTABILITY, {
          key, origin: 'seed:law-and-standards', origin_ref: l.id,
          methodNote: `named in the summary of Law & Standards record ${l.id} (keyword rule); not yet reviewed for the observatory`,
          fields: {
            title: `${l.title} — ${TYPE[k]?.label ?? 'mechanism'} (named in the Law & Standards Database)`.slice(0, 300), country,
            mechanism_type: k, type_basis: 'keyword_rule', institution_status: 'not_stated', institution_kind: 'not_named',
            legal_basis_status: 'named', legal_basis_instrument: String(l.title).slice(0, 400), legal_basis_source: l.official_url,
            status_as_of: l.updated_at ? new Date(l.updated_at).toISOString().slice(0, 10) : null, review_note: note,
            selection_basis: `Law & Standards seed: the record's summary names "${k}" (keyword rule)`,
          },
          sources,
          links: [{ target_type: 'intel_records', target_id: l.id, relation: 'HAS_LEGAL_BASIS', basis: 'seed_origin', state: 'proposed',
            note: 'Two signals: the Law & Standards record is the origin of this candidate and its official address is the legal-basis source. Proposed until a person confirms it.' }],
        }, LAW_ACTOR);
        if (r.created) { stats.created++; stats.by_type[k] = (stats.by_type[k] ?? 0) + 1; } else stats.existing++;
      } catch (e) { stats.failed.push({ id: l.id, error: (e as Error).message.slice(0, 200) }); }
    }
  }
  return stats;
}
