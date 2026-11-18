// Relationships of evaluations (M3.16; brief §4.7, §5 "HAS evaluation"), as PROPOSED links only, and only where two
// signals agree. All are stored on the evaluation record:
//
//   evaluation → system (Algorithm Register entry, algo_systems; relation EVALUATES)
//       signal 1  the same organisation: the record's organisation using the system (deployer) is the entry's public-body
//                 entity (or that department's parent), or the same folded name in the same country;
//       signal 2  the same document or the same system: an address cited by the record is exactly the entry's own page,
//                 or the record's report address appears in the entry's impact-assessment field, or the record's system
//                 name is the entry's name (folded, original or English).
//       Candidates from the Register seed already carry this link (basis "seed origin").
//   evaluation → impact assessment (obs_records of 'impact-assessments'; relation RELATES_TO)
//       signal 1  the same organisation: deployer entity = the assessment's organisation entity, or the same folded name
//                 in the same country;
//       signal 2  a document both records cite (the same address, URL key), or the same system (entity or folded name).
//   evaluation → procurement record (obs_records of 'procurement'; relation RELATES_TO)
//       signal 1  the same organisation: deployer entity = the contracting authority or the procuring organisation entity;
//       signal 2  a document both records cite, or the same system (entity or folded name).
//
// A person confirms or rejects every link in the record editor; nothing is confirmed automatically (store.ts refuses a
// confirmation by a system actor, and the database refuses a confirmed link without the person, migration 075). One
// signal alone proposes nothing; a co-mention is never a relationship; a record matching more than MAX_PER_RECORD
// targets of one kind is ambiguous and gets none. Reads the other datasets in SQL only (module rule R1).
import type { Db } from '../../../db.js';
import { proposeLink, type Actor } from '../../observatory/store.js';
import { EVALUATIONS } from './definition.js';

export const MAX_PER_RECORD = 20;
export const LINKER: Actor = { name: 'evaluation relationships (two-signal rule)', kind: 'system' };

const R = `SELECT o.id, o.country, x.deployer_entity_id AS dep, aip_fold(btrim(x.deployer_name)) AS dep_name, x.system_entity_id AS sys, aip_fold(btrim(x.system_name)) AS sys_name, x.report_url AS rep
  FROM obs_records o JOIN evo_evaluations x ON x.id = o.id WHERE o.dataset = 'evaluations' AND o.state NOT IN ('rejected','archived')`;

type Row = { record_id: string; target_id: string; by_entity: boolean; by_doc: boolean; by_system: boolean; doc_id: string | null };

async function propose(db: Db, rows: Row[], target_type: 'algo_systems' | 'obs_records', relation: 'EVALUATES' | 'RELATES_TO', what: string) {
  rows = rows.filter((r) => r.by_doc || r.by_system);
  const per = new Map<string, number>();
  for (const r of rows) per.set(r.record_id, (per.get(r.record_id) ?? 0) + 1);
  const ambiguous = [...per.values()].filter((n) => n > MAX_PER_RECORD).length;
  let proposed = 0;
  for (const r of rows) {
    if ((per.get(r.record_id) ?? 0) > MAX_PER_RECORD) continue;
    const signals = [r.by_entity ? 'the same organisation (entity)' : 'the same organisation name in the same country', r.by_doc ? 'a document both cite' : 'the same system'];
    if (await proposeLink(db, EVALUATIONS, r.record_id, { target_type, target_id: r.target_id, relation, basis: r.by_doc ? 'shared_source_document' : 'shared_entity_and_name', document_id: r.doc_id,
      note: `Proposed by rule (two signals): ${signals.join(' + ')} (${what}). An evaluation result applies only to the version, configuration and date tested.` }, LINKER)) proposed++;
  }
  return { candidates: rows.length, proposed, ambiguous_records: ambiguous };
}

/** evaluation → Algorithm Register entry (EVALUATES). */
export async function proposeRegisterLinks(db: Db) {
  const rows = (await db.query<Row>(`
    WITH r AS (${R}),
    body AS (
      SELECT m.subject_id AS system_id, m.entity_id AS auth FROM ent_mentions m WHERE m.subject_type = 'algo_systems' AND m.field = 'public_body' AND m.gone_at IS NULL AND m.entity_id IS NOT NULL
      UNION SELECT m.subject_id, e.parent_id FROM ent_mentions m JOIN ent_entities e ON e.id = m.entity_id
        WHERE m.subject_type = 'algo_systems' AND m.field = 'public_body' AND m.gone_at IS NULL AND e.type = 'DEPT' AND e.parent_id IS NOT NULL),
    pairs AS (
      SELECT r.id AS record_id, a.id AS target_id, true AS by_entity FROM r JOIN body b ON b.auth = r.dep JOIN algo_systems a ON a.id = b.system_id WHERE a.withdrawn_at IS NULL
      UNION SELECT r.id, a.id, false FROM r JOIN algo_systems a ON a.withdrawn_at IS NULL AND a.jurisdiction = r.country AND r.dep_name IS NOT NULL AND r.dep_name <> '' AND aip_fold(btrim(a.public_body)) = r.dep_name)
    SELECT p.record_id, p.target_id, bool_or(p.by_entity) AS by_entity,
      (EXISTS (SELECT 1 FROM obs_sources s JOIN algo_systems a ON a.id = p.target_id WHERE s.record_id = p.record_id AND btrim(s.url) = btrim(a.entry_url))
        OR EXISTS (SELECT 1 FROM r JOIN algo_systems a ON a.id = p.target_id WHERE r.id = p.record_id AND r.rep IS NOT NULL AND position(r.rep IN coalesce(a.impact_assessment_detail, '')) > 0)) AS by_doc,
      EXISTS (SELECT 1 FROM r JOIN algo_systems a ON a.id = p.target_id WHERE r.id = p.record_id AND r.sys_name IS NOT NULL AND r.sys_name <> ''
        AND (aip_fold(btrim(a.name_original)) = r.sys_name OR aip_fold(btrim(coalesce(a.name_en, ''))) = r.sys_name)) AS by_system,
      (SELECT s.document_id::text FROM obs_sources s JOIN algo_systems a ON a.id = p.target_id WHERE s.record_id = p.record_id AND btrim(s.url) = btrim(a.entry_url) LIMIT 1) AS doc_id
    FROM pairs p
    WHERE NOT EXISTS (SELECT 1 FROM obs_links l WHERE l.record_id = p.record_id AND l.target_type = 'algo_systems' AND l.target_id = p.target_id)
    GROUP BY p.record_id, p.target_id`)).rows;
  return propose(db, rows, 'algo_systems', 'EVALUATES', 'Algorithm Register entry');
}

/** evaluation → impact assessment or procurement record (RELATES_TO), by the same organisation + a shared document or the same system. */
async function proposeObservatoryLinks(db: Db, dataset: 'impact-assessments' | 'procurement') {
  const target = dataset === 'impact-assessments'
    ? `SELECT o.id, o.country, x.authority_entity_id AS auth, NULL::text AS auth2, aip_fold(btrim(x.authority_name)) AS auth_name, x.ai_system_entity_id AS sys, aip_fold(btrim(x.ai_system_name)) AS sys_name
         FROM obs_records o JOIN ia_assessments x ON x.id = o.id WHERE o.dataset = 'impact-assessments' AND o.state NOT IN ('rejected','archived')`
    : `SELECT o.id, o.country, x.authority_entity_id AS auth, x.procuring_org_entity_id AS auth2, aip_fold(btrim(x.authority_name)) AS auth_name, x.ai_system_entity_id AS sys, aip_fold(btrim(x.ai_system_name)) AS sys_name
         FROM obs_records o JOIN pr_procurements x ON x.id = o.id WHERE o.dataset = 'procurement' AND o.state NOT IN ('rejected','archived')`;
  const rows = (await db.query<Row>(`
    WITH r AS (${R}), t AS (${target}),
    pairs AS (
      SELECT r.id AS record_id, t.id AS target_id, true AS by_entity FROM r JOIN t ON r.dep IS NOT NULL AND (t.auth = r.dep OR t.auth2 = r.dep)
      UNION SELECT r.id, t.id, false FROM r JOIN t ON t.country = r.country AND r.dep_name IS NOT NULL AND r.dep_name <> '' AND t.auth_name = r.dep_name)
    SELECT p.record_id, p.target_id, bool_or(p.by_entity) AS by_entity,
      EXISTS (SELECT 1 FROM obs_sources a JOIN obs_sources b ON aip_url_key(a.url) = aip_url_key(b.url) WHERE a.record_id = p.record_id AND b.record_id = p.target_id) AS by_doc,
      EXISTS (SELECT 1 FROM r JOIN t ON t.id = p.target_id WHERE r.id = p.record_id AND ((r.sys IS NOT NULL AND r.sys = t.sys) OR (r.sys_name IS NOT NULL AND r.sys_name <> '' AND r.sys_name = t.sys_name))) AS by_system,
      (SELECT a.document_id::text FROM obs_sources a JOIN obs_sources b ON aip_url_key(a.url) = aip_url_key(b.url) WHERE a.record_id = p.record_id AND b.record_id = p.target_id AND a.document_id IS NOT NULL LIMIT 1) AS doc_id
    FROM pairs p
    WHERE NOT EXISTS (SELECT 1 FROM obs_links l WHERE l.record_id = p.record_id AND l.target_type = 'obs_records' AND l.target_id = p.target_id)
    GROUP BY p.record_id, p.target_id`)).rows;
  return propose(db, rows, 'obs_records', 'RELATES_TO', dataset === 'impact-assessments' ? 'impact assessment' : 'procurement record');
}

export async function proposeAllLinks(db: Db) {
  return { register: await proposeRegisterLinks(db), impact_assessments: await proposeObservatoryLinks(db, 'impact-assessments'), procurement: await proposeObservatoryLinks(db, 'procurement') };
}
