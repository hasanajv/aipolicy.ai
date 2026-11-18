// Relationships of procurement records (M3.8; brief §4.6 "procurement ↔ system and procurement ↔ assessment"), as
// PROPOSED links only, through shared entities and documents, and only where the evidence exists:
//
//   procurement → system (Algorithm Register entry, algo_systems)
//       the record's contracting authority is the SAME ENTITY as the public body of the register entry (its mention
//       public_body, or the department's parent authority), AND either the supplier is the entry's developer (same
//       entity, or the same name after folding) or the AI system named by the procurement is the entry's name (same
//       folded name, original or English). Both signals are written in the link's note.
//   procurement → impact assessment (AI Impact Assessment Registry, obs_records of dataset 'impact-assessments', M3.9)
//       the assessment record names the same authority entity AND either cites the same document as the procurement or
//       names the same AI system entity. That registry has no records yet; the rule is in place for when it does.
//
// A person confirms or rejects every link in the record editor; nothing is confirmed automatically (store.ts refuses a
// confirmation by a system actor, and the database refuses a confirmed link without the person, migration 075). A
// co-mention is never enough: one signal alone (the same authority) proposes nothing. Reads the other datasets in SQL
// only (module rule R1).
import type { Db } from '../../../db.js';
import { proposeLink, type Actor } from '../../observatory/store.js';
import { PROCUREMENT } from './definition.js';

export const LINKER: Actor = { name: 'procurement relationships (entity and name rule)', kind: 'system' };

export async function proposeSystemLinks(db: Db) {
  const rows = (await db.query<{ record_id: string; system_id: string; system_name: string; by_supplier: boolean; by_name: boolean }>(`
    WITH p AS (
      SELECT o.id, x.authority_entity_id AS auth, x.supplier_entity_id AS sup, aip_fold(btrim(x.supplier_name)) AS sup_name, aip_fold(btrim(x.ai_system_name)) AS sys_name
      FROM obs_records o JOIN pr_procurements x ON x.id = o.id
      WHERE o.dataset = 'procurement' AND o.state NOT IN ('rejected','archived') AND x.authority_entity_id IS NOT NULL),
    body AS (   -- the authority entity of each register entry: its public_body mention, or that department's parent
      SELECT m.subject_id AS system_id, m.entity_id AS auth FROM ent_mentions m WHERE m.subject_type = 'algo_systems' AND m.field = 'public_body' AND m.gone_at IS NULL AND m.entity_id IS NOT NULL
      UNION SELECT m.subject_id, e.parent_id FROM ent_mentions m JOIN ent_entities e ON e.id = m.entity_id
        WHERE m.subject_type = 'algo_systems' AND m.field = 'public_body' AND m.gone_at IS NULL AND e.type = 'DEPT' AND e.parent_id IS NOT NULL)
    SELECT p.id AS record_id, a.id AS system_id, coalesce(a.name_en, a.name_original) AS system_name,
      (p.sup IS NOT NULL AND EXISTS (SELECT 1 FROM ent_mentions d WHERE d.subject_type = 'algo_systems' AND d.subject_id = a.id AND d.field = 'developer' AND d.gone_at IS NULL AND d.entity_id = p.sup))
        OR (p.sup_name IS NOT NULL AND p.sup_name <> '' AND aip_fold(btrim(coalesce(a.developer, ''))) = p.sup_name) AS by_supplier,
      (p.sys_name IS NOT NULL AND p.sys_name <> '' AND (aip_fold(btrim(a.name_original)) = p.sys_name OR aip_fold(btrim(coalesce(a.name_en, ''))) = p.sys_name)) AS by_name
    FROM p JOIN body b ON b.auth = p.auth JOIN algo_systems a ON a.id = b.system_id
    WHERE a.withdrawn_at IS NULL`)).rows.filter((r) => r.by_supplier || r.by_name);
  let proposed = 0;
  const seen = new Set<string>();
  for (const r of rows) {
    if (seen.has(`${r.record_id}|${r.system_id}`)) continue;
    seen.add(`${r.record_id}|${r.system_id}`);
    const why = ['the same contracting authority (entity)', r.by_supplier ? 'the supplier is the entry’s developer' : null, r.by_name ? 'the same system name' : null].filter(Boolean).join(' + ');
    if (await proposeLink(db, PROCUREMENT, r.record_id, { target_type: 'algo_systems', target_id: r.system_id, relation: 'RELATES_TO', basis: 'shared_entity_and_name',
      note: `Proposed by rule: ${why} ("${r.system_name}"). A contract for a system is not evidence that the system is in use. Confirm only after checking both sources.` }, LINKER)) proposed++;
  }
  return { candidates: rows.length, proposed };
}

export async function proposeAssessmentLinks(db: Db) {
  const rows = (await db.query<{ record_id: string; assessment_id: string; shared_doc: string | null }>(`
    SELECT o.id AS record_id, a.id AS assessment_id,
      (SELECT s1.document_id::text FROM obs_sources s1 JOIN obs_sources s2 ON s2.document_id = s1.document_id WHERE s1.record_id = o.id AND s2.record_id = a.id LIMIT 1) AS shared_doc
    FROM obs_records o JOIN pr_procurements x ON x.id = o.id
    JOIN ent_mentions ma ON ma.entity_id = x.authority_entity_id AND ma.role = 'authority' AND ma.gone_at IS NULL
    JOIN obs_records a ON a.id = ma.subject_id AND a.dataset = 'impact-assessments' AND a.state NOT IN ('rejected','archived')
    WHERE o.dataset = 'procurement' AND o.state NOT IN ('rejected','archived') AND x.authority_entity_id IS NOT NULL
      AND (EXISTS (SELECT 1 FROM obs_sources s1 JOIN obs_sources s2 ON s2.document_id = s1.document_id WHERE s1.record_id = o.id AND s2.record_id = a.id)
        OR (x.ai_system_entity_id IS NOT NULL AND EXISTS (SELECT 1 FROM ent_mentions ms WHERE ms.subject_id = a.id AND ms.role = 'ai_system' AND ms.entity_id = x.ai_system_entity_id AND ms.gone_at IS NULL)))`)).rows;
  let proposed = 0;
  for (const r of rows) {
    if (await proposeLink(db, PROCUREMENT, r.record_id, { target_type: 'obs_records', target_id: r.assessment_id, relation: 'HAS_ASSESSMENT', basis: r.shared_doc ? 'shared_source_document' : 'shared_entity_and_name',
      document_id: r.shared_doc, note: `Proposed by rule: the same contracting authority (entity) + ${r.shared_doc ? 'a document both cite' : 'the same AI system (entity)'}. An assessment does not show that a system is safe, fair or compliant.` }, LINKER)) proposed++;
  }
  return { candidates: rows.length, proposed };
}
