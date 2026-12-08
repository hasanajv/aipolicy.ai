// Demo backend: answers the same requests as the real API, in the browser, from invented sample data.
// Used only by `npm run build:demo` for previews. Nothing is sent anywhere and nothing is saved —
// reloading the page resets everything.
export const DEMO = true;
import { intelDemo, intelQueues, demoStories, demoSources, demoBriefings } from './demo-intel.js';
import { hubDemo, hubDash, hubPending, demoDatabases } from './demo-hub.js';
import { incidentsDemo, incidentsSummary } from './demo-incidents.js';
import { newsDemo } from './demo-news.js';
import { weeklyDemo } from './demo-weekly.js';
import { researchOutputsDemo } from './demo-research-outputs.js';
import { accountabilityIndexDemo } from './demo-accountability-index.js';
import { correctionsDemo } from './demo-corrections.js';
import { demoV3, workbook } from './demo-v3.js';
import { seedRegistry, demoRegistry } from './demo-registry.js';
import { seedLab, demoLab, AUDIENCE as LAB_AUDIENCE, installDemoPreview } from './demo-lab.js';
import { sourcesDemo } from './demo-sources.js';
import { entitiesDemo } from './demo-entities.js';
import { recordsDemo } from './demo-records.js';
import { lawReviewDemo } from './demo-law-review.js';
import { changesDemo } from './demo-changes.js';
import { duplicatesDemo } from './demo-duplicates.js';
import { relationshipsDemo } from './demo-relationships.js';
import { knowledgeDemo } from './demo-knowledge.js';
import { analysisDemo } from './demo-analysis.js';
import { provisionsDemo } from './demo-provisions.js';
import { provisionHistoryDemo } from './demo-provision-history.js';   // S2 text versions and answer history (sample data)
import { stateDutiesDemo } from './demo-state-duties.js';   // S3 duties on the state (sample data)
import { intelObservatoriesDemo } from './demo-intel-observatories.js';
import { jobsDemo, jobsAttention } from './demo-jobs.js';
import { observatoryDemo } from './demo-observatory.js';
import { whereToTurnDemo } from './demo-where-to-turn.js';
import { officeLookupDemo } from './demo-office-lookup.js';   // Phase 9: public offices and chart embeds (sample data only)
import { inNumbersDemo } from './demo-in-numbers.js';   // Phase 8: In numbers and risk profiles (sample data only)
import { publicProcurementDemo } from './demo-public-procurement.js';
import { commitmentsDemo } from './demo-commitments.js';   // Commitments Tracker review queue (sample promises only, marked demo)   // Where to turn review queue (sample routes only, marked demo)
import { debatesDemo } from './demo-debates.js';   // Phase 10 B-E: bills, compare proposals, key texts, debate pages (sample items only, marked demo)
import { governanceDemo } from './demo-governance.js';
import { coverageDemo } from './demo-coverage.js';
import { apiDemo } from './demo-api.js';
import { backlogDemo } from './demo-backlog.js';
import { AREAS, ROLE_CAPABILITIES, MATRIX } from './demo-roles.js';
import { configDemo } from './demo-config.js';
import { controlDemo } from './demo-control.js';
import { workspacesDemo } from './demo-workspaces.js';
import { monthlyUpdateDemo } from './demo-monthly-update.js';
import { costControlDemo } from './demo-cost.js';
import { commerceDemo } from './demo-commerce.js';   // aipolicy 2.0 Phase 6 commerce (sample data, labelled; no prices set)
import { automationDemo } from './demo-automation.js';   // aipolicy 2.0 WP4.1/4.2 schedules and the monthly cycle (sample data, labelled)
import { agentsDemo } from './demo-agents.js';   // aipolicy 2.0 WP4.4 AI agents and Update approvals (sample data, labelled)
import { dbWorkspaceDemo } from './demo-db-workspace.js';
import { ownerDemo } from './demo-owner.js';
import { newName } from './grouping.js';

// The seven-role matrix (M6.6) is generated from the API's permission table: demo-roles.js.
const FRAMEWORKS = ['EU AI Act', 'GDPR', 'ISO/IEC 42001', 'NIST AI RMF', 'OECD AI Principles', 'Council of Europe AI Convention', 'UNESCO Recommendation'];
const SERVICES = ['Bias audit', 'EU AI Act conformity assessment', 'ISO/IEC 42001 readiness', 'Expert report', 'Workshop'];
const STEPS = ['Scope', 'Data audit', 'Measure', 'Remediate', 'Report'];
const ENG_LIFECYCLE = ['enquiry', 'screening', 'conflict_check', 'scoping', 'proposal', 'approval', 'engagement', 'delivery', 'report', 'closed'];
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
  { id: uuid(), email: 'director@example.org', name: 'Valon Hasanaj', role: 'super_admin', active: true, totp_enabled: true, must_change_password: false, created_at: daysAgo(120).toISOString(), last_login_at: daysAgo(0, 8).toISOString(), locked: false },
  { id: uuid(), email: 'analyst.one@example.org', name: 'Demo analyst A', role: 'analyst', active: true, totp_enabled: true, must_change_password: false, created_at: daysAgo(90).toISOString(), last_login_at: daysAgo(1).toISOString(), locked: false },
  { id: uuid(), email: 'analyst.two@example.org', name: 'Demo analyst B', role: 'analyst', active: true, totp_enabled: false, must_change_password: false, created_at: daysAgo(40).toISOString(), last_login_at: daysAgo(3).toISOString(), locked: false },
  { id: uuid(), email: 'editor@example.org', name: 'Demo editor', role: 'editor', active: true, totp_enabled: true, must_change_password: false, created_at: daysAgo(60).toISOString(), last_login_at: daysAgo(2).toISOString(), locked: false },
  { id: uuid(), email: 'advisory@example.org', name: 'Demo advisor', role: 'advisor', active: true, totp_enabled: true, must_change_password: false, created_at: daysAgo(30).toISOString(), last_login_at: daysAgo(1).toISOString(), locked: false },
  { id: uuid(), email: 'researcher@example.org', name: 'Demo researcher', role: 'researcher', active: true, totp_enabled: true, must_change_password: false, created_at: daysAgo(20).toISOString(), last_login_at: daysAgo(4).toISOString(), locked: false },
  { id: uuid(), email: 'reviewer@example.org', name: 'Demo read-only reviewer', role: 'reviewer', active: true, totp_enabled: false, must_change_password: false, created_at: daysAgo(10).toISOString(), last_login_at: daysAgo(6).toISOString(), locked: false },
  { id: uuid(), email: 'finance@example.org', name: 'Demo finance administrator', role: 'finance_admin', active: true, totp_enabled: true, must_change_password: false, created_at: daysAgo(5).toISOString(), last_login_at: daysAgo(1).toISOString(), locked: false },
  { id: uuid(), email: 'former@example.org', name: 'Former team member (demo)', role: 'editor', active: false, totp_enabled: false, must_change_password: false, created_at: daysAgo(200).toISOString(), last_login_at: daysAgo(95).toISOString(), locked: false },
];
// The signed-in person: `role` is the permission level the demo modules compare with ('admin' for a super admin, as in
// the API), `accountRole` the stored role (M1.3).
const sessionOf = (u) => ({ ...u, accountRole: u.role, role: u.role === 'super_admin' ? 'admin' : u.role });
let me = sessionOf(team[0]);
// M1.3: sample sessions (browser and system only) and recovery codes. Invented sample values.
const demoSessions = new Map();
const sampleSessions = (u, current) => [
  { id: uuid(), current, waitingForCode: false, device: 'Firefox on macOS', signedInWith: u.totp_enabled ? 'code' : 'password', createdAt: daysAgo(0, 8).toISOString(), lastSeenAt: new Date().toISOString(), expiresAt: daysAgo(-1, 8).toISOString() },
  ...(u.totp_enabled ? [{ id: uuid(), current: false, waitingForCode: false, device: 'Safari on iOS', signedInWith: 'code', createdAt: daysAgo(0, 7).toISOString(), lastSeenAt: daysAgo(0, 9).toISOString(), expiresAt: daysAgo(-1, 7).toISOString() }] : []),
];
const sessionsFor = (u) => { if (!demoSessions.has(u.id)) demoSessions.set(u.id, u.active && u.last_login_at ? sampleSessions(u, u.id === me.id) : []); return demoSessions.get(u.id); };
const demoRecovery = () => Array.from({ length: 10 }, (_, i) => `demo${i}-onlyx`);
let recoveryLeft = 10;
const chainState = { verification: null, anchors: [] };
const fakeHash = (n) => Array.from({ length: 64 }, (_, i) => '0123456789abcdef'[(n * 7 + i * 13) % 16]).join('');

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
  if (STATUSES.indexOf(status) <= 5) path.forEach((s, k) => r.events.push({ actor: 'Demo analyst A', action: 'status', from_status: k ? path[k - 1] : 'received', to_status: s, rationale: null, occurred_at: daysAgo(Math.max(0, ago - k - 1), 11).toISOString() }));
  else r.events.push({ actor: 'Demo analyst A', action: 'status', from_status: 'triage', to_status: status, rationale: status === 'held' ? 'Waiting for the reporter to share the decision letter.' : status === 'merged' ? 'Same incident as an earlier report from the same employer.' : 'Outside scope: no automated system involved according to the documents provided.', occurred_at: daysAgo(Math.max(0, ago - 2)).toISOString() });
  return r;
});
const msg = (r, from, body, d, read = true) => r.messages.push({ id: r.messages.length + 1, from, body, sentAt: daysAgo(d, 14).toISOString(), readAt: read ? daysAgo(d, 15).toISOString() : null });
msg(reports[5], 'aipolicy', 'Thank you for your report. Could you tell us roughly when the decision letter arrived?', 3);
msg(reports[5], 'reporter', 'It arrived on a Sunday evening, about two weeks ago. I still have the e-mail.', 1, false);
msg(reports[7], 'reporter', 'Sample text. I found a second rejection with the same wording — should I send it?', 0, false);
msg(reports[1], 'reporter', 'Sample text. Is there any update on my report?', 0, false);
reports[6].events.push({ actor: 'Demo analyst B', action: 'note', rationale: 'Similar pattern to two other reports in this sector this month — worth grouping for the quarterly brief.', occurred_at: daysAgo(4).toISOString() });
seedRegistry(reports, { team, uuid, refCode, day, daysAgo, rnd });

// ---------------------------------------------------------------- enquiries, newsletter, news
const enquiries = [
  { id: 12, name: 'Sample Person', email: 'person@example.org', organisation: 'Example University', country: 'Germany', interest: 'Research collaboration', message: 'We are planning a study on automated hiring and would like to discuss access to the coded registry data.', note: null, handled_at: null, handled_by: null, created_at: daysAgo(0, 9).toISOString() },
  { id: 11, name: 'Sample Journalist', email: 'press@example.com', organisation: 'Example Newsroom', country: 'Switzerland', interest: 'Press', message: 'Could someone comment on the evaluation/deployment gap for a piece next week?', note: null, handled_at: null, handled_by: null, created_at: daysAgo(1).toISOString() },
  { id: 10, name: 'Sample Compliance Lead', email: 'compliance@example.net', organisation: 'Example Insurer AG', country: 'Switzerland', interest: 'Bias audit (Advisory)', message: 'We would like a pre-deployment fairness review of a pricing model before Q2.', note: null, handled_at: null, handled_by: null, created_at: daysAgo(2).toISOString() },
  { id: 9, name: 'Sample Student', email: 'student@example.edu', organisation: null, country: 'Austria', interest: 'Other', message: 'Are you offering internships next year?', note: 'Replied with the volunteer form.', handled_at: daysAgo(5).toISOString(), handled_by: 'Demo editor', created_at: daysAgo(6).toISOString() },
];
// Sample subscribers carry neutral, numbered addresses: no invented personal names.
const subscribers = Array.from({ length: 46 }, (_, i) => {
  const pending = i % 9 === 4;
  const d = Math.floor(rnd() * 120);
  return { id: 100 + i, email: `subscriber-${String(i + 1).padStart(3, '0')}@example.org`, status: pending ? 'pending' : 'confirmed', source: pick(['footer', 'newsroom', 'about', 'app']), created_at: daysAgo(d).toISOString(), confirmed_at: pending ? null : daysAgo(Math.max(0, d - 1)).toISOString(), segments: !pending && i % 11 === 0 ? ['test'] : [] };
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
  target_n: 400, minutes: 4, jurisdictions: ['CH', 'DE', 'AT', 'FR'], consent_text: 'Sample consent text. This study is run by aipolicy. Taking part is voluntary and anonymous. You can stop at any time. You must be 18 or older.',
  thanks_text: 'Thank you. Your answers have been recorded.', design: VIGNETTE, created_by: 'Demo analyst A', created_at: daysAgo(40).toISOString(), updated_at: daysAgo(3).toISOString(),
  submitted_by: null, approved_by: null, approved_at: null, prereg_hash: null, launched_at: null, closed_at: null, responses: [], events: [], ...o });
// No invented studies: the demo starts with the one prepared study that seedLab adds (approved, not launched, no responses).
const experiments = [];
seedLab(experiments, { uuid, day, daysAgo, rnd, pick });
installDemoPreview(experiments);

// ---------------------------------------------------------------- advisory and the firewall
const firewall = [
  { id: 1, organisation: 'Sample Insurer AG', aliases: ['SampleIns'], reason: 'registry_investigation', note: 'Pricing model reports (sample)', report_ref: null, opened_by: 'Demo analyst A', opened_at: daysAgo(14).toISOString(), closed_at: null, closed_by: null },
  { id: 2, organisation: 'Sample Hiring Platform GmbH', aliases: [], reason: 'research_study', note: 'CV screening study (sample)', report_ref: null, opened_by: 'Demo analyst B', opened_at: daysAgo(40).toISOString(), closed_at: null, closed_by: null },
];
const ENG = [['Sample Bank SA', 'Bias audit', 'delivery', 'Measure', 'clear', true, 48000, -10], ['Sample Retailer AG', 'EU AI Act conformity assessment', 'approval', null, 'clear', true, 36000, -40],
  ['Sample Insurer', 'Bias audit', 'conflict_check', null, 'held', false, null, null], ['Sample Health Group', 'ISO/IEC 42001 readiness', 'scoping', null, 'clear', false, 22000, -60],
  ['Sample City Council', 'Workshop', 'report', 'Report', 'cleared_by_director', true, 6000, 5], ['Sample Telecom', 'Expert report', 'delivery', 'Data audit', 'clear', true, 15000, -20],
  ['Sample Logistics', 'Bias audit', 'screening', null, 'clear', false, null, null]];
const engagements = ENG.map(([client_org, service, stage, step, independence, veto, value, due], i) => ({ id: uuid(), client_org, contact_name: 'Sample Contact', contact_email: 'contact@example.com', service, system_desc: 'Sample system description.', stage, step, independence,
  independence_note: independence === 'held' ? 'Matches firewall entry #1 (Sample Insurer AG, Bias Registry investigation)' : independence === 'cleared_by_director' ? 'Matched a closed study; cleared: different legal entity (sample)' : null,
  no_veto_confirmed: veto, value_chf: value, due_on: due == null ? null : day(due), owner: 'Demo advisor', notes: '', created_at: daysAgo(30 - i * 3).toISOString(), updated_at: daysAgo(i).toISOString(),
  screening_note: ENG_LIFECYCLE.indexOf(stage) > 1 ? 'Deployer of the system; within our services (sample)' : null, client_entity_ref: null,
  conflict_checked_at: daysAgo(30 - i * 3).toISOString(), conflict_checked_org: client_org,
  conflictChecks: [{ client_org, client_entity_ref: null, method: 'name', result: independence === 'held' || independence === 'cleared_by_director' ? 'match' : 'clear', matches: independence === 'held' ? [{ firewall_entry_id: 1, via: 'name', organisation: 'Sample Insurer AG', reason: 'registry_investigation' }] : [], checked_by: 'system', checked_at: daysAgo(30 - i * 3).toISOString() }],
  approvals: [...(independence === 'cleared_by_director' ? [{ kind: 'independence', decision: 'cleared', reason: 'Different legal entity (sample)', approver_name: 'Valon Hasanaj', approver_role: 'admin', stage: 'conflict_check', at: daysAgo(25).toISOString() }] : []),
    ...(ENG_LIFECYCLE.indexOf(stage) >= 6 ? [{ kind: 'proposal', decision: 'approved', reason: 'Scope, fee and independence confirmed (sample)', approver_name: 'Valon Hasanaj', approver_role: 'admin', stage: 'approval', at: daysAgo(20 - i).toISOString() }] : [])],
  events: [{ actor: 'Demo advisor', action: 'created', note: null, at: daysAgo(30 - i * 3).toISOString() }, { actor: 'system', action: independence === 'held' ? 'independence review needed' : 'independence check clear', note: null, at: daysAgo(30 - i * 3).toISOString() }].reverse() }));
const sameOrg = (a, b) => { const n = (s) => s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').split(' ').filter((w) => w && !['ag', 'gmbh', 'sa', 'inc', 'ltd', 'llc', 'plc', 'group', 'holding'].includes(w)).join(' ');
  const x = n(a), y = n(b); if (!x || !y) return false; if (x === y) return true; const [sh, lo] = x.length <= y.length ? [x, y] : [y, x]; return sh.replace(/ /g, '').length >= 4 && ` ${lo} `.includes(` ${sh} `); };

const exportsLog = [
  { id: 2, scope: 'internal', k: 5, row_count: 11, purpose: 'Monthly descriptive statistics for the board pack', exported_by: 'Demo analyst A', exported_at: daysAgo(12).toISOString() },
  { id: 1, scope: 'external', k: 10, row_count: 6, purpose: 'Sample: data-sharing pilot with a university partner under agreement', exported_by: 'Valon Hasanaj', exported_at: daysAgo(40).toISOString() },
];
const audit = [];
const log = (action, target = null, who = me.name, at = new Date()) => audit.unshift({ id: audit.length + 1, seq: audit.length + 1, actor_name: who, action, target, at: at.toISOString() });
[['signed in', null, 'Demo analyst A', 1], ['opened report', reports[5].ref, 'Demo analyst A', 1], ['moved report to triage', reports[5].ref, 'Demo analyst A', 1], ['hid a headline', HEADLINES[5].slice(0, 60), 'Demo editor', 2],
  ['marked enquiry done', 'enquiry #9', 'Demo editor', 5], ['exported research data (internal, k=5)', null, 'Demo analyst A', 12], ['added team member (analyst)', 'analyst.two@example.org', 'Valon Hasanaj', 40]]
  .reverse().forEach(([a, t, w, d]) => log(a, t, w, daysAgo(d)));

// ---------------------------------------------------------------- helpers
const ok = (data, status = 200) => ({ ok: true, status, data });
const bad = (status, error, extra = {}) => ({ ok: false, status, data: { error, ...extra } });
const areas = () => Object.keys(AREAS).filter((a) => AREAS[a].includes(me.accountRole));
const can = (a) => AREAS[a].includes(me.accountRole);
const meOut = () => ({ id: me.id, email: me.email, name: me.name, role: me.role, accountRole: me.accountRole, superAdmin: me.accountRole === 'super_admin', twoStep: me.totp_enabled, twoStepRequired: true, mustEnrol: !me.totp_enabled, mustChangePassword: false, areas: areas(), capabilities: ROLE_CAPABILITIES[me.accountRole] ?? [], recoveryCodesLeft: me.totp_enabled ? recoveryLeft : 0 });
const nameOf = (id) => team.find((t) => t.id === id)?.name ?? null;
const paged = (arr, p, size = 25) => { const page = Math.max(1, Number(p) || 1); return { items: arr.slice((page - 1) * size, page * size), total: arr.length, page, pageSize: size }; };
const csv = (rows) => new Blob([rows.map((r) => r.join(',')).join('\r\n') + '\r\n'], { type: 'text/csv' });
const wait = (ms = 140) => new Promise((r) => setTimeout(r, ms));
let signedIn = false, pendingCode = false;

export async function request(method, path, body, { file = false, text = false, upload = null } = {}) {
  await wait();
  const [p, qs] = path.split('?');
  const q = Object.fromEntries(new URLSearchParams(qs || ''));
  const seg = p.split('/').filter(Boolean);

  // --- auth
  if (p === '/auth/login') {
    if (!body?.email || !body?.password) return bad(401, 'wrong_credentials');
    const u = team.find((t) => t.email === body.email.trim().toLowerCase() && t.active) ?? null;
    if (!u) return bad(401, 'wrong_credentials');
    me = sessionOf(u);
    if (u.totp_enabled) { pendingCode = true; return ok({ next: 'code' }); }
    signedIn = true; log('signed in with password (two-step enrolment required)'); return ok({ next: 'enrol', me: meOut() });
  }
  if (p === '/auth/login/code') { if (!pendingCode) return bad(401, 'signed_out'); if (!/^\d{6}$/.test(body?.code || '')) return bad(401, 'wrong_code'); signedIn = true; pendingCode = false; log('signed in'); return ok({ next: 'done', me: meOut() }); }
  if (p === '/auth/login/recovery') { if (!pendingCode) return bad(401, 'signed_out'); if (!/^[a-z0-9]{5}-?[a-z0-9]{5}$/i.test((body?.code || '').trim()) || recoveryLeft <= 0) return bad(401, 'wrong_code'); recoveryLeft--; signedIn = true; pendingCode = false; log('signed in with a recovery code'); return ok({ next: 'done', me: meOut() }); }
  if (p === '/auth/logout') { signedIn = false; log('signed out'); return ok({ ok: true }); }
  if (!signedIn) return bad(401, 'signed_out');
  if (p === '/auth/me') return ok(meOut());
  // M6.6: the same rule as the API for the one role that may change nothing.
  if (method !== 'GET' && !p.startsWith('/auth/') && !(ROLE_CAPABILITIES[me.accountRole] ?? []).some((c) => c.endsWith(':edit'))) return bad(403, 'not_allowed');
  if (p === '/roles') { if (!can('team')) return bad(403, 'not_allowed'); return ok({ ...MATRIX, canAssign: me.accountRole === 'super_admin' }); }
  const cfgOut = configDemo({ method, p, seg, body, me, can, ok, bad, log });
  if (cfgOut) return cfgOut;
  const apiOut = apiDemo({ method, p, seg, body, me, can, ok, bad, log });   // M8.4 public API keys and usage, M8.5 snapshots (sample data)
  if (apiOut) return apiOut;
  const owOut = ownerDemo({ method, seg, q, body, me, can, ok, bad, log });   // Approvals, Updates, Rejected per database; Today; Platform map; Research Assistant data; App versions (sample data)
  if (owOut) return owOut;
  const blOut = backlogDemo({ method, p, seg, body, me, can, ok, bad, log });   // M4.7 AI tasks, M2.5 legal status, M5.7 search synonyms (sample data)
  if (blOut) return blOut;
  const ctlOut = controlDemo({ method, p, can, ok, bad, log });   // Home action queue and System health (sample data)
  if (ctlOut) return ctlOut;
  const auOut = automationDemo({ method, seg, q, body, me, can, ok, bad, log });   // Settings → Automation: Monthly cycle, Schedules & modes (sample data, labelled)
  if (auOut) return auOut;
  const agOut = agentsDemo({ method, seg, q, body, me, can, ok, bad, log });   // AI agents and Update approvals (sample data, labelled)
  if (agOut) return agOut;
  const ccOut = costControlDemo({ method, seg, q, body, me, can, ok, bad, log });   // Settings → Cost Control Centre (sample data, labelled)
  if (ccOut) return ccOut;
  const cmOut = commerceDemo({ method, seg, q, body, me, can, ok, bad, log });   // Commerce: catalogue (drafts, no prices), customers, a sample licence and invoices (sample data, labelled)
  if (cmOut) return cmOut;
  const muOut = monthlyUpdateDemo({ method, seg, me, can, ok, bad, log, body });   // Settings → Monthly update (sample run and report)
  if (muOut) return muOut;
  // Records held by the independent source check (admin/held.ts): none in the demo (sample data only).
  if (seg[0] === 'held') return can('observatories') ? (method === 'GET' && !seg[1] ? ok({ total: 0, groups: [] }) : bad(404, 'not_found')) : bad(403, 'not_allowed');
  const dbwOut = dbWorkspaceDemo({ method, seg, q, body, me, can, ok, bad, log });   // per-database workspaces and Research drafts (sample data, incl. one sample draft)
  if (dbwOut) return dbwOut;
  const wsOut = workspacesDemo({ method, seg, q, body, can, caps: ROLE_CAPABILITIES[me.accountRole] ?? [], ok, bad, log });   // M6.3–M6.5 (sample data)
  if (wsOut) return wsOut;
  // --- Databases: updates (sample state of the three databases; "Run now" only queues a sample run)
  if (seg[0] === 'automation' && seg[1] === 'databases') {
    if (!can('automation')) return bad(403, 'not_allowed');
    const view = () => {
      const s = demoDatabases.schedule(), n = new Date();
      const next = s.enabled ? new Date(Date.UTC(n.getUTCFullYear(), n.getUTCMonth() + (n.getUTCDate() > s.day || (n.getUTCDate() === s.day && n.getUTCHours() >= s.hour) ? 1 : 0), s.day, s.hour)).toISOString() : null;
      const hub = demoDatabases.hub(), reg = demoDatabases.register(), im = incidentsSummary();
      const tick = new Date(Date.now() - 40_000).toISOString();
      // Sample counts of reader downloads in the last 30 days (signed-in readers only; counts, never who).
      const dlRows = [['algorithms', 'csv', 41, 29], ['algorithms', 'xlsx', 63, 47], ['incidents', 'csv', 22, 18], ['incidents', 'xlsx', 35, 30], ['intel', 'csv', 88, 52], ['intel', 'json', 9, 4]].map(([database, format, n, readers]) => ({ database, format, n, readers }));
      const downloads = { days: 30, total: dlRows.reduce((t, r) => t + r.n, 0), readers: 121, rows: dlRows };
      return { schedule: { enabled: s.enabled, day: s.day, hour_utc: s.hour, next_scheduled: next, note: 'One schedule for the three databases. It is carried out by the worker service; if the worker is not running, nothing starts.' },
        downloads,
        databases: [
          { key: 'hub', name: newName('law-and-standards'), arm: 'Databases · The rules', href: '#/hub/monthly', what: 'Laws, regulations, strategies and institutions on AI, country by country.', mode: 'candidates', mode_label: 'Candidates for review',
            mode_text: 'The monthly run re-checks the official sources of every jurisdiction and proposes changes. An editor verifies each one before it is public. It uses AI only when AI is switched on.',
            data_as_of: hub.last?.finished_at ?? null, figures: [{ label: 'published records', n: hubDash().published ?? 0 }, { label: 'waiting for verification', n: hubPending() }],
            last_run: hub.last ? { id: hub.last.id, period: hub.last.period, status: hub.last.status, requested_by: hub.last.requested_by, requested_at: hub.last.created_at, started_at: hub.last.started_at, finished_at: hub.last.finished_at, error: hub.last.error, stats: {} } : null,
            running: hub.running, next_scheduled: next, worker_last_tick: tick, job_paused: false },
          { key: 'register', name: newName('algorithm-register'), arm: 'Databases · The systems', href: '#/hub/register', what: 'Algorithmic and AI systems that public bodies have declared in official registers and inventories.', mode: 'automatic', mode_label: 'Automatic refresh',
            mode_text: 'Official registers are downloaded again and compared. New, changed and withdrawn entries become public with the refresh; an entry can be hidden by hand. No AI.',
            data_as_of: reg.last?.finished_at ?? null, figures: [{ label: 'systems', n: reg.systems }, { label: 'hidden by an admin', n: reg.hidden }], last_run: reg.last, running: reg.running, next_scheduled: next, worker_last_tick: tick, job_paused: false, imported: true },
          { key: 'incidents', name: newName('incident-map'), arm: 'Databases · The harms', href: '#/incident-map', what: 'Documented cases in which an automated or AI system harmed people, from court rulings, regulator decisions, inquiries and press reports.', mode: 'candidates', mode_label: 'Candidates for review',
            mode_text: 'The monthly check reads official feeds for candidate cases, tests source links and flags old statuses. It never publishes: a person reviews and publishes every case. No AI.',
            data_as_of: im.last_run?.finished_at ?? null, figures: [{ label: 'published cases', n: im.published }, { label: 'in review', n: im.in_review }, { label: 'candidates waiting', n: im.candidates }],
            last_run: im.last_run.status === 'queued' ? null : im.last_run, running: im.running, next_scheduled: next, worker_last_tick: tick, job_paused: false },
        ] };
    };
    if (!seg[2]) return ok(view());
    if (seg[2] === 'schedule' && method === 'PUT') { demoDatabases.setSchedule(body ?? {}); log('changed the monthly schedule of the three databases'); return ok({ ok: true, ...view() }); }
    if (seg[3] === 'run' && method === 'POST') {
      const created = seg[2] === 'incidents' ? incidentsSummary().queue(me.name) : seg[2] === 'register' ? demoDatabases.register().queue(me.name) : false;
      if (created) log('started a database update by hand (Databases: updates)', seg[2]);
      return ok({ created, message: seg[2] === 'hub' ? 'This month\'s run already exists. Open the Monthly run page to see or re-run it.' : created ? 'Queued. The worker starts it within a minute.' : 'A run is already waiting or running.', ...view() }, created ? 201 : 200);
    }
    return bad(404, 'not_found');
  }
  const inn = inNumbersDemo({ method, seg, q, body, can, ok, bad, log });   // In numbers and risk profiles (sample figures only)
  if (inn) return inn;
  const ofl = officeLookupDemo({ method, seg, q, body, can, ok, bad, log });   // Look up a public office (sample offices only)
  if (ofl) return ofl;
  const wtt = whereToTurnDemo({ method, seg, body, can, ok, bad, log, me });   // Where to turn (sample routes only)
  if (wtt) return wtt;
  const ppr = publicProcurementDemo({ method, seg, body, can, ok, bad, log, me });   // Public AI Procurement Database (sample contracts only)
  if (ppr) return ppr;
  const p10 = debatesDemo({ method, seg, body, can, ok, bad, log, me });   // Phase 10 B-E (sample items only)
  if (p10) return p10;
  const ctr = commitmentsDemo({ method, seg, body, can, ok, bad, log, me });   // Commitments Tracker (sample promises only)
  if (ctr) return ctr;
  const obs = observatoryDemo({ method, seg, q, body, me, can, ok, bad, log });   // observatories (sample records only)
  if (obs) return obs;
  const gov = governanceDemo({ method, seg, q, body, me, caps: ROLE_CAPABILITIES[me.accountRole] ?? [], can, ok, bad, log });   // Governance Implementation (sample indicators and proposals only)
  if (gov) return gov;
  const chg = changesDemo({ method, seg, body, me, can, ok, bad, log });   // change detection and legal timeline (sample data)
  if (chg) return chg;
  const dup = duplicatesDemo({ method, seg, q, body, me, can, ok, bad, log });   // duplicate review (sample data)
  if (dup) return dup;
  const rel = relationshipsDemo({ method, seg, q, body, me, can, ok, bad, log });   // relationships and canonical Register systems (sample data)
  if (rel) return rel;
  const io = intelObservatoriesDemo({ method, seg, q, body, me, can, ok, bad, log });   // aipolicy 2.0: the six intelligence observatories (sample figures)
  if (io) return io;
  const ke = knowledgeDemo({ method, seg, q, body, me, can, ok, bad, log });   // aipolicy 2.0 Knowledge Engine page (sample figures and pairs)
  if (ke) return ke;
  const an = analysisDemo({ method, seg, q, body, me, can, ok, bad, log });   // aipolicy 2.0 Analysis engine page (sample figures only)
  if (an) return an;
  const lph = provisionHistoryDemo({ method, seg, q, body, me, can, ok, bad });   // must run before provisionsDemo (same /law-provisions prefix)
  if (lph) return lph;
  const sd = stateDutiesDemo({ method, seg, body, me, can, ok, bad });
  if (sd) return sd;
  const lpm = provisionsDemo({ method, seg, body, me, can, ok, bad });   // AI Law Provision Matrix page (sample cells only)
  if (lpm) return lpm;
  const lrv = lawReviewDemo({ method, seg, q, body, me, can, ok, bad, log });   // primary-source review (sample data)
  if (lrv) return lrv;
  const jb = jobsDemo({ method, seg, body, me, can, ok, bad, log });
  if (jb) return jb;
  const rec = recordsDemo({ method, seg, q, body, me, team, canEdit: (ROLE_CAPABILITIES[me.accountRole] ?? []).includes('dashboard:edit'), can, ok, bad, log });   // record panels, Review, Data quality (sample data)
  if (rec) return rec;
  const cov = coverageDemo({ method, p, seg, q, body, can, ok, bad, log, file: (o) => ({ ok: true, status: 200, ...o }) });   // suggested sources and coverage (sample data)
  if (cov) return cov;
  const src = sourcesDemo({ method, p, seg, q, body, me, can, ok, bad, log });
  if (src) return src;
  const ents = entitiesDemo({ method, p, seg, q, body, me, can, ok, bad, log });
  if (ents) return ents;
  const im = incidentsDemo({ method, p, seg, q, body, me, can, ok, bad, log });
  if (im) return im;
  const cr = correctionsDemo({ method, seg, q, body, me, can, ok, bad, log });   // M7.5 corrections, M7.6 dataset updates (sample data)
  if (cr) return cr;
  const nw = newsDemo({ method, p, seg, q, body, me, can, ok, bad, log });
  if (nw) return nw;
  const ro = researchOutputsDemo({ method, seg, q, body, me, can, ok, bad, log });   // M7.3 research outputs (sample data)
  if (ro) return ro;
  const aai = accountabilityIndexDemo({ method, seg, body, me, can, ok, bad, log });   // Research → Index (sample jurisdictions only, Phase 6)
  if (aai) return aai;
  const wk = weeklyDemo({ method, p, seg, q, body, me, can, ok, bad, log, subscribers });
  if (wk) return wk;
  const hub = hubDemo({ method, p, seg, q, body, me, can, ok, bad, log, paged });
  if (hub) return hub;
  const lab = await demoLab({ method, p, seg, q, body, upload, ok, bad, log, experiments, me, uuid, can, workbook, csv });
  if (lab) return lab;
  const reg = await demoRegistry({ method, p, seg, q, body, ok, bad, log, reports, team, me, nameOf, can, paged, workbook });
  if (reg) return reg;
  const v3 = await demoV3({ method, p, seg, q, body, ok, bad, log, reports, experiments, team, SOURCES: demoSources, stories: demoStories, can, briefings: demoBriefings });
  if (v3) return v3;
  if (p === '/auth/password') { if ((body?.next || '').length < 12) return bad(400, 'weak_password', { min: 12 }); log('changed own password'); return ok({ ok: true }); }
  if (p === '/auth/two-step/setup') return ok({ secret: 'JBSWY3DPEHPK3PXPDEMOONLY2Q4R5S6T', url: 'otpauth://totp/aipolicy%20admin:' + encodeURIComponent(me.email) + '?secret=JBSWY3DPEHPK3PXPDEMOONLY2Q4R5S6T&issuer=aipolicy%20admin' });
  if (p === '/auth/two-step/enable') { if (!/^\d{6}$/.test(body?.code || '')) return bad(400, 'wrong_code'); me.totp_enabled = true; team.find((t) => t.id === me.id).totp_enabled = true; recoveryLeft = 10; log('turned on two-step sign-in'); return ok({ ok: true, recoveryCodes: demoRecovery() }); }
  if (p === '/auth/two-step/disable') return bad(400, 'two_step_required');   // mandatory for every staff account (M1.3)
  if (p === '/auth/recovery-codes') { if (!body?.password) return bad(400, 'wrong_password'); recoveryLeft = 10; log('created new recovery codes'); return ok({ recoveryCodes: demoRecovery() }); }
  if (p === '/auth/sessions') return ok({ items: sessionsFor(me) });
  if (p === '/auth/sessions/revoke-others') { const l = sessionsFor(me); const n = l.filter((x) => !x.current).length; demoSessions.set(me.id, l.filter((x) => x.current)); log('signed out all other own sessions'); return ok({ ok: true, ended: n }); }
  if (seg[0] === 'auth' && seg[1] === 'sessions' && seg[3] === 'revoke') { const l = sessionsFor(me); const x = l.find((y) => y.id === seg[2]); if (!x) return bad(404, 'not_found'); demoSessions.set(me.id, l.filter((y) => y !== x)); log('signed out one own session', x.device); return ok({ ok: true, current: x.current }); }

  if (p === '/meta') return ok({ frameworks: FRAMEWORKS, services: SERVICES, steps: STEPS, statuses: STATUSES, needsReason: NEEDS_REASON, areas: AREAS, minPassword: 12, jurisdictions: JUR, topics: ['legislation', 'enforcement', 'guidance', 'standards', 'rights'] });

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
    if (can('hub')) out.hub = hubDash();
    if (can('advisory')) { const act = (e) => ['engagement', 'delivery', 'report'].includes(e.stage); out.advisory = { pipeline: engagements.filter((e) => ['enquiry', 'screening', 'conflict_check', 'scoping', 'proposal', 'approval'].includes(e.stage)).length, active: engagements.filter(act).length, due_soon: engagements.filter((e) => act(e) && e.due_on && e.due_on < day(-14)).length }; if (me.role === 'admin') out.advisory.holds = engagements.filter((e) => e.independence === 'held').length; }
    out.queues = { ...intelQueues(can), policy: can('hub') ? hubPending() : null };
    if (can('jobs')) { const att = jobsAttention(can); out.queues.failing_jobs = att.attention; out.automation = att; }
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
    if (!can('subscribers')) return bad(403, 'not_allowed');
    if (p === '/subscribers.csv') { log('downloaded the confirmed subscriber list'); return { ok: true, status: 200, blob: csv([['email', 'confirmed_at', 'source'], ...subscribers.filter((s) => s.status === 'confirmed').map((s) => [s.email, s.confirmed_at, s.source])]), name: 'aipolicy-subscribers-demo.csv' }; }
    if (method === 'DELETE') { const i = subscribers.findIndex((s) => s.id === Number(seg[1])); subscribers.splice(i, 1); log('removed a subscriber', `subscriber #${seg[1]}`); return { ok: true, status: 204, data: null }; }
    let list = subscribers;
    if (q.status) list = list.filter((s) => s.status === q.status);
    if (q.q) list = list.filter((s) => s.email.includes(q.q.trim().toLowerCase()));
    return ok(paged(list, q.page));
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
    if (p === '/team' && method === 'GET') return ok({ items: team.slice().sort((a, b) => (b.active - a.active) || a.name.localeCompare(b.name)).map((t) => ({ ...t, sessions: sessionsFor(t).length })) });
    if (p === '/team') {
      if (body.role !== 'reviewer' && me.accountRole !== 'super_admin') return bad(403, 'super_admin_only');
      if (team.some((t) => t.email === body.email.toLowerCase())) return bad(409, 'exists');
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(body.email) || (body.name || '').trim().length < 2) return bad(400, 'invalid', { fields: ['email'] });
      const u = { id: uuid(), email: body.email.toLowerCase(), name: body.name, role: body.role, active: true, totp_enabled: false, must_change_password: true, created_at: new Date().toISOString(), last_login_at: null, locked: false };
      team.push(u); log(`added team member (${body.role})`, u.email); return ok({ id: u.id, temporaryPassword: 'demo-only-xxxx-xxxx' }, 201);
    }
    const u = team.find((t) => t.id === seg[1]);
    if (!u) return bad(404, 'not_found');
    if (u.role === 'super_admin' && me.accountRole !== 'super_admin') return bad(403, 'super_admin_only');
    const endAll = () => { const n = sessionsFor(u).length; demoSessions.set(u.id, []); return n; };
    if (seg[2] === 'sessions' && !seg[3]) return ok({ items: sessionsFor(u).map(({ current, ...x }) => x) });
    if (seg[2] === 'sessions' && seg[3] === 'revoke') { if (u.id === me.id) return bad(400, 'not_on_yourself'); const n = endAll(); log('signed a team member out everywhere', u.email); return ok({ ok: true, ended: n }); }
    if (seg[2] === 'reset-password') { u.must_change_password = true; endAll(); log('reset a password', u.email); return ok({ temporaryPassword: 'demo-only-xxxx-xxxx' }); }
    if (seg[2] === 'reset-two-step') { u.totp_enabled = false; endAll(); log('reset two-step sign-in', u.email); return ok({ ok: true }); }
    const isAdm = (r) => r === 'admin' || r === 'super_admin';
    const roleChanges = !!body.role && body.role !== u.role;
    if (roleChanges && me.accountRole !== 'super_admin') return bad(403, 'super_admin_only');
    if (u.id === me.id && (body.active === false || roleChanges)) return bad(400, 'not_on_yourself');
    if (isAdm(u.role) && (body.active === false || (body.role && !isAdm(body.role))) && !team.some((t) => t.id !== u.id && isAdm(t.role) && t.active)) return bad(400, 'last_admin');
    if (body.active === false || roleChanges) endAll();
    const before = u.role;
    Object.assign(u, { role: body.role ?? u.role, active: body.active ?? u.active, name: body.name ?? u.name });
    log(body.active === false ? 'deactivated team member' : body.active === true ? 'reactivated team member' : roleChanges ? `changed the role of a team member to ${u.role} (was ${before})` : 'changed team member', u.email);
    return ok({ ok: true });
  }

  // --- activity log chain (M1.13) and the Super Administrator's security tools (sample values)
  if (p === '/activity/chain' || p === '/activity/chain/verify') {
    if (!can('activity')) return bad(403, 'not_allowed');
    if (method === 'POST') {
      chainState.verification = { ok: true, count: audit.length, checkedAt: new Date().toISOString(), by: me.name, firstBreak: null, anchorsChecked: chainState.anchors.length };
      log('verified the activity log chain (intact)');
      return ok({ ...chainState.verification, head: { seq: audit.length - 1, hash: fakeHash(audit.length - 1) } });
    }
    return ok({ head: { seq: audit.length, hash: fakeHash(audit.length), updatedAt: audit[0]?.at }, count: audit.length, lastVerification: chainState.verification,
      lastAnchor: chainState.anchors.at(-1) ?? { at: daysAgo(0, 1).toISOString(), seq: Math.max(1, audit.length - 3), hash: fakeHash(Math.max(1, audit.length - 3)), count: Math.max(1, audit.length - 3), verified: true },
      anchors: chainState.anchors.length + 1, anchorJob: { at: daysAgo(0, 1).toISOString(), ok: true, error: null }, retention: 'kept without a time limit (owner decision, 18 Nov 2026)' });
  }
  if (seg[0] === 'security') {
    if (!can('security')) return bad(403, 'not_allowed');
    if (p === '/security/sessions') return ok({ items: team.filter((t) => t.active).flatMap((t) => sessionsFor(t).map((x) => ({ ...x, name: t.name, email: t.email, role: t.role, current: t.id === me.id && x.current }))) });
    if (p === '/security/sessions/revoke-all') { let n = 0; for (const t of team) { const l = sessionsFor(t); const keep = l.filter((x) => t.id === me.id && x.current); n += l.length - keep.length; demoSessions.set(t.id, keep); } log('signed every other staff session out'); return ok({ ok: true, ended: n }); }
    if (p === '/security/anchor') { const a = { at: new Date().toISOString(), seq: audit.length, hash: fakeHash(audit.length), count: audit.length, verified: true }; chainState.anchors.push(a); log('anchored the activity log chain', `audit-anchors/${a.at.slice(0, 10)}.json`); return ok({ anchor: a, file: `audit-anchors/${a.at.slice(0, 10)}.json`, ok: true, firstBreak: null }); }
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
    if (method === 'GET' && !seg[2]) { const byV = {}; e.responses.filter((r) => !r.pilot).forEach((r) => { byV[r.condition] = (byV[r.condition] || 0) + 1; }); return ok({ ...e, responses: undefined, missing: missing(), responsesByVersion: byV, fingerprintOk: e.prereg_hash ? true : null, phase: e.phase ?? 'full', protocol_version: e.protocol_version ?? 1, amendments: e.amendments ?? [], invitation: e.invitation ?? null, inviteAudience: LAB_AUDIENCE, pilotResponses: e.responses.filter((r) => r.pilot).length }); }
    if (method === 'PUT') { if (e.status !== 'draft') return bad(409, 'draft_locked'); Object.assign(e, body, { updated_at: new Date().toISOString() }); return ok({ ok: true }); }
    if (method === 'DELETE') { if (e.status !== 'draft') return bad(409, 'draft_locked'); experiments.splice(experiments.indexOf(e), 1); log('deleted a draft experiment', e.title); return { ok: true, status: 204, data: null }; }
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

  // --- advisory (lifecycle M7.4; the same rules as api/src/admin/advisory.ts canMove)
  if (seg[0] === 'engagements') {
    if (!can('advisory')) return bad(403, 'not_allowed');
    const admin = me.role === 'admin';
    const indep = (e) => ['clear', 'cleared_by_director'].includes(e.independence);
    const fwHit = (e) => firewall.find((f) => !f.closed_at && ([f.organisation, ...f.aliases].some((n) => sameOrg(e.client_org, n)) || (e.client_entity_ref && f.entity_ref && f.entity_ref.trim().toLowerCase() === e.client_entity_ref.trim().toLowerCase())));
    const runCheck = (e, by) => { const hit = fwHit(e); e.conflictChecks.unshift({ client_org: e.client_org, client_entity_ref: e.client_entity_ref || null, method: 'name', result: hit ? 'match' : 'clear', matches: hit ? [{ firewall_entry_id: hit.id, via: 'name', organisation: hit.organisation, reason: hit.reason }] : [], checked_by: by, checked_at: new Date().toISOString() });
      e.conflict_checked_at = new Date().toISOString(); e.conflict_checked_org = e.client_org;
      if (hit && !['held', 'declined', 'cleared_by_director'].includes(e.independence)) { e.independence = 'held'; e.independence_note = `Matches firewall entry #${hit.id} (${hit.organisation})`; e.events.unshift({ actor: 'system', action: 'independence review needed', at: new Date().toISOString() }); }
      else if (!hit) { if (e.independence === 'pending') e.independence = 'clear'; e.events.unshift({ actor: 'system', action: 'independence check clear', at: new Date().toISOString() }); } };
    const canMove = (e, to, note, viaApproval) => {
      const OPEN = ENG_LIFECYCLE.slice(0, -1);
      if (!OPEN.includes(e.stage)) return [409, 'finished'];
      if (to === 'declined') return note ? null : [400, 'reason_required'];
      if (to === 'closed') return e.stage === 'report' || note ? null : [400, 'reason_required'];
      const i = ENG_LIFECYCLE.indexOf(e.stage), j = ENG_LIFECYCLE.indexOf(to);
      if (j === i) return to === 'delivery' ? null : [409, 'same_stage'];
      if (j === i - 1) return to === 'engagement' || e.stage === 'engagement' ? [409, 'not_allowed_back'] : note ? null : [400, 'reason_required'];
      if (j !== i + 1) return [409, 'skip_not_allowed'];
      if (to === 'conflict_check' && !(note || e.screening_note)) return [400, 'screening_note_required'];
      if (to === 'scoping' && !(e.conflict_checked_at && e.conflict_checked_org === e.client_org)) return [409, 'conflict_check_required'];
      if (['scoping', 'proposal', 'approval', 'engagement', 'delivery', 'report'].includes(to) && !indep(e)) return [409, 'independence_review'];
      if (to === 'engagement' && !viaApproval) return [409, 'approval_required'];
      if (['engagement', 'delivery'].includes(to) && !e.no_veto_confirmed) return [409, 'no_veto_required'];
      return null;
    };
    const shown = (e) => { const o = { ...e, events: undefined, conflictChecks: undefined, approvals: undefined }; if (!admin) { delete o.independence_note; if (['held', 'pending'].includes(o.independence)) o.independence = 'review'; } return o; };
    if (p === '/engagements' && method === 'GET') return ok({ items: engagements.slice().sort((a, b) => b.updated_at.localeCompare(a.updated_at)).map(shown), services: SERVICES, steps: STEPS, lifecycle: ENG_LIFECYCLE });
    if (p === '/engagements') {
      const e = { id: uuid(), ...body, stage: 'enquiry', step: null, independence: 'pending', independence_note: null, no_veto_confirmed: false, owner: me.name, notes: '', screening_note: null, created_at: new Date().toISOString(), updated_at: new Date().toISOString(),
        events: [{ actor: me.name, action: 'created', at: new Date().toISOString() }], conflictChecks: [], approvals: [] };
      runCheck(e, 'system');
      engagements.unshift(e); if (body.enquiry_id) { const q2 = enquiries.find((x) => x.id === body.enquiry_id); if (q2 && !q2.handled_at) { q2.handled_at = new Date().toISOString(); q2.handled_by = me.name; } } log('opened an engagement', e.client_org); return ok({ id: e.id }, 201);
    }
    const e = engagements.find((x) => x.id === seg[1]);
    if (!e) return bad(404, 'not_found');
    const ev = (action, note) => { e.events.unshift({ actor: me.name, action, note: note || null, at: new Date().toISOString() }); e.updated_at = new Date().toISOString(); };
    if (method === 'GET') {
      const nextStage = ENG_LIFECYCLE[ENG_LIFECYCLE.indexOf(e.stage) + 1];
      const r = nextStage && !['closed', 'declined'].includes(e.stage) ? canMove(e, nextStage, undefined, nextStage === 'engagement' && admin) : null;
      return ok({ ...shown(e), events: e.events.filter((x) => admin || !/independence (review|cleared|declined)/.test(x.action)).map((x) => ({ ...x, note: admin || !/^independence/.test(x.action) ? x.note : null })),
        conflictChecks: e.conflictChecks.map((c) => (admin ? c : { client_org: c.client_org, checked_by: c.checked_by, checked_at: c.checked_at, result: c.result === 'clear' ? 'clear' : 'review' })),
        approvals: e.approvals.filter((a) => admin || a.kind === 'proposal'), next: nextStage ? { stage: nextStage, ...(r ? { ok: false, status: r[0], error: r[1] } : { ok: true }) } : null, services: SERVICES, steps: STEPS, lifecycle: ENG_LIFECYCLE });
    }
    if (method === 'PUT') { const renamed = body.client_org && body.client_org !== e.client_org; Object.assign(e, body); if (renamed) { if (e.independence === 'clear') e.independence = 'pending'; runCheck(e, me.name); } ev('edited'); return ok({ ok: true }); }
    if (seg[2] === 'no-veto') { e.no_veto_confirmed = body.confirmed; ev(body.confirmed ? 'confirmed the contract has no client veto' : 'withdrew the no-veto confirmation'); return ok({ ok: true }); }
    if (seg[2] === 'conflict-check') { runCheck(e, me.name); log('ran the conflict check of an engagement', e.client_org); return ok({ ok: true, result: indep(e) ? 'clear' : 'review' }); }
    if (seg[2] === 'stage') {
      const r = canMove(e, body.stage, body.note); if (r) return bad(r[0], r[1]);
      if (body.stage === 'delivery' && body.step === 'Report') return bad(400, 'invalid');
      const step = body.stage === 'delivery' ? (body.step || (STEPS.slice(0, 4).includes(e.step) ? e.step : 'Scope')) : body.stage === 'report' ? 'Report' : null;
      const back = ENG_LIFECYCLE.indexOf(body.stage) < ENG_LIFECYCLE.indexOf(e.stage);
      ev(body.stage === e.stage ? `step: ${step}` : `${back ? 'moved back' : 'moved'} to ${body.stage}${step ? ` (${step})` : ''}`, body.note);
      if (body.stage === 'conflict_check' && body.note) e.screening_note = body.note;
      const entering = body.stage === 'conflict_check' && e.stage !== 'conflict_check';
      e.stage = body.stage; e.step = step; if (entering) runCheck(e, 'system');
      log(`moved an engagement to ${body.stage}${step ? ' · ' + step : ''}`, e.client_org); return ok({ ok: true });
    }
    if (seg[2] === 'approval') {
      if (!admin) return bad(403, 'not_allowed'); if ((body.reason || '').trim().length < 5) return bad(400, 'reason_required'); if (e.stage !== 'approval') return bad(409, 'wrong_stage');
      const approve = body.decision === 'approve';
      if (approve) { const r = canMove(e, 'engagement', undefined, true); if (r) return bad(r[0], r[1]); }
      e.approvals.unshift({ kind: 'proposal', decision: approve ? 'approved' : 'rejected', reason: body.reason, approver_name: me.name, approver_role: me.role, stage: e.stage, at: new Date().toISOString() });
      e.stage = approve ? 'engagement' : 'proposal'; ev(approve ? 'approved the proposal (moved to engagement)' : 'sent the proposal back', body.reason);
      log(approve ? 'approved an engagement proposal' : 'sent an engagement proposal back', e.client_org); return ok({ ok: true });
    }
    if (seg[2] === 'independence') { if (!admin) return bad(403, 'not_allowed'); if ((body.note || '').length < 5) return bad(400, 'reason_required');
      e.approvals.unshift({ kind: 'independence', decision: body.decision === 'clear' ? 'cleared' : 'declined', reason: body.note, approver_name: me.name, approver_role: me.role, stage: e.stage, at: new Date().toISOString() });
      if (body.decision === 'clear') { e.independence = 'cleared_by_director'; ev('independence cleared', body.note); } else { e.independence = 'declined'; e.stage = 'declined'; ev('independence declined', body.note); } log(body.decision === 'clear' ? 'cleared a firewall hold' : 'declined an engagement (firewall)', e.client_org); return ok({ ok: true }); }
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
