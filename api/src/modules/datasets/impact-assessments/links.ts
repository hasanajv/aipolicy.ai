// Relationships of impact assessments (M3.12; brief §4.5 "related system", §5 "HAS assessment"), as PROPOSED links
// only, and only where two signals agree:
//
//   assessment → system (Algorithm Register entry, algo_systems; relation ASSESSES, stored on the assessment)
//       signal 1  the same organisation: the record's organisation entity is the entry's public-body entity (or that
//                 department's parent), or the same folded name in the same country;
//       signal 2  the same document or the same system: an address cited by the record is exactly the entry's own page
//                 (with its fragment: several inventories address their rows as file#row), or
//                 the record's assessment DOCUMENT appears in the entry's impact-assessment field (one PIA covering
//                 several systems), or the record's system name is the entry's name (folded, original or English).
//                 Other addresses (guidance pages, privacy notices) are never a signal. A record that would match more
//                 than MAX_PER_RECORD entries is ambiguous: nothing is proposed for it.
//       Candidates from the Register seed already carry this link (basis "seed origin": the entry itself states the
//       assessment and names the same public body).
//   procurement → assessment (relation HAS_ASSESSMENT, stored on the procurement record) is proposed by the procurement
//       database's own rule (modules/datasets/procurement/links.ts: the same authority entity and a shared document or
//       the same AI system entity); this registry writes the mentions that rule reads (roles 'authority', 'ai_system').
//
// A person confirms or rejects every link in the record editor; nothing is confirmed automatically (store.ts refuses a
// confirmation by a system actor, and the database refuses a confirmed link without the person, migration 075). One
// signal alone proposes nothing; a co-mention is never a relationship. Reads the other datasets in SQL only (rule R1).
import type { Db } from '../../../db.js';
import { proposeLink, type Actor } from '../../observatory/store.js';
import { IMPACT_ASSESSMENTS } from './definition.js';

/** More candidate entries than this for one record: ambiguous, nothing proposed. */
export const MAX_PER_RECORD = 20;
export const LINKER: Actor = { name: 'impact assessment relationships (two-signal rule)', kind: 'system' };

export async function proposeRegisterLinks(db: Db) {
  const rows = (await db.query<{ record_id: string; system_id: string; by_entity: boolean; by_doc: boolean; by_name: boolean; doc_id: string | null }>(`
    WITH r AS (
      SELECT o.id, o.country, x.authority_entity_id AS auth, aip_fold(btrim(x.authority_name)) AS auth_name, aip_fold(btrim(x.ai_system_name)) AS sys_name, x.document_url AS doc_url
      FROM obs_records o JOIN ia_assessments x ON x.id = o.id
      WHERE o.dataset = 'impact-assessments' AND o.state NOT IN ('rejected','archived')),
    body AS (   -- the organisation entity of each register entry: its public_body mention, or that department's parent
      SELECT m.subject_id AS system_id, m.entity_id AS auth FROM ent_mentions m WHERE m.subject_type = 'algo_systems' AND m.field = 'public_body' AND m.gone_at IS NULL AND m.entity_id IS NOT NULL
      UNION SELECT m.subject_id, e.parent_id FROM ent_mentions m JOIN ent_entities e ON e.id = m.entity_id
        WHERE m.subject_type = 'algo_systems' AND m.field = 'public_body' AND m.gone_at IS NULL AND e.type = 'DEPT' AND e.parent_id IS NOT NULL),
    pairs AS (   -- signal 1: the same organisation
      SELECT r.id AS record_id, a.id AS system_id, true AS by_entity FROM r JOIN body b ON b.auth = r.auth JOIN algo_systems a ON a.id = b.system_id WHERE a.withdrawn_at IS NULL
      UNION SELECT r.id, a.id, false FROM r JOIN algo_systems a ON a.withdrawn_at IS NULL AND a.jurisdiction = r.country AND r.auth_name IS NOT NULL AND r.auth_name <> '' AND aip_fold(btrim(a.public_body)) = r.auth_name)
    SELECT p.record_id, p.system_id, bool_or(p.by_entity) AS by_entity,
      (EXISTS (SELECT 1 FROM obs_sources s JOIN algo_systems a ON a.id = p.system_id WHERE s.record_id = p.record_id AND btrim(s.url) = btrim(a.entry_url))
        OR EXISTS (SELECT 1 FROM r JOIN algo_systems a ON a.id = p.system_id WHERE r.id = p.record_id AND r.doc_url IS NOT NULL AND position(r.doc_url IN coalesce(a.impact_assessment_detail, '')) > 0)) AS by_doc,
      EXISTS (SELECT 1 FROM r JOIN algo_systems a ON a.id = p.system_id WHERE r.id = p.record_id AND r.sys_name IS NOT NULL AND r.sys_name <> ''
        AND (aip_fold(btrim(a.name_original)) = r.sys_name OR aip_fold(btrim(coalesce(a.name_en, ''))) = r.sys_name)) AS by_name,
      (SELECT s.document_id::text FROM obs_sources s JOIN algo_systems a ON a.id = p.system_id WHERE s.record_id = p.record_id AND btrim(s.url) = btrim(a.entry_url) LIMIT 1) AS doc_id
    FROM pairs p
    WHERE NOT EXISTS (SELECT 1 FROM obs_links l WHERE l.record_id = p.record_id AND l.target_type = 'algo_systems' AND l.target_id = p.system_id)
    GROUP BY p.record_id, p.system_id`)).rows.filter((r) => r.by_doc || r.by_name);
  // A record that would match many entries is ambiguous (a generic document, a common system name): nothing is proposed
  // for it, and a person links it by hand.
  const per = new Map<string, number>();
  for (const r of rows) per.set(r.record_id, (per.get(r.record_id) ?? 0) + 1);
  const ambiguous = [...per.values()].filter((n) => n > MAX_PER_RECORD).length;
  let proposed = 0;
  for (const r of rows) {
    if ((per.get(r.record_id) ?? 0) > MAX_PER_RECORD) continue;
    const signals = [r.by_entity ? 'the same organisation (entity)' : 'the same organisation name in the same country', r.by_doc ? 'a document both cite' : 'the same system name'];
    if (await proposeLink(db, IMPACT_ASSESSMENTS, r.record_id, { target_type: 'algo_systems', target_id: r.system_id, relation: 'ASSESSES', basis: r.by_doc ? 'shared_source_document' : 'shared_entity_and_name',
      document_id: r.doc_id, note: `Proposed by rule (two signals): ${signals.join(' + ')}. An assessment does not show that a system is lawful, safe or fair.` }, LINKER)) proposed++;
  }
  return { candidates: rows.length, proposed, ambiguous_records: ambiguous };
}
