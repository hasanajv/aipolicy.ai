// Demo backend: answers the same requests as the real API, in the browser, from invented sample data.
// Used only by `npm run build:demo` for previews. Nothing is sent anywhere and nothing is saved —
// reloading the page resets everything.
export const DEMO = true;
import { intelDemo, intelQueues, demoStories, demoSources, demoBriefings } from './demo-intel.js';
import { demoV3 } from './demo-v3.js';

const AREAS = {
  dashboard: ['admin', 'analyst', 'editor', 'advisor'], audience: ['admin', 'editor'], reports: ['admin', 'analyst'], experiments: ['admin', 'analyst'], research: ['admin', 'analyst'], firewall: ['admin', 'analyst'],
  hub: ['admin', 'editor'], news: ['admin', 'editor'], advisory: ['admin', 'advisor'],
  enquiries: ['admin', 'analyst', 'editor', 'advisor'], newsletter: ['admin', 'editor'], team: ['admin'], automation: ['admin'], activity: ['admin'],
};
const HUB_TYPES = ['Regulation', 'Draft legislation', 'Regulatory guidance', 'Standard', 'Enforcement action', 'Court decision', 'Policy statement'];
const HUB_STAGES = ['Proposed', 'In negotiation', 'Published', 'Enacted', 'In force', 'Amended', 'Repealed', 'Withdrawn'];
const FRAMEWORKS = ['EU AI Act', 'GDPR', 'ISO/IEC 42001', 'NIST AI RMF', 'OECD AI Principles', 'Council of Europe AI Convention', 'UNESCO Recommendation'];
const SERVICES = ['Bias audit', 'EU AI Act conformity assessment', 'ISO/IEC 42001 readiness', 'Expert report', 'Workshop'];
const STEPS = ['Scope', 'Data audit', 'Measure', 'Remediate', 'Certify'];
const STATUSES = ['received', 'screening', 'triage', 'in_review', 'verifying', 'published', 'held', 'merged', 'rejected'];
const NEEDS_REASON = ['held', 'merged', 'rejected'];
const JUR = ['EU', 'UK', 'US', 'CH', 'INT', 'DE', 'FR', 'CA', 'BR', 'IN', 'CN', 'JP', 'KR', 'AU'];

let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const pick = (a) => a[Math.floor(rnd() * a.length)];
const uuid = () => 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => Math.floor(rnd() * 16).toString(16));
const daysAgo = (d, h = 10) => { const t = new Date(); t.setDate(t.getDate() - d); t.setHours(h, Math.floor(rnd() * 59)); return t; };
const day = (d) => daysAgo(d).toISOString().slice(0, 10);
const refCode = () => 'AIP-' + Array.from({ length: 6 }, () => '0123456789ABCDEFGHJKMNPQRSTVWXYZ'[Math.floor(rnd() * 32)]).join('');

// ---------------------------------------------------------------- people
const team = [
  { id: uuid(), email: 'director@aipolicy.ai', name: 'Demo Director', role: 'admin', active: true, totp_enabled: true, must_change_password: false, created_at: daysAgo(120).toISOString(), last_login_at: daysAgo(0, 8).toISOString(), locked: false },
  { id: uuid(), email: 'analyst.one@aipolicy.ai', name: 'Mara Keller', role: 'analyst', active: true, totp_enabled: true, must_change_password: false, created_at: daysAgo(90).toISOString(), last_login_at: daysAgo(1).toISOString(), locked: false },
  { id: uuid(), email: 'analyst.two@aipolicy.ai', name: 'Jonas Weber', role: 'analyst', active: true, totp_enabled: false, must_change_password: false, created_at: daysAgo(40).toISOString(), last_login_at: daysAgo(3).toISOString(), locked: false },
  { id: uuid(), email: 'editor@aipolicy.ai', name: 'Lea Rossi', role: 'editor', active: true, totp_enabled: true, must_change_password: false, created_at: daysAgo(60).toISOString(), last_login_at: daysAgo(2).toISOString(), locked: false },
  { id: uuid(), email: 'advisory@aipolicy.ai', name: 'Noah Meier', role: 'advisor', active: true, totp_enabled: true, must_change_password: false, created_at: daysAgo(30).toISOString(), last_login_at: daysAgo(1).toISOString(), locked: false },
  { id: uuid(), email: 'former@aipolicy.ai', name: 'Former Volunteer', role: 'editor', active: false, totp_enabled: false, must_change_password: false, created_at: daysAgo(200).toISOString(), last_login_at: daysAgo(95).toISOString(), locked: false },
];
let me = { ...team[0] };

// ---------------------------------------------------------------- reports
const SECTORS = ['Hiring & HR / Recruitment', 'Credit, lending & insurance', 'Healthcare', 'Public services & welfare', 'Housing', 'Education', 'Policing & justice', 'Online platforms & content'];
const COUNTRIES = ['Germany', 'Austria', 'Switzerland', 'France', 'United Kingdom', 'United States', 'Netherlands', 'Italy', 'Spain', 'Canada'];
const OUTCOMES = ['Rejected or denied (application, claim, benefit)', 'Given a worse price or terms', 'Flagged, investigated or monitored', 'Content removed or account restricted'];
const BASES = ['Age', 'Disability', 'Gender', 'Ethnicity or race', 'Nationality or migration status', 'Religion', 'Postcode or neighbourhood'];
const STORIES = [
  'Sample text. I applied for more than thirty positions through the same job portal and received automated rejections within minutes, often outside office hours. A recruiter later told me the screening tool filters out career gaps.',
  'Sample text. My insurance premium doubled after I moved. The company said the price was set by an automated model using my postcode. My claims history has not changed.',
  'Sample text. The benefits office stopped my payments after an automated risk check flagged my file. Nobody could tell me what triggered the flag, and it took four months to restore them.',
  'Sample text. The online exam proctoring software repeatedly flagged me for "suspicious movement". I have a tremor and had told the university in advance.',
  'Sample text. A tenant-screening report gave me a low score and the landlord refused the flat. The report did not explain the score and I could not correct it.',
  'Sample text. Our hospital triage tool consistently gives older patients a lower priority score for the same symptoms. Colleagues have raised it but the vendor says the model is validated.',
];
const SAMPLE_STATUS = ['received', 'received', 'received', 'screening', 'triage', 'triage', 'in_review', 'in_review', 'verifying', 'published', 'published', 'held', 'merged', 'rejected', 'received', 'in_review'];
const reports = SAMPLE_STATUS.map((status, i) => {
  const ago = i < 3 ? i : Math.floor(rnd() * 55) + 2;
  const r = {
    id: uuid(), ref: refCode(), status, sector: pick(SECTORS), country: pick(COUNTRIES), severity: 1 + Math.floor(rnd() * 5),
    submitted_on: day(ago), expires_on: day(ago - 730), want_help: rnd() > 0.55, redacted: false,
    assignee_id: status === 'received' ? null : pick(team.slice(0, 3)).id,
    decisionOutcome: pick(OUTCOMES), timing: pick(['Within the last month', '1–6 months ago', '6–12 months ago']),
    aiInvolvement: pick(['I was told a system / algorithm made or supported the decision', 'I suspect automation (speed, timing, wording)']),
    confidence: pick(['Fairly confident', 'Very confident', 'Not sure']), role: pick(['I was personally affected', 'I work for the organisation', 'Someone I know was affected']),
    age: pick(['25–34', '35–44', '45–54', '55–64']), gender: pick(['Female', 'Male', 'Prefer not to say']),
    peopleAffected: pick(['Just me', 'A few people', 'Many people']), humanReview: pick(['No', 'I don’t know', 'Yes, but it did not change anything']),
    biasBasis: [pick(BASES), ...(rnd() > 0.5 ? [pick(BASES)] : [])].filter((v, j, a) => a.indexOf(v) === j),
    evidence: rnd() > 0.4 ? ['Emails / letters'] : ['None yet'], desiredOutcomes: ['Correction of the decision', ...(rnd() > 0.5 ? ['Policy change'] : [])],
    story: STORIES[i % STORIES.length], notes: rnd() > 0.6 ? 'Sample text. I can provide the rejection letters if needed.' : null,
    org: rnd() > 0.3 ? 'Sample Organisation ' + String.fromCharCode(65 + i) : null, system: rnd() > 0.5 ? 'Sample screening tool' : null, link: null,
    consents: { research: true, publish: rnd() > 0.5, contact: false, share: rnd() > 0.4, quote: rnd() > 0.7, version: 'draft-1' },
    events: [], messages: [],
  };
  r.events.push({ actor: 'system', action: 'received', from_status: null, to_status: 'received', rationale: null, occurred_at: daysAgo(ago, 9).toISOString() });
  const path = STATUSES.slice(1, Math.max(1, STATUSES.indexOf(status) + 1));
  if (STATUSES.indexOf(status) <= 5) path.forEach((s, k) => r.events.push({ actor: 'Mara Keller', action: 'status', from_status: k ? path[k - 1] : 'received', to_status: s, rationale: null, occurred_at: daysAgo(Math.max(0, ago - k - 1), 11).toISOString() }));
  else r.events.push({ actor: 'Mara Keller', action: 'status', from_status: 'triage', to_status: status, rationale: status === 'held' ? 'Waiting for the reporter to share the decision letter.' : status === 'merged' ? 'Same incident as an earlier report from the same employer.' : 'Outside scope: no automated system involved according to the documents provided.', occurred_at: daysAgo(Math.max(0, ago - 2)).toISOString() });
  return r;
});
const msg = (r, from, body, d, read = true) => r.messages.push({ id: r.messages.length + 1, from, body, sentAt: daysAgo(d, 14).toISOString(), readAt: read ? daysAgo(d, 15).toISOString() : null });
msg(reports[5], 'aipolicy', 'Thank you for your report. Could you tell us roughly when the decision letter arrived?', 3);
msg(reports[5], 'reporter', 'It arrived on a Sunday evening, about two weeks ago. I still have the e-mail.', 1, false);
msg(reports[7], 'reporter', 'Sample text. I found a second rejection with the same wording — should I send it?', 0, false);
msg(reports[1], 'reporter', 'Sample text. Is there any update on my report?', 0, false);
reports[6].events.push({ actor: 'Jonas Weber', action: 'note', rationale: 'Similar pattern to two other reports in this sector this month — worth grouping for the quarterly brief.', occurred_at: daysAgo(4).toISOString() });

// ---------------------------------------------------------------- enquiries, newsletter, news
const enquiries = [
  { id: 12, name: 'Sample Person', email: 'person@example.org', organisation: 'Example University', country: 'Germany', interest: 'Research collaboration', message: 'We are planning a study on automated hiring and would like to discuss access to the coded registry data.', note: null, handled_at: null, handled_by: null, created_at: daysAgo(0, 9).toISOString() },
  { id: 11, name: 'Sample Journalist', email: 'press@example.com', organisation: 'Example Newsroom', country: 'Switzerland', interest: 'Press', message: 'Could someone comment on the evaluation/deployment gap for a piece next week?', note: null, handled_at: null, handled_by: null, created_at: daysAgo(1).toISOString() },
  { id: 10, name: 'Sample Compliance Lead', email: 'compliance@example.net', organisation: 'Example Insurer AG', country: 'Switzerland', interest: 'Bias audit (Advisory)', message: 'We would like a pre-deployment fairness review of a pricing model before Q2.', note: null, handled_at: null, handled_by: null, created_at: daysAgo(2).toISOString() },
  { id: 9, name: 'Sample Student', email: 'student@example.edu', organisation: null, country: 'Austria', interest: 'Other', message: 'Are you offering internships next year?', note: 'Replied with the volunteer form.', handled_at: daysAgo(5).toISOString(), handled_by: 'Lea Rossi', created_at: daysAgo(6).toISOString() },
];
const FIRST = ['anna', 'ben', 'carla', 'david', 'elena', 'felix', 'greta', 'hugo', 'ines', 'jan', 'kim', 'luca', 'mia', 'noah', 'olga', 'paul', 'rosa', 'sven', 'tara', 'urs'];
const subscribers = Array.from({ length: 46 }, (_, i) => {
  const pending = i % 9 === 4;
  const d = Math.floor(rnd() * 120);
  return { id: 100 + i, email: `${FIRST[i % FIRST.length]}.${['example.org', 'example.com', 'example.net'][i % 3].split('.')[0]}${i}@${['example.org', 'example.com', 'example.net'][i % 3]}`, status: pending ? 'pending' : 'confirmed', source: pick(['footer', 'newsroom', 'about', 'app']), created_at: daysAgo(d).toISOString(), confirmed_at: pending ? null : daysAgo(Math.max(0, d - 1)).toISOString() };
}).sort((a, b) => b.created_at.localeCompare(a.created_at));
const sources = [
  ['eu-commission', 'European Commission', 'https://commission.europa.eu', 'EU'], ['eu-ai-office', 'EU AI Office', 'https://digital-strategy.ec.europa.eu', 'EU'],
  ['edpb', 'European Data Protection Board', 'https://www.edpb.europa.eu', 'EU'], ['council-of-europe', 'Council of Europe', 'https://www.coe.int', 'INT'],
  ['oecd-ai', 'OECD.AI', 'https://oecd.ai', 'INT'], ['uk-ico', "UK Information Commissioner's Office", 'https://ico.org.uk', 'UK'],
  ['us-nist', 'US NIST', 'https://www.nist.gov', 'US'], ['us-ftc', 'US Federal Trade Commission', 'https://www.ftc.gov', 'US'],
  ['ch-fdpic', 'Swiss FDPIC (EDÖB)', 'https://www.edoeb.admin.ch', 'CH'],
].map(([id, name, homepage, jurisdiction], i) => ({
  id, name, homepage, jurisdiction, ai_only: id.includes('ai'), feed_url: i < 6 ? homepage + '/sample-feed.xml' : null, active: i < 6,
  last_fetched_at: i < 6 ? daysAgo(0, 7).toISOString() : null, last_status: i < 6 ? (i === 3 ? 'http_404' : 'ok') : null, last_error: null, items: 0,
}));
const HEADLINES = [
  'Sample headline: Commission publishes guidance on high-risk AI classification', 'Sample headline: Data protection board adopts statement on AI models and personal data',
  'Sample headline: Regulator opens consultation on automated decision-making', 'Sample headline: Standards body releases draft AI risk management profile',
  'Sample headline: Council of Europe convention reaches new ratification', 'Sample headline: Enforcement action over undisclosed algorithmic pricing',
  'Sample headline: Guidance on transparency notices for AI systems', 'Sample headline: New code of practice for general-purpose AI providers',
  'Sample headline: Parliament committee hearing on AI in public services', 'Sample headline: Joint statement on facial recognition in public spaces',
];
const news = Array.from({ length: 24 }, (_, i) => {
  const s = sources[i % 6];
  s.items++;
  return { id: (i + 1).toString(16).padStart(32, 'a'), title: HEADLINES[i % HEADLINES.length], url: s.homepage + '/news/sample-' + i, published_at: daysAgo(Math.floor(i / 2)).toISOString(), jurisdictions: [s.jurisdiction], topics: [pick(['legislation', 'enforcement', 'guidance', 'standards', 'rights'])], hidden: i === 5, source: s.name, source_id: s.id, kind: 'rss', review: i < 9 ? 'new' : i < 13 ? 'dismissed' : 'added', hub_document_id: null, summary: null };
});
sources.unshift(
  { id: 'gdelt-world', name: 'World press (GDELT)', homepage: 'https://www.gdeltproject.org', kind: 'gdelt', query: '("artificial intelligence" OR "AI act" OR algorithmic) (regulation OR legislation OR law OR enforcement)', feed_url: null, to_newsroom: false, jurisdiction: null, ai_only: true, active: true, last_fetched_at: daysAgo(0, 9).toISOString(), last_status: 'ok', last_error: null, items: 0 },
  { id: 'us-federal-register', name: 'US Federal Register', homepage: 'https://www.federalregister.gov', kind: 'federal_register', query: '"artificial intelligence"', feed_url: null, to_newsroom: true, jurisdiction: 'US', ai_only: true, active: true, last_fetched_at: daysAgo(0, 9).toISOString(), last_status: 'ok', last_error: null, items: 0 });
sources.forEach((x) => { x.kind = x.kind || 'rss'; x.query = x.query || null; x.to_newsroom = x.to_newsroom ?? true; });
const PRESS = [['Sample press: Lawmakers agree on rules for AI in hiring', 'DE', 'legislation'], ['Sample press: Regulator fines lender over automated credit scoring', 'FR', 'enforcement'],
  ['Sample press: Court rules on algorithmic welfare checks', 'NL', 'rights'], ['Sample press: Government publishes AI procurement guidance', 'UK', 'guidance'], ['Sample press: Province proposes AI transparency bill', 'CA', 'legislation']];
PRESS.forEach(([t, j, topic], i) => { sources[0].items++; news.unshift({ id: (900 + i).toString(16).padStart(32, 'b'), title: t, url: 'https://press.example/' + i, published_at: daysAgo(i, 8).toISOString(), jurisdictions: [j], topics: [topic], hidden: false, source: 'World press (GDELT)', source_id: 'gdelt-world', kind: 'gdelt', review: 'new', hub_document_id: null, summary: 'press.example · ' + j }); });
sources[1].items++; news.unshift({ id: 'c'.repeat(32), title: 'Sample: Notice on artificial intelligence use in federal benefits programs', url: 'https://www.federalregister.gov/d/sample', published_at: daysAgo(1, 12).toISOString(), jurisdictions: ['US'], topics: ['guidance'], hidden: false, source: 'US Federal Register', source_id: 'us-federal-register', kind: 'federal_register', review: 'new', hub_document_id: null, summary: 'Notice — Sample Agency' });
let lastCrawl = daysAgo(0, 9).toISOString();
const SEED_DOCS = [
  ['EU AI Act — obligations for high-risk AI systems (sample)', 'EU', 'Cross-sector', 'Regulation', 'In force', '2024-08', ['EU AI Act']],
  ['Illinois BIPA enforcement update (sample)', 'US-IL', 'Employment / Biometrics', 'Enforcement action', 'In force', '2025-03', []],
  ['Colorado AI Act — high-risk system duties (sample)', 'US-CO', 'Cross-sector', 'Regulation', 'Enacted', '2026-02', ['NIST AI RMF']],
  ['ISO/IEC 42001 — AI management systems (sample)', 'INT', 'Cross-sector', 'Standard', 'Published', '2023-12', ['ISO/IEC 42001']],
  ['UK ICO guidance on AI and data protection (sample)', 'UK', 'Cross-sector', 'Regulatory guidance', 'Published', '2025-06', ['GDPR']],
  ['Brazil PL 2338/2023 AI framework (sample)', 'BR', 'Cross-sector', 'Draft legislation', 'In negotiation', '2025-09', []],
  ['Swiss approach to AI regulation (sample)', 'CH', 'Cross-sector', 'Policy statement', 'Published', '2025-02', ['Council of Europe AI Convention']],
];
const hubDocs = SEED_DOCS.map(([title, jurisdiction, sector, doc_type, stage, doc_date, frameworks], i) => ({ id: uuid(), title, jurisdiction, sector, doc_type, stage, doc_date, frameworks, tags: [],
  summary: i === 5 ? '' : 'Sample summary. Replace with a plain-language summary of what the instrument requires, of whom and from when.', source_url: 'https://example.org/source-' + i,
  published: i < 5, created_by: 'Lea Rossi', updated_by: 'Lea Rossi', created_at: daysAgo(60 - i * 5).toISOString(), updated_at: daysAgo(10 - i).toISOString(),
  events: [{ actor: 'Lea Rossi', action: 'created', from_stage: null, to_stage: stage, note: null, at: daysAgo(60 - i * 5).toISOString() }, ...(i < 5 ? [{ actor: 'Lea Rossi', action: 'published', at: daysAgo(10 - i).toISOString() }] : [])] }));
news.filter((n) => n.review === 'added').forEach((n, i) => { n.hub_document_id = hubDocs[i % hubDocs.length].id; });

// ---------------------------------------------------------------- experiments (Research)
const VIGNETTE = { conditions: [
  { id: 'a', name: 'A person decided', intro: 'Sample scenario. Sam applied for a small loan. A loan officer at the bank reviewed the application and declined it, without giving a reason.' },
  { id: 'b', name: 'An AI system decided', intro: 'Sample scenario. Sam applied for a small loan. An automated system at the bank reviewed the application and declined it, without giving a reason.' }],
  questions: [
    { id: 'fair', type: 'scale', prompt: 'How fair was this decision?', help: '', required: true, scale: { min: 1, max: 7, minLabel: 'Very unfair', maxLabel: 'Very fair' }, conditions: [], randomize: false },
    { id: 'trust', type: 'scale', prompt: 'How much would you trust this bank with your own application?', help: '', required: true, scale: { min: 1, max: 7, minLabel: 'Not at all', maxLabel: 'Completely' }, conditions: [], randomize: false },
    { id: 'appeal', type: 'single', prompt: 'If this happened to you, would you challenge the decision?', help: '', required: true, options: [{ code: 'yes', label: 'Yes' }, { code: 'maybe', label: 'Maybe' }, { code: 'no', label: 'No' }], conditions: [], randomize: false },
    { id: 'why', type: 'multi', prompt: 'What would you want to know?', help: 'Choose all that apply.', required: false, options: [{ code: 'reason', label: 'The reason' }, { code: 'data', label: 'What data was used' }, { code: 'human', label: 'Whether a person checked it' }, { code: 'appeal', label: 'How to appeal' }], conditions: [], randomize: true },
  ] };
const mkExp = (o) => ({ id: uuid(), summary: 'Sample study. A short survey about how people judge automated decisions. About 4 minutes, anonymous.', question: '', hypotheses: '', analysis_plan: '',
  target_n: 400, minutes: 4, jurisdictions: ['CH', 'DE', 'AT', 'FR'], consent_text: 'Sample consent text. This study is run by the aipolicy institute. Taking part is voluntary and anonymous. You can stop at any time. You must be 18 or older.',
  thanks_text: 'Thank you. Your answers have been recorded.', design: VIGNETTE, created_by: 'Mara Keller', created_at: daysAgo(40).toISOString(), updated_at: daysAgo(3).toISOString(),
  submitted_by: null, approved_by: null, approved_at: null, prereg_hash: null, launched_at: null, closed_at: null, responses: [], events: [], ...o });
const live = mkExp({ slug: 'who-decided', title: 'Who decided? Human vs automated loan decisions', status: 'live', question: 'Do people rate an identical loan refusal as less fair when an automated system made it?',
  hypotheses: 'H1: the mean fairness rating is lower in version B (AI) than in version A (person).', analysis_plan: 'Welch two-sample t-test on the 1–7 fairness rating; two-sided; alpha 0.05. Secondary: trust rating, same test.',
  submitted_by: 'Mara Keller', approved_by: 'Demo Director', approved_at: daysAgo(21).toISOString(), prereg_hash: 'a3f9c1e07b5d4e2f9a6c8b1d0e7f3a2c5b9d8e1f0a7c6b5d4e3f2a1b0c9d8e7f', launched_at: daysAgo(20).toISOString() });
for (let i = 0; i < 186; i++) {
  const v = i % 2 ? 'b' : 'a', base = v === 'a' ? 4.3 : 3.4;
  const r = () => Math.max(1, Math.min(7, Math.round(base + (rnd() - 0.5) * 3.2)));
  live.responses.push({ condition: v, day: day(Math.floor(rnd() * 20)), answers: { fair: r(), trust: Math.max(1, Math.min(7, r() - (rnd() > 0.6 ? 1 : 0))), appeal: rnd() < (v === 'b' ? 0.55 : 0.35) ? 'yes' : rnd() > 0.5 ? 'maybe' : 'no', why: ['reason', 'data', 'human', 'appeal'].filter(() => rnd() > 0.5) } });
}
const review = mkExp({ slug: 'explained-or-not', title: 'Does an explanation change how fair a rejection feels?', status: 'review', submitted_by: 'Mara Keller', question: 'Does adding a one-sentence explanation raise perceived fairness of an automated rejection?',
  hypotheses: 'H1: fairness ratings are higher when an explanation is given.', analysis_plan: 'Welch t-test on the fairness rating; alpha 0.05.',
  design: { conditions: [{ id: 'a', name: 'No explanation', intro: 'Sample scenario without an explanation.' }, { id: 'b', name: 'With explanation', intro: 'Sample scenario with a one-sentence explanation.' }], questions: VIGNETTE.questions.slice(0, 3) } });
const draft = mkExp({ slug: 'experiences-survey', title: 'Your experiences with automated decisions', status: 'draft', created_by: 'Jonas Weber', design: { conditions: [{ id: 'a', name: 'Everyone', intro: '' }], questions: [VIGNETTE.questions[2]] } });
const closed = mkExp({ slug: 'pilot-round', title: 'Pilot: fairness wording test', status: 'closed', submitted_by: 'Jonas Weber', approved_by: 'Mara Keller', approved_at: daysAgo(90).toISOString(), prereg_hash: 'f0e1d2c3b4a5968778695a4b3c2d1e0f1a2b3c4d5e6f708192a3b4c5d6e7f809', launched_at: daysAgo(88).toISOString(), closed_at: daysAgo(70).toISOString(), target_n: 60 });
for (let i = 0; i < 61; i++) closed.responses.push({ condition: i % 2 ? 'b' : 'a', day: day(70 + Math.floor(rnd() * 18)), answers: { fair: 2 + Math.floor(rnd() * 5), trust: 2 + Math.floor(rnd() * 5), appeal: pick(['yes', 'maybe', 'no']) } });
const experiments = [live, review, draft, closed];
experiments.forEach((e) => { e.events = [{ actor: e.created_by, action: 'created', note: null, at: e.created_at }, ...(e.submitted_by ? [{ actor: e.submitted_by, action: 'submit', note: null, at: daysAgo(25).toISOString() }] : []), ...(e.approved_by ? [{ actor: e.approved_by, action: 'approve', note: null, at: e.approved_at }] : []), ...(e.launched_at ? [{ actor: e.approved_by, action: 'launch', note: null, at: e.launched_at }] : []), ...(e.closed_at ? [{ actor: e.approved_by, action: 'close', note: null, at: e.closed_at }] : [])].reverse(); });

// ---------------------------------------------------------------- advisory and the firewall
const firewall = [
  { id: 1, organisation: 'Sample Insurer AG', aliases: ['SampleIns'], reason: 'registry_investigation', note: 'Pricing model reports (sample)', report_ref: null, opened_by: 'Mara Keller', opened_at: daysAgo(14).toISOString(), closed_at: null, closed_by: null },
  { id: 2, organisation: 'Sample Hiring Platform GmbH', aliases: [], reason: 'research_study', note: 'CV screening study (sample)', report_ref: null, opened_by: 'Jonas Weber', opened_at: daysAgo(40).toISOString(), closed_at: null, closed_by: null },
];
const ENG = [['Sample Bank SA', 'Bias audit', 'active', 'Measure', 'clear', true, 48000, -10], ['Sample Retailer AG', 'EU AI Act conformity assessment', 'proposal', null, 'clear', false, 36000, -40],
  ['Sample Insurer', 'Bias audit', 'enquiry', null, 'held', false, null, null], ['Sample Health Group', 'ISO/IEC 42001 readiness', 'scoping', null, 'clear', false, 22000, -60],
  ['Sample City Council', 'Workshop', 'delivered', null, 'cleared_by_director', true, 6000, 5], ['Sample Telecom', 'Expert report', 'active', 'Data audit', 'clear', true, 15000, -20]];
const engagements = ENG.map(([client_org, service, stage, step, independence, veto, value, due], i) => ({ id: uuid(), client_org, contact_name: 'Sample Contact', contact_email: 'contact@example.com', service, system_desc: 'Sample system description.', stage, step, independence,
  independence_note: independence === 'held' ? 'Matches firewall entry #1 (Sample Insurer AG, Registry investigation)' : independence === 'cleared_by_director' ? 'Matched a closed study; cleared: different legal entity (sample)' : null,
  no_veto_confirmed: veto, value_chf: value, due_on: due == null ? null : day(due), owner: 'Noah Meier', notes: '', created_at: daysAgo(30 - i * 3).toISOString(), updated_at: daysAgo(i).toISOString(),
  events: [{ actor: 'Noah Meier', action: 'created', note: null, at: daysAgo(30 - i * 3).toISOString() }, { actor: 'system', action: independence === 'held' ? 'independence review needed' : 'independence check clear', note: null, at: daysAgo(30 - i * 3).toISOString() }].reverse() }));
const sameOrg = (a, b) => { const n = (s) => s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').split(' ').filter((w) => w && !['ag', 'gmbh', 'sa', 'inc', 'ltd', 'llc', 'plc', 'group', 'holding'].includes(w)).join(' ');
  const x = n(a), y = n(b); if (!x || !y) return false; if (x === y) return true; const [sh, lo] = x.length <= y.length ? [x, y] : [y, x]; return sh.replace(/ /g, '').length >= 4 && ` ${lo} `.includes(` ${sh} `); };

const exportsLog = [
  { id: 2, scope: 'internal', k: 5, row_count: 11, purpose: 'Monthly descriptive statistics for the board pack', exported_by: 'Mara Keller', exported_at: daysAgo(12).toISOString() },
  { id: 1, scope: 'external', k: 10, row_count: 6, purpose: 'Sample: data-sharing pilot with a university partner under agreement', exported_by: 'Demo Director', exported_at: daysAgo(40).toISOString() },
];
const audit = [];
const log = (action, target = null, who = me.name, at = new Date()) => audit.unshift({ id: audit.length + 1, actor_name: who, action, target, at: at.toISOString() });
[['signed in', null, 'Mara Keller', 1], ['opened report', reports[5].ref, 'Mara Keller', 1], ['moved report to triage', reports[5].ref, 'Mara Keller', 1], ['hid a headline', HEADLINES[5].slice(0, 60), 'Lea Rossi', 2],
  ['marked enquiry done', 'enquiry #9', 'Lea Rossi', 5], ['exported research data (internal, k=5)', null, 'Mara Keller', 12], ['added team member (analyst)', 'analyst.two@aipolicy.ai', 'Demo Director', 40]]
  .reverse().forEach(([a, t, w, d]) => log(a, t, w, daysAgo(d)));

// ---------------------------------------------------------------- helpers
const ok = (data, status = 200) => ({ ok: true, status, data });
const bad = (status, error, extra = {}) => ({ ok: false, status, data: { error, ...extra } });
const areas = () => Object.keys(AREAS).filter((a) => AREAS[a].includes(me.role));
const can = (a) => AREAS[a].includes(me.role);
const meOut = () => ({ id: me.id, email: me.email, name: me.name, role: me.role, twoStep: me.totp_enabled, mustChangePassword: false, areas: areas() });
const nameOf = (id) => team.find((t) => t.id === id)?.name ?? null;
const paged = (arr, p, size = 25) => { const page = Math.max(1, Number(p) || 1); return { items: arr.slice((page - 1) * size, page * size), total: arr.length, page, pageSize: size }; };
const csv = (rows) => new Blob([rows.map((r) => r.join(',')).join('\r\n') + '\r\n'], { type: 'text/csv' });
const wait = (ms = 140) => new Promise((r) => setTimeout(r, ms));
let signedIn = false, pendingCode = false;

export async function request(method, path, body, { file = false } = {}) {
  await wait();
  const [p, qs] = path.split('?');
  const q = Object.fromEntries(new URLSearchParams(qs || ''));
  const seg = p.split('/').filter(Boolean);

  // --- auth
  if (p === '/auth/login') {
    if (!body?.email || !body?.password) return bad(401, 'wrong_credentials');
    const u = team.find((t) => t.email === body.email.trim().toLowerCase() && t.active) ?? null;
    if (!u) return bad(401, 'wrong_credentials');
    me = { ...u };
    if (u.totp_enabled) { pendingCode = true; return ok({ next: 'code' }); }
    signedIn = true; log('signed in'); return ok({ next: 'done', me: meOut() });
  }
  if (p === '/auth/login/code') { if (!pendingCode) return bad(401, 'signed_out'); if (!/^\d{6}$/.test(body?.code || '')) return bad(401, 'wrong_code'); signedIn = true; pendingCode = false; log('signed in'); return ok({ next: 'done', me: meOut() }); }
  if (p === '/auth/logout') { signedIn = false; return ok({ ok: true }); }
  if (!signedIn) return bad(401, 'signed_out');
  if (p === '/auth/me') return ok(meOut());
  const v3 = await demoV3({ method, p, seg, q, body, ok, bad, log, reports, experiments, team, SOURCES: demoSources, stories: demoStories, can, briefings: demoBriefings });
  if (v3) return v3;
  if (p === '/auth/password') { if ((body?.next || '').length < 12) return bad(400, 'weak_password', { min: 12 }); log('changed own password'); return ok({ ok: true }); }
  if (p === '/auth/two-step/setup') return ok({ secret: 'JBSWY3DPEHPK3PXPDEMOONLY2Q4R5S6T', url: 'otpauth://totp/aipolicy%20admin:' + encodeURIComponent(me.email) + '?secret=JBSWY3DPEHPK3PXPDEMOONLY2Q4R5S6T&issuer=aipolicy%20admin' });
  if (p === '/auth/two-step/enable') { if (!/^\d{6}$/.test(body?.code || '')) return bad(400, 'wrong_code'); me.totp_enabled = true; team.find((t) => t.id === me.id).totp_enabled = true; log('turned on two-step sign-in'); return ok({ ok: true }); }
  if (p === '/auth/two-step/disable') { if (!body?.password) return bad(400, 'wrong_password'); me.totp_enabled = false; team.find((t) => t.id === me.id).totp_enabled = false; log('turned off two-step sign-in'); return ok({ ok: true }); }

  if (p === '/meta') return ok({ hubTypes: HUB_TYPES, hubStages: HUB_STAGES, frameworks: FRAMEWORKS, services: SERVICES, steps: STEPS, statuses: STATUSES, needsReason: NEEDS_REASON, areas: AREAS, minPassword: 12, jurisdictions: JUR, topics: ['legislation', 'enforcement', 'guidance', 'standards', 'rights'] });

  // --- dashboard
  if (p === '/dashboard') {
    const out = { name: me.name };
    if (can('reports')) {
      const open = (r) => !['published', 'merged', 'rejected'].includes(r.status);
      out.reports = { new: reports.filter((r) => r.status === 'received').length, in_progress: reports.filter((r) => ['screening', 'triage', 'in_review', 'verifying'].includes(r.status)).length,
        held: reports.filter((r) => r.status === 'held').length, published: reports.filter((r) => r.status === 'published').length,
        mine: reports.filter((r) => r.assignee_id === me.id && open(r)).length, want_help: reports.filter((r) => r.want_help && open(r)).length,
        last7: reports.filter((r) => r.submitted_on > day(7)).length };
      out.unreadMessages = reports.filter((r) => r.messages.some((m) => m.from === 'reporter' && !m.readAt)).length;
      out.weekly = Array.from({ length: 8 }, (_, i) => { const end = 7 * (7 - i); return { week: day(end + 6), n: reports.filter((r) => r.submitted_on > day(end + 7) && r.submitted_on <= day(end)).length }; });
    }
    if (can('enquiries')) out.openEnquiries = enquiries.filter((e) => !e.handled_at).length;
    if (can('newsletter')) out.newsletter = { confirmed: subscribers.filter((s) => s.status === 'confirmed').length, pending: subscribers.filter((s) => s.status === 'pending').length, new30: subscribers.filter((s) => s.confirmed_at && s.confirmed_at > daysAgo(30).toISOString()).length };
    if (can('news')) out.news = { items7: news.filter((n) => n.published_at > daysAgo(7).toISOString()).length, active_sources: sources.filter((s) => s.active).length, failing: sources.filter((s) => s.active && s.last_status && !['ok', 'not_modified'].includes(s.last_status)).length };
    if (can('experiments')) out.experiments = { live: experiments.filter((e) => e.status === 'live').length, review: experiments.filter((e) => e.status === 'review').length,
      to_approve: experiments.filter((e) => e.status === 'review' && e.submitted_by !== me.name).length, drafts: experiments.filter((e) => e.status === 'draft').length,
      responses: experiments.filter((e) => e.status === 'live').reduce((a, e) => a + e.responses.length, 0), responses7: experiments.reduce((a, e) => a + e.responses.filter((r) => r.day > day(7)).length, 0) };
    if (can('firewall')) out.firewallOpen = firewall.filter((f) => !f.closed_at).length;
    if (can('hub')) out.hub = { to_review: news.filter((n) => n.review === 'new').length, published: hubDocs.filter((d) => d.published).length, drafts: hubDocs.filter((d) => !d.published).length, no_summary: hubDocs.filter((d) => !d.summary).length, last_crawl: lastCrawl };
    if (can('advisory')) { out.advisory = { pipeline: engagements.filter((e) => ['enquiry', 'scoping', 'proposal'].includes(e.stage)).length, active: engagements.filter((e) => e.stage === 'active').length, due_soon: engagements.filter((e) => e.stage === 'active' && e.due_on && e.due_on < day(-14)).length }; if (me.role === 'admin') out.advisory.holds = engagements.filter((e) => e.independence === 'held').length; }
    out.queues = intelQueues(can);
    if (can('activity')) out.activity = audit.slice(0, 8);
    return ok(out);
  }

  // --- reports
  if (seg[0] === 'reports' || seg[0] === 'inbox' || seg[0] === 'assignees') { if (!can('reports')) return bad(403, 'not_allowed'); }
  if (p === '/assignees') return ok({ items: team.filter((t) => t.active && t.role !== 'editor').map((t) => ({ id: t.id, name: t.name })) });
  if (p === '/inbox') return ok({ items: reports.filter((r) => r.messages.some((m) => m.from === 'reporter' && !m.readAt)).map((r) => ({ id: r.id, ref: r.ref, status: r.status, sector: r.sector, unread: r.messages.filter((m) => m.from === 'reporter' && !m.readAt).length, last_at: r.messages.at(-1).sentAt })) });
  if (p === '/reports') {
    let list = reports.slice();
    if (q.status === 'open') list = list.filter((r) => !['published', 'merged', 'rejected'].includes(r.status));
    else if (q.status) list = list.filter((r) => r.status === q.status);
    if (q.sector) list = list.filter((r) => r.sector === q.sector);
    if (q.country) list = list.filter((r) => r.country === q.country);
    if (q.severity) list = list.filter((r) => r.severity >= Number(q.severity));
    if (q.assigned === 'me') list = list.filter((r) => r.assignee_id === me.id);
    if (q.assigned === 'none') list = list.filter((r) => !r.assignee_id);
    if (q.help === '1') list = list.filter((r) => r.want_help);
    if (q.q) list = list.filter((r) => r.ref.includes(q.q.trim().toUpperCase()));
    list.sort((a, b) => (b.status === 'received') - (a.status === 'received') || b.submitted_on.localeCompare(a.submitted_on));
    const pg = paged(list.map((r) => ({ id: r.id, ref: r.ref, status: r.status, sector: r.sector, country: r.country, severity: r.severity, submitted_on: r.submitted_on, want_help: r.want_help, redacted: false, assignee: nameOf(r.assignee_id), unread: r.messages.filter((m) => m.from === 'reporter' && !m.readAt).length })), q.page);
    return ok({ ...pg, sectors: [...new Set(reports.map((r) => r.sector))].sort(), countries: [...new Set(reports.map((r) => r.country))].sort() });
  }
  if (seg[0] === 'reports' && seg[1]) {
    const r = reports.find((x) => x.id === seg[1]);
    if (!r) return bad(404, 'not_found');
    if (method === 'GET') {
      const out = { id: r.id, ref: r.ref, status: r.status, submittedOn: r.submitted_on, expiresOn: r.expires_on, redacted: false, instrumentVersion: '2', assignee: r.assignee_id ? { id: r.assignee_id, name: nameOf(r.assignee_id) } : null,
        facts: { sector: r.sector, decisionOutcome: r.decisionOutcome, country: r.country, timing: r.timing, aiInvolvement: r.aiInvolvement, confidence: r.confidence, role: r.role, age: r.age, gender: r.gender, peopleAffected: r.peopleAffected, humanReview: r.humanReview, severity: r.severity, biasBasis: r.biasBasis, evidence: r.evidence, desiredOutcomes: r.desiredOutcomes },
        text: { story: r.story, notes: r.notes, org: r.org, system: r.system, link: r.link, contact: null }, consents: r.consents, wantHelp: r.want_help, events: r.events, messages: r.messages.map((m) => ({ ...m })) };
      r.messages.forEach((m) => { if (m.from === 'reporter' && !m.readAt) m.readAt = new Date().toISOString(); });
      log('opened report', r.ref);
      return ok(out);
    }
    if (seg[2] === 'status') {
      if (NEEDS_REASON.includes(body.to) && !body.reason) return bad(400, 'reason_required');
      r.events.push({ actor: me.name, action: 'status', from_status: r.status, to_status: body.to, rationale: body.reason || null, occurred_at: new Date().toISOString() });
      log(`moved report to ${body.to}`, r.ref); r.status = body.to; return ok({ ok: true });
    }
    if (seg[2] === 'assign') { r.assignee_id = body.userId; const n = nameOf(body.userId); r.events.push({ actor: me.name, action: 'assigned', rationale: n ? `to ${n}` : 'unassigned', occurred_at: new Date().toISOString() }); log(n ? `assigned report to ${n}` : 'unassigned report', r.ref); return ok({ ok: true }); }
    if (seg[2] === 'note') { r.events.push({ actor: me.name, action: 'note', rationale: body.text, occurred_at: new Date().toISOString() }); log('added an internal note', r.ref); return ok({ ok: true }); }
    if (seg[2] === 'messages') { r.messages.push({ id: r.messages.length + 1, from: 'aipolicy', body: body.body, sentAt: new Date().toISOString(), readAt: null }); log('sent a message to the reporter', r.ref); return ok({ ok: true }, 201); }
  }

  // --- enquiries
  if (seg[0] === 'enquiries') {
    if (!can('enquiries')) return bad(403, 'not_allowed');
    if (method === 'GET') { const s = q.state || 'open'; return ok({ items: enquiries.filter((e) => s === 'all' || (s === 'open' ? !e.handled_at : !!e.handled_at)) }); }
    const e = enquiries.find((x) => x.id === Number(seg[1]));
    if (body.done !== undefined) { e.handled_at = body.done ? new Date().toISOString() : null; e.handled_by = body.done ? me.name : null; }
    if (body.note !== undefined) e.note = body.note || null;
    log(body.done === true ? 'marked enquiry done' : body.done === false ? 'reopened enquiry' : 'edited enquiry note', `enquiry #${e.id}`);
    return ok({ ok: true });
  }

  // --- newsletter
  if (seg[0] === 'subscribers' || p === '/subscribers.csv') {
    if (!can('newsletter')) return bad(403, 'not_allowed');
    if (p === '/subscribers.csv') { log('downloaded the confirmed subscriber list'); return { ok: true, status: 200, blob: csv([['email', 'confirmed_at', 'source'], ...subscribers.filter((s) => s.status === 'confirmed').map((s) => [s.email, s.confirmed_at, s.source])]), name: 'aipolicy-subscribers-demo.csv' }; }
    if (method === 'DELETE') { const i = subscribers.findIndex((s) => s.id === Number(seg[1])); subscribers.splice(i, 1); log('removed a subscriber', `subscriber #${seg[1]}`); return { ok: true, status: 204, data: null }; }
    let list = subscribers;
    if (q.status) list = list.filter((s) => s.status === q.status);
    if (q.q) list = list.filter((s) => s.email.includes(q.q.trim().toLowerCase()));
    return ok(paged(list, q.page));
  }

  // --- news
  if (seg[0] === 'news') {
    if (!can('news')) return bad(403, 'not_allowed');
    if (p === '/news/items') {
      let list = news.filter((n) => n.kind !== 'gdelt'); // press coverage never reaches the public newsroom
      if (q.show === 'hidden') list = list.filter((n) => n.hidden); else if (q.show !== 'all') list = list.filter((n) => !n.hidden);
      if (q.q) list = list.filter((n) => n.title.toLowerCase().includes(q.q.toLowerCase()));
      if (q.source) list = list.filter((n) => n.source_id === q.source);
      return ok(paged(list, q.page));
    }
    if (seg[1] === 'items') { const n = news.find((x) => x.id === seg[2]); n.hidden = body.hidden; log(body.hidden ? 'hid a headline' : 'restored a headline', n.title.slice(0, 80)); return ok({ ok: true }); }
    if (p === '/news/sources' && method === 'GET') return ok({ items: sources.slice().sort((a, b) => a.name.localeCompare(b.name)) });
    if (p === '/news/sources') {
      if (!/^https:\/\//.test(body.homepage) || (body.feedUrl && !/^https:\/\//.test(body.feedUrl))) return bad(400, 'invalid', { fields: ['homepage'] });
      const id = body.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      if (sources.some((s) => s.id === id)) return bad(409, 'exists');
      sources.push({ id, name: body.name, homepage: body.homepage, kind: body.kind || 'rss', query: body.query || null, to_newsroom: body.kind !== 'gdelt', feed_url: body.kind === 'rss' || !body.kind ? body.feedUrl || null : null, jurisdiction: body.jurisdiction, ai_only: body.aiOnly, active: body.active && !!body.feedUrl, last_fetched_at: null, last_status: null, last_error: null, items: 0 });
      log('added a news source', body.name); return ok({ id }, 201);
    }
    const s = sources.find((x) => x.id === seg[2]);
    if (!s) return bad(404, 'not_found');
    if (seg[3] === 'fetch') { s.last_fetched_at = new Date().toISOString(); s.last_status = 'ok'; log('fetched a news source now', s.name); return ok({ added: 0, status: 'ok', error: null }); }
    if (body.feedUrl && !/^https:\/\//.test(body.feedUrl)) return bad(400, 'invalid', { fields: ['feedUrl'] });
    Object.assign(s, { kind: body.kind ?? s.kind, query: body.query !== undefined ? body.query || null : s.query, name: body.name ?? s.name, homepage: body.homepage ?? s.homepage, feed_url: body.feedUrl !== undefined ? body.feedUrl || null : s.feed_url, jurisdiction: body.jurisdiction !== undefined ? body.jurisdiction : s.jurisdiction, ai_only: body.aiOnly ?? s.ai_only });
    s.active = (body.active ?? s.active) && !!(s.kind === 'rss' ? s.feed_url : s.query);
    log('edited a news source', s.name); return ok({ ok: true });
  }

  // --- research
  if (seg[0] === 'research') {
    if (!can('research')) return bad(403, 'not_allowed');
    if (p === '/research/exports') return ok({ items: exportsLog, eligible: { internal: reports.filter((r) => r.status !== 'rejected').length, external: reports.filter((r) => r.consents.share && !['rejected', 'merged'].includes(r.status)).length } });
    if ((body.purpose || '').trim().length < 10) return bad(400, 'invalid', { fields: ['purpose'] });
    const rows = reports.filter((r) => r.status !== 'rejected' && (body.scope === 'internal' || (r.consents.share && r.status !== 'merged')));
    exportsLog.unshift({ id: exportsLog.length + 1, scope: body.scope, k: body.k, row_count: rows.length, purpose: body.purpose, exported_by: me.name, exported_at: new Date().toISOString() });
    log(`exported research data (${body.scope}, k=${body.k})`);
    return { ok: true, status: 200, blob: csv([['research_id', 'submitted_month', 'sector', 'country', 'severity', 'note'], ...rows.map((r) => [uuid(), r.submitted_on.slice(0, 7), `"${r.sector}"`, r.country, r.severity, 'demo'])]), name: `aipolicy-registry-${body.scope}-demo.csv` };
  }

  // --- team
  if (seg[0] === 'team') {
    if (!can('team')) return bad(403, 'not_allowed');
    if (p === '/team' && method === 'GET') return ok({ items: team.slice().sort((a, b) => (b.active - a.active) || a.name.localeCompare(b.name)) });
    if (p === '/team') {
      if (team.some((t) => t.email === body.email.toLowerCase())) return bad(409, 'exists');
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(body.email) || (body.name || '').trim().length < 2) return bad(400, 'invalid', { fields: ['email'] });
      const u = { id: uuid(), email: body.email.toLowerCase(), name: body.name, role: body.role, active: true, totp_enabled: false, must_change_password: true, created_at: new Date().toISOString(), last_login_at: null, locked: false };
      team.push(u); log(`added team member (${body.role})`, u.email); return ok({ id: u.id, temporaryPassword: 'demo-only-xxxx-xxxx' }, 201);
    }
    const u = team.find((t) => t.id === seg[1]);
    if (!u) return bad(404, 'not_found');
    if (seg[2] === 'reset-password') { u.must_change_password = true; log('reset a password', u.email); return ok({ temporaryPassword: 'demo-only-xxxx-xxxx' }); }
    if (seg[2] === 'reset-two-step') { u.totp_enabled = false; log('reset two-step sign-in', u.email); return ok({ ok: true }); }
    if (u.id === me.id && (body.active === false || (body.role && body.role !== 'admin'))) return bad(400, 'not_on_yourself');
    if (u.role === 'admin' && (body.active === false || (body.role && body.role !== 'admin')) && !team.some((t) => t.id !== u.id && t.role === 'admin' && t.active)) return bad(400, 'last_admin');
    Object.assign(u, { role: body.role ?? u.role, active: body.active ?? u.active, name: body.name ?? u.name });
    log(body.active === false ? 'deactivated team member' : body.active === true ? 'reactivated team member' : 'changed team member', u.email);
    return ok({ ok: true });
  }

  if (p === '/activity') {
    if (!can('activity')) return bad(403, 'not_allowed');
    const s = (q.q || '').toLowerCase();
    return ok(paged(audit.filter((a) => !s || [a.actor_name, a.action, a.target || ''].join(' ').toLowerCase().includes(s)), q.page, 50));
  }

  // --- experiments
  if (seg[0] === 'experiments') {
    if (!can('experiments')) return bad(403, 'not_allowed');
    const e = seg[1] ? experiments.find((x) => x.id === seg[1]) : null;
    if (p === '/experiments' && method === 'GET') return ok({ items: experiments.slice().sort((a, b) => ['live', 'review', 'approved', 'paused', 'draft', 'closed'].indexOf(a.status) - ['live', 'review', 'approved', 'paused', 'draft', 'closed'].indexOf(b.status)).map((x) => ({ id: x.id, slug: x.slug, title: x.title, status: x.status, target_n: x.target_n, minutes: x.minutes, created_by: x.created_by, updated_at: x.updated_at, launched_at: x.launched_at, closed_at: x.closed_at, questions: x.design.questions.length, versions: x.design.conditions.length, responses: x.responses.length })) });
    if (p === '/experiments') { const x = mkExp({ slug: body.title.toLowerCase().replace(/[^a-z0-9]+/g, '-'), title: body.title, status: 'draft', created_by: me.name, created_at: new Date().toISOString(), updated_at: new Date().toISOString(), summary: '', consent_text: '', thanks_text: '', design: { conditions: [{ id: 'a', name: 'Version A', intro: '' }], questions: [] } }); x.events = [{ actor: me.name, action: 'created', at: new Date().toISOString() }]; experiments.unshift(x); log('created an experiment', x.title); return ok({ id: x.id }, 201); }
    if (!e) return bad(404, 'not_found');
    const missing = () => [!e.summary && 'A public description for respondents', !e.question && 'The research question', !e.hypotheses && 'Hypotheses', !e.analysis_plan && 'The analysis plan', !e.consent_text && 'Consent text', !e.design.questions.length && 'At least one question'].filter(Boolean);
    const step = (to, action) => { e.status = to; e.updated_at = new Date().toISOString(); e.events.unshift({ actor: me.name, action, note: body?.note || null, at: new Date().toISOString() }); log({ submit: 'sent an experiment for review', approve: 'approved an experiment (protocol locked)', launch: 'launched an experiment', pause: 'paused an experiment', close: 'closed an experiment', return: 'returned an experiment for changes' }[action], e.title); return ok({ ok: true }); };
    if (method === 'GET' && !seg[2]) { const byV = {}; e.responses.forEach((r) => { byV[r.condition] = (byV[r.condition] || 0) + 1; }); return ok({ ...e, responses: undefined, missing: missing(), responsesByVersion: byV, fingerprintOk: e.prereg_hash ? true : null }); }
    if (method === 'PUT') { if (e.status !== 'draft') return bad(409, 'locked'); Object.assign(e, body, { updated_at: new Date().toISOString() }); return ok({ ok: true }); }
    if (method === 'DELETE') { if (e.status !== 'draft') return bad(409, 'locked'); experiments.splice(experiments.indexOf(e), 1); log('deleted a draft experiment', e.title); return { ok: true, status: 204, data: null }; }
    if (seg[2] === 'submit') { if (e.status !== 'draft') return bad(409, 'wrong_status'); const m = missing(); if (m.length) return bad(400, 'incomplete', { missing: m }); e.submitted_by = me.name; return step('review', 'submit'); }
    if (seg[2] === 'return') { if (!body?.note) return bad(400, 'reason_required'); return step('draft', 'return'); }
    if (seg[2] === 'approve') { if (e.submitted_by === me.name) return bad(403, 'second_person_required'); e.approved_by = me.name; e.approved_at = new Date().toISOString(); e.prereg_hash = Array.from({ length: 64 }, () => '0123456789abcdef'[Math.floor(Math.random() * 16)]).join(''); return step('approved', 'approve'); }
    if (seg[2] === 'launch') { e.launched_at = e.launched_at || new Date().toISOString(); return step('live', 'launch'); }
    if (seg[2] === 'pause') return step('paused', 'pause');
    if (seg[2] === 'close') { e.closed_at = new Date().toISOString(); return step('closed', 'close'); }
    if (seg[2] === 'duplicate') { const x = mkExp({ ...JSON.parse(JSON.stringify(e)), id: uuid(), slug: e.slug + '-v2', title: e.title + ' (new version)', status: 'draft', created_by: me.name, submitted_by: null, approved_by: null, approved_at: null, prereg_hash: null, launched_at: null, closed_at: null, responses: [], events: [{ actor: me.name, action: 'created', note: 'copied from ' + e.slug, at: new Date().toISOString() }] }); experiments.unshift(x); log('duplicated an experiment', e.title); return ok({ id: x.id }, 201); }
    if (seg[2] === 'results') {
      const d = e.design, rows = e.responses;
      const versions = d.conditions.map((v) => ({ id: v.id, name: v.name, n: rows.filter((r) => r.condition === v.id).length }));
      const questions = d.questions.map((q) => ({ id: q.id, type: q.type, prompt: q.prompt, options: q.options || [], scale: q.scale || null, perVersion: d.conditions.filter((v) => !(q.conditions || []).length || q.conditions.includes(v.id)).map((v) => {
        const rs = rows.filter((r) => r.condition === v.id && r.answers[q.id] !== undefined);
        if (q.type === 'scale') { const vals = rs.map((r) => r.answers[q.id]); const mean = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null; const sd = vals.length > 1 ? Math.sqrt(vals.reduce((a, b) => a + (b - mean) ** 2, 0) / (vals.length - 1)) : null; const counts = {}; for (let i = q.scale.min; i <= q.scale.max; i++) counts[i] = vals.filter((x) => x === i).length; return { version: v.id, answered: rs.length, mean, sd, counts }; }
        if (q.type === 'single' || q.type === 'multi') { const counts = Object.fromEntries(q.options.map((o) => [o.code, 0])); rs.forEach((r) => [].concat(r.answers[q.id]).forEach((c) => { counts[c]++; })); return { version: v.id, answered: rs.length, counts }; }
        return { version: v.id, answered: rs.length, texts: rs.map((r) => r.answers[q.id]) };
      }) }));
      return ok({ total: rows.length, target: e.target_n, versions, questions, daily: [] });
    }
    if (seg[2] === 'responses.csv') { log('downloaded experiment responses', e.title); return { ok: true, status: 200, blob: csv([['version', 'submitted_month', ...e.design.questions.map((q) => q.id)], ...e.responses.map((r) => [r.condition, r.day.slice(0, 7), ...e.design.questions.map((q) => [].concat(r.answers[q.id] ?? '').join('|'))])]), name: `aipolicy-experiment-${e.slug}-demo.csv` }; }
  }

  // --- hub
  if (seg[0] === 'hub') {
    if (!can('hub')) return bad(403, 'not_allowed');
    if (p === '/hub/crawl') { lastCrawl = new Date().toISOString(); sources.forEach((x) => { if (x.active) { x.last_fetched_at = lastCrawl; x.last_status = 'ok'; } }); log('ran the policy crawler now'); return ok({ sources: sources.filter((x) => x.active).length, added: 0, perSource: {} }); }
    if (p === '/hub/found') {
      let list = news.filter((n) => n.review === (q.review || 'new'));
      if (q.kind) list = list.filter((n) => n.kind === q.kind);
      if (q.q) list = list.filter((n) => n.title.toLowerCase().includes(q.q.toLowerCase()));
      const counts = { new: 0, added: 0, dismissed: 0 }; news.forEach((n) => { counts[n.review]++; });
      return ok({ ...paged(list, q.page), counts });
    }
    if (seg[1] === 'found') { const n = news.find((x) => x.id === seg[2]); n.review = seg[3] === 'dismiss' ? 'dismissed' : 'new'; return ok({ ok: true }); }
    if (p === '/hub/documents' && method === 'GET') {
      let list = hubDocs.slice().sort((a, b) => b.updated_at.localeCompare(a.updated_at));
      if (q.q) list = list.filter((d) => (d.title + d.summary).toLowerCase().includes(q.q.toLowerCase()));
      if (q.jurisdiction) list = list.filter((d) => d.jurisdiction.split('-')[0] === q.jurisdiction);
      if (q.type) list = list.filter((d) => d.doc_type === q.type);
      if (q.stage) list = list.filter((d) => d.stage === q.stage);
      if (q.published === '1') list = list.filter((d) => d.published); if (q.published === '0') list = list.filter((d) => !d.published);
      return ok({ ...paged(list.map((d) => ({ ...d, needs_summary: !d.summary })), q.page), stats: { total: hubDocs.length, published: hubDocs.filter((d) => d.published).length, drafts: hubDocs.filter((d) => !d.published).length, no_summary: hubDocs.filter((d) => !d.summary).length }, types: HUB_TYPES, stages: HUB_STAGES, frameworks: FRAMEWORKS });
    }
    if (p === '/hub/documents') {
      if (!/^[A-Z]{2,3}(-[A-Z0-9]{1,4})?$/.test(body.jurisdiction || '') || !/^\d{4}-\d{2}(-\d{2})?$/.test(body.doc_date || '') || !/^https?:\/\/.+\..+/.test(body.source_url || '') || (body.title || '').trim().length < 3) return bad(400, 'invalid', { fields: [!/^https?:\/\/.+\..+/.test(body.source_url || '') && 'source_url', (body.title || '').trim().length < 3 && 'title'].filter(Boolean) });
      const { fromItem, ...rest } = body; const d = { ...rest, id: uuid(), published: false, created_by: me.name, updated_by: me.name, created_at: new Date().toISOString(), updated_at: new Date().toISOString(), events: [{ actor: me.name, action: 'created', to_stage: rest.stage, note: fromItem ? 'from the crawler queue' : null, at: new Date().toISOString() }] };
      hubDocs.unshift(d); if (fromItem) { const n = news.find((x) => x.id === fromItem); if (n) { n.review = 'added'; n.hub_document_id = d.id; } } log('added a Hub document', d.title); return ok({ id: d.id }, 201);
    }
    const d = hubDocs.find((x) => x.id === seg[2]);
    if (!d) return bad(404, 'not_found');
    if (method === 'GET') return ok({ ...d, events: d.events.slice().reverse(), items: news.filter((n) => n.hub_document_id === d.id).map((n) => ({ id: n.id, title: n.title, url: n.url, published_at: n.published_at, source: n.source })) });
    if (method === 'PUT') { const { note, ...rest } = body; if (rest.stage && rest.stage !== d.stage) d.events.push({ actor: me.name, action: 'stage', from_stage: d.stage, to_stage: rest.stage, note, at: new Date().toISOString() }); else d.events.push({ actor: me.name, action: 'edited', at: new Date().toISOString() }); Object.assign(d, rest, { updated_by: me.name, updated_at: new Date().toISOString() }); log('edited a Hub document', d.title); return ok({ ok: true }); }
    if (seg[3] === 'publish') { if (body.published && !d.summary) return bad(400, 'summary_required'); d.published = body.published; d.events.push({ actor: me.name, action: body.published ? 'published' : 'unpublished', at: new Date().toISOString() }); log(body.published ? 'published a Hub document' : 'unpublished a Hub document', d.title); return ok({ ok: true }); }
    if (method === 'DELETE') { if (d.published) return bad(409, 'unpublish_first'); hubDocs.splice(hubDocs.indexOf(d), 1); return { ok: true, status: 204, data: null }; }
  }

  // --- advisory
  if (seg[0] === 'engagements') {
    if (!can('advisory')) return bad(403, 'not_allowed');
    const admin = me.role === 'admin';
    const shown = (e) => { const o = { ...e, events: undefined }; if (!admin) { delete o.independence_note; if (['held', 'pending'].includes(o.independence)) o.independence = 'review'; } return o; };
    if (p === '/engagements' && method === 'GET') return ok({ items: engagements.slice().sort((a, b) => b.updated_at.localeCompare(a.updated_at)).map(shown), services: SERVICES, steps: STEPS });
    if (p === '/engagements') {
      const hit = firewall.find((f) => !f.closed_at && [f.organisation, ...f.aliases].some((n) => sameOrg(body.client_org, n)));
      const e = { id: uuid(), ...body, stage: 'enquiry', step: null, independence: hit ? 'held' : 'clear', independence_note: hit ? `Matches firewall entry #${hit.id} (${hit.organisation})` : null, no_veto_confirmed: false, owner: me.name, notes: '', created_at: new Date().toISOString(), updated_at: new Date().toISOString(),
        events: [{ actor: 'system', action: hit ? 'independence review needed' : 'independence check clear', at: new Date().toISOString() }, { actor: me.name, action: 'created', at: new Date().toISOString() }] };
      engagements.unshift(e); if (body.enquiry_id) { const q2 = enquiries.find((x) => x.id === body.enquiry_id); if (q2 && !q2.handled_at) { q2.handled_at = new Date().toISOString(); q2.handled_by = me.name; } } log('opened an engagement', e.client_org); return ok({ id: e.id }, 201);
    }
    const e = engagements.find((x) => x.id === seg[1]);
    if (!e) return bad(404, 'not_found');
    const ev = (action, note) => { e.events.unshift({ actor: me.name, action, note: note || null, at: new Date().toISOString() }); e.updated_at = new Date().toISOString(); };
    if (method === 'GET') return ok({ ...shown(e), events: e.events.filter((x) => admin || !/independence (review|cleared|declined)/.test(x.action)).map((x) => ({ ...x, note: admin ? x.note : null })), services: SERVICES, steps: STEPS });
    if (method === 'PUT') { Object.assign(e, body); ev('edited'); return ok({ ok: true }); }
    if (seg[2] === 'no-veto') { e.no_veto_confirmed = body.confirmed; ev(body.confirmed ? 'confirmed the contract has no client veto' : 'withdrew the no-veto confirmation'); return ok({ ok: true }); }
    if (seg[2] === 'stage') {
      const indep = ['clear', 'cleared_by_director'].includes(e.independence);
      if (['proposal', 'active', 'delivered'].includes(body.stage) && !indep) return bad(409, 'independence_review');
      if (body.stage === 'active' && !e.no_veto_confirmed) return bad(409, 'no_veto_required');
      if (body.stage === 'declined' && !body.note) return bad(400, 'reason_required');
      const step = body.stage === 'active' ? (body.step || e.step || 'Scope') : null;
      ev(body.stage === 'active' && e.stage === 'active' ? `step: ${step}` : `moved to ${body.stage}${step ? ` (${step})` : ''}`, body.note); e.stage = body.stage; e.step = step;
      log(`moved an engagement to ${body.stage}${step ? ' · ' + step : ''}`, e.client_org); return ok({ ok: true });
    }
    if (seg[2] === 'independence') { if (!admin) return bad(403, 'not_allowed'); if ((body.note || '').length < 5) return bad(400, 'reason_required'); if (body.decision === 'clear') { e.independence = 'cleared_by_director'; ev('independence cleared', body.note); } else { e.independence = 'declined'; e.stage = 'declined'; ev('independence declined', body.note); } log(body.decision === 'clear' ? 'cleared a firewall hold' : 'declined an engagement (firewall)', e.client_org); return ok({ ok: true }); }
  }
  if (seg[0] === 'firewall') {
    if (!can('firewall')) return bad(403, 'not_allowed');
    if (method === 'GET') return ok({ items: firewall.slice().sort((a, b) => (!!a.closed_at - !!b.closed_at) || b.opened_at.localeCompare(a.opened_at)), holds: engagements.filter((e) => e.independence === 'held').length });
    if (seg[2] === 'close') { const f = firewall.find((x) => x.id === Number(seg[1])); f.closed_at = new Date().toISOString(); f.closed_by = me.name; log('closed a firewall entry', f.organisation); return ok({ ok: true }); }
    const f = { id: firewall.length + 1, ...body, aliases: body.aliases || [], opened_by: me.name, opened_at: new Date().toISOString(), closed_at: null, closed_by: null };
    firewall.unshift(f); let holds = 0;
    engagements.filter((e) => !['closed', 'declined'].includes(e.stage) && !['held', 'declined'].includes(e.independence) && [f.organisation, ...f.aliases].some((n) => sameOrg(e.client_org, n))).forEach((e) => { e.independence = 'held'; e.independence_note = `Matches firewall entry #${f.id} (${f.organisation})`; e.events.unshift({ actor: 'system', action: 'independence review needed', at: new Date().toISOString() }); holds++; });
    log('added an organisation to the firewall register', f.organisation); return ok({ id: f.id, holds }, 201);
  }
  const intel = intelDemo({ method, p, seg, q, body, me, can, ok, bad, log, subscribers });
  if (intel) return intel;
  return bad(404, 'not_found');
}
