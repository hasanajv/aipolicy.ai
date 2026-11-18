// Worker job "quality-report" and CLI `npm run quality:report` (M1.14): the data quality report of the four public
// datasets (modules/quality/report.ts). This file supplies each dataset's own controlled vocabularies — it may read the
// dataset modules; the shared module may not. No network, no AI; nothing in the datasets is changed.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Db } from '../db.js';
import { runQuality, type QualitySpecs } from '../modules/quality/report.js';
import { FIELD_RULES } from '../modules/quality/fields.js';
import type { RecordSpec, Vocab } from '../modules/quality/validate.js';
import { KINDS, SUBTYPES, INSTITUTION_TYPES, statusesFor, type Kind } from '../intel/taxonomy.js';
import { SECTORS, SYSTEM_TYPES, AI_INVOLVED, DEPLOYER_TYPES, HARM_TYPES, LEGAL_STATUSES, EVIDENCE_GRADES } from '../incidents/constants.js';
import { ENUMS as REGISTER_ENUMS } from '../algorithms/merge.js';
import '../modules/datasets/index.js';
import { observatoryQuality } from '../modules/observatory/quality.js';

/** The dataset's field rules with its controlled vocabularies added (a vocabulary for a field without a rule adds one). */
function withVocab(base: RecordSpec, vocab: Record<string, Vocab>): RecordSpec {
  const out: RecordSpec = { ...base };
  for (const [f, v] of Object.entries(vocab)) out[f] = { ...(out[f] ?? {}), vocab: v };
  return out;
}

/** The field rules of each dataset, with its vocabularies. */
export const QUALITY_SPECS: QualitySpecs = {
  intel_records: {
    rules: (r) => withVocab(FIELD_RULES.intel_records, {
      kind: KINDS, ...((KINDS as readonly string[]).includes(r.kind as string) ? { subtype: SUBTYPES[r.kind as Kind], status: statusesFor(r.kind as Kind) } : {}),
    }),
    staleAfterDays: 365, lastChecked: 'the latest verification decision (verification_at)',
  },
  intel_institutions: { rules: () => withVocab(FIELD_RULES.intel_institutions, { type: INSTITUTION_TYPES }), staleAfterDays: 365, lastChecked: 'the latest verification decision (verification_at)' },
  im_cases: {
    rules: () => withVocab(FIELD_RULES.im_cases, { sector: SECTORS, system_type: SYSTEM_TYPES, ai_involved: AI_INVOLVED, deployer_type: DEPLOYER_TYPES, harm_types: HARM_TYPES, legal_status: LEGAL_STATUSES, evidence_grade: EVIDENCE_GRADES }),
    staleAfterDays: 183, lastChecked: 'the latest link check of the case sources (im_sources.last_checked); the monthly status-review flag also counts',
  },
  algo_systems: {
    rules: (r) => withVocab(FIELD_RULES.algo_systems, Object.fromEntries(Object.entries(REGISTER_ENUMS).filter(([f]) => r[f] != null).map(([f, v]) => [f, v]))),
    staleAfterDays: 62, lastChecked: 'the latest retrieval of the source dataset (retrieved_at; monthly refresh)',
  },
};

export const runQualityReport = (db: Db, by = 'quality-report') => runQuality(db, QUALITY_SPECS, by, new Date(), observatoryQuality());

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const { openDb } = await import('../open-db.js');
  const { migrate } = await import('../migrate.js');
  const url = process.env.DATABASE_URL;
  if (!url) { console.error('DATABASE_URL is required'); process.exit(2); }
  const db = await openDb(url);
  await migrate(db);
  console.log(JSON.stringify((await runQualityReport(db, 'cli')).stats, null, 1));
  await db.close();
}
