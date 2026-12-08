// Sources of the AI System Evaluation & Audit Observatory (M3.14). Free public sources only (owner's rule, 18 Nov 2026);
// official publishers first. The new ones are defined in modules/sources/code-sources.ts (registered by sources-sync);
// the algorithm registers that link to evaluation, audit and peer-review reports are already in the registry (from the
// Algorithm Register) and are linked here.
//   collect: true   read by the observatory's own job (evaluation_collect_source) through a generic connector
//                   (configuration only) and turned into candidates by the written rules of collect.ts;
//   collect: false  read through the Algorithm Register seed (seed.ts), read by a person, or not collected.
// `keywords` are the per-source selection rules of collect.ts (obs_dataset_sources.keywords); empty = the definition's.
import type { Db } from '../../../db.js';

export interface EvaluationSource { id: string; role: 'official' | 'discovery' | 'secondary'; collect: boolean; note?: string; keywords?: string[]; /** The institution that publishes the pages (collected sources). */ publisher?: string }
const VIA_REGISTER = 'read through the Algorithm Register (labelled evaluation, audit and peer-review addresses in its impact-assessment field); candidates by the register seed';
export const EVALUATION_SOURCES: EvaluationSource[] = [
  // collected: AI security institutes' own publication lists (the address pattern of the connector configuration selects evaluations of named models)
  { id: 'gb-aisi-evaluations', role: 'official', collect: true, note: 'sitemap; only addresses of evaluations of named models (connector link pattern); licence not stated on the site: linked and cited, no text copied',
    keywords: ['evaluation', 'testing', 'assessment'], publisher: 'UK AI Security Institute' },
  { id: 'us-nist-caissi-evaluations', role: 'official', collect: true, note: 'CAISSI (formerly CAISI) page at NIST: links to its published assessments and evaluations of named models; NIST public information',
    keywords: ['assessment', 'evaluation'], publisher: 'US National Institute of Standards and Technology (CAISSI)' },
  // through the Algorithm Register seed
  { id: 'ca-aia-open-government', role: 'official', collect: false, note: `${VIA_REGISTER} (Canada: peer reviews required by the Directive on Automated Decision-Making)` },
  { id: 'nl-algoritmeregister', role: 'official', collect: false, note: VIA_REGISTER },
  { id: 'es-ct-registre-ia', role: 'official', collect: false, note: VIA_REGISTER },
  { id: 'us-sf-ai-use-inventory', role: 'official', collect: false, note: VIA_REGISTER },
  { id: 'us-vt-ai-inventory', role: 'official', collect: false, note: `${VIA_REGISTER} (field "Third-party bias test (source)")` },
  // registered, read by a person
  { id: 'us-nist-frte', role: 'official', collect: false, note: 'government testing programme (face recognition); results per algorithm version and date; read by a person, never compared across metrics' },
  { id: 'uk-ico-audits', role: 'official', collect: false, note: 'ICO audits and overview reports (OGL v3.0); listing loaded by script: read by a person' },
  { id: 'nl-rekenkamer-algoritmes', role: 'official', collect: false, note: 'Netherlands Court of Audit: audits of government algorithms (CC0); read by a person' },
  { id: 'sg-aiverify-foundation', role: 'secondary', collect: false, note: 'AI Verify Foundation (Singapore) testing programmes and reports; no open licence stated: linked and cited only; read by a person' },
  { id: 'us-gao-reports', role: 'official', collect: false, note: 'not collected: robots.txt refused automated access (HTTP 403, 18 Nov 2026); a person may read GAO audits of agency AI use' },
  { id: 'int-arxiv-api', role: 'discovery', collect: false, note: 'research papers (descriptive metadata CC0 1.0): a person may cite an evaluation found here; not collected (official publishers first)' },
  { id: 'int-openalex-api', role: 'discovery', collect: false, note: 'research works (CC0); answered without a key on 30 Nov 2026; collected monthly by Research Publications, not by this observatory' },
  { id: 'int-commercial-ai-evaluation-services', role: 'secondary', collect: false, note: 'not collected: paid access' },
  // Phase 3 research, batch 1 (7 Dec 2026): evaluators' own publication lists, read by a person in the monthly research run
  // (api/data/research-2026-12/p3-evaluation-audit/SEARCH-RULES.md, EVA-1..EVA-6)
  { id: 'gb-aisi-research', role: 'official', collect: false, note: 'UK AISI research and blog lists, all kinds of evaluations of named models (EVA-1); read by a person' },
  { id: 'us-metr-updates', role: 'official', collect: false, note: 'METR evaluation reports on its own site: the evaluator’s own publication; independence only as stated (EVA-3); read by a person' },
  { id: 'us-apollo-research', role: 'official', collect: false, note: 'Apollo Research reports on its own site: the evaluator’s own publication (EVA-3); read by a person' },
  // Deep research round 2 (8 Dec 2026): search rules EVA-7..EVA-9
  { id: 'int-irregular-research', role: 'official', collect: false, note: 'Irregular model assessments on its own site: the evaluator’s own publication; developer-run pages are self-reports (EVA-7); read by a person' },
  { id: 'sg-aisi-resources', role: 'official', collect: false, note: 'Singapore AISI evaluation and joint testing reports (EVA-4); read by a person' },
  { id: 'sg-aiverify-sandbox-case-studies', role: 'official', collect: false, note: 'Global AI Assurance Sandbox case studies, one record per PDF (EVA-8); read by a person' },
  { id: 'sg-imda', role: 'official', collect: false, note: 'IMDA reports, e.g. the Singapore AI Safety Red Teaming Challenge report (EVA-4); read by a person' },
  { id: 'jp-aisi', role: 'official', collect: false, note: 'Japan AISI activity lists, links to joint testing reports (EVA-4); read by a person' },
  { id: 'us-openai-deployment-safety-hub', role: 'secondary', collect: false, note: 'developer system cards: self-reported, held for the owner (EVA-9); read by a person' },
];

/** Link the observatory's sources that exist in the registry (idempotent; a person's later change of `collect` or `keywords` is kept). */
export async function linkEvaluationSources(db: Db, by = 'evaluation sources') {
  let linked = 0;
  const missing: string[] = [];
  for (const s of EVALUATION_SOURCES) {
    const r = await db.query(`INSERT INTO obs_dataset_sources (dataset, source_id, role, collect, keywords, note, added_by) SELECT 'evaluations', id, $2, $3, $4::text[], $5, $6 FROM src_sources WHERE id = $1
      ON CONFLICT (dataset, source_id) DO NOTHING RETURNING source_id`, [s.id, s.role, s.collect, s.keywords ?? [], s.note ?? null, by]);
    if (r.rows.length) linked++;
    else if (!(await db.query(`SELECT 1 FROM src_sources WHERE id = $1`, [s.id])).rows.length) missing.push(s.id);
  }
  await db.query(`UPDATE src_sources s SET datasets = ARRAY(SELECT DISTINCT x FROM unnest(s.datasets || ARRAY['evaluations']) x ORDER BY 1)
    WHERE s.id IN (SELECT source_id FROM obs_dataset_sources WHERE dataset = 'evaluations') AND NOT ('evaluations' = ANY(s.datasets))`);
  const total = Number((await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM obs_dataset_sources WHERE dataset = 'evaluations'`)).rows[0]!.n);
  return { linked, total, missing };
}
