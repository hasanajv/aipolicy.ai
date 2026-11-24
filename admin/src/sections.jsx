// The admin panel is organised by the work, one menu item per area. Each area has a short plain-language
// explanation and tabs for its parts, so nothing sits in a category you have to guess at.
import { Icon } from './ui.jsx';

export const SECTIONS = {
  review: {
    label: 'Review', icon: 'check', count: null, href: '#/review',
    about: 'Everything waiting for a person, from every review queue you have access to: Law & Standards proposals, records awaiting their primary-source review and suggested sources, Incident Map cases and intake candidates, observatory records (Enforcement & Litigation candidates), possible duplicate entities, Bias Registry reports awaiting triage (a count only), Advisory and Research Lab approvals, news drafts and Weekly editions. Simple decisions (approve, reject, request changes, always with a reason) can be taken in the list and are carried out by each dataset’s own rules; tasks can be assigned to a colleague or deferred, and show how long they have waited against their review time. Everything else opens its own screen — correction requests and organisation responses open Corrections and responses, where each is decided with a reason and public corrections are written and published.',
    tabs: [{ href: '#/review', label: 'Review list', area: 'dashboard' }, { href: '#/corrections', label: 'Corrections and responses', area: 'dashboard' }], match: ['review', 'corrections'],
  },
  search: {
    label: 'Search', icon: 'search', count: null, href: '#/search',
    about: 'One search box across the records of every dataset (published and not yet public), entities, sources, review tasks, change suggestions, documents (titles and metadata) and news. Each part is shown only if your role may open it. Save the searches you run often; a saved search is yours only and runs again with your current rights.',
    tabs: [], match: ['search'],
  },
  audience: {
    label: 'Audience', icon: 'users', count: null, href: '#/audience',
    about: 'Who uses the website and the app: visitors and page views week by week, the most-read pages and stories, where people come from, and newsletter, Bias Registry and study numbers in one place.',
    tabs: [], match: ['audience'],
  },
  news: {
    label: 'AIPolicy News', icon: 'news', count: 'stories', href: '#/aipolicy-news',
    about: 'The automated international newsroom. The crawler reads the source registry at each source’s own frequency; rules drop weak items and duplicates for free; an economical model scores the rest; the strongest stories are written as 200–300-word articles with every fact quoted from its sources, checked automatically, and wait for you here unless automatic publication applies. Every action is a background job, every cost is recorded.',
    tabs: [['', 'Dashboard'], ['control', 'Control centre'], ['candidates', 'Editorial intelligence'], ['dataset-updates', 'Dataset updates'], ['articles', 'Articles'], ['calendar', 'Calendar'], ['images', 'Images'], ['sources', 'Sources'], ['prompts', 'Prompts'], ['costs', 'AI costs'], ['settings', 'Settings']]
      .map(([k, label]) => ({ href: k ? `#/aipolicy-news/${k}` : '#/aipolicy-news/dashboard', label, area: 'news' })),
    match: ['aipolicy-news', 'newsroom', 'desk'],
  },
  newsletter: {
    label: 'AIPolicy Weekly', icon: 'send', count: 'briefings', href: '#/newsletter',
    about: 'The weekly briefing for subscribers. Each week the platform collects what AIPolicy News, the Intelligence Hub, Research and the Bias Registry made public, removes anything internal or confidential before any AI sees it, ranks and deduplicates, writes a 3–5 page draft, checks it, and waits for an admin to approve one exact version. Nothing is sent without that approval.',
    tabs: [['', 'Dashboard'], ['subscribers', 'Subscribers'], ['settings', 'Settings and prompts'], ['deliverability', 'Deliverability']]
      .map(([k, label]) => ({ href: `#/newsletter/${k || 'dashboard'}`, label, area: k === 'subscribers' ? 'subscribers' : 'newsletter' })),
    match: ['newsletter', 'briefings'],
  },
  reports: {
    label: 'Bias Reports', icon: 'flag', count: 'reports', href: '#/reports',
    about: 'Reports of unfair treatment by AI that people send through the website or the app, anonymously. Every answer is coded, so reports can be counted and compared; the reporter’s own words stay encrypted and are shown only in the case file. Each case moves from received to published (or is held, combined or declined) with a full history, and reporters can write to you with their reference ID.',
    tabs: [{ href: '#/reports', label: 'Case queue', area: 'reports' }, { href: '#/reports-overview', label: 'Overview', area: 'reports' }, { href: '#/inbox', label: 'Messages', area: 'reports' }, { href: '#/registry-public', label: 'Public summary', area: 'reports' },
      { href: '#/incident-map', label: 'Incident Map', area: 'incidents' }],
    match: ['reports', 'inbox', 'reports-overview', 'registry-public', 'incident-map'],
  },
  research: {
    label: 'Research', icon: 'flask', count: 'toApprove', href: '#/experiments',
    about: 'The Experiments Lab: studies the public takes part in on the website and in the app — surveys, A/B experiments, choice games, card games and quick polls. Design from a template, try it with a private preview link, have a second person approve the pre-registered plan, launch with recruitment links, watch fieldwork and data quality, analyse with confidence intervals and tests, export (administrators also with R, Stata and SPSS syntax and a replication package), and publish results. Research outputs: publications, papers, datasets and events, their classification, the public Research library, and links to Evaluation observatory records confirmed by a person. Plus anonymised data exports for research partners.',
    tabs: [{ href: '#/experiments', label: 'Experiments', area: 'experiments' }, { href: '#/research-outputs', label: 'Research outputs', area: 'experiments' }, { href: '#/research', label: 'Research data export', area: 'research' }],
    match: ['experiments', 'research', 'research-outputs'],
  },
  hub: {
    label: 'Intelligence Hub', icon: 'globe', count: 'policy', href: '#/hub/overview',
    about: 'The global AI governance database. A crawler monitors official sources in every country (and the press for context); AI extracts structured records with a verbatim quote for every value; you verify them before they reach the website and the app. Every change is versioned and logged.',
    tabs: [{ href: '#/hub/overview', label: 'Overview', area: 'hub' }, { href: '#/hub/verify', label: 'Verify', area: 'hub' }, { href: '#/hub/verification', label: 'Verification centre', area: 'hub' }, { href: '#/hub/law-review', label: 'Primary-source review', area: 'hub' }, { href: '#/hub/legal-status', label: 'Legal status', area: 'hub' }, { href: '#/hub/records', label: 'Records', area: 'hub' },
      { href: '#/hub/documents', label: 'Documents', area: 'hub' }, { href: '#/hub/crawler', label: 'Crawler', area: 'hub' },
      { href: '#/hub/monthly', label: 'Monthly run', area: 'hub' }, { href: '#/hub/register', label: 'Algorithm Register', area: 'hub' }, { href: '#/register-systems', label: 'Canonical systems', area: 'hub' },
      { href: '#/hub/archive', label: 'Data & Verification Archive', area: 'hub' }, { href: '#/hub/sources', label: 'Sources', area: 'hub' },
      { href: '#/hub/countries', label: 'Countries', area: 'hub' }, { href: '#/hub/external', label: 'OECD index', area: 'hub' }, { href: '#/hub/directory', label: 'Institutions & more', area: 'hub' }, { href: '#/hub/briefings', label: 'AI briefings', area: 'hub' },
      { href: '#/hub/ai', label: 'AI & costs', area: 'hub' }, { href: '#/hub/analytics', label: 'Analytics', area: 'hub' }, { href: '#/hub/audit', label: 'Audit trail', area: 'hub' }],
    match: ['hub', 'register-systems'],
  },
  observatories: {
    label: 'Observatories', icon: 'shield', count: null, href: '#/observatory',
    about: 'The new datasets, each built on one shared scaffold: the AI Regulatory Enforcement & Litigation Tracker first, then the AI Procurement & Vendor Database (a tender is not an award, an award is not a deployment, a supplier is not the developer). Candidates come from our own data (Incident Map cases that are legal actions) and from the official sources linked to each observatory; a person completes each record from its official sources, sends it to review and publishes it. An investigation is never a finding of wrongdoing. The public pages exist but are not linked until their wording is approved.',
    tabs: [{ href: '#/observatory', label: 'All observatories', area: 'observatories' }, { href: '#/observatory/enforcement', label: 'Enforcement & Litigation', area: 'observatories' }, { href: '#/observatory/enforcement/sources', label: 'Enforcement sources', area: 'observatories' }, { href: '#/observatory/procurement', label: 'Procurement & Vendors', area: 'observatories' }, { href: '#/observatory/procurement/sources', label: 'Procurement sources', area: 'observatories' }, { href: '#/observatory/impact-assessments', label: 'Impact Assessments', area: 'observatories' }, { href: '#/observatory/impact-assessments/sources', label: 'Impact assessment sources', area: 'observatories' }, { href: '#/observatory/evaluations', label: 'Evaluations', area: 'observatories' }, { href: '#/observatory/evaluations/sources', label: 'Evaluation sources', area: 'observatories' }, { href: '#/observatory/standards-implementation', label: 'Standards Implementation', area: 'observatories' }, { href: '#/observatory/standards-implementation/sources', label: 'Standards sources', area: 'observatories' }, { href: '#/observatory/accountability', label: 'Accountability & Remedy', area: 'observatories' }, { href: '#/observatory/accountability/sources', label: 'Accountability sources', area: 'observatories' }, { href: '#/governance', label: 'Governance Implementation', area: 'observatories' }],
    match: ['observatory', 'governance'],
  },
  sources: {
    label: 'Sources & datasets', icon: 'list', count: null, href: '#/sources',
    about: 'Workspaces give one overview per dataset (records by state, review backlog, collection, data quality, duplicates, coverage, links and recent activity). Source health shows, per source and per dataset, the last attempt, the success rate over 30 days, failures in a row, robots.txt, terms and licence, sources waiting for a key and why a source is not collected. All sources is one list of every source the platform reads or has registered, across all datasets: who publishes it, how it is read, whether it may be collected (free, public sources only; paid ones are recorded as “not collected: paid access”), its licence and terms, its health and its history. Each collector keeps its own settings; an edit here is written through to them. Datasets shows the metadata the public API publishes for each dataset. Entities gives one identity to each country, authority, organisation, law and standard named in the datasets (possible duplicates wait for a person in Duplicate review); Duplicates lists the possible duplicate records of every dataset and of the entities, proposed by fixed rules (no AI) with their reasons and compared side by side, for a person to decide (nothing is merged automatically); Relationships lists the typed relationships between records of every dataset with their evidence, for a person to confirm or reject (proposals by fixed rules or people, never confirmed automatically; low-risk rule-based proposals can be decided in a batch); Evidence shows the documents, quotations and claims behind the records, with each check kept separate. Change detection lists the documents whose content changed or that stopped answering, with suggestions for the records resting on them (never an edit: a person applies them). Data quality lists what each dataset is missing or holds in an invalid form, records without sources and records not checked for too long. Suggested sources collects what the discovery rules find (no AI), for an administrator to accept, reject or merge; nothing found is collected or trusted on its own. Coverage (administrators) shows, per jurisdiction and dataset, the sources and records the platform holds, and the population report with exports.',
    tabs: [{ href: '#/workspaces', label: 'Workspaces', area: 'datasets' }, { href: '#/sources', label: 'All sources', area: 'sources' }, { href: '#/source-health', label: 'Source health', area: 'sources' }, { href: '#/datasets', label: 'Datasets', area: 'datasets' },
      { href: '#/entities', label: 'Entities', area: 'sources' }, { href: '#/entity-review', label: 'Duplicate review', area: 'sources' }, { href: '#/duplicates', label: 'Duplicates (all datasets)', area: 'sources' }, { href: '#/relationships', label: 'Relationships', area: 'sources' }, { href: '#/evidence', label: 'Evidence', area: 'sources' }, { href: '#/changes', label: 'Change detection', area: 'sources' },
      { href: '#/data-quality', label: 'Data quality', area: 'datasets' }, { href: '#/search-synonyms', label: 'Search synonyms', area: 'datasets' }, { href: '#/source-suggestions', label: 'Suggested sources', area: 'sources' },
      { href: '#/coverage', label: 'Coverage', area: 'coverage' }],
    match: ['workspaces', 'source-health', 'sources', 'datasets', 'entities', 'entity-review', 'duplicates', 'relationships', 'evidence', 'changes', 'data-quality', 'search-synonyms', 'source-suggestions', 'coverage'],
  },
  advisory: {
    label: 'Advisory', icon: 'briefcase', count: 'holds', href: '#/engagements',
    about: 'Paid work for organisations (audits, assessments, workshops). The independence register makes sure Advisory never works for an organisation whose systems our Research is examining.',
    tabs: [{ href: '#/engagements', label: 'Engagements', area: 'advisory' }, { href: '#/firewall', label: 'Independence register', area: 'firewall' }],
    match: ['engagements', 'firewall'],
  },
  enquiries: {
    label: 'Enquiries', icon: 'mail', count: 'enquiries', href: '#/enquiries',
    about: 'Messages sent through the contact form, routed to the right person by topic.', tabs: [], match: ['enquiries'],
  },
  settings: {
    label: 'Settings', icon: 'key', count: 'failingJobs', href: '#/automation',
    about: 'The AI models, the automatic schedule and the source lists; every automated job with its runs, failures and controls; the monthly update (one button that updates all eleven datasets for review — every collector, change detection, verification, deduplication, coverage — and reports what is new; nothing is published by it); who has access and what each role may do; the configuration centre (typed settings with their history, write-only secrets, and where every other setting lives); the public API (its description, API keys and usage); system health (database, worker, queue, jobs, storage, network, activity-log chain, alerts); and a log of every action taken in this panel.',
    tabs: [{ href: '#/automation', label: 'AI & automation', area: 'automation' }, { href: '#/ai-tasks', label: 'AI tasks', area: 'automation' }, { href: '#/research-assistant', label: 'Research assistant', area: 'automation' }, { href: '#/jobs', label: 'Automation', area: 'jobs' }, { href: '#/monthly-update', label: 'Monthly update', area: 'automation' }, { href: '#/databases', label: 'Databases: updates', area: 'automation' }, { href: '#/team', label: 'Team & roles', area: 'team' }, { href: '#/config', label: 'Configuration', area: 'config' }, { href: '#/api-access', label: 'Public API', area: 'config' }, { href: '#/system-health', label: 'System health', area: 'health' }, { href: '#/activity', label: 'Activity log', area: 'activity' }],
    match: ['automation', 'ai-tasks', 'research-assistant', 'jobs', 'monthly-update', 'databases', 'team', 'config', 'api-access', 'system-health', 'activity'],
  },
};

export const sectionOf = (top) => Object.keys(SECTIONS).find((k) => SECTIONS[k].match.includes(top));

/** The bar at the top of every page in an area: what the area is for, and its parts. */
export function SectionBar({ section, route, me }) {
  const s = SECTIONS[section];
  if (!s) return null;
  const tabs = s.tabs.filter((t) => me.areas.includes(t.area));
  const active = (href) => { const h = href.slice(1); return route === h || route.startsWith(h + '/'); };
  return (
    <div class="sbar">
      <div class="sbar__head"><Icon name={s.icon} size={18} /><strong>{s.label}</strong></div>
      <p class="sbar__about">{s.about}</p>
      <details class="sbar__more"><summary>What is this?</summary><p>{s.about}</p></details>
      {tabs.length > 1 && <nav class="sbar__tabs" aria-label={`${s.label} sections`}>{tabs.map((t) => <a href={t.href} aria-current={active(t.href) ? 'page' : undefined}>{t.label}</a>)}</nav>}
    </div>
  );
}
