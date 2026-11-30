// aipolicy 2.0, Phase 3, WP3.3 — the methodology of the Analysis engine, GENERATED from the definitions (definitions.ts),
// so the text the owner approves is exactly what the code applies. One part per output family; each part has a content
// hash: a change of a rule gives a new hash and therefore a new DRAFT version that waits for the owner's approval
// (an_methodologies). docs/ANALYSIS-METHODOLOGY.md is this text, written by `npm run analysis:refresh -- --methodology`
// (test/analysis-engine.test.ts checks that the file and the generator agree).
import crypto from 'node:crypto';
import {
  BENCHMARK_COMPONENTS, BENCHMARK_DIMENSIONS, BENCHMARK_RULES, CORRELATION_NOTE, DEFAULT_CONFIG, EFFECTIVENESS_RELATIONS, ENGINE_NOTES, ENGINE_VERSION, EW_AREAS, EW_INDICATORS, EW_STATUS,
  GAP_NOTE, GAP_STATUS, GAP_TOPICS, OUTPUT_LABELS, QUERY_VERSIONS, SIGNAL_RULES,
} from './definitions.js';

export const METHODOLOGY_PARTS = ['signals', 'early_warning', 'benchmark', 'effectiveness', 'policy_tech_gap', 'outputs'] as const;
export type MethodologyPart = (typeof METHODOLOGY_PARTS)[number];

const c = DEFAULT_CONFIG;
const cell = (s: string) => s.replace(/\|/g, '\\|').replace(/\n/g, ' ');

function signals() {
  return [
    `## 1. ${OUTPUT_LABELS.signals} (query version ${QUERY_VERSIONS.signals})`, '',
    'A signal marks a significant development recorded in a published record. It is produced by a written rule, never by AI or a score, and always names the record that triggered it, the rule and the rule\'s version, the date of the event and the record\'s source address.', '',
    '| Rule | Version | Area | Signal | Rule in words | Date used | Source |', '|---|---|---|---|---|---|---|',
    ...SIGNAL_RULES.map((r) => `| ${r.id} | ${r.version} | ${r.area} | ${cell(r.label)} | ${cell(r.rule)} | ${r.date} | ${cell(r.source)} |`), '',
    `- **Period.** A signal is listed when its event date is before the reference month; it is marked *recent* when the event falls in the last ${c.signal_recent_months} complete months (setting \`signal_recent_months\`). Records without a usable date give no signal. A date known only to the year is kept, with its precision.`,
    `- **Major enforcement threshold** (setting \`enforcement_thresholds\`, in each currency, no conversion): ${Object.entries(c.enforcement_thresholds).map(([k, v]) => `${k} ${String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ',')}`).join('; ')}. A sanction in a currency without a threshold is listed as "not assessed".`,
    '- **Not a judgement.** A signal says that a record of this kind exists; it does not say that the development is good, bad or more important than others. Enforcement signals keep the record\'s procedural status (a decision under appeal is not final).', '',
  ].join('\n');
}

function earlyWarning() {
  return [
    `## 2. ${OUTPUT_LABELS.early_warning} (query version ${QUERY_VERSIONS.early_warning})`, '',
    `**Every output is an indicator, never a prediction.** An indicator counts the published records with an event date in the last ${c.ew_window_months} complete months before the reference month (setting \`ew_window_months\`) and compares the count with the ${c.ew_window_months} months before that.`, '',
    `- **Assessed** only when the current window holds at least ${c.ew_min_count} month-dated records (setting \`ew_min_count\`); otherwise "${EW_STATUS.insufficient_data}".`,
    `- **Above its threshold** when the count rose by at least ${Math.round(c.ew_change_threshold * 100)} % (setting \`ew_change_threshold\`), or when the previous window held no record; otherwise within its threshold.`,
    '- Records dated only to the year are not counted in a window (they are reported per indicator as "records without month").',
    '- **Limitations.** A rise can come from more collection rather than more events; the most recent months are often under-recorded because sources publish late. Areas are those of spec Pillar 4.2.', '',
    '| Indicator | Version | Area | What is counted | Date used | Source |', '|---|---|---|---|---|---|',
    ...EW_AREAS.flatMap((a) => EW_INDICATORS.filter((x) => x.area === a).map((x) => `| ${x.id} | ${x.version} | ${a} | ${cell(x.label)}: ${cell(x.rule)} | ${x.date} | ${cell(x.source)} |`)), '',
  ].join('\n');
}

function benchmark() {
  return [
    `## 3. ${OUTPUT_LABELS.benchmark} (query version ${QUERY_VERSIONS.benchmark})`, '',
    'A transparent comparative framework over the Governance Implementation indicators and facts read from published records. The dimensions are those of spec Pillar 4.3.', '',
    `- **Coverage.** ${BENCHMARK_RULES.coverage}`,
    `- **Dimension value.** ${BENCHMARK_RULES.value} Minimum coverage: ${c.benchmark_min_coverage} (setting \`benchmark_min_coverage\`).`,
    `- **Population.** ${BENCHMARK_RULES.population}`,
    `- **Weights.** ${BENCHMARK_RULES.weights}`,
    `- **Ranking.** ${BENCHMARK_RULES.ranking} Minimum number of dimensions for the (unpublished) ordering: ${c.benchmark_min_dimensions} (setting \`benchmark_min_dimensions\`).`,
    '- **Limitations.** Record facts can only be present (a record exists) or have no value, so where a dimension relies on them its value leans towards 1; the Governance Implementation indicators are still being collected for few jurisdictions; facts read from records reflect what the databases have collected.', '',
    ...BENCHMARK_DIMENSIONS.flatMap((d) => {
      const comps = BENCHMARK_COMPONENTS.filter((k) => k.dimension === d.id);
      return [`### 3.${BENCHMARK_DIMENSIONS.indexOf(d) + 1} ${d.label}`, '', `*Definition.* ${d.definition}`, '',
        '| Component | Kind | Data source | Coding rule |', '|---|---|---|---|',
        ...comps.map((k) => `| ${k.id} — ${cell(k.label)} | ${k.kind === 'indicator' ? 'indicator' : 'record fact'} | ${cell(k.source)} | ${cell(k.coding)} |`), ''];
    }),
  ].join('\n');
}

function effectiveness() {
  return [
    `## 4. ${OUTPUT_LABELS.effectiveness} (query version ${QUERY_VERSIONS.effectiveness})`, '',
    `**${CORRELATION_NOTE}**`, '',
    'Each relationship is a two-by-two table: jurisdictions with and without a recorded governance element, and how many of each have a recorded outcome. The engine reports counts, shares and the difference between the two shares, with the jurisdiction codes in every cell. No causal language is used and no statistical test is applied.', '',
    ...EFFECTIVENESS_RELATIONS.flatMap((r) => [`### ${r.id} (version ${r.version}) — ${r.label}`, '', `- *Governance element:* ${r.exposure}`, `- *Recorded outcome:* ${r.outcome}`, `- *Jurisdictions analysed:* ${r.population}`,
      ...r.caveats.map((x) => `- *Caveat:* ${x}`), '']),
  ].join('\n');
}

function gap() {
  return [
    `## 5. ${OUTPUT_LABELS.policy_tech_gap} (query version ${QUERY_VERSIONS.policy_tech_gap})`, '',
    `${GAP_NOTE}`, '',
    `- **Technology side**, per jurisdiction and topic: Algorithm Register entries whose register states a technology of the topic (USES_TECHNOLOGY edges of the knowledge graph; keyword-rule codes are not used), Incident Map cases of the topic's system types, and AI model records once the AI Models dataset is published. A pair is listed when it has at least ${c.gap_min_technology_records} such records (setting \`gap_min_technology_records\`).`,
    '- **Regulatory side**: Law & Standards records of the jurisdiction (and, for EU member states, of the EU) whose title or summary matches the topic\'s keyword rule, split into binding instruments in force and other records; and any binding AI instrument in force whatever its topic.',
    '- **Status** (first that applies):', ...Object.entries(GAP_STATUS).reverse().map(([k, v]) => `  - \`${k}\`: ${v}.`), '',
    '| Topic | Version | Register technologies | Incident system types | AI models | Keyword rule on titles and summaries |', '|---|---|---|---|---|---|',
    ...GAP_TOPICS.map((t) => `| ${t.id} — ${cell(t.label)} | ${t.version} | ${t.register_technologies.join(', ') || '—'} | ${t.incident_system_types.join(', ')} | ${t.models ? 'yes' : 'no'} | \`${cell(t.regulation_keywords)}\` |`), '',
  ].join('\n');
}

function outputs() {
  return [
    '## 6. Comparative tables, timelines, trend series; reproducibility', '',
    `- **${OUTPUT_LABELS.comparison}** (${QUERY_VERSIONS.comparison}): per jurisdiction with any published record, the counts of records per database and kind (binding instruments in force, national strategies, institutions, enforcement records and decisions, incidents and those with a court or regulator outcome, register entries, impact assessments, evaluations, accountability mechanisms, standards adoptions, Governance Implementation values), each with the record keys. Columns in a fixed order; jurisdictions in code order, never ranked.`,
    `- **${OUTPUT_LABELS.timelines}** (${QUERY_VERSIONS.timelines}): dated adoption and entry-into-force events of Law & Standards records and decisions of Enforcement & Litigation records, newest first, each with its record and source address.`,
    `- **${OUTPUT_LABELS.trends}** (${QUERY_VERSIONS.trends}): records per year of the event for ten series; the reference year is marked partial; records without a year are counted separately. A trend in records held is not a trend in events.`,
    '- **Published records only.** Every input joins the Knowledge Engine\'s public filter (`ke_public_records`); the Bias Registry is never read.',
    '- **Reproducibility.** Each output is stored with its query version, the configuration it used, the reference month, the content hash (SHA-256) of exactly the inputs it read, and the record keys or counts behind every number. A refresh whose inputs hash to a stored result reuses it; the same inputs always give the same output.',
    '- **No AI.** The one AI task (`analysis.summary`, a monthly written summary of these outputs for a person) is registered switched off and may never add a number, ranking, prediction or causal claim.', '',
  ].join('\n');
}

const GENERATORS: Record<MethodologyPart, () => string> = { signals, early_warning: earlyWarning, benchmark, effectiveness, policy_tech_gap: gap, outputs };
export const methodologyPart = (p: MethodologyPart) => GENERATORS[p]();
export const partHash = (p: MethodologyPart) => 'sha256:' + crypto.createHash('sha256').update(methodologyPart(p)).digest('hex');

/** The whole document (docs/ANALYSIS-METHODOLOGY.md). */
export function methodologyDocument() {
  return [
    '# Analysis engine — methodology and indicator definitions (DRAFT for the owner)', '',
    `**Status: DRAFT, awaiting the owner's approval.** Generated from \`api/src/modules/analysis/definitions.ts\` (engine version ${ENGINE_VERSION}); do not edit by hand — change the definitions and regenerate with \`npm run analysis:refresh -- --methodology\`. Spec: aipolicy 2.0 Pillar 4 (4.1–4.6), Pillar 1 "Comparative capabilities", Part VIII. Nothing here is published on the website; the public wording of the Analysis arm belongs to the site and is shown to the owner separately.`, '',
    ...ENGINE_NOTES.map((n) => `- ${n}`), '',
    ...METHODOLOGY_PARTS.map((p) => methodologyPart(p)),
    '## 7. What needs the owner\'s approval', '',
    '1. Each part above (the admin page "Analysis engine" lists every part with its version and content hash; a Super Administrator approves a part with a note).',
    '2. Whether a ranking of the Global AI Governance Benchmark may ever be published (switch `benchmark_ranking`, OFF; it can only be switched on while the benchmark part is approved).',
    '3. The thresholds and minimums (settings listed in each part; defaults shown).',
    '4. Any public wording for the Analysis arm (none is published by this work).', '',
  ].join('\n');
}
