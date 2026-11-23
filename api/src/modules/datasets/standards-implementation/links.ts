// Relationships of the Standards Implementation Tracker (M3.19; brief §4.11, §5), as PROPOSED links only, and only where
// two signals agree. All are stored on the tracker's record:
//
//   record → the Law & Standards record of the standard itself (intel_records; relation CONCERNS_STANDARD)
//       signal 1  the same standard: the written catalogue rule of the record's standard (catalogue.ts) finds it in the
//                 Law & Standards record's title;
//       signal 2  the same version (the version the record states is the one the title states with the reference) or a
//                 document both cite (an address of the record's sources is the Law & Standards record's official address
//                 or one of the addresses its evidence and source checks cite).
//   record → the Law & Standards record of the law an official act references or supports (intel_records; REFERENCED_IN_LAW)
//       signal 1  the instrument number the official reference or the quoted text names ("Regulation (EU) 2024/1689") is
//                 in the Law & Standards record's title;
//       signal 2  the Law & Standards record's official address identifies the same instrument (EUR-Lex ELI or OJ number).
//       The harmonised or referenced status itself needs the official reference on the record (database constraint).
//   record → Algorithm Register entry (algo_systems; RELATES_TO)
//       signal 1  the same organisation (the entry's public-body entity, or the same folded name in the same country);
//       signal 2  the record cites exactly the entry's own page, and no other entry has that address (a compendium page that
//                 lists several systems identifies none of them). Candidates from the register seed carry this link already.
//
// A person confirms or rejects every link in the record editor; nothing is confirmed automatically (store.ts refuses a
// confirmation by a system actor, and the database refuses a confirmed link without the person, migration 075). One
// signal alone proposes nothing; a co-mention is never a relationship; a record matching more than MAX_PER_RECORD targets
// of one kind is ambiguous and gets none. Reads the other datasets in SQL only (module rule R1).
import type { Db } from '../../../db.js';
import { proposeLink, type Actor } from '../../observatory/store.js';
import { STANDARDS_IMPLEMENTATION } from './definition.js';
import { STANDARD_FAMILIES, matchStandards, ojActKey } from './catalogue.js';

export const MAX_PER_RECORD = 20;
export const LINKER: Actor = { name: 'standards relationships (two-signal rule)', kind: 'system' };

const urlKey = (u: string) => { try { const x = new URL(u.trim()); x.hash = ''; return `${x.host.toLowerCase().replace(/^www\./, '')}${x.pathname.replace(/\/+$/, '')}${x.search}`; } catch { return u.trim(); } };
type Proposal = { record_id: string; target_type: 'intel_records' | 'algo_systems'; target_id: string; relation: 'CONCERNS_STANDARD' | 'REFERENCED_IN_LAW' | 'RELATES_TO'; basis: string; doc: string | null; signals: string[] };

async function propose(db: Db, list: Proposal[], what: string) {
  const per = new Map<string, number>();
  for (const p of list) per.set(p.record_id, (per.get(p.record_id) ?? 0) + 1);
  const ambiguous = [...per.values()].filter((n) => n > MAX_PER_RECORD).length;
  let proposed = 0;
  for (const p of list) {
    if ((per.get(p.record_id) ?? 0) > MAX_PER_RECORD) continue;
    if (await proposeLink(db, STANDARDS_IMPLEMENTATION, p.record_id, { target_type: p.target_type, target_id: p.target_id, relation: p.relation, basis: p.basis, document_id: p.doc,
      note: `Proposed by rule (two signals): ${p.signals.join(' + ')} (${what}). A standard’s publication is not its adoption; the link does not show that anyone complies.` }, LINKER)) proposed++;
  }
  return { candidates: list.length, proposed, ambiguous_records: ambiguous };
}

async function trackerRecords(db: Db) {
  return (await db.query<any>(`SELECT o.id, o.country, x.standard_reference, x.standard_version, x.version_status, x.official_reference, x.official_reference_url, x.evidence_text,
      coalesce((SELECT array_agg(s.url) FROM obs_sources s WHERE s.record_id = o.id), '{}') AS urls,
      (SELECT array_agg(s.document_id::text ORDER BY s.position, s.id) FILTER (WHERE s.document_id IS NOT NULL) FROM obs_sources s WHERE s.record_id = o.id) AS docs,
      (SELECT array_agg(s.url ORDER BY s.position, s.id) FILTER (WHERE s.document_id IS NOT NULL) FROM obs_sources s WHERE s.record_id = o.id) AS doc_urls
    FROM obs_records o JOIN std_adoptions x ON x.id = o.id WHERE o.dataset = 'standards-implementation' AND o.state NOT IN ('rejected','archived') ORDER BY o.id`)).rows;
}
async function lawRecords(db: Db) {
  return (await db.query<any>(`SELECT r.id::text AS id, r.title, r.official_url,
      ARRAY(SELECT e.url FROM intel_evidence e WHERE e.record_id = r.id AND e.url IS NOT NULL
            UNION SELECT c.url FROM intel_source_checks c WHERE c.record_id = r.id AND c.url IS NOT NULL
            UNION SELECT c.final_url FROM intel_source_checks c WHERE c.record_id = r.id AND c.final_url IS NOT NULL) AS urls
    FROM intel_records r WHERE r.deleted_at IS NULL AND r.merged_into IS NULL ORDER BY r.id`)).rows;
}
const exists = async (db: Db, id: string, type: string, target: string, relation: string) =>
  (await db.query(`SELECT 1 FROM obs_links WHERE record_id = $1 AND target_type = $2 AND target_id = $3 AND relation = $4`, [id, type, target, relation])).rows.length > 0;

/** record → Law & Standards record of the standard (CONCERNS_STANDARD). */
export async function proposeStandardLinks(db: Db) {
  const recs = await trackerRecords(db), laws = await lawRecords(db);
  const out: Proposal[] = [];
  for (const r of recs) {
    const m = r.standard_reference ? matchStandards(String(r.standard_reference))[0] : null;
    const fam = m && STANDARD_FAMILIES.find((f) => f.family === m.family);
    if (!fam) continue;
    const mine = new Map<string, number>((r.doc_urls ?? []).map((u: string, i: number) => [urlKey(u), i]));
    const all = new Set<string>((r.urls ?? []).map(urlKey));
    for (const l of laws) {
      fam.re.lastIndex = 0;
      const hits = [...String(l.title).matchAll(fam.re)];
      if (!hits.length) continue;                                                  // signal 1: the same standard in the title
      const sameVersion = r.version_status === 'stated' && hits.some((h) => (fam.versionOf ? fam.versionOf(h as RegExpExecArray) : null) === r.standard_version);
      const lawUrls = [l.official_url, ...(l.urls ?? [])].filter(Boolean).map(urlKey);
      const shared = lawUrls.find((u: string) => all.has(u));
      if (!sameVersion && !shared) continue;                                       // one signal proposes nothing
      if (await exists(db, r.id, 'intel_records', l.id, 'CONCERNS_STANDARD')) continue;
      const di = shared != null ? mine.get(shared) : undefined;
      out.push({ record_id: r.id, target_type: 'intel_records', target_id: l.id, relation: 'CONCERNS_STANDARD', basis: shared ? 'shared_source_document' : 'shared_entity_and_name',
        doc: di != null ? (r.docs ?? [])[di] ?? null : null, signals: ['the same standard named in the title', shared ? 'a document both cite' : `the same version (${r.standard_version})`] });
    }
  }
  return propose(db, out, 'Law & Standards record of the standard');
}

/** Instruments an official reference or a quoted text names ("Regulation (EU) 2024/1689"), as oj:YYYY/N, without the act itself. */
export function instrumentsNamed(text: string, self: string | null) {
  const out = new Set<string>();
  for (const m of String(text ?? '').matchAll(/\b(?:Regulation|Directive|Decision)\s+\((?:EU|EC|EEC|Euratom)\)\s+(?:No\s+)?(\d{4})\/(\d+)\b/g)) {
    const k = `oj:${m[1]}/${Number(m[2])}`;
    if (k !== self) out.add(k);
  }
  return [...out];
}

/** record → Law & Standards record of the law an official act references or supports (REFERENCED_IN_LAW). */
export async function proposeLawLinks(db: Db) {
  const recs = await trackerRecords(db), laws = await lawRecords(db);
  const out: Proposal[] = [];
  for (const r of recs) {
    const self = r.official_reference_url ? ojActKey(r.official_reference_url) : null;
    for (const inst of instrumentsNamed(`${r.official_reference ?? ''} ${r.evidence_text ?? ''}`, self)) {
      const num = inst.slice(3);
      for (const l of laws) {
        if (!new RegExp(`(^|[^\\d/])${num.replace('/', '\\/')}(?![\\d])`).test(String(l.title))) continue;   // signal 1: the number in the title
        if (!l.official_url || ojActKey(l.official_url) !== inst) continue;                                   // signal 2: the official address is that instrument
        if (await exists(db, r.id, 'intel_records', l.id, 'REFERENCED_IN_LAW')) continue;
        out.push({ record_id: r.id, target_type: 'intel_records', target_id: l.id, relation: 'REFERENCED_IN_LAW', basis: 'shared_entity_and_name', doc: null,
          signals: [`the instrument ${num} named by the official reference is in the title`, 'its official address identifies the same instrument'] });
      }
    }
  }
  return propose(db, out, 'Law & Standards record of the law');
}

/** record → Algorithm Register entry (RELATES_TO): the same organisation + the record cites exactly the entry's page. */
export async function proposeRegisterLinks(db: Db) {
  const rows = (await db.query<any>(`
    WITH r AS (SELECT o.id, o.country, x.organisation_entity_id AS org, aip_fold(btrim(x.organisation_name)) AS org_name FROM obs_records o JOIN std_adoptions x ON x.id = o.id
                 WHERE o.dataset = 'standards-implementation' AND o.state NOT IN ('rejected','archived')),
    pairs AS (
      SELECT r.id AS record_id, a.id AS target_id, true AS by_entity FROM r JOIN ent_mentions m ON m.subject_type = 'algo_systems' AND m.field = 'public_body' AND m.gone_at IS NULL AND m.entity_id = r.org
        JOIN algo_systems a ON a.id = m.subject_id WHERE a.withdrawn_at IS NULL
      UNION SELECT r.id, a.id, false FROM r JOIN algo_systems a ON a.withdrawn_at IS NULL AND a.jurisdiction = r.country AND r.org_name IS NOT NULL AND r.org_name <> '' AND aip_fold(btrim(a.public_body)) = r.org_name)
    SELECT p.record_id, p.target_id, bool_or(p.by_entity) AS by_entity,
      (SELECT s.document_id::text FROM obs_sources s JOIN algo_systems a ON a.id = p.target_id WHERE s.record_id = p.record_id AND btrim(s.url) = btrim(a.entry_url) LIMIT 1) AS doc
    FROM pairs p
    WHERE EXISTS (SELECT 1 FROM obs_sources s JOIN algo_systems a ON a.id = p.target_id WHERE s.record_id = p.record_id AND btrim(s.url) = btrim(a.entry_url)
        -- an address that several entries share (one page of a compendium listing many systems) identifies no one entry
        AND (SELECT count(*) FROM algo_systems a2 WHERE a2.withdrawn_at IS NULL AND btrim(a2.entry_url) = btrim(a.entry_url)) = 1)
      AND NOT EXISTS (SELECT 1 FROM obs_links l WHERE l.record_id = p.record_id AND l.target_type = 'algo_systems' AND l.target_id = p.target_id)
    GROUP BY p.record_id, p.target_id`)).rows;
  return propose(db, rows.map((x) => ({ record_id: x.record_id, target_type: 'algo_systems' as const, target_id: x.target_id, relation: 'RELATES_TO' as const, basis: 'shared_source_document', doc: x.doc,
    signals: [x.by_entity ? 'the same organisation (entity)' : 'the same organisation name in the same country', 'the record cites the entry'] })), 'Algorithm Register entry');
}

export async function proposeAllLinks(db: Db) {
  return { standards: await proposeStandardLinks(db), laws: await proposeLawLinks(db), register: await proposeRegisterLinks(db) };
}
