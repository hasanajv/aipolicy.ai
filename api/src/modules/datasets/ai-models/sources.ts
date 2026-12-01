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
  { id: 'ibm', role: 'official', collect: true, developer: 'IBM' }, { id: 'aws-ml', role: 'official', collect: true, developer: 'Amazon' },
  { id: 'gb-aisi-evaluations', role: 'official', collect: false, note: 'pre-deployment evaluations of named models by the UK AI Security Institute (collected by Evaluations)' },
  { id: 'us-nist-caissi-evaluations', role: 'official', collect: false, note: 'evaluations of named models by NIST CAISSI (collected by Evaluations)' },
  { id: 'int-epoch-ai-data', role: 'secondary', collect: false, note: 'compilation: a lead for a person, never a source of a record' },
  { id: 'int-commercial-model-intelligence', role: 'secondary', collect: false, note: 'not collected: paid access' },
];

/** One name per developer on every chart, count and profile (written mapping, owner decision of 1 Dec 2026): the names a
 *  source uses for a part of the same company are shown under the company's name. The source's own words are unchanged. */
export const DEVELOPER_NAME_MAP: Record<string, string> = { 'Amazon Web Services': 'Amazon', AWS: 'Amazon', 'Google DeepMind': 'Google', 'SpaceX Super Intelligence': 'xAI', SpaceXSI: 'xAI', 'SpaceX Super Intelligence LLC': 'xAI' };
/** SQL of the mapped name of a text expression (a value, never user input). */
export const mappedName = (expr: string) => `CASE ${expr} ${Object.entries(DEVELOPER_NAME_MAP).map(([a, b]) => `WHEN '${a}' THEN '${b}'`).join(' ')} ELSE ${expr} END`;

/** The official Hugging Face organisation accounts of AI developers (a written list; a person adds or removes one). */
export interface DeveloperOrg { org: string; developer: string; type: 'CO' | 'RINST' | 'ORG'; country: string | null;
  /** The developer's model families whose repositories count as releases (significant-release rule v2); none = every repository. */
  families?: RegExp }
export const DEVELOPER_ORGS: DeveloperOrg[] = [
  { org: 'meta-llama', developer: 'Meta', type: 'CO', country: 'US', families: /^Llama-?\d/i }, { org: 'mistralai', developer: 'Mistral AI', type: 'CO', country: 'FR', families: /^(Mistral|Magistral|Devstral|Ministral|Codestral|Voxtral|Pixtral|Mixtral)/i },
  { org: 'Qwen', developer: 'Alibaba (Qwen)', type: 'CO', country: 'CN', families: /^(Qwen\d|QwQ|QVQ|Qwen-Image)/i }, { org: 'deepseek-ai', developer: 'DeepSeek', type: 'CO', country: 'CN', families: /^DeepSeek-(V|R)\d/i },
  { org: 'google', developer: 'Google', type: 'CO', country: 'US', families: /^(gemma|medgemma|t5gemma)-?\d/i }, { org: 'microsoft', developer: 'Microsoft', type: 'CO', country: 'US', families: /^(phi-?\d|MAI-)/i },
  { org: 'nvidia', developer: 'NVIDIA', type: 'CO', country: 'US', families: /^(NVIDIA-)?Nemotron-\d/i }, { org: 'openai', developer: 'OpenAI', type: 'CO', country: 'US', families: /^gpt-oss/i },
  { org: 'CohereLabs', developer: 'Cohere', type: 'CO', country: 'CA', families: /^(c4ai-)?(command|aya)/i }, { org: 'allenai', developer: 'Allen Institute for AI', type: 'RINST', country: 'US', families: /^(OLMo|Olmo|Molmo|Tulu)-?\d/i },
  { org: 'ibm-granite', developer: 'IBM', type: 'CO', country: 'US', families: /^granite-\d+(\.\d+)?-(h-)?(\d+(\.\d+)?[bm]|small|tiny|micro|medium|large)(-instruct)?$/i }, { org: 'tiiuae', developer: 'Technology Innovation Institute', type: 'RINST', country: 'AE', families: /^Falcon(\d|-H\d|-E)/i },
  { org: 'xai-org', developer: 'xAI', type: 'CO', country: 'US', families: /^grok/i }, { org: 'Aleph-Alpha', developer: 'Aleph Alpha', type: 'CO', country: 'DE', families: /^(Kolibri|Pharia)/i },
  { org: 'swiss-ai', developer: 'Swiss AI Initiative (EPFL, ETH Zurich)', type: 'RINST', country: 'CH', families: /^Apertus-(v?\d|\d+B)/i },
  // added 1 Dec 2026 (backfill of the 24 months before; official organisation accounts named on the developers' own sites)
  { org: 'moonshotai', developer: 'Moonshot AI', type: 'CO', country: 'CN', families: /^Kimi-K\d/i }, { org: 'zai-org', developer: 'Zhipu AI (Z.ai)', type: 'CO', country: 'CN', families: /^GLM-\d/i },
  { org: 'MiniMaxAI', developer: 'MiniMax', type: 'CO', country: 'CN', families: /^MiniMax-(M\d|Text|VL)/i }, { org: 'baidu', developer: 'Baidu', type: 'CO', country: 'CN', families: /^ERNIE-\d/i },
  { org: 'tencent', developer: 'Tencent', type: 'CO', country: 'CN', families: /^Hunyuan-(A\d|Large|T\d)/i }, { org: 'ai21labs', developer: 'AI21 Labs', type: 'CO', country: 'IL', families: /^AI21-Jamba/i },
];

/** Model families named in a newsroom post's title (significant-release rule v2 for newsrooms). */
export const MODEL_FAMILY = /\b(GPT|gpt-oss|o\d(-mini|-pro)?|Claude|Gemini|Gemma|Llama|Muse|Mistral|Magistral|Devstral|Ministral|Codestral|Voxtral|Pixtral|Qwen\d?|QwQ|DeepSeek|Grok|Command|Aya|Phi-?\d|MAI|Granite|Nemotron|Nova|Pharia|Kolibri|Jamba|Kimi|GLM|MiniMax|ERNIE|Hunyuan|Falcon|Apertus|OLMo|Olmo)\b/;

/** A repository variant that is not a separate release: a size/format variant, a base, a draft, a reranker or an
 *  embedding model, a checkpoint of training, a fine-tune for one task (written rule; a person can add one by hand). */
export const MINOR_VARIANT = /(-base$|-Base$|-pretrain|-BF16$|-bf16$|-FP8|-Original$|-hf$|-draft|-eagle|-mtp|-genrm|-reward|-rm$|-rerank|-embed|-guard|-sft$|-dpo$|-rl$|-grpo|pre-dpo|pre-grpo|-curriculum|-ckpt|-step\d|-checkpoint|-\d{4}-\d{2}|robotwin|robodojo|-lora|-gguf|-speech|-ocr|-docling|-vision-r\d|tool-calling)/i;

/** The release a repository belongs to: its name up to the first size token ("Qwen3.5-397B-A17B" → "Qwen3.5", "GLM-5.3-Flash"
 *  stays "GLM-5.3-Flash"). The size variants of one release are one candidate (the first collected); a person adds others. */
export function releaseKey(repoId: string): string {
  const name = repoId.split('/')[1] ?? repoId;
  return name.split(/-(?=\d+(?:\.\d+)?[BMTbmt]\b|A\d+B\b|\d+x\d+B\b|(?:Instruct|Thinking|Chat|it)\b)/)[0]!.toLowerCase();
}

/** THE SIGNIFICANT-RELEASE RULE (v3, lead decision of 1 Dec 2026; docs/OBSERVATORIES.md §31). A model release is tracked when
 *  its developer announces a new model or a new version number. NOT tracked as releases:
 *   1. fine-tunes and derivatives of another developer's model or of the developer's own earlier model, where the
 *      developer's card or post says so ("a derivative of …", "finetuned from …", "built on the … backbone");
 *   2. size or format variants of a family release already recorded (one entry per release, the first collected);
 *   3. re-publication of the weights of a model released before the tracked window; availability, pricing or API changes;
 *   4. dated checkpoints, quantisations, adapters, drafts, rerankers and embedding models (MINOR_VARIANT).
 *  Previews and experimental versions are tracked only when they are the first public announcement of a new version and
 *  no later release of the same version is tracked (then one entry, at the earliest date). Modality or task variants
 *  (Vision, Reasoning, Translate, Omni, VL, Flash …) count only when the developer announces them as a distinct new model
 *  in their own launch post. Collectors apply 2 and 4 by rule (below); a reviewer applies 1 and 3 from the card or post.
 *  For repositories of an official organisation: a candidate only when the name starts with one of the developer's model
 *  families and it is not a MINOR_VARIANT. */
export function significantRepository(o: DeveloperOrg, repoId: string): boolean {
  const name = repoId.split('/')[1] ?? '';
  if (MINOR_VARIANT.test(name)) return false;
  return o.families ? o.families.test(name) : true;
}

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
