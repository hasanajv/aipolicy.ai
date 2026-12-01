// The records each intelligence observatory draws (definitions.ts `draws`), as SQL over the common record layer
// (ke_records, migration 286/290) and the databases' own tables. Read-only, deterministic, no AI: the same data give the
// same rows. Reads the dataset tables in SQL only (boundary rule R4).
//
// One row per (draw, record): draw, record_key, subject_type, record_id, public_id, dataset, title, country, date, topics,
// is_public, evidence_class (Knowledge Engine), source_url, pub_state, and for the AI Risk Intelligence Observatory
// risk_evidence and evidence_basis. A record drawn by two draws of one observatory appears once per draw; the record list
// (lensRows) keeps one row per record and the union of its topics.
import { EU_MEMBERS, HARM_TO_RISK, OTHER_MAJOR_ECONOMIES, POLICY_AREA_TO_TOPIC, SECTOR_TO_TOPIC, TOPICS, topicRegex, type ObservatoryKey } from './taxonomy.js';
import { intelObservatory } from './definitions.js';

const lit = (s: string) => `'${s.replace(/'/g, "''")}'`;
const arr = (xs: readonly string[]) => `ARRAY[${xs.map(lit).join(',')}]::text[]`;
const codes = (o: ObservatoryKey) => TOPICS[o].map((t) => t.code);
/** The topic codes among `list` whose keyword rule matches `text` (SQL). */
function regexTopics(list: string[], text: string) {
  const parts = list.map((c) => { const re = topicRegex(c); return re ? `CASE WHEN ${text} ~* ${lit(re)} THEN ${lit(c)} END` : null; }).filter(Boolean);
  return parts.length ? `array_remove(ARRAY[${parts.join(', ')}]::text[], NULL)` : `'{}'::text[]`;
}
/** A mapping table (code → topics) as a SQL CASE over `col`, returning text[]. */
function mapTopics(map: Record<string, string[]>, col: string) {
  return `(CASE ${Object.entries(map).map(([k, v]) => `WHEN ${col} = ${lit(k)} THEN ${arr(v)}`).join(' ')} ELSE '{}'::text[] END)`;
}
const TEXT = `coalesce(r.title, '') || ' ' || coalesce(r.description, '')`;
const COLS = (draw: string, topics: string, evidence = 'NULL', basis = 'NULL') => `SELECT ${lit(draw)}::text AS draw, r.record_key, r.subject_type, r.record_id, r.public_id, r.dataset, r.title, r.country,
    coalesce(r.published_on, r.adopted_on, r.in_force_on) AS date, ${topics} AS topics, r.is_public, r.evidence_class, r.source_url, r.pub_state,
    ${evidence}::text AS risk_evidence, ${basis}::text AS evidence_basis`;
const intersect = (col: string, list: string[]) => `ARRAY(SELECT x FROM unnest(${col}) x WHERE x = ANY(${arr(list)}) ORDER BY array_position(${arr(list)}, x))`;
const newsDraw = (draw: string, categories: string[]) => `SELECT ${lit(draw)}::text, 'news_stories:' || n.id::text, 'news_stories', n.id::text, coalesce(n.slug, n.id::text), 'news', n.headline, NULL::text,
    to_char(n.published_at, 'YYYY-MM-DD'), '{}'::text[], true, NULL::text, NULL::text, 'published', NULL::text, NULL::text
  FROM news_stories n WHERE n.status = 'published' AND n.category = ANY(${arr(categories)})`;

/** The SQL of every draw of an observatory (UNION ALL), or of one draw. */
export function drawSql(slug: ObservatoryKey, only?: string): string {
  const o = intelObservatory(slug)!;
  const own = codes(slug);
  const parts: Record<string, string> = {};
  const pubs = (draw: string) => `${COLS(draw, intersect('p.topics', own))} FROM ke_records r JOIN rp_publications p ON p.id = r.record_id
    WHERE r.dataset = 'research-publications' AND r.subject_type = 'obs_records' AND p.topics && ${arr(own)}`;
  switch (slug) {
    case 'frontier-ai':
      parts.models = `${COLS('models', `array_remove(ARRAY['model_releases', CASE WHEN m.weights_access = 'open_weights' THEN 'open_weight_models' END, CASE WHEN cardinality(m.modalities) > 1 THEN 'multimodal' END,
          CASE WHEN cardinality(m.benchmark_results) > 0 THEN 'benchmarks' END, CASE WHEN m.capabilities_stated IS NOT NULL THEN 'capabilities' END]::text[], NULL)`)}
        FROM ke_records r JOIN aim_models m ON m.id = r.record_id WHERE r.dataset = 'ai-models' AND r.subject_type = 'obs_records'`;
      parts.publications = pubs('publications');
      parts.model_evaluations = `${COLS('model_evaluations', `ARRAY['frontier_models']::text[]`)} FROM ke_records r JOIN evo_evaluations e ON e.id = r.record_id
        WHERE r.dataset = 'evaluations' AND r.subject_type = 'obs_records' AND e.system_kind = 'ai_model'`;
      parts.news = newsDraw('news', ['technology']);
      break;
    case 'ai-safety': {
      parts.publications = pubs('publications');
      parts.evaluations = `${COLS('evaluations', `array_remove(ARRAY['evaluations_and_audits', CASE WHEN e.system_kind IN ('ai_model','ai_system') THEN 'model_evaluations' END]::text[], NULL)`)}
        FROM ke_records r JOIN evo_evaluations e ON e.id = r.record_id WHERE r.dataset = 'evaluations' AND r.subject_type = 'obs_records'`;
      parts.standards = `${COLS('standards', `ARRAY['safety_frameworks']::text[]`)} FROM ke_records r WHERE r.dataset = 'standards-implementation'`;
      const fw = ['safety_frameworks', 'safety_research', 'evaluation_methods', 'model_evaluations'];
      parts.frameworks = `SELECT * FROM (${COLS('frameworks', regexTopics(fw, TEXT))} FROM ke_records r WHERE r.dataset = 'law-and-standards' AND r.subject_type = 'intel_records') q WHERE cardinality(q.topics) > 0`;
      parts.news = newsDraw('news', ['safety']);
      break;
    }
    case 'ai-risk': {
      const harm = `array_remove(ARRAY['incidents_failures'${Object.entries(HARM_TO_RISK).flatMap(([h, rs]) => rs.map((x) => `, CASE WHEN ${lit(h)} = ANY(c.harm_types) THEN ${lit(x)} END`)).join('')}]::text[], NULL)`;
      parts.incidents = `${COLS('incidents', harm, `'documented_event'`, `'rule: an Incident Map case documents a harm that occurred'`)}
        FROM ke_records r JOIN im_cases c ON c.id = r.record_id WHERE r.dataset = 'incident-map'`;
      const cats = own.filter((c) => c !== 'incidents_failures');
      parts.enforcement = `${COLS('enforcement', regexTopics(cats, TEXT), `'documented_event'`, `'rule: an enforcement or court record documents a legal action that was taken (not a finding unless a body decided)'`)}
        FROM ke_records r WHERE r.dataset = 'enforcement'`;
      parts.models = `${COLS('models', 'm.risks_stated', `'potential_risk'`, `'rule: a risk stated by the model''s source (' || m.risks_source_url || ')'`)}
        FROM ke_records r JOIN aim_models m ON m.id = r.record_id WHERE r.dataset = 'ai-models' AND r.subject_type = 'obs_records' AND cardinality(m.risks_stated) > 0`;
      parts.evaluations = `${COLS('evaluations', `ARRAY['algorithmic_discrimination']::text[]`, `'potential_risk'`, `'rule: a bias or fairness evaluation reports a test result under test conditions'`)}
        FROM ke_records r JOIN evo_evaluations e ON e.id = r.record_id WHERE r.dataset = 'evaluations' AND r.subject_type = 'obs_records' AND (e.category = 'bias_fairness' OR 'bias_fairness' = ANY(e.other_categories))`;
      parts.publications = `${COLS('publications', intersect('p.topics', own), 'NULL', `'not classified: a person decides for research'`)} FROM ke_records r JOIN rp_publications p ON p.id = r.record_id
        WHERE r.dataset = 'research-publications' AND r.subject_type = 'obs_records' AND p.topics && ${arr(own)}`;
      break;
    }
    case 'ai-geopolitics': {
      const extra = regexTopics(['us_china_competition', 'export_controls', 'semiconductors_compute_policy', 'industrial_policy', 'strategic_investment', 'ai_diplomacy'], TEXT);
      const region = `array_remove(ARRAY[CASE WHEN r.country = 'EU' OR r.country = ANY(${arr(EU_MEMBERS)}) THEN 'european_strategy' END, CASE WHEN r.country = ANY(${arr(OTHER_MAJOR_ECONOMIES)}) THEN 'other_major_economies' END]::text[], NULL)`;
      parts.strategies = `${COLS('strategies', `ARRAY['national_strategies']::text[] || ${region} || ${extra}`)} FROM ke_records r JOIN intel_records x ON x.id::text = r.record_id
        WHERE r.dataset = 'law-and-standards' AND r.subject_type = 'intel_records' AND x.kind = 'policy' AND x.subtype IN ('national_ai_strategy', 'action_plan')`;
      parts.agreements = `${COLS('agreements', `ARRAY['international_cooperation']::text[] || CASE WHEN x.subtype = 'declaration' THEN ARRAY['ai_diplomacy']::text[] ELSE '{}'::text[] END || ${extra}`)}
        FROM ke_records r JOIN intel_records x ON x.id::text = r.record_id WHERE r.dataset = 'law-and-standards' AND r.subject_type = 'intel_records' AND x.kind = 'agreement'`;
      parts.instruments = `SELECT * FROM (${COLS('instruments', regexTopics(['export_controls', 'semiconductors_compute_policy', 'industrial_policy', 'us_china_competition'], TEXT))}
        FROM ke_records r JOIN intel_records x ON x.id::text = r.record_id WHERE r.dataset = 'law-and-standards' AND r.subject_type = 'intel_records' AND x.kind IN ('legal', 'policy')) q WHERE cardinality(q.topics) > 0`;
      parts.publications = pubs('publications');
      parts.news = newsDraw('news', ['politics']);
      break;
    }
    case 'ai-socioeconomic':
      parts.register = `${COLS('register', mapTopics(POLICY_AREA_TO_TOPIC, 'a.policy_area'))} FROM ke_records r JOIN algo_systems a ON a.id = r.record_id
        WHERE r.dataset = 'algorithm-register' AND a.policy_area_basis IN ('source_field', 'human_confirmed') AND a.policy_area = ANY(${arr(Object.keys(POLICY_AREA_TO_TOPIC))})`;
      parts.assessments = `${COLS('assessments', `ARRAY['public_administration']::text[]`)} FROM ke_records r WHERE r.dataset = 'impact-assessments'`;
      parts.governance = `${COLS('governance', `ARRAY['public_administration']::text[]`)} FROM ke_records r WHERE r.dataset = 'governance-implementation'`;
      parts.incidents = `${COLS('incidents', mapTopics(SECTOR_TO_TOPIC, 'c.sector'))} FROM ke_records r JOIN im_cases c ON c.id = r.record_id
        WHERE r.dataset = 'incident-map' AND c.sector = ANY(${arr(Object.keys(SECTOR_TO_TOPIC))})`;
      parts.publications = pubs('publications');
      parts.news = newsDraw('news', ['society', 'business']);
      break;
    case 'ai-research':
      parts.publications = `${COLS('publications', `array_remove(ARRAY[CASE WHEN p.publication_type IN ('journal_article','conference_paper') THEN 'academic_publications' END,
          CASE WHEN p.publication_type = 'conference_paper' THEN 'scientific_conferences' END, CASE WHEN p.publication_type IN ('preprint','working_paper') THEN 'working_papers' END,
          CASE WHEN p.publication_type = 'report' THEN 'research_reports' END]::text[], NULL) || ${intersect('p.topics', own)}`)}
        FROM ke_records r JOIN rp_publications p ON p.id = r.record_id WHERE r.dataset = 'research-publications' AND r.subject_type = 'obs_records'`;
      parts.news = newsDraw('news', ['research']);
      break;
  }
  for (const d of o.draws) if (!parts[d.id]) throw new Error(`observatory ${slug}: draw ${d.id} has no SQL`);
  const keys = only ? [only] : o.draws.map((d) => d.id);
  return keys.map((k) => `(${parts[k]})`).join('\nUNION ALL\n');
}

/**
 * One row per record of an observatory (topics united across draws; the first draw names it), with the risk field
 * resolved for the AI Risk Intelligence Observatory: a person's decision (obsv_risk_decisions) wins over the rule.
 * `pub` true: public records only.
 */
export function lensSql(slug: ObservatoryKey, pub: boolean): string {
  const risk = slug === 'ai-risk';
  return `WITH d AS (${drawSql(slug)}),
    g AS (SELECT d.record_key, min(d.draw) AS draw, array_agg(DISTINCT d.draw) AS draws, min(d.subject_type) AS subject_type, min(d.record_id) AS record_id, min(d.public_id) AS public_id,
            min(d.dataset) AS dataset, min(d.title) AS title, min(d.country) AS country, min(d.date) AS date, bool_or(d.is_public) AS is_public, min(d.evidence_class) AS evidence_class,
            min(d.source_url) AS source_url, min(d.pub_state) AS pub_state, array_remove(array_agg(DISTINCT t), NULL) AS topics,
            min(d.risk_evidence) AS risk_evidence, min(d.evidence_basis) AS evidence_basis
          FROM d LEFT JOIN LATERAL unnest(d.topics) t ON true ${pub ? 'WHERE d.is_public' : ''} GROUP BY d.record_key)
    SELECT g.*${risk ? `, coalesce(k.evidence, g.risk_evidence) AS risk_evidence_final, CASE WHEN k.id IS NOT NULL THEN 'person: ' || k.reason ELSE g.evidence_basis END AS evidence_basis_final,
        CASE WHEN k.id IS NOT NULL AND cardinality(k.categories) > 0 THEN k.categories ELSE g.topics END AS categories, k.decided_by, k.decided_at` : ''}
    FROM g${risk ? ` LEFT JOIN obsv_risk_decisions k ON k.record_key = g.record_key AND k.superseded_at IS NULL` : ''}`;
}
