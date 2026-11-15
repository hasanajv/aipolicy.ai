// Demo data for the News desk, Policy desk, Country database, Weekly Briefing and AI & automation.
// Every headline, instrument and briefing here is invented and labelled "Sample". Source names are the real
// register (api/news-sources.json); in the demo none of them has been checked, so all show "Not yet checked".
import REGISTER from '../../api/news-sources.json';
import CRAWL from '../../api/editions/2026-11-15-crawl.json';

const M49 = {
  Africa: { 'Northern Africa': 'DZ EG LY MA SD TN', 'Eastern Africa': 'BI KM DJ ER ET KE MG MW MU MZ RW SC SO SS TZ UG ZM ZW', 'Middle Africa': 'AO CM CF TD CG CD GQ GA ST', 'Southern Africa': 'BW SZ LS NA ZA', 'Western Africa': 'BJ BF CV CI GM GH GN GW LR ML MR NE NG SN SL TG' },
  Americas: { 'Northern America': 'CA US', Caribbean: 'AG BS BB CU DM DO GD HT JM KN LC VC TT', 'Central America': 'BZ CR SV GT HN MX NI PA', 'South America': 'AR BO BR CL CO EC GY PY PE SR UY VE' },
  Asia: { 'Central Asia': 'KZ KG TJ TM UZ', 'Eastern Asia': 'CN JP KP KR MN TW', 'South-eastern Asia': 'BN KH ID LA MY MM PH SG TH TL VN', 'Southern Asia': 'AF BD BT IN IR MV NP PK LK', 'Western Asia': 'AM AZ BH CY GE IQ IL JO KW LB OM QA SA PS SY TR AE YE' },
  Europe: { 'Eastern Europe': 'BY BG CZ HU PL MD RO RU SK UA', 'Northern Europe': 'DK EE FI IS IE LV LT NO SE GB', 'Southern Europe': 'AL AD BA HR GR IT MT ME MK PT SM RS SI ES VA', 'Western Europe': 'AT BE FR DE LI LU MC NL CH' },
  Oceania: { 'Australia and New Zealand': 'AU NZ', Melanesia: 'FJ PG SB VU', Micronesia: 'KI MH FM NR PW', Polynesia: 'WS TO TV' },
};
const dn = new Intl.DisplayNames(['en'], { type: 'region' });
const FORMAL = { CD: 'Democratic Republic of the Congo', CG: 'Republic of the Congo', PS: 'Palestine', VA: 'Holy See', MM: 'Myanmar', CZ: 'Czechia' };
const COUNTRIES = [...Object.entries(M49).flatMap(([region, subs]) => Object.entries(subs).flatMap(([subregion, codes]) => codes.split(' ').map((code) => ({ code, name: FORMAL[code] ?? dn.of(code), region, subregion, kind: 'country' })))),
  { code: 'EU', name: 'European Union', region: 'Europe', subregion: 'Supranational', kind: 'supranational' }, { code: 'INT', name: 'International and multilateral', region: 'Global', subregion: 'International', kind: 'international' }];
const nameOf = (c) => COUNTRIES.find((x) => x.code === c)?.name ?? c;

let n = 1;
const id = () => `00000000-0000-4000-8000-${String(n++).padStart(12, '0')}`;
const hoursAgo = (h) => new Date(Date.now() - h * 3_600_000).toISOString();
const item = (title, source, tier, url, h, category) => ({ id: 'i' + n++, title, source, tier, category: category || (tier === 1 ? 'government' : 'media'), url, published_at: hoursAgo(h), text_status: 'ok' });
const fact = (text, quote, it) => ({ text, quote, publisher: it.source, url: it.url });

// ---------------------------------------------------------------- AI Policy News (all invented, labelled "Sample")
// [kind, jurisdictions, topics, significance, headline, dek, why, sources [[publisher, tier, category]], status, hoursAgo, flag]
const DESK = [
  ['enforcement', ['EU'], ['non_discrimination', 'labour'], 4, 'Sample: Data protection authority fines recruiter €2.1 million over automated CV screening', 'Sample text. The authority fined a recruitment platform €2.1 million on 10 November for screening applicants with an undisclosed automated system. The platform said it would appeal.', 'Sample text. The decision applies existing data protection law to automated hiring before the AI Act’s high-risk rules apply.', [['Sample data protection authority', 1, 'regulator'], ['Sample European news agency', 1, 'wire']], 'published', 3],
  ['legislation', ['BR'], ['risk_management', 'transparency'], 4, 'Sample: Brazil’s lower house passes AI bill with risk-based obligations', 'Sample text. The Chamber of Deputies approved the bill by 312 votes to 98 on 12 November. It returns to the Senate, which must approve the amendments.', 'Sample text. Brazil would become one of the first countries in its region with a binding, risk-based AI framework.', [['Sample national parliament', 1, 'parliament'], ['Sample Brazilian daily', 2, 'media'], ['Sample business outlet', 2, 'media']], 'published', 5],
  ['guidance', ['GB'], ['transparency', 'public_sector'], 3, 'Sample: UK government asks public bodies to publish records of their algorithmic tools', 'Sample text. Central government departments must publish a transparency record for each algorithmic tool that informs decisions about the public. Other public bodies are encouraged to do the same.', 'Sample text. The records give regulators and researchers a public list of tools to examine.', [['Sample government department', 1, 'government'], ['Sample UK newsroom', 2, 'media']], 'published', 7],
  ['multilateral', ['INT'], ['safety', 'frontier_models'], 3, 'Sample: Network of AI safety institutes agrees joint testing protocol', 'Sample text. Members of the international network agreed a shared protocol for testing advanced models before release. The protocol will be piloted on two models in early 2027.', 'Sample text. Shared tests would let results from one institute be reused by others.', [['Sample multilateral body', 1, 'multilateral'], ['Sample international news agency', 1, 'wire']], 'published', 9],
  ['court', ['US'], ['copyright', 'generative_ai'], 4, 'Sample: US court allows authors’ copyright claims against AI developer to proceed', 'Sample text. A federal judge denied the developer’s motion to dismiss on 11 November. The claims are allegations; the developer denies infringing copyright.', 'Sample text. The case will test how copyright law applies to training data in the United States.', [['Sample court record', 1, 'court'], ['Sample US newsroom', 2, 'media'], ['Sample legal outlet', 3, 'specialist']], 'published', 11],
  ['regulation', ['KR'], ['generative_ai', 'transparency'], 3, 'Sample: South Korea publishes enforcement decree for its AI Framework Act', 'Sample text. The ministry published the decree setting out labelling duties for generative AI. It applies from 22 January 2026.', 'Sample text. Providers serving Korean users must label AI-generated content from that date.', [['Sample Korean ministry', 1, 'government'], ['Sample Asian news agency', 1, 'wire']], 'published', 13],
  ['regulation', ['IN'], ['data_protection'], 4, 'Sample: India notifies rules under its data protection law, with AI training provisions', 'Sample text. The ministry notified the rules on 13 November. Organisations have 18 months to comply with most obligations.', 'Sample text. Companies training models on Indian personal data must now plan for consent and notice duties.', [['Sample Indian ministry', 1, 'government'], ['Sample Indian daily', 2, 'media'], ['Sample technology outlet', 3, 'specialist']], 'proposed', 1],
  ['enforcement', ['US'], ['consumer_protection'], 3, 'Sample: Consumer regulator settles with company over unproven AI detection claims', 'Sample text. The company agreed to stop claiming its tool detects AI-written text with 98% accuracy. It did not admit wrongdoing.', 'Sample text. Accuracy claims for AI products face the same evidence standard as other advertising.', [['Sample US regulator', 1, 'regulator'], ['Sample US newsroom', 2, 'media']], 'proposed', 1.5],
  ['government', ['JP'], ['safety'], 3, 'Sample: Japan’s cabinet adopts first basic plan under the AI Promotion Act', 'Sample text. The plan sets out 12 priority measures, including evaluations of advanced models by the national safety institute.', 'Sample text. The plan is the first concrete programme under Japan’s light-touch AI law.', [['Sample cabinet office', 1, 'government'], ['Sample Japanese newsroom', 2, 'media']], 'proposed', 2],
  ['industry', ['INT'], ['frontier_models', 'safety'], 3, 'Sample: AI developer publishes updated frontier safety framework', 'Sample text. The company set new capability thresholds that trigger extra safeguards before release. It said it would publish evaluation results for each new model.', 'Sample text. Several codes of practice now being drafted refer to voluntary frameworks like this one.', [['Sample AI company newsroom', 1, 'company']], 'proposed', 2.5, 'quote'],
  ['multilateral', ['INT'], ['elections'], 2, 'Sample: Council of Europe committee adopts guidance on AI in election campaigns', 'Sample text. The guidance asks member states to require labels on AI-generated political advertising.', '', [['Sample Council of Europe body', 1, 'multilateral'], ['Sample European newsroom', 2, 'media']], 'proposed', 3],
  ['legislation', ['CA'], ['risk_management'], 3, 'Sample: Canadian province introduces bill on AI in public services', 'Sample text. The bill would require public bodies to assess the impact of automated decisions before using them. It passed first reading on 12 November.', 'Sample text. It would be the first provincial law in Canada on public-sector AI.', [['Sample provincial legislature', 1, 'parliament'], ['Sample Canadian newsroom', 2, 'media']], 'proposed', 3.5],
  ['incident', ['AU'], ['public_sector', 'non_discrimination'], 3, 'Sample: Australian ombudsman reports errors in automated welfare debt notices', 'Sample text. The ombudsman found 1,400 notices were issued on the basis of incorrect income matching. The department said it had paused the process.', 'Sample text. The findings will feed the government’s review of automated decision-making.', [['Sample ombudsman', 1, 'government'], ['Sample Australian newsroom', 2, 'media']], 'proposed', 4, 'number'],
  ['research', ['INT'], ['safety'], 2, 'Sample: Landmark study finds AI models fail most biosecurity refusal tests', 'Sample text. Researchers tested 14 models and found most answered at least one hazardous question. The study has not been peer reviewed.', '', [['Sample research institute', 2, 'research']], 'proposed', 4.5, 'hype'],
  ['regulation', ['CN'], ['generative_ai'], 3, 'Sample: China’s cyberspace regulator publishes draft rules on AI companions', 'Sample text. The draft would require providers to limit use by minors and to label AI characters. Comments are open until 15 December.', 'Sample text. Companion apps would face their own rules in addition to the generative AI measures.', [['Sample Chinese regulator', 1, 'regulator'], ['Sample Asian news agency', 1, 'wire']], 'proposed', 5],
  ['guidance', ['SG'], ['finance', 'risk_management'], 2, 'Sample: Singapore’s financial regulator consults on AI risk management guidelines', 'Sample text. The guidelines cover model inventories, testing and board oversight. The consultation closes on 31 January 2027.', 'Sample text. Banks in Singapore would need a register of every AI model they use.', [['Sample financial regulator', 1, 'regulator']], 'proposed', 6],
  ['enforcement', ['IT'], ['data_protection', 'child_safety'], 3, 'Sample: Italian data protection authority orders chatbot app to verify users’ age', 'Sample text. The authority gave the company 30 days to introduce age checks. The company said it would comply.', 'Sample text. It is the authority’s third order on chatbots and minors.', [['Sample Italian authority', 1, 'regulator'], ['Sample Italian daily', 2, 'media']], 'proposed', 6.5],
  ['government', ['KE'], ['education'], 2, 'Sample: Kenya launches national AI skills programme for civil servants', 'Sample text. The ministry said 20,000 civil servants would be trained by the end of 2027.', '', [['Sample Kenyan ministry', 1, 'government'], ['Sample East African newsroom', 2, 'media']], 'proposed', 7],
  ['standard', ['INT'], ['risk_management'], 2, 'Sample: Standards body publishes guidance on AI system impact assessment', 'Sample text. The document gives a method for assessing the impact of an AI system on people and society. It complements the AI management system standard.', 'Sample text. Auditors are likely to use it alongside the management system standard.', [['Sample standards body', 1, 'standards']], 'proposed', 8],
  ['industry', ['INT'], ['competition'], 2, 'Sample: Two AI companies announce partnership on chips and cloud capacity', 'Sample text. The companies did not disclose the value of the agreement.', '', [['Sample technology newsroom', 2, 'media'], ['Sample business outlet', 2, 'media']], 'proposed', 9],
  ['government', ['AE'], ['public_sector'], 2, 'Sample: UAE announces AI system to draft federal legislation', 'Sample text. The government said the system would track the effect of laws and propose amendments. It gave no date.', '', [['Sample government newsroom', 1, 'government']], 'proposed', 10],
  [null, [], [], 1, '', '', '', [['Sample technology blog', 3, 'specialist']], 'rejected', 2, 'promotional', 'Sample: Ten AI tools every manager should try'],
  [null, [], [], 1, '', '', '', [['Sample opinion site', 3, 'specialist']], 'rejected', 4, 'not_news', 'Sample: Why AI regulation will never work'],
  [null, [], [], 1, '', '', '', [['Sample standards body', 1, 'standards']], 'candidate', 0.5, null, 'Sample: Standards body opens comment period on AI management draft'],
  [null, [], [], 1, '', '', '', [['Sample African newsroom', 2, 'media']], 'candidate', 0.7, null, 'Sample: Nigeria’s digital agency holds AI policy hearing'],
];
const REJ = { promotional: 'Promotional', not_news: 'Not news' };
const sampleStories = DESK.map(([kind, jurisdictions, topics, significance, headline, dek, why, srcs, status, h, flag, raw], k) => {
  const items = srcs.map(([pub, tier, cat], j) => item(raw || headline.replace('Sample: ', 'Sample: ' + (j ? '' : '')), pub, tier, `https://example.org/${cat}/${k}-${j}`, h + 0.5 + j * 0.3, cat));
  const g = flag === 'quote' ? { ok: false, issues: ['A quote in the facts could not be found word for word in the sources and was removed'] } : flag === 'number' ? { ok: false, issues: ['Numbers not found in any source: 1,400'] } : { ok: true, issues: [] };
  const base = { id: id(), status, kind, jurisdictions, topics, significance, headline: headline || null, dek: dek || null, why_it_matters: why || null, items, primary_item: items[0].id, score: 10 - k / 3,
    first_seen_at: hoursAgo(h + 1), drafted_at: status === 'candidate' ? null : hoursAgo(h + 0.4), updated_at: hoursAgo(h), edited: false, grounding: status === 'proposed' || status === 'published' ? g : null,
    key_facts: dek && flag !== 'quote' ? [fact(dek.replace('Sample text. ', '').split('. ')[0], dek.replace('Sample text. ', '').split('. ')[0].slice(0, 90), items[0])] : [] };
  if (status === 'published') {
    // Keep the sample edition on today's date, whatever the time of day.
    const t = new Date(hoursAgo(h)), start = new Date(); start.setUTCHours(0, 5 + k * 7, 0, 0);
    Object.assign(base, { published_at: (t < start ? start : t).toISOString(), decided_by: 'Lea Rossi' });
  }
  if (status === 'rejected') Object.assign(base, { rejected_by_ai: true, reject_reason: REJ[flag] });
  return base;
});
void sampleStories;

// The real crawl of 15 November 2026 (api/editions/2026-11-15-crawl.json): the crawler read the source register,
// grouped the headlines and gpt-6-luna drafted the strongest stories. Nothing in it is published.
const stories = CRAWL.stories.map((st) => ({ ...st, first_seen_at: st.first_seen_at, drafted_at: st.drafted_at, published_at: null,
  items: st.items.map((i) => ({ ...i, published_at: i.published_at })) }));
const CRAWL_SRC = new Map(CRAWL.sources.map((x) => [x.id, x]));
const editionByRegion = () => ['Africa', 'Americas', 'Asia', 'Europe', 'Oceania', 'Global'].map((region) => ({ region, n: SOURCES.filter((x) => (x.region || 'Global') === region).reduce((t, x) => t + (x.items_7d || 0), 0) }));

// ---------------------------------------------------------------- Country database
const DOCS = [
  ['EU', 'Sample: Artificial Intelligence Act', 'Regulation', 'In force', true, 'Sample authority', '2024-06', 'Sample text. Risk-based rules for AI systems placed on the EU market.', 'High-risk obligations apply', '2026-08'],
  ['EU', 'Sample: Code of practice for general-purpose AI', 'Code of practice', 'Published', false, 'Sample office', '2025-07', 'Sample text. Voluntary code for providers of general-purpose models.', null, null],
  ['GB', 'Sample: Algorithmic transparency recording standard', 'Regulatory guidance', 'In force', false, 'Sample department', '2024-01', 'Sample text. Public bodies publish records of algorithmic tools.', null, null],
  ['US', 'Sample: Executive order on AI', 'Executive order', 'Published', true, 'Sample executive office', '2025-01', 'Sample text. Directs agencies on AI use and procurement.', null, null],
  ['BR', 'Sample: AI framework bill', 'Bill', 'In negotiation', true, 'Sample congress', '2024-12', 'Sample text. Risk-based obligations and a supervisory authority.', 'Senate vote on amendments', '2026-12'],
  ['KR', 'Sample: Framework Act on AI', 'Regulation', 'Enacted', true, 'Sample ministry', '2025-01', 'Sample text. Obligations for high-impact AI and generative AI labelling.', 'Entry into force', '2026-01'],
  ['JP', 'Sample: AI Promotion Act', 'Regulation', 'In force', true, 'Sample cabinet office', '2025-05', 'Sample text. Basic plan and government AI strategy headquarters.', null, null],
  ['CN', 'Sample: Labelling measures for AI-generated content', 'Regulation', 'In force', true, 'Sample administration', '2025-03', 'Sample text. Explicit and implicit labels for synthetic content.', null, null],
  ['IN', 'Sample: AI governance guidelines', 'Regulatory guidance', 'Published', false, 'Sample ministry', '2025-11', 'Sample text. Principles and institutional set-up for AI governance.', null, null],
  ['KE', 'Sample: National AI strategy', 'Strategy', 'Published', false, 'Sample ministry', '2025-03', 'Sample text. Priorities for AI adoption and skills.', null, null],
  ['NG', 'Sample: Draft national AI policy', 'Draft legislation', 'Proposed', false, 'Sample agency', '2024-08', 'Sample text. Consultation draft on AI governance.', 'Consultation closes', '2026-12'],
  ['AU', 'Sample: Voluntary AI safety standard', 'Standard', 'Published', false, 'Sample department', '2024-09', 'Sample text. Ten guardrails for organisations using AI.', null, null],
  ['CA', 'Sample: Directive on automated decision-making', 'Regulatory guidance', 'In force', true, 'Sample treasury board', '2019-04', 'Sample text. Impact assessments for federal automated decisions.', null, null],
  ['INT', 'Sample: Council of Europe Framework Convention on AI', 'Regulation', 'Published', true, 'Sample council', '2024-09', 'Sample text. International treaty on AI, human rights, democracy and the rule of law.', 'Further ratifications', null],
].map(([country, title, doc_type, stage, binding, authority, adopted_on, summary, next_milestone, next_milestone_on]) => ({ id: id(), country, title, doc_type, stage, binding, authority, adopted_on, doc_date: adopted_on, summary, next_milestone, next_milestone_on, published: true, topics: [], source_url: 'https://example.org/official', sources: [], confidence: 'high', last_verified_at: hoursAgo(30 + n), updated_at: hoursAgo(60 + n * 3) }));

const proposals = [
  { country: 'BR', action: 'update', document_id: DOCS[4].id, current_title: DOCS[4].title, current_stage: 'In negotiation', current_summary: DOCS[4].summary,
    fields: { stage: 'In negotiation', next_milestone: 'Senate vote on amendments' }, change_note: 'Sample text. The lower house approved the bill with amendments; it returns to the Senate.',
    evidence: [{ field: 'stage', quote: 'approved the bill, which returns to the Senate', verified: true, url: 'https://example.org/parl/1', publisher: 'Sample parliament', official: true },
      { field: 'next_milestone_on', quote: 'the Senate will vote before the recess', verified: false, url: 'https://example.org/daily/1', publisher: 'Sample national daily', official: false }],
    grounding: { ok: false, issues: ['“next_milestone_on” removed: the quote does not state the year'] }, needs_official_source: false, confidence: 'high' },
  { country: 'VN', action: 'new', fields: { title: 'Sample: Draft Law on Artificial Intelligence', doc_type: 'Draft legislation', stage: 'Proposed', binding: true, authority: 'Sample ministry', introduced_on: '2025-09', summary: 'Sample text. A draft law setting risk classes and obligations for AI systems.' },
    change_note: null, evidence: [{ field: 'title', quote: 'the draft Law on Artificial Intelligence', verified: true, url: 'https://example.org/press/vn', publisher: 'Sample national news agency', official: false }],
    grounding: { ok: true, issues: [] }, needs_official_source: true, confidence: 'medium' },
  { country: 'CL', action: 'new', fields: { title: 'Sample: Updated National AI Policy', doc_type: 'Strategy', stage: 'Published', binding: false, adopted_on: '2024-05', summary: 'Sample text. Update of the national AI policy and action plan.' },
    change_note: null, evidence: [{ field: 'title', quote: 'the updated National Artificial Intelligence Policy', verified: true, url: 'https://example.org/gov/cl', publisher: 'Sample ministry', official: true }, { field: 'adopted_on', quote: 'presented in May 2024', verified: true, url: 'https://example.org/gov/cl', publisher: 'Sample ministry', official: true }],
    grounding: { ok: true, issues: [] }, needs_official_source: false, confidence: 'high' },
].map((p, i) => ({ id: id(), status: 'pending', ai_provider: 'openai', ai_model: 'sample-model', created_at: hoursAgo(5 + i * 7), country_name: nameOf(p.country), region: COUNTRIES.find((c) => c.code === p.country)?.region, ...p }));

// ---------------------------------------------------------------- Weekly Briefing
const ymd = (d) => d.toISOString().slice(0, 10);
const monday = (() => { const d = new Date(); d.setUTCHours(0, 0, 0, 0); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); return d; })();
const weekOf = (k) => { const s = new Date(monday); s.setUTCDate(s.getUTCDate() - 7 * k); const e = new Date(s); e.setUTCDate(e.getUTCDate() + 6); return { start: ymd(s), end: ymd(e) }; };
const PACK = {
  N: [{ id: 'N1', headline: 'Sample: Government publishes guidance on algorithmic transparency records', url: 'https://example.org/gov/1' }, { id: 'N2', headline: 'Sample: Court suspends use of facial recognition at stadium', url: 'https://example.org/court/1' }, { id: 'N3', headline: 'Sample: Ministers agree joint statement on AI safety institutes', url: 'https://example.org/multi/1' }],
  P: [{ id: 'P1', instrument: DOCS[5].title, country: 'South Korea', change: 'moved from Published to Enacted', url: 'https://example.org/official' }, { id: 'P2', instrument: DOCS[4].title, country: 'Brazil', upcoming: 'Senate vote on amendments', url: 'https://example.org/official' }],
  R: [{ id: 'R1', study_open_to_public: 'Sample study: How people judge automated hiring decisions' }], G: [],
};
const CONTENT = {
  title: 'Sample: Transparency records, a stadium ruling and a new framework act',
  summary: [{ text: 'Sample text. Public bodies are asked to publish a record for each algorithmic tool that informs decisions.', cites: ['N1'] }, { text: 'Sample text. A court suspended facial recognition at a stadium pending a full hearing.', cites: ['N2'] }, { text: 'Sample text. South Korea’s framework act moved to enacted in the country database.', cites: ['P1'] }],
  sections: [
    { heading: 'Rules and enforcement', intro: null, paragraphs: [{ text: 'Sample text. The transparency guidance creates a public trail that regulators and researchers can check, tool by tool.', cites: ['N1'] }, { text: 'Sample text. The court found the operator had not shown the system was necessary; the operator says it complied with the law.', cites: ['N2'] }] },
    { heading: 'Across the world', intro: null, paragraphs: [{ text: 'Sample text. Ministers agreed to coordinate the work of national AI safety institutes.', cites: ['N3'] }, { text: 'Sample text. In Brazil, the AI framework bill now returns to the Senate.', cites: ['P2'] }] },
    { heading: 'From our research', intro: null, paragraphs: [{ text: 'Sample text. Our study on how people judge automated hiring decisions is open to the public.', cites: ['R1'] }] },
  ],
  watch: [{ date: '2026-12', text: 'Sample text. Brazil: Senate vote on the amendments to the AI framework bill.', cites: ['P2'] }],
};
const briefings = [
  { ...weekOf(1), status: 'draft', created_by: 'Automation', created_at: hoursAgo(6), grounding: { ok: true, issues: [], words: 1412 } },
  { ...weekOf(2), status: 'sent', created_by: 'Automation', created_at: hoursAgo(24 * 7 + 6), approved_by: 'Demo Director', approved_at: hoursAgo(24 * 7 + 3), send_after: hoursAgo(24 * 6 + 14), sent_at: hoursAgo(24 * 6 + 14), recipients: 31, grounding: { ok: true, issues: [], words: 1530 } },
  { ...weekOf(3), status: 'sent', created_by: 'Automation', created_at: hoursAgo(24 * 14 + 6), approved_by: 'Demo Director', approved_at: hoursAgo(24 * 14 + 2), send_after: hoursAgo(24 * 13 + 14), sent_at: hoursAgo(24 * 13 + 14), recipients: 29, grounding: { ok: true, issues: [], words: 1388 } },
].map((b, i) => ({ id: id(), week_start: b.start, week_end: b.end, title: i ? `Sample: Weekly Briefing, week of ${b.start}` : CONTENT.title, content: structuredClone(CONTENT), data_pack: { week: { start: b.start, end: b.end }, ...PACK },
  ai_provider: 'openai', ai_model: 'sample-model', prompt_version: 'sample000000', recipients: 0, failures: 0, approved_by: null, approved_at: null, send_after: null, sent_at: null, edited_by: null, ...b }));
for (const b of briefings.slice(1)) b.content.title = b.title;

// ---------------------------------------------------------------- Automation
const JOBS = [
  ['news', 'News: collect and draft', 'Every 30 minutes', 0.3, { collected: 41, clustered: 37, newStories: 6, drafted: 6, proposed: 4, rejected: 2 }],
  ['policy', 'Policy database: daily country pass', 'Daily, 02:15 UTC', 9, { collected: 388, countries: 57, proposals: 3, discarded: 5 }],
  ['reverify', 'Policy database: re-check official pages', 'Sundays, 04:15 UTC', 80, { checked: 14, unchanged: 13, changed: 1 }],
  ['briefing', 'Weekly Briefing: draft', 'Mondays, 05:45 UTC', 6, { grounding_ok: true, notified: 1 }],
  ['send', 'Weekly Briefing: send approved issues', 'Every minute (approved issues only)', 0.02, { sent: 0 }],
  ['retention', 'Retention schedule', 'Daily, 03:30 UTC', 8, { reportsRedacted: 0, articleTextsDeleted: 212 }],
].map(([name, label, schedule, h, stats]) => ({ name, label, schedule, paused: false, last: { started_at: hoursAgo(h), finished_at: hoursAgo(h - 0.01), ok: true, stats, error: null } }));
const edition = { min: 10, max: 12 };
const SOURCES = REGISTER.sources.map((s) => ({ newsroom_url: s.newsroom ?? null, items_today: 0, stories_30d: 0, language: s.language ?? 'en', id: s.id, name: s.name, homepage: s.homepage, kind: s.kind, category: s.category, region: s.region, country: s.country ?? null, tier: s.tier, purpose: s.purpose ?? 'news', active: s.active !== false, discover: !!s.discover, feed_url: s.feed ?? null, last_fetched_at: null, last_status: null, last_error: null, items_7d: 0, health: s.active === false ? 'off' : 'unverified' }));
for (const x of SOURCES) { const c = CRAWL_SRC.get(x.id); if (!c || !x.active) continue;
  Object.assign(x, { last_fetched_at: c.last_fetched_at, last_status: c.last_status, last_error: c.last_error, feed_url: c.feed_url, kind: c.kind, items_today: c.items, items_7d: c.items, health: c.last_error ? 'failing' : c.last_fetched_at ? 'ok' : 'unverified' }); }
const PROMPTS = [['news-editor', 'Sample preview: the real prompt is in api/prompts/news-editor.md. It tells the model to write only what the sources state, quote word for word, reject promotional or non-news items, and give one sentence on why it matters.'],
  ['policy-extractor', 'Sample preview: the real prompt is in api/prompts/policy-extractor.md. It defines each instrument type and stage, and asks for a verbatim quote for every field.'],
  ['briefing-writer', 'Sample preview: the real prompt is in api/prompts/briefing-writer.md. It allows only items in the week’s data pack, a citation on every sentence, and 1,300 to 1,600 words.']]
  .map(([name, text]) => ({ name, version: 'sample000000', words: text.split(/\s+/).length, text }));

// ---------------------------------------------------------------- handler
export function intelQueues(can) {
  return { stories: can('news') ? stories.filter((s) => s.status === 'proposed').length : null, policy: can('hub') ? proposals.filter((p) => p.status === 'pending').length : null,
    briefings: can('newsletter') ? briefings.filter((b) => b.status === 'draft').length : null, failing_jobs: can('automation') ? 0 : null };
}

export function intelDemo({ method, p, seg, q, body, me, can, ok, bad, log, subscribers }) {
  const now = () => new Date().toISOString();
  if (seg[0] === 'desk') {
    if (!can('news')) return bad(403, 'not_allowed');
    if (p === '/desk/stories') {
      const status = q.status || 'proposed';
      const list = stories.filter((s) => s.status === status && (!q.q || (s.headline || s.items[0].title).toLowerCase().includes(q.q.toLowerCase())));
      return ok({ items: list, total: list.length, page: 1, pageSize: 20, counts: Object.fromEntries(['proposed', 'published', 'rejected', 'candidate'].map((k) => [k, stories.filter((s) => s.status === k).length])), ai: { enabled: true, providers: [{ name: 'openai', model: 'sample-model', configured: true }, { name: 'anthropic', model: 'claude-opus-5-5', configured: true }] } });
    }
    if (p === '/desk/run') return ok({ clustered: 0, newStories: 0, drafted: 0, proposed: 0, rejected: 0 });
    const s = stories.find((x) => x.id === seg[2]);
    if (!s) return bad(404, 'not_found');
    if (method === 'PUT') { Object.assign(s, body, { edited: true }); if (body.dek) s.grounding = { ok: true, issues: [] }; log('edited a news story', s.headline); return ok({ ok: true }); }
    const a = seg[3];
    if (a === 'accept') { Object.assign(s, { status: 'published', decided_by: me.name, published_at: now() }); log('published a news story', s.headline); return ok({ ok: true }); }
    if (a === 'reject') { Object.assign(s, { status: 'rejected', reject_reason: body.reason, rejected_by_ai: false, decided_by: me.name }); log('rejected a news story', s.headline || s.items[0].title); return ok({ ok: true }); }
    if (a === 'unpublish') { Object.assign(s, { status: 'proposed', published_at: null }); log('took a news story off the website', s.headline); return ok({ ok: true }); }
    if (a === 'redraft') { if (!s.headline) Object.assign(s, { status: 'proposed', kind: 'standard', jurisdictions: ['INT'], topics: ['risk_management'], significance: 2, headline: 'Sample: Standards body opens comment period on AI management draft', dek: 'Sample text. The draft is open for comments until the date given on the standards body’s page.', why_it_matters: 'Sample text. Management-system standards are often used to show conformity with AI rules.', key_facts: [], grounding: { ok: true, issues: [] } }); return ok({ ok: true }); }
  }
  if (seg[0] === 'newsroom') {
    if (!can('news')) return bad(403, 'not_allowed');
    if (p === '/newsroom/today') {
      const today = new Date().toISOString().slice(0, 10);
      const pub = stories.filter((s) => s.status === 'published' && s.published_at.slice(0, 10) === today).sort((a, b) => b.published_at.localeCompare(a.published_at));
      return ok({ date: today, target: edition, published: pub.map((s) => ({ id: s.id, headline: s.headline, kind: s.kind, jurisdictions: s.jurisdictions, significance: s.significance, published_at: s.published_at, decided_by: s.decided_by, sources: s.items.length })),
        counts: { waiting: stories.filter((s) => s.status === 'proposed').length, candidates: 0, drafted: stories.length, rejected_by_ai: stories.filter((s) => s.status === 'rejected').length, collected: CRAWL.totals.items },
        sources: { total: SOURCES.length, active: SOURCES.filter((s) => s.active).length, ok: SOURCES.filter((s) => s.health === 'ok').length, failing: SOURCES.filter((s) => s.health === 'failing').length, unverified: SOURCES.filter((s) => s.health === 'unverified').length },
        byRegion: editionByRegion(),
        lastRun: { started_at: CRAWL.crawledAt, finished_at: CRAWL.crawledAt, ok: true }, ai: { providers: [{ name: 'openai', configured: true }] } });
    }
    if (p === '/newsroom/target') { if (body.min > body.max) return bad(400, 'invalid'); Object.assign(edition, { min: body.min, max: body.max }); log('changed the daily news target', `${body.min}–${body.max} stories`); return ok({ ok: true }); }
    if (p === '/newsroom/sources' && method === 'GET') return ok({ items: SOURCES.filter((s) => s.purpose !== 'policy') });
    if (p === '/newsroom/sources') { const s2 = { id: body.name.toLowerCase().replace(/[^a-z0-9]+/g, '-'), name: body.name, homepage: body.url, newsroom_url: body.url, kind: 'rss', discover: true, category: body.category, region: body.region, country: body.country, tier: body.tier, purpose: 'news', active: true, feed_url: null, last_fetched_at: null, last_error: null, items_today: 0, items_7d: 0, stories_30d: 0, health: 'unverified' }; SOURCES.unshift(s2); log('added a news source', body.name); return ok({ id: s2.id }, 201); }
    const src = SOURCES.find((x) => x.id === seg[2]);
    if (!src) return bad(404, 'not_found');
    if (seg[3] === 'check') return ok({ added: 0, status: null, error: 'The demo cannot reach the internet' });
    if (body.active != null) { src.active = body.active; src.health = src.active ? 'unverified' : 'off'; log(src.active ? 'switched a news source on' : 'switched a news source off', src.name); }
    return ok({ ok: true });
  }
  if (seg[0] === 'policy') {
    if (!can('hub')) return bad(403, 'not_allowed');
    if (p === '/policy/proposals') {
      const st = q.status || 'pending';
      return ok({ items: proposals.filter((x) => x.status === st && (q.official !== '1' || !x.needs_official_source)), counts: Object.fromEntries(['pending', 'approved', 'rejected'].map((k) => [k, proposals.filter((x) => x.status === k).length])) });
    }
    if (seg[1] === 'proposals') {
      const pr = proposals.find((x) => x.id === seg[2]);
      if (!pr || pr.status !== 'pending') return bad(404, 'not_found');
      if (seg[3] === 'reject') { if (!body?.reason) return bad(400, 'reason_required'); Object.assign(pr, { status: 'rejected', reason: body.reason, reviewer: me.name, decided_at: now() }); log('rejected a policy proposal', pr.country); return ok({ ok: true }); }
      if (pr.needs_official_source && !body.official_url) return bad(400, 'official_source_required');
      const f = { ...pr.fields, ...(body.fields || {}) };
      if (pr.action === 'new') { const d = { id: id(), country: pr.country, ...f, doc_date: f.adopted_on || f.introduced_on, published: body.publish !== false, source_url: body.official_url || pr.evidence[0].url, sources: [], confidence: pr.confidence, last_verified_at: now(), updated_at: now() }; DOCS.unshift(d); pr.document_id = d.id; }
      else Object.assign(DOCS.find((d) => d.id === pr.document_id), f, { updated_at: now(), last_verified_at: now() });
      Object.assign(pr, { status: 'approved', reviewer: me.name, decided_at: now() });
      log(pr.action === 'new' ? 'added an instrument to the country database' : 'updated an instrument in the country database', `${pr.country} · ${f.title || pr.current_title}`);
      return ok({ ok: true, documentId: pr.document_id });
    }
    if (p === '/policy/countries') return ok({ items: COUNTRIES.map((c) => { const d = DOCS.filter((x) => x.country === c.code); return { ...c, instruments: d.length, published: d.filter((x) => x.published).length, in_force: d.filter((x) => x.published && x.stage === 'In force').length, last_update: d[0]?.updated_at ?? null, pending: proposals.filter((x) => x.country === c.code && x.status === 'pending').length, sources: SOURCES.filter((s) => s.country === c.code && s.active).length }; }) });
    if (seg[1] === 'countries') { const c = COUNTRIES.find((x) => x.code === seg[2]); if (!c) return bad(404, 'not_found'); return ok({ country: c, documents: DOCS.filter((d) => d.country === c.code), sources: SOURCES.filter((s) => s.country === c.code) }); }
    if (p === '/policy/run') return ok({ countries: 0, proposals: 0, discarded: 0, failed: 0, waiting: 0 });
  }
  if (seg[0] === 'briefings') {
    if (!can('newsletter')) return bad(403, 'not_allowed');
    const admin = me.role === 'admin';
    const confirmed = subscribers.filter((s) => s.status === 'confirmed').length;
    if (p === '/briefings' && method === 'GET') return ok({ items: briefings.map(({ content, data_pack, ...b }) => b), subscribers: confirmed });
    if (p === '/briefings/generate') { const b = briefings.find((x) => x.status === 'draft'); return b ? ok({ id: b.id, grounding: b.grounding }, 201) : bad(503, 'ai_failed'); }
    const b = briefings.find((x) => x.id === seg[1]);
    if (!b) return bad(404, 'not_found');
    if (method === 'GET') return ok(b);
    if (method === 'PUT') { if (b.status !== 'draft') return bad(409, 'locked'); b.content = body.content; b.title = body.content.title; b.edited_by = me.name; const words = JSON.stringify(body.content).split(/\s+/).length; const unc = [...body.content.summary, ...body.content.sections.flatMap((s) => s.paragraphs)].filter((x) => !x.cites.length).length; b.grounding = { ok: !unc, issues: unc ? [`${unc} paragraph${unc === 1 ? '' : 's'} without a citation`] : [], words }; return ok({ ok: true, grounding: b.grounding }); }
    if (!admin) return bad(403, 'not_allowed');
    const a = seg[2];
    const next = () => { const d = new Date(); d.setUTCHours(7, 0, 0, 0); do d.setUTCDate(d.getUTCDate() + 1); while (d.getUTCDay() !== 2); return d.toISOString(); };
    if (a === 'approve') { if (b.status !== 'draft') return bad(409, 'wrong_status'); Object.assign(b, { status: 'approved', approved_by: me.name, approved_at: now(), send_after: body && 'send_after' in body ? body.send_after : next() }); log('approved a Weekly Briefing', b.title); return ok({ ok: true, send_after: b.send_after }); }
    if (a === 'reopen') { Object.assign(b, { status: 'draft', approved_by: null, approved_at: null, send_after: null }); log('reopened a Weekly Briefing for editing', b.title); return ok({ ok: true }); }
    if (a === 'cancel') { b.status = 'cancelled'; log('cancelled a Weekly Briefing', b.title); return ok({ ok: true }); }
    if (a === 'test') { log('sent a test copy of a Weekly Briefing to themselves', b.title); return ok({ ok: true, to: me.email }); }
    if (a === 'send') { if (!['approved', 'sending'].includes(b.status)) return bad(409, 'not_approved'); Object.assign(b, { status: 'sent', sent_at: now(), recipients: confirmed }); log('sent a Weekly Briefing to subscribers', b.title); return ok({ queued: confirmed }, 202); }
  }
  if (seg[0] === 'automation') {
    if (!can('automation')) return bad(403, 'not_allowed');
    if (p === '/automation') return ok({
      ai: { enabled: true, providers: [{ name: 'openai', model: 'sample-model (set OPENAI_MODEL)', configured: true }, { name: 'anthropic', model: 'claude-opus-5-5', configured: true }] },
      usage: [{ task: 'news.draft', provider: 'openai', model: 'sample-model', calls: 412, failed: 3, input_tokens: 1_930_000, output_tokens: 214_000, avg_ms: 6200 }, { task: 'news.draft', provider: 'anthropic', model: 'claude-opus-5-5', calls: 3, failed: 0, input_tokens: 14_100, output_tokens: 1_600, avg_ms: 9100 },
        { task: 'policy.extract', provider: 'openai', model: 'sample-model', calls: 1_610, failed: 9, input_tokens: 21_400_000, output_tokens: 980_000, avg_ms: 11800 }, { task: 'briefing.draft', provider: 'openai', model: 'sample-model', calls: 4, failed: 0, input_tokens: 88_000, output_tokens: 13_000, avg_ms: 41000 }],
      recentErrors: [{ task: 'news.draft', provider: 'openai', model: 'sample-model', error: 'Sample: request timed out; answered by the fallback', at: hoursAgo(30) }],
      jobs: JOBS, prompts: PROMPTS, sources: SOURCES, countrySearches: { n: 196, ok: 0 },
      queues: { stories_waiting: stories.filter((s) => s.status === 'proposed').length, stories_undrafted: stories.filter((s) => s.status === 'candidate').length, policy_waiting: proposals.filter((x) => x.status === 'pending').length, briefings_waiting: briefings.filter((x) => x.status === 'draft').length },
    });
    if (seg[1] === 'jobs') { const j = JOBS.find((x) => x.name === seg[2]); if (!j) return bad(404, 'not_found'); if (method === 'PUT') { j.paused = body.paused; log(body.paused ? 'paused an automated job' : 'resumed an automated job', j.label); return ok({ ok: true }); } j.last = { ...j.last, started_at: now(), finished_at: now() }; log('started an automated job by hand', j.label); return ok({ started: true }, 202); }
    if (seg[1] === 'sources') { const s = SOURCES.find((x) => x.id === seg[2]); if (!s) return bad(404, 'not_found'); s.active = body.active; s.health = s.active ? 'unverified' : 'off'; log(s.active ? 'switched a source on' : 'switched a source off', s.name); return ok({ ok: true }); }
  }
  return null;
}

export { stories as demoStories, SOURCES as demoSources, briefings as demoBriefings };
