// aipolicy 2.0, Phase 3, WP3.3 — the methodology of the Analysis engine, GENERATED from the definitions (definitions.ts),
// so the text the owner approves is exactly what the code applies. One part per output family; each part has a content
// hash: a change of a rule gives a new hash and therefore a new DRAFT version that waits for the owner's approval
// (an_methodologies). docs/ANALYSIS-METHODOLOGY.md is this text, written by `npm run analysis:refresh -- --methodology`
// (test/analysis-engine.test.ts checks that the file and the generator agree).
import crypto from 'node:crypto';
import {
  BENCHMARK_COMPONENTS, BENCHMARK_DIMENSIONS, BENCHMARK_RULES, CORRELATION_NOTE, DEFAULT_CONFIG, EFFECTIVENESS_RELATIONS, ENGINE_NOTES, ENGINE_VERSION, EW_AREAS, EW_INDICATORS, EW_STATUS,
  GAP_NOTE, GAP_STATUS, GAP_TOPICS, OUTPUT_LABELS, QUERY_VERSIONS, SIGNAL_RULES, COMPARE_ROWS, COMPARE_SECTIONS, COVERAGE_NOTE, FEATURES, JURISDICTION_RULE, NO_RECORD, TIMELINE_TYPES, TREND_SERIES,
} from './definitions.js';

export const METHODOLOGY_PARTS = ['signals', 'early_warning', 'benchmark', 'effectiveness', 'policy_tech_gap', 'outputs'] as const;
export type MethodologyPart = (typeof METHODOLOGY_PARTS)[number];

const c = DEFAULT_CONFIG;
const FEATURE_WHY: Record<string, string> = {
  compare: 'Counts and records of the published databases, each equal to the database\'s own list for the same filter; checked against those lists.',
  timeline: 'Dated events of published records, each with its record and source.',
  trends: 'Records per year by the databases\' own year; shown with the coverage caveat.',
  signals: 'Significant developments by written rules, each with its record, rule and source.',
  early_warning: 'Not defensible with today\'s data: the databases were collected in 2025–2026, so a rise between two windows mostly shows how far collection has got, not what happens.',
  policy_tech_gap: 'Not defensible with today\'s data: Law & Standards coverage is still growing, so a "gap" would mostly be a gap in collection.',
  benchmark: 'Too little data: few jurisdictions have enough components with a value (engine report: 17 scorable).',
  effectiveness: 'Too few jurisdictions per cell for a meaningful descriptive table.',
};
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
    '## 6. Research & Analysis tools: Compare jurisdictions, Timeline, Trends; reproducibility', '',
    '**The rule that matters most.** Every number of these tools is the number the database\'s own list shows for the same filter. Each comparison row is defined by that filter (the list page it links to and the public endpoint it is checked against), and the jurisdiction is matched as the database matches it:', '',
    `- Law & Standards: ${JURISDICTION_RULE.law}.`, `- Institutions: ${JURISDICTION_RULE.institutions}.`, `- Global Algorithm Register: ${JURISDICTION_RULE.register}.`,
    `- AI Incident Map, Enforcement & Litigation, Impact Assessments, Evaluations, Standards Implementation, Accountability, observatory developments: ${JURISDICTION_RULE.scaffold}.`, '',
    `### 6.1 ${OUTPUT_LABELS.comparison} — "Compare jurisdictions" (${QUERY_VERSIONS.comparison})`, '',
    'One to four jurisdictions side by side; rows grouped by topic; columns in the order the reader chose (never ranked). Each cell gives the count, a link to the database\'s list with the same filter, and up to five of the records behind it (newest first), each linked to its record page and its source. A cell with no record reads: ' + `"${NO_RECORD}".`, '',
    '| Group | Row | Rule | Database list (same filter) |', '|---|---|---|---|',
    ...COMPARE_ROWS.map((r) => `| ${COMPARE_SECTIONS[r.section]} | ${cell(r.label)} (v${r.version}) | ${cell(r.rule)} | ${r.page ? `\`${r.page}\`` : 'records linked one by one'} |`), '',
    `### 6.2 ${OUTPUT_LABELS.timelines} — "Timeline" (${QUERY_VERSIONS.timelines})`, '',
    'Dated events of every database and of the observatories, newest first, each with its record page and source. Filters: jurisdictions (with "EU instruments that apply" for a member state, marked as such), a group of countries, kinds of event, years, words in the title. A date known only to the year is shown as the year and placed after the dated events of that year. Records without a usable date are not placed; they are counted by kind under the timeline. The same record, event and date appear once.', '',
    '| Event | Rule |', '|---|---|', ...Object.values(TIMELINE_TYPES).map((t) => `| ${cell(t.label)} | ${cell(t.rule)} |`), '',
    `### 6.3 ${OUTPUT_LABELS.trends} — "Trends" (${QUERY_VERSIONS.trends})`, '',
    `**${COVERAGE_NOTE}**`, '',
    'Records per year, one series per kind, for all jurisdictions, up to four jurisdictions or a group of countries (a record that names several of them counts once). The year is the one the database itself uses for its year filter, so each bar equals the database\'s list for that year. The current year is marked partial. Two groups are counted apart and are not placed on the chart: records without a year (`records_without_year`) and records dated after the reference year (`records_after_reference_year`). A series marked "shown only when the database has published records" is left out while it has none.', '',
    '| Series | Year used | Database list for one year |', '|---|---|---|', ...Object.values(TREND_SERIES).map((t) => `| ${cell(t.label)} | ${cell(t.year)} | ${t.api ? `\`${t.api}\`` : '—'} |`), '',
    '### 6.4 Integration with the observatories (read-only)', '',
    '- **Observatory developments** (record type of migration 310, owned by the observatories): a development is used exactly when it is public on the observatory pages: `obs_records.state = \'published\'`, dataset `observatory-developments` neither planned nor retired (the observatories\' own public rule, `modules/observatories/trackers/query.ts`, `SERVED_STATUS_SQL`). The dataset is not listed as a database, so it is not in `ke_public_records`. Used: observatory, kind, event date, country and other countries, title, source address and publisher, evidence status. They appear in Compare ("Observatory developments"), on the Timeline ("Observatory development") and in Signals (rule SIG-OBS-DEV), always with their source.',
    '- **Observatory topic rules**: the comparison row "Export-control and chip-policy records" applies the AI Geopolitics observatory\'s written keyword rules (`modules/observatories/taxonomy.ts`, version 1: topics export_controls and semiconductors_compute_policy) to the titles and summaries of published Law & Standards records.',
    '- **Research Publications** (IA decision of 1 Dec 2026): the dataset is not listed in the Databases index (`ds_datasets.public = false`; it is shown through the AI Research observatory\'s paper tracker and its own page `/research-publications/`), so it is not in `ke_public_records`. Its published records are read by the same public rule as its own list (`obs_records.state = \'published\'`, dataset neither planned nor retired). They are searchable (migration 365) and are counted in Compare (row "Research publications") and Trends (series "Research publications") only while at least one record is published; with none, the row and the series are left out.',
    '- **Tracker items on the shared record layer** (AI Models) are read through `ke_public_records`: nothing is counted until the owner lists that dataset. National AI strategies come from Law & Standards (the geopolitics observatory draws them from there too).',
    '- Nothing here writes to the observatories, and no observatory record is re-listed as a database record.', '',
    '### 6.5 Common rules', '',
    '- **Published records only.** Every database input joins the Knowledge Engine\'s public filter (`ke_public_records`); the Bias Registry is never read. "Published" is the record\'s state, with a recorded approval. It does not mean that a person reviewed each record one by one: the initial collections of five databases were published by the owner\'s decision of 24 Nov 2026 after an independent source check, the first release of the observatories\' trackers may be approved after an independent AI check, and monthly updates are approved by a person (DECISIONS, 1 Dec 2026, "Truthful verification wording").',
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
    `**Status: DRAFT, awaiting the owner's approval.** Generated from \`api/src/modules/analysis/definitions.ts\` (engine version ${ENGINE_VERSION}); do not edit by hand — change the definitions and regenerate with \`npm run analysis:refresh -- --methodology\`. Spec: aipolicy 2.0 Pillar 4 (4.1–4.6), Pillar 1 "Comparative capabilities", Part VIII. The public wording of Research & Analysis belongs to the site (content/arms/analysis.json, DRAFT) and is listed for the owner in docs/WORDING-PACK-RESEARCH-ANALYSIS.md.`, '',
    ...ENGINE_NOTES.map((n) => `- ${n}`), '',
    '## 0. What is public (owner decisions of 1 Dec 2026)', '',
    'Each public feature has an on/off switch the owner controls (admin "Analysis engine"); a feature that is off is not on the website and its public endpoint answers 404 `not_published`.', '',
    '| Feature | Default | Why |', '|---|---|---|',
    ...Object.entries(FEATURES).map(([k, f]) => `| ${f.label} (\`${k}\`) | ${f.default ? 'ON' : 'OFF'} | ${FEATURE_WHY[k] ?? ''} |`), '',
    ...METHODOLOGY_PARTS.map((p) => methodologyPart(p)),
    '## 7. What needs the owner\'s approval', '',
    '1. Each part above (the admin page "Analysis engine" lists every part with its version and content hash; a Super Administrator approves a part with a note).',
    '2. Whether a ranking of the Global AI Governance Benchmark may ever be published (switch `benchmark_ranking`, OFF; it can only be switched on while the benchmark part is approved).',
    '3. The thresholds and minimums (settings listed in each part; defaults shown).',
    '4. The public wording of Research & Analysis (docs/WORDING-PACK-RESEARCH-ANALYSIS.md).',
    '5. Whether any of the switched-off features should ever be published (switches in the admin page; OFF by default).', '',
  ].join('\n');
}
