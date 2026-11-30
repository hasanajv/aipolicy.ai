// Sources of AI Models (WP3.2; docs/OBSERVATORIES.md §6). Free sources only (owner's rule, 18 Nov 2026).
//   * the developers' official newsrooms ALREADY in the registry (registered by the newsroom, category company): linked here,
//     read by their own connector, and an item becomes a candidate only when its title matches the written rule of a model
//     announcement (collect.ts);
//   * the Hugging Face Hub API, for the OFFICIAL organisation accounts listed in DEVELOPER_ORGS (open-weight releases);
//   * compilations and paid trackers: listed, never collected.
// Collection runs ONLY inside the monthly cycle (mode B).
import type { Db } from '../../../db.js';

export interface ModelSource { id: string; role: 'official' | 'discovery' | 'secondary'; collect: boolean; note?: string; developer?: string }
export const MODEL_SOURCES: ModelSource[] = [
  { id: 'int-huggingface-hub-models', role: 'official', collect: true, note: 'official developer organisations on the Hub (DEVELOPER_ORGS); repository metadata only' },
  { id: 'openai', role: 'official', collect: true, developer: 'OpenAI' }, { id: 'anthropic', role: 'official', collect: true, developer: 'Anthropic' },
  { id: 'google-deepmind', role: 'official', collect: true, developer: 'Google DeepMind' }, { id: 'google-ai', role: 'official', collect: true, developer: 'Google' },
  { id: 'meta-ai', role: 'official', collect: true, developer: 'Meta' }, { id: 'microsoft-ai', role: 'official', collect: true, developer: 'Microsoft' },
  { id: 'mistral', role: 'official', collect: true, developer: 'Mistral AI' }, { id: 'qwen', role: 'official', collect: true, developer: 'Alibaba (Qwen)' },
  { id: 'deepseek', role: 'official', collect: true, developer: 'DeepSeek' }, { id: 'xai', role: 'official', collect: true, developer: 'xAI' },
  { id: 'cohere', role: 'official', collect: true, developer: 'Cohere' }, { id: 'aleph-alpha', role: 'official', collect: true, developer: 'Aleph Alpha' },
  { id: 'nvidia', role: 'official', collect: true, developer: 'NVIDIA' }, { id: 'apple-ml', role: 'official', collect: true, developer: 'Apple' },
  { id: 'ibm', role: 'official', collect: true, developer: 'IBM' }, { id: 'aws-ml', role: 'official', collect: true, developer: 'Amazon Web Services' },
  { id: 'gb-aisi-evaluations', role: 'official', collect: false, note: 'pre-deployment evaluations of named models by the UK AI Security Institute (collected by Evaluations)' },
  { id: 'us-nist-caissi-evaluations', role: 'official', collect: false, note: 'evaluations of named models by NIST CAISSI (collected by Evaluations)' },
  { id: 'int-epoch-ai-data', role: 'secondary', collect: false, note: 'compilation: a lead for a person, never a source of a record' },
  { id: 'int-commercial-model-intelligence', role: 'secondary', collect: false, note: 'not collected: paid access' },
];

/** The official Hugging Face organisation accounts of AI developers (a written list; a person adds or removes one). */
export interface DeveloperOrg { org: string; developer: string; type: 'CO' | 'RINST' | 'ORG'; country: string | null }
export const DEVELOPER_ORGS: DeveloperOrg[] = [
  { org: 'meta-llama', developer: 'Meta', type: 'CO', country: 'US' }, { org: 'mistralai', developer: 'Mistral AI', type: 'CO', country: 'FR' },
  { org: 'Qwen', developer: 'Alibaba (Qwen)', type: 'CO', country: 'CN' }, { org: 'deepseek-ai', developer: 'DeepSeek', type: 'CO', country: 'CN' },
  { org: 'google', developer: 'Google', type: 'CO', country: 'US' }, { org: 'microsoft', developer: 'Microsoft', type: 'CO', country: 'US' },
  { org: 'nvidia', developer: 'NVIDIA', type: 'CO', country: 'US' }, { org: 'openai', developer: 'OpenAI', type: 'CO', country: 'US' },
  { org: 'CohereLabs', developer: 'Cohere', type: 'CO', country: 'CA' }, { org: 'allenai', developer: 'Allen Institute for AI', type: 'RINST', country: 'US' },
  { org: 'ibm-granite', developer: 'IBM', type: 'CO', country: 'US' }, { org: 'tiiuae', developer: 'Technology Innovation Institute', type: 'RINST', country: 'AE' },
  { org: 'xai-org', developer: 'xAI', type: 'CO', country: 'US' }, { org: 'Aleph-Alpha', developer: 'Aleph Alpha', type: 'CO', country: 'DE' },
  { org: 'swiss-ai', developer: 'Swiss AI Initiative (EPFL, ETH Zurich)', type: 'RINST', country: 'CH' },
];

/** Repositories that are not a release of a model by its developer: quantised copies, adapters, conversions (written rule). */
export const NOT_A_RELEASE = /(gguf|awq|gptq|exl2|mlx|onnx|-bnb|bnb-|int4|int8|nvfp4|fp8|-4bit|-8bit|quantized|-lora|-adapter)/i;

export async function linkModelSources(db: Db, by = 'ai-models sources') {
  let linked = 0;
  const missing: string[] = [];
  for (const s of MODEL_SOURCES) {
    const r = await db.query(`INSERT INTO obs_dataset_sources (dataset, source_id, role, collect, note, added_by) SELECT 'ai-models', id, $2, $3, $4, $5 FROM src_sources WHERE id = $1
      ON CONFLICT (dataset, source_id) DO NOTHING RETURNING source_id`, [s.id, s.role, s.collect, s.note ?? (s.developer ? `official newsroom of ${s.developer}` : null), by]);
    if (r.rows.length) linked++;
    else if (!(await db.query(`SELECT 1 FROM src_sources WHERE id = $1`, [s.id])).rows.length) missing.push(s.id);
  }
  // The registry lists every dataset a source feeds (sources-sync keeps the subscription).
  await db.query(`UPDATE src_sources s SET datasets = ARRAY(SELECT DISTINCT x FROM unnest(s.datasets || ARRAY['ai-models','frontier-ai-observatory']) x ORDER BY 1)
    WHERE s.id IN (SELECT source_id FROM obs_dataset_sources WHERE dataset = 'ai-models') AND NOT ('ai-models' = ANY(s.datasets))`);
  const total = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM obs_dataset_sources WHERE dataset = 'ai-models'`)).rows[0]!.n;
  return { linked, total, missing };
}
