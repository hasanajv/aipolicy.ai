// The admin menu, by arm and owner-first (owner, 25 Nov 2026: "this has to be fully reshuffled … super intuitive and user
// friendly UX because I will be working in the admin a lot"; docs/ADMIN-CONTROL-CENTRE.md §13). Groups, in order:
//   Home (Today), Everything to review, Update approvals (aipolicy 2.0 WP4.4), Platform map
//   DATABASES          the 8 databases in four groups (Phase 1, 7 Dec 2026; grouping.js): The rules (AI Law & Standards,
//                      Rules in Practice Tracker [governance, standards, duties on the state]), The systems (Global
//                      Algorithm Register [+ impact assessments], AI Evaluation & Audit), The harms (AI Incident Map,
//                      Bias Registry), The consequences (AI Enforcement & Litigation, AI Remedy Database)
//   OBSERVATORIES      the 4 observatories (views over records), each with the trackers it is made from as parts
//   NEWS & NEWSLETTER  AI Policy News, aipolicy Monthly
//   RESEARCH           Research Lab studies, Research drafts & library, Research Publications (library), AI Research
//                      Intelligence (tool), Research Assistant
//   ADVISORY           Engagements (and the independence register), Enquiries
//   READERS & API      Audience, Reader accounts, Public API
//   aipolicy APP       App versions
//   COMMERCE           Revenue, catalogue, subscriptions, customers & deals, licences, invoices, API keys (Phase 6)
//   SETTINGS           Team, Configuration, AI & automation, AI agents (WP4.4), Cost Control Centre, Monthly update schedule, Sources & data, System health,
//                      Activity log
// Each menu item is one SECTION: a header with breadcrumbs, a plain-language "what is this", and its tabs. Every database
// has the SAME tabs in the same order (databases.js). Every address (hash route) that existed before still opens its
// screen (or is redirected, main.jsx); a section is found by the longest route prefix that matches.
// A merged database or observatory is a PARENT section (`parts`): the menu shows its parts indented under it, and each
// part keeps its own section, tabs and addresses (presentation only: no table, id or route changed). A part names its
// parent (`parent`) for the breadcrumbs. A parent without screens of its own (`pure`) opens its first part.
import { Icon } from './ui.jsx';
import { databaseById, workspaceTabs } from './databases.js';
import { DATABASES_8, OBSERVATORIES_4, orderOf } from './grouping.js';

/** A tab: its address, label, the area it needs, a special capability that also opens it, and further areas all required. */
const t = (href, label, area, cap, need) => ({ href, label, area, ...(cap ? { cap } : {}), ...(need?.length ? { need } : {}) });
/** A database's menu item: its tabs, its own specialised screens ("tools"), and every address that belongs to it. */
const db = (id, { label, icon, count = null, about, tools = [], prefixes = [], parent }) => {
  const d = databaseById(id);
  return { label: label ?? d.label, icon, count, href: `#/db/${id}`, about, tabs: workspaceTabs(d, t), tools, prefixes: [`db/${id}`, ...prefixes], database: id, ...(parent ? { parent } : {}) };
};
/** A merged database or observatory with no screens of its own: the menu opens its first part. */
const pure = (entry, icon) => ({ label: entry.name, icon, href: null, pure: true, about: entry.oneLine, tabs: [], prefixes: [] });
const entryOf = (key) => [...DATABASES_8, ...OBSERVATORIES_4].find((e) => e.key === key);
/** One observatory database. */
const obs = (slug, label, about, tools = []) => db(slug, { label, icon: 'shield', about, prefixes: [`observatory/${slug}`], tools });
// Owner decision 17 (8 Dec 2026, "no human review queue"): records not yet decided go to the independent judges.
const OBS_ABOUT = 'Each record is completed from its official sources. New records from updates and research runs are decided by the independent judges (your decision 17): published with the label “not yet reviewed by a person”, or rejected with a reason. Nothing waits for you; Approvals lists what is not yet decided.';

export const SECTIONS = {
  // ------------------------------------------------------------------ top
  search: {
    label: 'Search', icon: 'search', href: '#/search',
    about: 'One search box over every database (published records and the ones not yet public), entities, sources, review tasks, change suggestions, documents and news. You only see the parts your role may open.',
    tabs: [], prefixes: ['search'],
  },
  review: {
    label: 'Everything to review', icon: 'check', href: '#/review',
    about: 'Everything not yet decided, across all databases, in one list — plus the lists that run across databases: corrections and organisation responses, possible duplicates, proposed links between records, changed documents and suggested sources. Research records not yet decided go to the independent judges (your decision 17 of 8 Dec 2026), so nothing here waits for you; you may still decide any item. Each database also has its own Approvals tab.',
    tabs: [t('#/review', 'Review list', 'dashboard'), t('#/corrections', 'Corrections and responses', 'dashboard'), t('#/duplicates', 'Possible duplicates', 'sources'),
      t('#/entity-review', 'Duplicate names', 'sources'), t('#/relationships', 'Links between records', 'sources'), t('#/changes', 'Changed documents', 'sources'),
      t('#/source-suggestions', 'Suggested sources', 'sources')],
    prefixes: ['review', 'corrections', 'duplicates', 'entity-review', 'relationships', 'changes', 'source-suggestions'],
  },
  approvals: {
    label: 'Update approvals', icon: 'check', href: '#/update-approvals',
    about: 'Everything a monthly update and the other pipelines bring in that is not yet decided — every database, the observatories (decided in the database each points to), news articles, aipolicy Monthly drafts, possible duplicates across databases and AI outputs — grouped by update and by database, with ages. Research records go to the independent judges, who publish or reject each one with a reason (your decision 17 of 8 Dec 2026); nothing waits for you. A decision you make here needs a reason and goes through each database’s own checks.',
    tabs: [t('#/update-approvals', 'Update approvals', 'dashboard')], prefixes: ['update-approvals'],
  },
  platform: {
    label: 'Platform map', icon: 'globe', href: '#/platform',
    about: 'Everything the public platform offers — website pages, the app, the public API, downloads, newsletter, news, research, advisory, corrections, data requests and reader accounts — with the admin page that manages or monitors each one, and a live figure.',
    tabs: [t('#/platform', 'Platform map', 'dashboard')], prefixes: ['platform'],
  },

  // ------------------------------------------------------------------ AI Bias
  registry: db('bias-registry', {
    icon: 'flag', count: 'reports', label: 'aipolicy Bias Registry',
    about: 'Reports of unfair treatment by AI that people send anonymously through the website or the app. A report moves from incoming to in review to approved for the public statistics (or is held, combined or declined), with a full history. The reporter’s own words stay encrypted; only aggregate figures are ever published.',
    tools: [t('#/reports-overview', 'Case statistics', 'reports'), t('#/research', 'Research data export', 'research'), t('#/db/bias-registry/downloads', 'Downloads', 'datasets', null, ['reports']), t('#/db/bias-registry/settings', 'Texts & settings', 'datasets', null, ['reports'])],
    prefixes: ['reports', 'reports-overview', 'inbox', 'registry-public'],
  }),
  incidents: db('incident-map', {
    icon: 'map', label: 'AI Incident Map',
    about: 'Documented cases in which an automated or AI system harmed people, from court rulings, regulator decisions, official inquiries and the press. Cases name real organisations: a case is public only once it passed its checks and a person or the independent judges (your decision 17) published it; private individuals are never named.',
    tools: [t('#/incident-map', 'Map overview', 'incidents'), t('#/incident-map/candidates', 'Candidates from feeds', 'incidents'), t('#/incident-map/feeds', 'Feeds and settings', 'incidents')],
    prefixes: ['incident-map'],
  }),
  evaluations: obs('evaluations', 'AI Evaluation & Audit Database', `Published evaluations and audits of AI systems. ${OBS_ABOUT}`),
  accountability: obs('accountability', 'AI Remedy Database', `Whether the people affected got anything back (compensation, a decision reversed, a system withdrawn); until 7 Dec 2026 the AI Accountability & Remedy Database. Mechanisms through which people can complain about, appeal or obtain a remedy for AI decisions. ${OBS_ABOUT}`),
  whereToTurn: db('where-to-turn', { label: 'Where to turn', icon: 'shield', prefixes: ['observatory/where-to-turn', 'where-to-turn'], about: `Who oversees AI where you live, and how to challenge a decision made about you by an automated system. One record is one route: one country, one kind of decision, one authority. Routes come from research runs; a route whose independent check passed is published under the owner's decision P or Q with the label "not yet reviewed by a person"; the others are decided by the independent judges (your decision 17), so nothing waits for you. The public pages are on since 8 Dec 2026 (the database meets your bar of decision 14).`,
    tools: [t('#/where-to-turn', 'Not yet reviewed by a person', 'observatories'), t('#/observatory/where-to-turn', 'All routes', 'observatories')] }),

  publicProcurement: db('public-procurement', { label: 'Public AI Procurement Database', icon: 'shield', prefixes: ['observatory/public-procurement', 'public-procurement'], about: `What governments buy: public contracts and tenders for AI systems, linked to the official notice. One record is one contract award or tender, as one official notice states it; it counts only when the notice itself describes an AI or automated-decision system. Records come from research runs with the written search rules; a record whose independent check passed is published under decision P or Q with the label "not yet reviewed by a person", and the independent judges decide the rest (your decision 17). The public pages are still off: no jurisdiction has a complete search of every portal yet. "Bought but not registered" leads are shown here only, never publicly.`,
    tools: [t('#/public-procurement', 'Review, leads, search rules, coverage', 'observatories'), t('#/observatory/public-procurement', 'All contracts', 'observatories')] }),

  // ------------------------------------------------------------------ Intelligence Hub
  law: db('law-and-standards', {
    icon: 'book', count: 'policy', label: 'AI Law & Standards Database',
    about: 'The global database of AI laws, regulations, strategies, standards and institutions. Proposals from the crawler, the updates and research runs are checked one by one against the official text and decided by the independent judges (your decision 17); Approvals lists what is not yet decided. Every change is versioned and logged.',
    tools: [t('#/hub/overview', 'Hub overview', 'hub'), t('#/hub/verify', 'Proposals to verify', 'hub'), t('#/hub/law-review', 'Primary-source review', 'hub'), t('#/provision-matrix', 'Compare article by article (Provision Matrix)', 'hub'), t('#/debates', 'Bills, compare proposals, debates (review)', 'observatories'), t('#/hub/legal-status', 'Legal status', 'hub'),
      t('#/hub/verification', 'Verification centre', 'hub'), t('#/hub/documents', 'Documents', 'hub'), t('#/hub/countries', 'Countries', 'hub'),
      t('#/hub/directory', 'Institutions & more', 'hub'), t('#/hub/sources', 'Hub sources', 'hub'), t('#/hub/crawler', 'Crawler', 'hub'), t('#/hub/monthly', 'Country cycle', 'hub'),
      t('#/hub/archive', 'Data & verification archive', 'hub'), t('#/hub/external', 'OECD index', 'hub'), t('#/hub/briefings', 'Earlier AI briefings', 'hub'), t('#/hub/ai', 'AI & costs', 'hub'),
      t('#/hub/analytics', 'Analytics', 'hub'), t('#/hub/audit', 'Audit trail', 'hub')],
    prefixes: ['hub', 'provision-matrix', 'provision-history', 'debates'],   // debates: Phase 10 B-E review (bills, compare proposals, key texts, debate pages)   // provision-history: S2 screen (package P4); Duties on the state moved to the Rules in Practice Tracker (Phase 1)
  }),
  enforcement: obs('enforcement', 'AI Enforcement & Litigation Tracker', `Regulator actions and court cases about AI. An investigation is never a finding of wrongdoing. ${OBS_ABOUT}`),
  register: db('algorithm-register', {
    icon: 'list', label: 'Global Algorithm Register',
    about: 'Algorithmic and AI systems that public bodies have declared in official registers. An update downloads the official registers again and compares them; you apply the refresh. Codes our keyword rules assigned stay off the public site until a person checks them.',
    tools: [t('#/hub/register-codes', 'Codes to check', 'hub'), t('#/register-systems', 'Canonical systems', 'hub'), t('#/office-lookup', 'Public offices and chart embeds', 'hub'), t('#/databases', 'Apply the refresh', 'automation')],
    prefixes: ['hub/register', 'hub/register-codes', 'register-systems', 'office-lookup'],
  }),
  impact: { ...obs('impact-assessments', 'Impact assessments', `Published algorithmic and AI impact assessments, part of the Global Algorithm Register since 7 Dec 2026. ${OBS_ABOUT}`), parent: 'register' },
  standards: { ...obs('standards-implementation', 'Standards implementation', `How AI standards are taken up in practice; part of the Rules in Practice Tracker. ${OBS_ABOUT}`), parent: 'rulesInPractice' },
  governance: db('governance-implementation', {
    icon: 'shield', label: 'Governance implementation', parent: 'rulesInPractice',
    about: 'Indicators of how jurisdictions put AI governance into practice. A researcher approves each indicator and its methodology; values are confirmed one by one. It is not a ranking and has no overall score.',
    prefixes: ['governance'],
  }),
  // The duties public bodies have under AI laws (S3 screens, package P9); a part of the Rules in Practice Tracker since 7 Dec 2026.
  stateDuties: {
    label: 'Duties on the state', icon: 'calendar', href: '#/state-duties', parent: 'rulesInPractice', dataset: 'state-duties',
    about: 'Duties AI laws place on public bodies, with their deadlines and whether they were delivered. Part of the Rules in Practice Tracker. Public on the website (Duties on the state) for the laws with a released first edition.',
    tabs: [t('#/state-duties', 'Duties on the state', 'hub')], prefixes: ['state-duties'],
  },

  // The parents without screens of their own (Phase 1, 7 Dec 2026): Rules in Practice Tracker, and two observatories.
  rulesInPractice: pure(entryOf('rulesInPractice'), 'check'),
  obsvPipeline: pure(entryOf('obsvPipeline'), 'globe'),
  obsvSafetyRisk: pure(entryOf('obsvSafetyRisk'), 'shield'),

  // ------------------------------------------------------------------ Observatories (aipolicy 2.0 Pillar 2; docs/OBSERVATORIES.md)
  ...Object.fromEntries([['obsvFrontier', 'frontier-ai-observatory', 'Frontier AI & Commitments Observatory', null, 'Frontier AI & model releases, capabilities and benchmarks as stated, developers, compute.'],
    ['obsvSafety', 'ai-safety-observatory', 'Safety', 'obsvSafetyRisk', 'Alignment and safety research, interpretability, evaluations, safety frameworks.'],
    ['obsvRisk', 'ai-risk-observatory', 'Risk', 'obsvSafetyRisk', 'AI risks and incidents; every record is a documented event, a potential risk or a speculative scenario — by written rules or your decision, never AI.'],
    ['obsvGeo', 'ai-geopolitics-observatory', 'Geopolitics records (strategies, export controls)', 'obsvPipeline', 'National AI strategies, international cooperation, export controls, compute and industrial policy. Strategies and international agreements feed the AI Policy Pipeline Observatory, chips and export controls the Frontier AI & Commitments Observatory; investment measures stay stored and are not shown until their tracker passes its public rule.'],
    ['obsvSocio', 'ai-socioeconomic-observatory', 'AI & Society Observatory', null, 'AI in employment, welfare, public administration and services; socioeconomic research.'],
    ['obsvResearch', 'ai-research-observatory', 'AI Research Intelligence (tool)', null, 'Research publications with their bibliographic metadata, topics and institutions; a tool inside Research & Analysis since 7 Dec 2026.']]
    .map(([k, id, label, parent, about]) => [k, { ...db(id, { label, icon: 'globe', about: `${about} A monitoring product with its own trackers (models, papers, developments). What they collect is decided by the independent judges (your decision 17): published with the label “not yet reviewed by a person”, or rejected with a reason; Approvals and Trackers list what is not yet decided.`, prefixes: [`intel-observatory/${databaseById(id).slug}`] }), ...(parent ? { parent } : {}) }])),
  aiModels: { ...obs('ai-models', 'AI models', `AI models as their developers and other sources state them (capabilities and benchmark results only with their source; never ranked). ${OBS_ABOUT}`), parent: 'obsvFrontier' },
  developments: { ...obs('observatory-developments', 'Developments (all four observatories)', `Dated developments the observatories follow (compute announcements, conferences …), each with its source and the source's own words. ${OBS_ABOUT}`), parent: 'obsvFrontier' },
  // step 2 (docs/OBSERVATORIES.md §25–§26): the AI Safety and AI Geopolitics trackers' own items (workspaces added 1 Dec 2026, review P2)
  commitmentsTracker: { ...db('commitments-tracker', { label: 'Commitments Tracker', icon: 'shield', prefixes: ['observatory/commitments-tracker', 'commitments-tracker'], about: `Every public promise AI companies and governments made about AI safety, broken into single promises, with the evidence of whether it was kept. One record is one single promise. Promises come from research runs; a promise whose independent check passed is published under the owner's decision P or Q with the label "not yet reviewed by a person", and the independent judges decide the rest (your decision 17). A status of "not kept" is shown as "not yet assessed" until it is accepted. Every status change is kept, dated, with its evidence. The public pages are on since 8 Dec 2026.`,
    tools: [t('#/commitments-tracker', 'Not yet reviewed by a person, and due soon', 'observatories'), t('#/observatory/commitments-tracker', 'All promises', 'observatories')] }), parent: 'obsvFrontier' },
  safetyCommitments: { ...obs('safety-commitments', 'Safety commitments', `Public safety commitments by AI developers, each in the commitment's own words with its official source; delivery is read from the developers' own frameworks. ${OBS_ABOUT}`), parent: 'obsvSafetyRisk' },
  safetyFrameworks: { ...obs('safety-frameworks', 'Safety frameworks', `Developers' published safety frameworks, one record per version, with the document's own words and date. ${OBS_ABOUT}`), parent: 'obsvSafetyRisk' },
  strategicMeasures: { ...obs('strategic-measures', 'Strategic measures', `Public AI investments announced by governments (the observatory's own track; thresholds and export controls live in Law & Standards). ${OBS_ABOUT}`), parent: 'obsvPipeline' },
  // step 2 (docs/OBSERVATORIES.md §29–§30): the AI Risk and AI Socioeconomic trackers' own items
  riskRegister: { ...obs('ai-risk-register', 'Risk register', `Statements of official assessments about each AI risk category, in their own words, with the evidence level a person confirms (documented events, potential risk, speculative scenario). ${OBS_ABOUT}`), parent: 'obsvSafetyRisk' },
  securityIncidents: { ...obs('ai-security-incidents', 'Security incidents', `Reports of attacks on and misuse of AI systems (developers' threat reports, government advisories, MITRE ATLAS incidents): complete actor, technique and system from the report before publishing. ${OBS_ABOUT}`), parent: 'obsvSafetyRisk' },
  riskAssessments: { ...obs('ai-risk-assessments', 'Risk assessments', `Official national and international AI risk assessments; add new ones here with their register statements. ${OBS_ABOUT}`), parent: 'obsvSafetyRisk' },
  socioEvidence: { ...obs('socioeconomic-evidence', 'Evidence', `The evidence coding (method, outcomes, countries, sample, finding) of empirical studies held in Research Publications: check it against the paper. ${OBS_ABOUT}`), parent: 'obsvSocio' },
  socioIndicators: { ...obs('socioeconomic-indicators', 'Indicators', `Official statistics as Eurostat publishes them; a new release arrives as a batch of candidates once a year. ${OBS_ABOUT}`), parent: 'obsvSocio' },
  publicOpinion: { ...obs('public-opinion-ai', 'Public opinion', `Survey results exactly as published (question wording, answer, country, result). ${OBS_ABOUT}`), parent: 'obsvSocio' },
  publications: { ...obs('research-publications', 'Research Publications (library)', `Research publications with their bibliographic metadata as published and a topic classification by written rules or a person. ${OBS_ABOUT}`) },

  // ------------------------------------------------------------------ News & Newsletter
  news: {
    label: 'aipolicy News', icon: 'news', count: 'stories', href: '#/aipolicy-news/dashboard',
    about: 'The newsroom. The crawler reads the news sources; rules drop weak items and duplicates; stories wait for an editor here. “Dataset updates” offers newly published database records as story ideas. AI is paused, so nothing is written automatically.',
    tabs: [['dashboard', 'Dashboard'], ['daily-runs', 'Daily runs'], ['control', 'Control centre'], ['candidates', 'Story ideas'], ['dataset-updates', 'Dataset updates'], ['update-articles', 'aipolicy updates'], ['articles', 'Articles'], ['calendar', 'Calendar'], ['images', 'Images'], ['sources', 'News sources'], ['prompts', 'Prompts'], ['costs', 'AI costs'], ['settings', 'Settings']]
      .map(([k, label]) => t(`#/aipolicy-news/${k}`, label, 'news')),
    prefixes: ['aipolicy-news', 'newsroom', 'desk'],
  },
  newsletter: {
    label: 'aipolicy Monthly', icon: 'send', count: 'briefings', href: '#/newsletter/dashboard',
    about: 'The monthly newsletter, drafted by itself and published by you: after each monthly update the edition is drafted from what was published — records and the month’s aipolicy News articles — and checked. You read it, edit it if needed and publish it. E-mail sending is not set up yet, so nothing can be sent to subscribers, and the public sign-up is off.',
    tabs: [t('#/newsletter/dashboard', 'Editions and sending', 'newsletter'), t('#/newsletter/subscribers', 'Subscribers', 'subscribers'), t('#/newsletter/settings', 'Settings', 'newsletter'), t('#/newsletter/deliverability', 'E-mail delivery', 'newsletter')],
    prefixes: ['newsletter', 'briefings'],
  },

  // ------------------------------------------------------------------ Research
  lab: {
    label: 'Research Lab studies', icon: 'flask', count: 'toApprove', href: '#/experiments',
    about: 'Studies the public takes part in (surveys, experiments, polls). Each study goes through protocol review, ethics approval, a second person’s approval, a pilot and fieldwork before results are published.',
    tabs: [t('#/experiments', 'Studies', 'experiments')], prefixes: ['experiments'],
  },
  library: {
    label: 'Drafts & library', icon: 'book', href: '#/research-drafts',
    about: 'Papers and reports you write or upload here (private until you approve one for the library), and the research outputs of the public Research library.',
    tabs: [t('#/research-drafts', 'Drafts (papers and reports)', 'experiments'), t('#/research-outputs', 'Research library', 'experiments'), t('#/research', 'Research data export', 'research')],
    prefixes: ['research-drafts', 'research-outputs', 'research'],
  },
  index: {
    label: 'AI Accountability Index', icon: 'chart', href: '#/accountability-index',
    about: 'The aipolicy AI Accountability Index: scores computed each month from the published records only, with their evidence. Public since 8 Dec 2026 (your decision 1); later editions are published by the monthly update unless you withhold one. A pillar without enough evidence shows “not enough evidence to score yet”, never 0.',
    tabs: [t('#/accountability-index', 'Index', 'experiments')], prefixes: ['accountability-index'],
  },
  assistant: {
    label: 'Research Assistant', icon: 'chat', href: '#/research-assistant',
    about: '“Ask aipolicy”, the research assistant on the website (in build): it maps a question to the platform’s databases with written rules and answers from their PUBLISHED records only. Guided mode is on; AI answers are off.',
    tabs: [t('#/research-assistant', 'Research Assistant', 'automation')], prefixes: ['research-assistant'],
  },

  // ------------------------------------------------------------------ Advisory
  advisory: {
    label: 'Engagements', icon: 'briefcase', count: 'holds', href: '#/engagements',
    about: 'Paid work for organisations (audits, assessments, workshops). The independence register makes sure Advisory never works for an organisation whose systems our Research is examining.',
    tabs: [t('#/engagements', 'Engagements', 'advisory'), t('#/firewall', 'Independence register', 'firewall')], prefixes: ['engagements', 'firewall'],
  },
  enquiries: {
    label: 'Enquiries', icon: 'mail', count: 'enquiries', href: '#/enquiries',
    about: 'Messages sent through the contact form, routed to the right person by topic.', tabs: [t('#/enquiries', 'Enquiries', 'enquiries')], prefixes: ['enquiries'],
  },

  // ------------------------------------------------------------------ Readers & API
  audience: {
    label: 'Audience', icon: 'chart', href: '#/audience',
    about: 'Who uses the website and the app: visitors and page views week by week, the most-read pages and stories and where people come from. Counted without cookies.',
    tabs: [t('#/audience', 'Audience', 'audience')], prefixes: ['audience'],
  },
  readers: {
    label: 'Reader accounts', icon: 'users', href: '#/readers',
    about: 'The free reader accounts of the website and the app: how many there are, how they sign in, what they follow and download. Counts only: no address or name is shown here.',
    tabs: [t('#/readers', 'Reader accounts', 'audience')], prefixes: ['readers'],
  },
  api: {
    label: 'Public API', icon: 'key', href: '#/api-access',
    about: 'The public data API: its description, the API keys issued to partners (each shown once), their limits and the usage per endpoint and day.',
    tabs: [t('#/api-access', 'Public API', 'config')], prefixes: ['api-access'],
  },

  // ------------------------------------------------------------------ aipolicy App
  app: {
    label: 'App versions', icon: 'download', href: '#/app',
    about: 'The aipolicy app, an installable web app (no app stores): the deployed version and its service worker, the version records with what changed, which version the website’s download page opens, and how often it was opened.',
    tabs: [t('#/app', 'App versions', 'config')], prefixes: ['app'],
  },

  // ------------------------------------------------------------------ Settings
  team: {
    label: 'Team', icon: 'users', href: '#/team',
    about: 'Who has access and what each of the seven roles may do. Only the Super Administrator assigns roles; every change is written to the activity log.',
    tabs: [t('#/team', 'Team & roles', 'team')], prefixes: ['team'],
  },
  config: {
    label: 'Configuration', icon: 'gear', href: '#/config',
    about: 'Every setting of the platform with its history, the write-only secrets (keys of outside services; a stored value is never shown again) and where each other setting lives.',
    tabs: [t('#/config', 'Configuration', 'config')], prefixes: ['config'],
  },
  automation: {
    label: 'AI & automation', icon: 'refresh', count: 'failingJobs', href: '#/automation',
    about: 'AI is paused: nothing is written, scored or translated by AI until the Super Administrator switches it on. Here are the AI switch and models, the AI tasks (each off until switched on), every automated job with its runs and failures, and the database refresh schedules.',
    tabs: [t('#/automation', 'AI & schedule', 'automation'), t('#/automation/cycle', 'Monthly cycle', 'automation'), t('#/automation/schedules', 'Schedules & modes', 'automation'), t('#/ai-tasks', 'AI tasks', 'automation'), t('#/jobs', 'Jobs', 'jobs'), t('#/databases', 'Database refreshes', 'automation')],
    prefixes: ['automation', 'ai-tasks', 'jobs', 'databases'],
  },
  agents: {
    label: 'AI agents', icon: 'gear', href: '#/agents',
    about: 'Every AI agent of the platform: what it does, when it runs (Mode A daily news, Mode B monthly cycle, Mode C Ask aipolicy, manual), its model, prompt version, cost this month against its share, success rate and errors. AI is off until the owner switches it on; switching an agent on or changing its model is the Super Administrator’s, after a cost estimate.',
    tabs: [t('#/agents', 'AI agents', 'automation')], prefixes: ['agents'],
  },
  finance: {
    label: 'Cost Control Centre', icon: 'chart', href: '#/cost-control',
    about: 'What AI and the platform cost against the owner\'s limits: US$40 a month for operational AI, US$3 per paying account for Ask aipolicy (funded by collected revenue), US$70 a month for the whole platform. Budgets, shares, thresholds, the model catalogue and the global AI switches; every change is in the activity log.',
    tabs: [t('#/cost-control', 'Cost Control Centre', 'finance'), t('#/ask-usage', 'Ask aipolicy usage', 'finance')], prefixes: ['cost-control', 'ask-usage'],
  },
  commerce: {
    label: 'Commerce', icon: 'chart', href: '#/commerce',
    about: 'Plans and prices, subscriptions, customers and deals, institutional licences, invoices, customer API keys and revenue — actual, invoiced, contracted and projected kept apart. Prices, publishing and trials are the owner’s decisions. Payments are not set up yet (your decision 13 of 8 Dec 2026: at a later stage), so nothing can be charged and the public pricing and subscription pages are off. Finance Administrators and the Super Administrator.',
    tabs: [t('#/commerce', 'Revenue', 'commerce'), t('#/commerce/catalogue', 'Catalogue', 'commerce'), t('#/commerce/subscriptions', 'Subscriptions', 'commerce'), t('#/commerce/customers', 'Customers & deals', 'commerce'),
      t('#/commerce/licences', 'Licences', 'commerce'), t('#/commerce/invoices', 'Invoices', 'commerce'), t('#/commerce/api-keys', 'API keys', 'commerce')],
    prefixes: ['commerce'],
  },
  monthly: {
    label: 'Monthly update schedule', icon: 'calendar', href: '#/monthly-update',
    about: 'The monthly update of all databases: one button that reads every source, checks for changes, duplicates and coverage, and puts what is new into each database’s Approvals, where the independent judges decide it (your decision 17). It publishes nothing by itself. Each database can also be updated on its own (its Updates tab).',
    tabs: [t('#/monthly-update', 'Monthly update', 'automation')], prefixes: ['monthly-update'],
  },
  data: {
    label: 'Sources & data quality', icon: 'list', href: '#/workspaces',
    about: 'What the databases are built from and how healthy they are: all databases side by side, every source the platform reads, source health, the people, organisations and laws named across the databases, evidence, data quality, coverage per country, dataset snapshots and search synonyms.',
    tabs: [t('#/workspaces', 'All databases', 'datasets'), t('#/sources', 'All sources', 'sources'), t('#/source-health', 'Source health', 'sources'),
      t('#/entities', 'Entities', 'sources'), t('#/evidence', 'Evidence', 'sources'), t('#/data-quality', 'Data quality', 'datasets'), t('#/knowledge-engine', 'Knowledge Engine', 'sources'), t('#/analysis-engine', 'Analysis engine', 'sources'), t('#/coverage', 'Coverage', 'coverage'),
      t('#/datasets', 'Datasets and snapshots', 'datasets'), t('#/search-synonyms', 'Search synonyms', 'datasets'), t('#/observatory', 'All observatories', 'observatories'),
      t('#/in-numbers', 'In numbers (every database)', 'observatories'), t('#/risk-profiles', 'Risk profiles (link review)', 'observatories')],
    prefixes: ['in-numbers', 'risk-profiles', 'workspaces', 'sources', 'source-health', 'entities', 'evidence', 'data-quality', 'knowledge-engine', 'analysis-engine', 'coverage', 'datasets', 'search-synonyms', 'observatory'],
  },
  health: {
    label: 'System health', icon: 'pulse', href: '#/system-health',
    about: 'The database, the worker, the job queue, storage, the network, the activity-log chain, backups, AI and e-mail, read live, and the alerts the checks have opened.',
    tabs: [t('#/system-health', 'System health', 'health')], prefixes: ['system-health'],
  },
  activity: {
    label: 'Activity log', icon: 'clock', href: '#/activity',
    about: 'Every action taken in this panel, who took it and when, in a chain that can be verified.',
    tabs: [t('#/activity', 'Activity log', 'activity')], prefixes: ['activity'],
  },
};

// Each part lists under its parent, in the order of grouping.js (the parts a database was made from).
for (const [k, s] of Object.entries(SECTIONS)) if (s.parent) (SECTIONS[s.parent].parts ??= []).push(k);
for (const s of Object.values(SECTIONS)) if (s.parts) s.parts.sort((a, b) => orderOf(SECTIONS[a].database ?? SECTIONS[a].dataset) - orderOf(SECTIONS[b].database ?? SECTIONS[b].dataset));

/** The menu groups, in order. `null` = no heading; `sub` = a heading inside the group (the four database groups).
 *  The 8 databases and 4 observatories follow grouping.js (Phase 1, 7 Dec 2026); their parts show indented under them. */
export const NAV = [
  { group: null, items: ['home', 'review', 'approvals', 'platform'] },
  { group: 'Databases', sub: 'The rules', items: ['law', 'rulesInPractice'] },
  { group: 'Databases', sub: 'The systems', items: ['register', 'evaluations', 'publicProcurement'] },
  { group: 'Databases', sub: 'The harms', items: ['incidents', 'registry'] },
  { group: 'Databases', sub: 'The consequences', items: ['enforcement', 'accountability', 'whereToTurn'] },
  { group: 'Observatories', items: ['obsvFrontier', 'obsvPipeline', 'obsvSafetyRisk', 'obsvSocio'] },
  { group: 'News & Newsletter', items: ['news', 'newsletter'] },
  { group: 'Research', items: ['lab', 'library', 'index', 'publications', 'obsvResearch', 'assistant'] },
  { group: 'Advisory', items: ['advisory', 'enquiries'] },
  { group: 'Readers & API', items: ['audience', 'readers', 'api'] },
  { group: 'aipolicy App', items: ['app'] },
  { group: 'Commerce', items: ['commerce'] },   // aipolicy 2.0 Phase 6 (Finance and Super Administrators)
  { group: 'Settings', items: ['team', 'config', 'automation', 'agents', 'finance', 'monthly', 'data', 'health', 'activity'] },
];
/** The menu group a section sits in (for the breadcrumbs); a part sits in its parent's group. */
export const groupOf = (key) => { const g = NAV.find((x) => x.items.includes(SECTIONS[key]?.parent ?? key)); return g ? (g.sub ? `${g.group} · ${g.sub}` : g.group) : null; };

/** Whether a tab may be shown to this person: its area, or the special capability it names. */
export const tabVisible = (tab, me) => (me.areas.includes(tab.area) && (tab.need ?? []).every((a) => me.areas.includes(a))) || (!!tab.cap && (me.capabilities ?? []).includes(tab.cap));
/** The section a route belongs to: the longest matching prefix (whole path segments). */
export function sectionOf(route) {
  const path = route.replace(/^\//, '').split('?')[0];
  let best = null, len = -1;
  for (const [k, s] of Object.entries(SECTIONS)) {
    for (const p of s.prefixes) if ((path === p || path.startsWith(p + '/')) && p.length > len) { best = k; len = p.length; }
  }
  return best;
}
/** Where a menu item goes for this person: its first tab they may open (a parent without screens: its first part). */
export const sectionHref = (key, me) => {
  const s = SECTIONS[key];
  if (s.pure) { const p = (s.parts ?? []).find((k) => sectionVisible(k, me)); return p ? sectionHref(p, me) : '#/'; }
  return [...s.tabs, ...(s.tools ?? [])].find((x) => tabVisible(x, me))?.href ?? s.href;
};
/** Whether the menu shows a section to this person. Search is for everybody (the API filters what it finds). */
export const sectionVisible = (key, me) => key === 'search' || (SECTIONS[key].pure ? (SECTIONS[key].parts ?? []).some((k) => sectionVisible(k, me))
  : [...SECTIONS[key].tabs, ...(SECTIONS[key].tools ?? [])].some((x) => tabVisible(x, me)));
/** The visible parts of a section, for the menu. */
export const visibleParts = (key, me) => (SECTIONS[key].parts ?? []).filter((k) => sectionVisible(k, me));
/** The tab (or tool) of a section that is the current one for a route: the longest address that is a prefix of it. */
export function currentTab(section, route, me) {
  const s = SECTIONS[section];
  if (!s) return null;
  const path = route.split('?')[0];
  return [...s.tabs, ...(s.tools ?? [])].filter((x) => tabVisible(x, me)).filter((x) => { const h = x.href.slice(1).split('?')[0]; return path === h || path.startsWith(h + '/'); })
    .sort((a, b) => b.href.length - a.href.length)[0] ?? null;
}

/** Screens that are not a tab of their section but sit under one of its tools: the crumb shows the tool and the screen
 *  (admin UX review, 2 Dec 2026: "Provision Matrix › Answer history" had no crumb of its own). */
const SUBPAGES = [['provision-history', '#/provision-matrix', 'Answer history']];

/** The header of every page in a section: breadcrumbs (group › section › part), what it is for, and its parts. */
export function SectionBar({ section, route, me }) {
  const s = SECTIONS[section];
  if (!s) return null;
  const tabs = s.tabs.filter((x) => tabVisible(x, me));
  const tools = (s.tools ?? []).filter((x) => tabVisible(x, me));
  const cur = currentTab(section, route, me);
  const group = groupOf(section);
  const first = sectionHref(section, me);
  const path = route.replace(/^\//, '').split('?')[0];
  const sub = !cur ? SUBPAGES.find(([p]) => path === p || path.startsWith(p + '/')) : null;
  const subParent = sub ? tools.concat(tabs).find((x) => x.href === sub[1]) : null;
  return (
    <div class="sbar">
      <nav class="crumbs" aria-label="You are here"><ol>
        <li><a href="#/">Home</a></li>
        {group && <li><span>{group}</span></li>}
        {s.parent && <li><a href={sectionHref(s.parent, me)}>{SECTIONS[s.parent].label}</a></li>}
        <li>{(cur && cur.href !== first) || sub ? <a href={first}>{s.label}</a> : <span aria-current={!cur || cur.href === first ? 'page' : undefined}>{s.label}</span>}</li>
        {cur && cur.href !== first && <li><span aria-current="page">{cur.label}</span></li>}
        {subParent && <li><a href={subParent.href}>{subParent.label}</a></li>}
        {sub && <li><span aria-current="page">{sub[2]}</span></li>}
      </ol></nav>
      <div class="sbar__head"><Icon name={s.icon} size={18} /><strong>{s.label}</strong></div>
      <p class="sbar__about">{s.about}</p>
      <details class="sbar__more"><summary>What is this?</summary><p>{s.about}</p></details>
      {tabs.length > 1 && <nav class="sbar__tabs" aria-label={`${s.label}: sections`}>{tabs.map((x) => <a href={x.href} aria-current={x === cur ? 'page' : undefined}>{x.label}</a>)}</nav>}
      {tools.length > 0 && (tools.length <= 4
        ? <nav class="sbar__tabs sbar__tools" aria-label={`More in ${s.label}`}><span class="sbar__toolslabel">More tools:</span>{tools.map((x) => <a href={x.href} aria-current={x === cur ? 'page' : undefined}>{x.label}</a>)}</nav>
        // A long list (Law & Standards has 19) folds into one line: open on wide screens, closed on phones so the page
        // itself comes first; the summary names the tool you are on (admin UX review, 2 Dec 2026).
        : <details class="sbar__toolsbox" open={typeof window !== 'undefined' && window.innerWidth > 900}>
          <summary>More tools ({tools.length}){tools.includes(cur) && <> · <b>{cur.label}</b></>}</summary>
          <nav class="sbar__tabs sbar__tools" aria-label={`More in ${s.label}`}>{tools.map((x) => <a href={x.href} aria-current={x === cur ? 'page' : undefined}>{x.label}</a>)}</nav>
        </details>)}
    </div>
  );
}
