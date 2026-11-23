// First CANDIDATES of the Standards Implementation Tracker from our own data, where the evidence already exists (M3.18).
// Two written rules, no AI:
//
// 1. Official acts already retrieved for Law & Standards records (the document store, doc_documents / doc_passages): an EU
//    Official Journal act (EUR-Lex ELI or OJ L address) whose own text says that the reference of a harmonised standard
//    "is hereby published in the Official Journal", and whose Annex passages list a European standard reference with its
//    year ("EN 18286:2026 Artificial intelligence – …"). One candidate per act and standard. What the act itself states is
//    filled, with the act as the source: the official reference (the act's own title), the harmonised-standard reference
//    published, the version (the year in the reference), the European Commission as the body that issues the act (its
//    title names it), and the sentence quoted. Nothing else: no claim that anyone applies or complies with the standard.
//    The link to the Law & Standards record of the law the act supports is proposed by links.ts (two signals).
// 2. Algorithm Register entries (not withdrawn, not hidden) whose own text names a standard of the written catalogue
//    (catalogue.ts) — "designed to WCAG 2.2 AA", "risk measurement procedure: Norma EN ISO 14971", "… align with … NIST AI
//    RMF 1.0". One candidate per entry, standard and stated version. What a candidate holds: the standard as the entry
//    writes it, the version only where the entry states it with the reference (then the catalogue version), the entry's
//    sentence quoted, the organisation and system as the entry names them, the kind "use stated by a public body" by
//    keyword rule. NEVER a claim, NEVER an adopting body: an entry may report a supplier's statement, a plan or a
//    requirement, so a person reads the entry and records who states what. A proposed link to the entry (seed origin).
// A second run creates nothing new and never changes a candidate a person has touched. Reads other datasets in SQL only
// (module rule R1).
import type { Db } from '../../../db.js';
import { createRecord, type Actor } from '../../observatory/store.js';
import type { ObsSource } from '../../observatory/types.js';
import { STANDARDS_IMPLEMENTATION } from './definition.js';
import { matchStandards, ojActKey, CATALOGUE } from './catalogue.js';

export const SEED_ACTOR: Actor = { name: 'standards seed (from our own data)', kind: 'system' };
const EMAIL = /[\w.+-]+@[\w-]+(\.[\w-]+)+/g;
const fold = (s: string) => s.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

/** The act's own words that publish a harmonised-standard reference. */
export const HARMONISED_SENTENCE = /\breferences?\s+of\s+the\s+harmoni[sz]ed\s+standards?\b[\s\S]{0,300}?\b(is|are)\s+hereby\s+published\s+in\s+the\s+Official\s+Journal/i;
/** An Annex line: a European standard reference with its year, followed by its title. */
export const EN_REFERENCE = /^((?:EN|EN\s+ISO|EN\s+IEC|EN\s+ISO\/IEC|CEN\/TS|CEN\/CLC\/TS|CLC\/TS)\s?\d{3,5}(?:-\d+)*:(\d{4}))(?:\/A\d+:\d{4})?\s+(.{5,400})$/;
/** The act's own title. */
export const ACT_TITLE = /^(Commission\s+(?:Implementing\s+|Delegated\s+)?(?:Decision|Regulation)\s+\(EU\)\s+(\d{4})\/(\d+))\b(.*)$/i;
const MONTHS: Record<string, string> = { january: '01', february: '02', march: '03', april: '04', may: '05', june: '06', july: '07', august: '08', september: '09', october: '10', november: '11', december: '12' };
/** "of 12 October 2026" → 2026-10-12 (the date the act states for itself). */
export function actDate(title: string): string | null {
  const m = /\bof\s+(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})\b/.exec(title);
  const mm = m && MONTHS[m[2]!.toLowerCase()];
  return m && mm ? `${m[3]}-${mm}-${m[1]!.padStart(2, '0')}` : null;
}

export interface OjCandidate { reference: string; version: string; title: string; act: string; actTitle: string; sentence: string; decided: string | null }
/** The candidates one retrieved act gives (pure; exported for the tests). */
export function candidatesOfAct(passages: string[]): OjCandidate[] {
  const text = passages.map((p) => p.replace(/\s+/g, ' ').trim());
  const sentence = text.find((p) => HARMONISED_SENTENCE.test(p));
  const titleP = text.find((p) => ACT_TITLE.test(p));
  if (!sentence || !titleP) return [];
  const t = ACT_TITLE.exec(titleP)!;
  const out: OjCandidate[] = [];
  const seen = new Set<string>();
  for (const p of text) {
    const m = EN_REFERENCE.exec(p);
    if (!m || seen.has(m[1]!)) continue;
    seen.add(m[1]!);
    out.push({ reference: m[1]!.replace(/\s+/g, ' '), version: m[2]!, title: m[3]!.trim(), act: t[1]!.replace(/\s+/g, ' '), actTitle: titleP.slice(0, 1000), sentence: sentence.slice(0, 1500), decided: actDate(titleP) });
  }
  return out;
}

/** Candidates from Official Journal acts already in the document store. */
export async function seedFromOfficialActs(db: Db) {
  const docs = (await db.query<any>(`SELECT d.id::text AS id, d.url, d.title, d.last_retrieved_at FROM doc_documents d
    WHERE d.url ~* '^https://eur-lex\\.europa\\.eu/' AND EXISTS (SELECT 1 FROM doc_passages p WHERE p.document_id = d.id AND p.text ~* 'harmoni[sz]ed standard') ORDER BY d.url`)).rows;
  const stats = { documents: docs.length, acts: 0, created: 0, existing: 0, already_cited: 0, failed: [] as { url: string; error: string }[] };
  for (const d of docs) {
    const act = ojActKey(d.url);
    if (!act) continue;
    const passages = (await db.query<{ text: string }>(`SELECT text FROM doc_passages WHERE document_id = $1::uuid ORDER BY coalesce(char_start, 0), id`, [d.id])).rows.map((r) => r.text);
    const cands = candidatesOfAct(passages);
    if (!cands.length) continue;
    stats.acts++;
    const asOf = d.last_retrieved_at ? new Date(d.last_retrieved_at).toISOString().slice(0, 10) : null;
    for (const c of cands) {
      const key = `official-journal:${act}:${fold(c.reference)}`;
      if ((await db.query(`SELECT 1 FROM obs_records WHERE key = $1`, [key])).rows.length) { stats.existing++; continue; }
      const m = matchStandards(c.reference)[0];
      const row = m?.row && m.row.version === c.version ? m.row : null;
      const sources: ObsSource[] = [{ url: d.url, title: String(d.title ?? c.act).slice(0, 600), publisher: 'Official Journal of the European Union', source_type: 'official_journal', role: 'establishes_status',
        quote: c.sentence.slice(0, 1000), supports: 'the harmonised-standard reference published', origin: 'seed:official-journal' }];
      const note = [
        `Candidate from an Official Journal act already retrieved for a Law & Standards record (${d.url}). The act says: “${c.sentence.slice(0, 400)}” and its Annex lists “${c.reference} ${c.title.slice(0, 200)}”.`,
        'Check the act: the reference, the title of the standard, the date of publication in the Official Journal and any restriction listed in the Annex. The act publishes a reference; it is not a finding that any product or system complies, and the summary must not say so.',
        'Confirm or reject the proposed link to the Law & Standards record of the law the act supports, and to the record of the standard itself.',
      ].join(' ');
      try {
        const r = await createRecord(db, STANDARDS_IMPLEMENTATION, {
          key, origin: 'seed:official-journal', origin_ref: d.url,
          methodNote: `copied from the Official Journal act ${c.act} (document store; retrieved for Law & Standards); not yet reviewed for the tracker`,
          fields: {
            title: `EU Official Journal — reference of the harmonised standard ${c.reference} published (${c.act})`.slice(0, 300), country: 'EU',
            standard_reference: c.reference, standard_id: row?.id ?? null, standard_title: c.title.slice(0, 600), standard_body: row?.body ?? null,
            standard_kind: 'harmonised_standard', standard_scope: row?.standard_scope ?? null, version_status: 'stated', standard_version: c.version, version_source: d.url,
            text_access: row?.text_access ?? 'not_stated',
            evidence_type: 'legal_recognition', evidence_basis: 'stated_by_source', adoption_status: 'stated_referenced', recognition_kind: 'harmonised_reference_published',
            official_reference: c.actTitle, official_reference_url: d.url, official_reference_source: d.url,
            adopting_body_name: 'European Commission', adopting_body_kind: 'government', adopter_source: d.url, adopter_basis: 'stated_by_source',
            evidence_text: c.sentence, evidence_source: d.url,
            status_as_of: asOf, review_note: note,
            selection_basis: 'Official Journal seed: an act whose text publishes a harmonised-standard reference, with the reference and year in its Annex (written rules)',
          },
          sources,
          events: c.decided ? [{ date: c.decided, event_type: 'act_adopted', description: `${c.act} adopted (date as the act states it)`, source_index: 0 }] : [],
        }, SEED_ACTOR);
        if (r.created) stats.created++; else stats.existing++;
      } catch (e) { const x = e as Error & { extra?: { field?: string; message?: string } }; stats.failed.push({ url: d.url, error: `${x.message}${x.extra?.field ? ` (${x.extra.field}: ${x.extra.message ?? ''})` : ''}`.slice(0, 200) }); }
    }
  }
  return stats;
}

const FIELDS = ['description_original', 'impact_assessment_detail', 'human_oversight_original', 'legal_basis_original', 'notes'] as const;
/** A field split into the source's own sentences, list items and lines. */
const segments = (t: string) => t.split(/\s\|\s|\n|(?<=[.;!?])\s+(?=[A-Z(“"])/).map((s) => s.trim()).filter(Boolean);

export interface RegisterCandidate { family: string; reference: string; version: string | null; row: string | null; segment: string; field: string }
/** The candidates one register entry gives (pure; exported for the tests): one per standard family and stated version. */
export function candidatesOfEntry(a: Record<string, string | null>): RegisterCandidate[] {
  const out: RegisterCandidate[] = [];
  const seen = new Set<string>();
  for (const f of FIELDS) {
    for (const seg of segments(String(a[f] ?? ''))) {
      // addresses are not statements: "…/TR/WCAG22/" in a link names no standard
      for (const m of matchStandards(seg.replace(/https?:\/\/[^\s)\]]+/g, ' '))) {
        const k = `${m.family}:${m.version ?? ''}`;
        if (seen.has(k)) continue;
        seen.add(k);
        out.push({ family: m.family, reference: m.text, version: m.version, row: m.row?.id ?? null, segment: seg.replace(EMAIL, '[e-mail removed]').slice(0, 600), field: f });
      }
    }
  }
  // a family named with its version once and without it elsewhere in the same entry: the versioned statement is kept
  return out.filter((c) => c.version || !out.some((x) => x.family === c.family && x.version));
}

export async function seedFromAlgorithmRegister(db: Db) {
  const rows = (await db.query<any>(`SELECT a.id, a.source_id, a.entry_url, a.source_updated, a.retrieved_at, a.jurisdiction, a.subnational_unit, a.public_body, a.name_original, a.name_en,
      a.description_original, a.impact_assessment_detail, a.human_oversight_original, a.legal_basis_original, a.notes,
      (SELECT m.entity_id FROM ent_mentions m JOIN ent_entities e ON e.id = m.entity_id WHERE m.subject_type = 'algo_systems' AND m.subject_id = a.id AND m.field = 'public_body' AND m.gone_at IS NULL
         AND e.status NOT IN ('merged','rejected') AND e.type IN ('AUTH','INST','DEPT','ORG','CO') ORDER BY m.ordinal LIMIT 1) AS body_entity
    FROM algo_systems a WHERE a.withdrawn_at IS NULL AND a.hidden_at IS NULL
      AND concat_ws(' ', a.description_original, a.impact_assessment_detail, a.human_oversight_original, a.legal_basis_original, a.notes) ~* '(ISO|IEEE|NIST|Risk Management Framework|WCAG|EN ?18286|GB ?45438)'
    ORDER BY a.id`)).rows;
  const stats = { considered: rows.length, entries: 0, created: 0, existing: 0, version_stated: 0, by_family: {} as Record<string, number>, by_source: {} as Record<string, number>, failed: [] as { id: string; error: string }[] };
  for (const a of rows) {
    const cands = candidatesOfEntry(a);
    if (!cands.length) continue;
    stats.entries++;
    const name = String(a.name_en || a.name_original || '').trim();
    const short = name.length > 90 ? `${name.slice(0, 87).replace(/\s+\S*$/, '')}…` : name;
    const country = /^[A-Z]{2}$/.test(a.jurisdiction ?? '') ? a.jurisdiction : null;
    const asOf = String(a.source_updated ?? '').slice(0, 10) || (a.retrieved_at ? new Date(a.retrieved_at).toISOString().slice(0, 10) : null);
    for (const c of cands) {
      const key = `algorithm-register:${a.id}:${c.family}:${c.version ?? 'nv'}`;
      if ((await db.query(`SELECT 1 FROM obs_records WHERE key = $1`, [key])).rows.length) { stats.existing++; continue; }
      const row = c.row ? CATALOGUE.find((x) => x.id === c.row) ?? null : null;
      const fam = CATALOGUE.find((x) => x.family === c.family) ?? null;
      const sources: ObsSource[] = [{ url: a.entry_url, title: `Algorithm Register source entry: ${name}`.slice(0, 600), publisher: a.public_body, source_type: 'official_register', role: 'establishes_status', date: asOf,
        source_id: a.source_id, quote: c.segment.slice(0, 1000), supports: 'the entry names the standard', origin: 'seed:algorithm-register' }];
      const note = [
        `Candidate from Algorithm Register entry ${a.id} (${a.source_id}), field ${c.field}. The entry says: “${c.segment.slice(0, 400)}”.`,
        'Read the entry and record who states what, with the entry as the source: the public body stating that it uses the standard, a supplier’s statement reported by the entry, a requirement, a plan, a certification … — never assumed from the organisation the entry concerns. Reject the candidate if the entry does not make a statement about this standard and this system.',
        c.version ? `The entry states the version (${c.version}) with the reference${c.row ? '; the catalogue entry of that version is linked' : ' (no catalogue entry for that version yet)'}.` : 'The entry does not state the version with the reference: mark the version "not stated" unless the entry states it elsewhere.',
        'The kind "use stated by a public body" was assigned by a written rule: confirm it. Never write that the body or the system complies with the standard.',
      ].join(' ');
      try {
        const r = await createRecord(db, STANDARDS_IMPLEMENTATION, {
          key, origin: 'seed:algorithm-register', origin_ref: a.id,
          methodNote: `copied from Algorithm Register entry ${a.id} (its own text names a catalogue standard); not yet reviewed for the tracker`,
          fields: {
            title: `${a.public_body} — ${c.reference} named in the algorithm register entry for ${short || 'a system'}`.slice(0, 300), country, jurisdiction: a.subnational_unit ?? null,
            standard_reference: c.reference.slice(0, 300), standard_id: row?.id ?? null, standard_title: row?.title ?? null, standard_body: (row ?? fam)?.body ?? null,
            standard_kind: (row ?? fam)?.standard_kind ?? null, standard_scope: (row ?? fam)?.standard_scope ?? null, text_access: (row ?? fam)?.text_access ?? 'not_stated',
            version_status: c.version ? 'stated' : null, standard_version: c.version, version_source: c.version ? a.entry_url : null,
            evidence_type: 'public_sector_application', evidence_basis: 'keyword_rule',
            evidence_text: c.segment, evidence_source: a.entry_url,
            organisation_name: String(a.public_body ?? '').slice(0, 300) || null, organisation_entity_id: a.body_entity ?? null, system_name: name.slice(0, 300) || null,
            status_as_of: asOf, review_note: note,
            selection_basis: `Algorithm Register seed: the entry's own text names ${c.reference} (${a.source_id}; written catalogue rule ${c.family})`,
          },
          seedMatch: { organisation_entity_id: 'same_name' },
          sources,
          links: [{ target_type: 'algo_systems', target_id: a.id, relation: 'RELATES_TO', basis: 'seed_origin', state: 'proposed',
            note: 'Two signals: the register entry itself names this standard and the same public body. Proposed until a person confirms it.' }],
        }, SEED_ACTOR);
        if (r.created) {
          stats.created++;
          if (c.version) stats.version_stated++;
          stats.by_family[c.family] = (stats.by_family[c.family] ?? 0) + 1;
          stats.by_source[a.source_id] = (stats.by_source[a.source_id] ?? 0) + 1;
        } else stats.existing++;
      } catch (e) { const x = e as Error & { extra?: { field?: string; message?: string } }; stats.failed.push({ id: a.id, error: `${x.message}${x.extra?.field ? ` (${x.extra.field}: ${x.extra.message ?? ''})` : ''}`.slice(0, 200) }); }
    }
  }
  await db.query(`UPDATE obs_links l SET document_id = s.document_id FROM obs_sources s, obs_records o
    WHERE o.id = l.record_id AND o.dataset = 'standards-implementation' AND o.origin = 'seed:algorithm-register' AND l.target_type = 'algo_systems' AND l.document_id IS NULL AND s.record_id = l.record_id AND s.position = 0 AND s.document_id IS NOT NULL`);
  return stats;
}

