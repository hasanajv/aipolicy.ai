// The admin menu (finishing package item 6, 24 Nov 2026): grouped like the public site, so the owner finds each
// database where the website shows it — AI Bias (Bias Registry, Incident Map, Evaluations, Accountability & Remedy)
// and the Intelligence Hub (the seven others) —, then the work that runs across them (review, sources and data), the
// publications, Research & Advisory, readers and the public API, and Settings. Each menu item is one SECTION: a short
// plain-language explanation and tabs for its parts. Every address (hash route) that existed before still opens the same
// screen; only where it sits in the menu changed. A section is found by the longest route prefix that matches
// (`observatory/enforcement` before `observatory`, `hub/register` before `hub`).
//
// Database workspaces (owner, 25 Nov 2026: "space to manage separately each feature, each database separately"): every
// database's menu item is ONE workspace — Overview, Records (the existing screen), Held for review, Monthly updates,
// Sources, Fields & visibility, Corrections, Downloads, Texts & settings (databases.js says which apply) — and the
// database's own specialised screens stay as a second row, "More in this database". Addresses #/db/<database>/<tab>.
import { Icon } from './ui.jsx';
import { databaseById, workspaceTabs } from './databases.js';

/** A tab: its address, label, the area it needs, a special capability that also opens it, and further areas all required. */
const t = (href, label, area, cap, need) => ({ href, label, area, ...(cap ? { cap } : {}), ...(need?.length ? { need } : {}) });
/** A database's menu item: its workspace tabs, its own screens ("tools"), and every address that belongs to it. */
const db = (id, { label, icon, count = null, about, tools = [], prefixes = [] }) => {
  const d = databaseById(id);
  return { label: label ?? d.label, icon, count, href: `#/db/${id}`, about, tabs: workspaceTabs(d, t), tools, prefixes: [`db/${id}`, ...prefixes], database: id };
};
/** One observatory: its workspace (its records screen has the Records and Sources tabs itself). */
const obs = (slug, label, about) => db(slug, { label, icon: 'shield', about, prefixes: [`observatory/${slug}`] });

export const SECTIONS = {
  // ------------------------------------------------------------------ top
  search: {
    label: 'Search', icon: 'search', href: '#/search',
    about: 'One search box over every database (published records and the ones not yet public), entities, sources, review tasks, change suggestions, documents and news. You only see the parts your role may open. Save searches you run often.',
    tabs: [], prefixes: ['search'],
  },
  review: {
    label: 'Review', icon: 'check', href: '#/review',
    about: 'Everything waiting for a person’s decision, in one place. The review list collects the queues of every database you may open; the other tabs are the review lists that run across databases: corrections and organisation responses, possible duplicates, proposed links between records, documents whose content changed, and sources the discovery rules suggest. Nothing here is decided automatically.',
    tabs: [t('#/review', 'Review list', 'dashboard'), t('#/corrections', 'Corrections and responses', 'dashboard'), t('#/duplicates', 'Possible duplicates', 'sources'),
      t('#/entity-review', 'Duplicate names (entities)', 'sources'), t('#/relationships', 'Links between records', 'sources'), t('#/changes', 'Change detection', 'sources'),
      t('#/source-suggestions', 'Suggested sources', 'sources')],
    prefixes: ['review', 'corrections', 'duplicates', 'entity-review', 'relationships', 'changes', 'source-suggestions'],
  },
  data: {
    label: 'Sources & data', icon: 'list', href: '#/workspaces',
    about: 'What the databases are built from and how healthy they are: one overview page per database, every source the platform reads (and why some are not collected), source health, the people, organisations and laws named across the databases, the evidence behind records, data quality, coverage per country, dataset descriptions with their versioned snapshots, and search synonyms.',
    tabs: [t('#/workspaces', 'Database overviews', 'datasets'), t('#/sources', 'All sources', 'sources'), t('#/source-health', 'Source health', 'sources'),
      t('#/entities', 'Entities', 'sources'), t('#/evidence', 'Evidence', 'sources'), t('#/data-quality', 'Data quality', 'datasets'), t('#/coverage', 'Coverage', 'coverage'),
      t('#/datasets', 'Datasets and snapshots', 'datasets'), t('#/search-synonyms', 'Search synonyms', 'datasets'), t('#/observatory', 'All observatories', 'observatories')],
    prefixes: ['workspaces', 'sources', 'source-health', 'entities', 'evidence', 'data-quality', 'coverage', 'datasets', 'search-synonyms', 'observatory'],
  },

  // ------------------------------------------------------------------ AI Bias (as on the website)
  registry: db('bias-registry', {
    icon: 'flag', count: 'reports',
    about: 'Reports of unfair treatment by AI that people send anonymously through the website or the app. Each case moves from received to published (or is held, combined or declined) with a full history; the reporter’s own words stay encrypted and are shown only in the case file. Reporters can write to you with their reference ID.',
    tools: [t('#/reports-overview', 'Case statistics', 'reports'), t('#/inbox', 'Messages from reporters', 'reports'), t('#/registry-public', 'Public summary', 'reports'), t('#/research', 'Research data export', 'research')],
    prefixes: ['reports', 'reports-overview', 'inbox', 'registry-public'],
  }),
  incidents: db('incident-map', {
    icon: 'map',
    about: 'Documented cases in which an automated or AI system harmed people, from court rulings, regulator decisions, official inquiries and the press. Cases name real organisations, so nothing is public until a person publishes it here.',
    tools: [t('#/incident-map', 'Incident Map overview', 'incidents'), t('#/incident-map/candidates', 'Candidates from feeds', 'incidents'), t('#/incident-map/feeds', 'Feeds and settings', 'incidents')],
    prefixes: ['incident-map'],
  }),
  evaluations: obs('evaluations', 'Evaluations', 'Published evaluations and audits of AI systems. A person completes each record from its official sources, sends it to review and publishes it.'),
  accountability: obs('accountability', 'Accountability & Remedy', 'Mechanisms through which people can complain about, appeal or obtain a remedy for AI decisions. A person completes each record from its official sources, sends it to review and publishes it.'),

  // ------------------------------------------------------------------ Intelligence Hub (as on the website)
  law: db('law-and-standards', {
    icon: 'book', count: 'policy',
    about: 'The global database of AI laws, regulations, strategies, standards and institutions. Proposals (from the crawler or the monthly run) wait for you under “Proposals to verify”; the primary-source review checks each record against the official text; legal status shows how each record’s status was derived. Every change is versioned and logged.',
    tools: [t('#/hub/overview', 'Hub overview', 'hub'), t('#/hub/verify', 'Proposals to verify', 'hub'), t('#/hub/law-review', 'Primary-source review', 'hub'), t('#/hub/legal-status', 'Legal status', 'hub'),
      t('#/hub/verification', 'Verification centre', 'hub'), t('#/hub/documents', 'Documents', 'hub'), t('#/hub/countries', 'Countries', 'hub'),
      t('#/hub/directory', 'Institutions & more', 'hub'), t('#/hub/sources', 'Hub sources', 'hub'), t('#/hub/crawler', 'Crawler', 'hub'), t('#/hub/monthly', 'Monthly run', 'hub'),
      t('#/hub/archive', 'Data & verification archive', 'hub'), t('#/hub/external', 'OECD index', 'hub'), t('#/hub/briefings', 'AI briefings', 'hub'), t('#/hub/ai', 'AI & costs', 'hub'),
      t('#/hub/analytics', 'Analytics', 'hub'), t('#/hub/audit', 'Audit trail', 'hub')],
    prefixes: ['hub'],
  }),
  register: db('algorithm-register', {
    icon: 'list',
    about: 'Algorithmic and AI systems that public bodies have declared in official registers. The monthly refresh downloads the official registers again and compares them (no AI). “Codes to check” lists the codes our keyword rules assigned, which stay off the public site until a person checks them; “Canonical systems” groups the same system across registers.',
    tools: [t('#/hub/register-codes', 'Codes to check', 'hub'), t('#/register-systems', 'Canonical systems', 'hub')],
    prefixes: ['hub/register', 'hub/register-codes', 'register-systems'],
  }),
  enforcement: obs('enforcement', 'Enforcement & Litigation', 'Regulator actions and court cases about AI. An investigation is never a finding of wrongdoing. A person completes each record from its official sources, sends it to review and publishes it.'),
  procurement: obs('procurement', 'Procurement & Vendors', 'Public tenders and contracts for AI. A tender is not an award, an award is not a deployment, and a supplier is not the developer. A person completes each record from its official sources, sends it to review and publishes it.'),
  impact: obs('impact-assessments', 'Impact Assessments', 'Published algorithmic and AI impact assessments. A person completes each record from its official sources, sends it to review and publishes it.'),
  standards: obs('standards-implementation', 'Standards Implementation', 'How AI standards are taken up in practice. A person completes each record from its official sources, sends it to review and publishes it.'),
  governance: db('governance-implementation', {
    icon: 'shield',
    about: 'Indicators of how jurisdictions put AI governance into practice. A researcher approves each indicator and its methodology; values are confirmed one by one. It is not a ranking and has no overall score.',
    prefixes: ['governance'],
  }),

  // ------------------------------------------------------------------ publications
  news: {
    label: 'AI Policy News', icon: 'news', count: 'stories', href: '#/aipolicy-news/dashboard',
    about: 'The newsroom. The crawler reads the news sources; rules drop weak items and duplicates; the strongest stories are written with every fact quoted from its sources and wait for an editor here. “Dataset updates” offers newly published database records as story ideas. AI is paused, so nothing is written automatically until AI is switched on.',
    tabs: [['dashboard', 'Dashboard'], ['control', 'Control centre'], ['candidates', 'Story ideas'], ['dataset-updates', 'Dataset updates'], ['articles', 'Articles'], ['calendar', 'Calendar'], ['images', 'Images'], ['sources', 'News sources'], ['prompts', 'Prompts'], ['costs', 'AI costs'], ['settings', 'Settings']]
      .map(([k, label]) => t(`#/aipolicy-news/${k}`, label, 'news')),
    prefixes: ['aipolicy-news', 'newsroom', 'desk'],
  },
  newsletter: {
    label: 'aipolicy Monthly', icon: 'send', count: 'briefings', href: '#/newsletter/dashboard',
    about: 'The monthly briefing for subscribers. Each edition is drafted from what the platform made public, with anything internal removed first. Nothing is sent until an administrator approves one exact version.',
    tabs: [t('#/newsletter/dashboard', 'Editions', 'newsletter'), t('#/newsletter/subscribers', 'Subscribers', 'subscribers'), t('#/newsletter/settings', 'Settings and prompts', 'newsletter'), t('#/newsletter/deliverability', 'Deliverability', 'newsletter')],
    prefixes: ['newsletter', 'briefings'],
  },

  // ------------------------------------------------------------------ Research & Advisory
  lab: {
    label: 'Research Lab', icon: 'flask', count: 'toApprove', href: '#/experiments',
    about: 'Studies the public takes part in (surveys, experiments, polls). Each study goes through protocol review, ethics approval (recorded by the Super Administrator under the current rule), a second person’s approval, a pilot and fieldwork before results are published. Research outputs are the publications, papers, datasets and events of the research library. Drafts are papers and reports you write or upload here: private until you approve one for the library. Research data export gives research partners anonymised Bias Registry data.',
    tabs: [t('#/experiments', 'Studies', 'experiments'), t('#/research-outputs', 'Research outputs', 'experiments'), t('#/research-drafts', 'Drafts (papers and reports)', 'experiments'), t('#/research', 'Research data export', 'research')],
    prefixes: ['experiments', 'research-outputs', 'research-drafts', 'research'],
  },
  advisory: {
    label: 'Advisory', icon: 'briefcase', count: 'holds', href: '#/engagements',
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
    about: 'The free reader accounts of the website and the app (sign-in by e-mail link or phone code): how many there are, how they sign in, what they follow and download. Counts only: no address or name is shown here, and nobody can sign in as a reader.',
    tabs: [t('#/readers', 'Reader accounts', 'audience')], prefixes: ['readers'],
  },
  api: {
    label: 'Public API', icon: 'key', href: '#/api-access',
    about: 'The public data API: its description, the API keys issued to partners (each shown once), their limits and the usage per endpoint and day.',
    tabs: [t('#/api-access', 'Public API', 'config')], prefixes: ['api-access'],
  },

  // ------------------------------------------------------------------ Settings
  team: {
    label: 'Team & roles', icon: 'users', href: '#/team',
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
    about: 'AI is paused: nothing is written, scored or translated by AI until the Super Administrator switches it on. Here are the AI switch and models, the AI tasks (each off until switched on), the research assistant (“Ask aipolicy”, in build), every automated job with its runs and failures, and the monthly schedule of the databases.',
    tabs: [t('#/automation', 'AI & schedule', 'automation'), t('#/ai-tasks', 'AI tasks', 'automation'), t('#/research-assistant', 'Research assistant', 'automation'), t('#/jobs', 'Jobs', 'jobs'), t('#/databases', 'Database updates', 'automation')],
    prefixes: ['automation', 'ai-tasks', 'research-assistant', 'jobs', 'databases'],
  },
  monthly: {
    label: 'Monthly update', icon: 'calendar', href: '#/monthly-update',
    about: 'One button that updates all eleven databases for review — every collector, change detection, verification, duplicate check and coverage — and reports what is new. It publishes nothing: new and changed records wait in the review queues.',
    tabs: [t('#/monthly-update', 'Monthly update', 'automation')], prefixes: ['monthly-update'],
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

/** The menu groups, in order. `null` = no heading. */
export const NAV = [
  { group: null, items: ['home', 'search', 'review', 'data'] },
  { group: 'AI Bias', items: ['registry', 'incidents', 'evaluations', 'accountability'] },
  { group: 'Intelligence Hub', items: ['law', 'register', 'enforcement', 'impact', 'standards', 'governance'] },   // 'procurement' is retired (migration 256): add it back here when re-enabled
  { group: 'News & Monthly', items: ['news', 'newsletter'] },
  { group: 'Research & Advisory', items: ['lab', 'advisory', 'enquiries'] },
  { group: 'Readers & API', items: ['audience', 'readers', 'api'] },
  { group: 'Settings', items: ['team', 'config', 'automation', 'monthly', 'health', 'activity'] },
];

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
/** Where a menu item goes for this person: its first tab they may open. */
export const sectionHref = (key, me) => [...SECTIONS[key].tabs, ...(SECTIONS[key].tools ?? [])].find((x) => tabVisible(x, me))?.href ?? SECTIONS[key].href;
/** Whether the menu shows a section to this person. Search is for everybody (the API filters what it finds). */
export const sectionVisible = (key, me) => key === 'search' || [...SECTIONS[key].tabs, ...(SECTIONS[key].tools ?? [])].some((x) => tabVisible(x, me));

/** The bar at the top of every page in a section: what it is for, and its parts. */
export function SectionBar({ section, route, me }) {
  const s = SECTIONS[section];
  if (!s) return null;
  const tabs = s.tabs.filter((x) => tabVisible(x, me));
  const tools = (s.tools ?? []).filter((x) => tabVisible(x, me));
  const path = route.split('?')[0];
  // The tab whose address is the longest prefix of the route is the current one (e.g. #/hub/register-codes, not #/hub).
  const current = [...tabs, ...tools].map((x) => x.href.slice(1)).filter((h) => path === h || path.startsWith(h + '/')).sort((a, b) => b.length - a.length)[0];
  return (
    <div class="sbar">
      <div class="sbar__head"><Icon name={s.icon} size={18} /><strong>{s.label}</strong></div>
      <p class="sbar__about">{s.about}</p>
      <details class="sbar__more"><summary>What is this?</summary><p>{s.about}</p></details>
      {tabs.length > 1 && <nav class="sbar__tabs" aria-label={`${s.label} sections`}>{tabs.map((x) => <a href={x.href} aria-current={x.href.slice(1) === current ? 'page' : undefined}>{x.label}</a>)}</nav>}
      {tools.length > 0 && <nav class="sbar__tabs sbar__tools" aria-label={`More in ${s.label}`}><span class="sbar__toolslabel">More in this database:</span>{tools.map((x) => <a href={x.href} aria-current={x.href.slice(1) === current ? 'page' : undefined}>{x.label}</a>)}</nav>}
    </div>
  );
}
