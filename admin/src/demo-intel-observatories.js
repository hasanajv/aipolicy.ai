// Demo backend for the six intelligence observatories (aipolicy 2.0 Pillar 2; admin/intel-observatories.ts): SAMPLE DATA
// ONLY. Titles end in "(sample)", addresses are on example.org, counts are sample shapes, not live data. Nothing is saved or
// sent; reloading resets everything. Real figures come from /admin/api/intel-observatories (written rules, no AI).
import { newName } from './grouping.js';
const T = (code, label) => ({ code, label, definition: `${label} (sample definition).`, keywords: [] });
const OBS = {
  'frontier-ai': ['frontier-ai-observatory', 'Frontier AI & Model Intelligence Observatory', [T('model_releases', 'Model releases'), T('benchmarks', 'Performance benchmarks'), T('open_weight_models', 'Open-source and open-weight developments')], [['models', 'ai-models', 'AI models', 0, 3], ['publications', 'research-publications', 'Research publications', 0, 4]]],
  'ai-safety': ['ai-safety-observatory', 'AI Safety & Alignment Observatory', [T('alignment', 'AI alignment research'), T('interpretability', 'Interpretability'), T('safety_frameworks', 'Safety frameworks')], [['evaluations', 'evaluations', 'Evaluations and audits', 3, 4], ['publications', 'research-publications', 'Research publications', 0, 2]]],
  'ai-risk': ['ai-risk-observatory', 'AI Risk Intelligence Observatory', [T('incidents_failures', 'AI incidents and failures'), T('algorithmic_discrimination', 'Algorithmic discrimination'), T('misinformation_manipulation', 'Misinformation and manipulation')], [['incidents', 'incident-map', 'AI Incident Map cases', 8, 9], ['publications', 'research-publications', 'Risk research', 0, 1]]],
  'ai-geopolitics': ['ai-geopolitics-observatory', 'AI Geopolitics & Strategic Intelligence Observatory', [T('national_strategies', 'National AI strategies'), T('export_controls', 'AI export controls')], [['strategies', 'law-and-standards', 'National AI strategies', 9, 10]]],
  'ai-socioeconomic': ['ai-socioeconomic-observatory', 'AI Socioeconomic Impact Observatory', [T('public_administration', 'Public administration'), T('welfare_state', 'Welfare states')], [['register', 'algorithm-register', 'Public-sector AI uses', 30, 30]]],
  'ai-research': ['ai-research-observatory', 'AI Research Intelligence Observatory', [T('academic_publications', 'Academic publications'), T('working_papers', 'Working papers and preprints')], [['publications', 'research-publications', 'Research publications', 0, 5]]],
};
const EVIDENCE = { documented_event: { label: 'Documented event', definition: 'Something that happened, documented by the record’s sources (sample definition).' }, potential_risk: { label: 'Potential risk', definition: 'A risk a source states or a test shows could occur (sample definition).' }, speculative_scenario: { label: 'Speculative scenario', definition: 'A possible future scenario; only a person assigns it (sample definition).' } };
// Phase 1 (7 Dec 2026): each view under the name of the observatory (or Research tool) it now belongs to (grouping.js).
for (const o of Object.values(OBS)) o[1] = newName(o[0], o[1]);
const decisions = {};
const TRACKERS = { 'frontier-ai': [['models', 'Model tracker', 'ai-models', 'table'], ['compute', 'Compute & infrastructure', 'observatory-developments', 'table'], ['developers', 'Developer profiles', 'ai-models', 'profiles']],
  'ai-research': [['papers', 'Paper tracker', 'research-publications', 'table'], ['institutions', 'Institution profiles', 'research-publications', 'profiles'], ['conferences', 'Conference calendar', 'observatory-developments', 'calendar']],
  'ai-risk': [['register', 'Risk register', 'ai-risk-register', 'table'], ['incidents', 'Security incidents & attacks', 'ai-security-incidents', 'table'], ['assessments', 'Official risk assessments', 'ai-risk-assessments', 'table']],
  'ai-socioeconomic': [['evidence', 'Evidence tracker', 'socioeconomic-evidence', 'table'], ['indicators', 'Official indicators', 'socioeconomic-indicators', 'table'], ['opinion', 'Public opinion', 'public-opinion-ai', 'table']] };
const rows = (slug) => Array.from({ length: 6 }, (_, i) => {
  const key = `obs_records:SAMPLE-${slug}-${i + 1}`, d = decisions[key];
  const ev = slug === 'ai-risk' ? (d?.evidence ?? (i < 3 ? 'documented_event' : null)) : undefined;
  return { key, dataset: OBS[slug][3][i % OBS[slug][3].length][1], source_name: OBS[slug][3][i % OBS[slug][3].length][2], id: `SAMPLE-${i + 1}`, title: `Sample record ${i + 1} of the ${OBS[slug][1]} (sample)`, country: ['FR', 'DE', 'NL', 'GB', 'CA', 'BR'][i],
    date: `2026-1${i % 2}-0${i + 1}`, url: 'https://example.org/sample', topics: [OBS[slug][2][i % OBS[slug][2].length].code], topic_labels: [OBS[slug][2][i % OBS[slug][2].length].label], is_public: i < 3, state: i < 3 ? 'published' : 'candidate', evidence_class: i < 3 ? 'official_unverified' : null,
    ...(slug === 'ai-risk' ? { risk_evidence: ev, risk_evidence_label: ev ? EVIDENCE[ev].label : 'Not classified', risk_evidence_basis: d ? `person: ${d.reason}` : ev ? 'rule: sample rule' : 'not classified: a person decides for research', risk_categories: d?.categories ?? [] } : {}) };
});
export function intelObservatoriesDemo({ method, seg, q, body, me, can, ok, bad, log }) {
  if (seg[0] !== 'intel-observatories') return null;
  if (!can('observatories')) return bad(403, 'not_allowed');
  if (!seg[1]) return ok({ items: Object.entries(OBS).map(([slug, [id, name, , draws]]) => ({ slug, id, name: `${name} (demo)`, status: 'in_development', listed: false, records_public: draws.reduce((a, d) => a + d[3], 0), records_all: draws.reduce((a, d) => a + d[4], 0), own_candidates: 2, link: `#/db/${id}` })), note: 'Sample figures (demo).' });
  const o = OBS[seg[1]];
  if (!o) return bad(404, 'not_found');
  const [id, name, topics, draws] = o;
  if (!seg[2]) return ok({ observatory: { slug: seg[1], id, name: `${name} (demo)`, topics, draws: draws.map(([did, dataset, label]) => ({ id: did, dataset, label, rule: 'Sample rule in words (demo).' })), aiTask: `observatories.${seg[1].replace(/-/g, '_')}.summary` },
    draws: draws.map(([draw, dataset, label, pub, all]) => ({ draw, dataset, label, public: pub, all })), own: [{ dataset: 'research-publications', state: 'candidate', n: 2 }],
    sources: [{ source_id: 'sample-free-index', name: 'Sample free bibliographic index (sample)', role: 'discovery', collect: false, note: 'Research Publications collector (monthly)', access: 'public', enabled: true }, { source_id: 'sample-paid', name: 'Sample paid tracker (sample)', role: 'secondary', collect: false, note: 'not collected: paid access', access: 'not_collected_paid', enabled: false }],
    sources_defined: 2, ai_task: { task: `observatories.${seg[1].replace(/-/g, '_')}.summary`, enabled: false, mode: 'B' }, evidence_kinds: seg[1] === 'ai-risk' ? EVIDENCE : null,
    can: { decide_risk: seg[1] === 'ai-risk' && me.role !== 'analyst' }, rules: ['Sample rules (demo).'],
    // the observatory's own trackers (owner decision of 1 Dec 2026): sample states only
    stage: TRACKERS[seg[1]] ? 'active' : 'in_build', planned: TRACKERS[seg[1]] ? [] : ['Sample planned tracker (demo)'], runs: [], attempts: [],
    trackers: (TRACKERS[seg[1]] ?? []).map(([key, label, dataset, view]) => ({ key, label, dataset, view, scope: 'Sample scope in words (demo).', states: view === 'profiles' ? {} : { candidate: 3, in_review: 1, published: 0, rejected: 1 } })) });
  if (seg[2] === 'records') {
    let items = rows(seg[1]);
    if (q.topic) items = items.filter((r) => r.topics.includes(q.topic));
    if (q.dataset) items = items.filter((r) => r.dataset === q.dataset);
    if (q.evidence) items = items.filter((r) => (q.evidence === 'not_classified' ? !r.risk_evidence : r.risk_evidence === q.evidence));
    return ok({ observatory: seg[1], total: items.length, page: 1, pageSize: 50, by_dataset: [], items });
  }
  if (seg[2] === 'risk' && method === 'POST') {
    if ((body?.reason ?? '').trim().length < 10) return bad(400, 'invalid', { message: 'A reason of at least 10 characters.' });
    decisions[body.record_key] = { evidence: body.evidence, categories: body.categories ?? [], reason: body.reason };
    log?.('decided the kind of risk evidence of a record (demo)', body.record_key);
    return ok({ ok: true, id: 1, previous: null });
  }
  return bad(404, 'not_found');
}
