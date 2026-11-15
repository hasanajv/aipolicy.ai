// The admin panel is organised by the work, one menu item per area. Each area has a short plain-language
// explanation and tabs for its parts, so nothing sits in a category you have to guess at.
import { Icon } from './ui.jsx';

export const SECTIONS = {
  audience: {
    label: 'Audience', icon: 'users', count: null, href: '#/audience',
    about: 'Who uses the website and the app: visitors and page views week by week, the most-read pages and stories, where people come from, and newsletter, Registry and study numbers in one place.',
    tabs: [], match: ['audience'],
  },
  news: {
    label: 'AI Policy News', icon: 'news', count: 'stories', href: '#/newsroom',
    about: 'The daily news service. The crawler reads 157 news sites, regulators and AI companies worldwide every 30 minutes; AI writes the day’s top 5 stories (about 200 words each, never a repeat) with the publisher’s photo, or an illustration only when there is none; you check each one and publish it to the website and the app.',
    tabs: [], match: ['newsroom', 'desk'],
  },
  newsletter: {
    label: 'Weekly Newsletter', icon: 'send', count: 'briefings', href: '#/briefings',
    about: 'A two-to-three-page briefing e-mailed to subscribers every Monday morning. AI drafts it at 05:00 UTC from everything the platform published that week (news, trends, research, Registry data, Intelligence Hub); you approve it, and it goes out at 08:00 UTC (or straight away if you approve later).',
    tabs: [{ href: '#/briefings', label: 'Issues (approve here)', area: 'newsletter' }, { href: '#/newsletter', label: 'Subscribers', area: 'newsletter' }],
    match: ['briefings', 'newsletter'],
  },
  reports: {
    label: 'Bias Reports', icon: 'flag', count: 'reports', href: '#/reports',
    about: 'Reports of unfair treatment by AI that people send through the website or the app. Each report moves from received to published (or is held, merged or declined) with a full history. Reporters can write to you anonymously with their reference code.',
    tabs: [{ href: '#/reports', label: 'All reports', area: 'reports' }, { href: '#/inbox', label: 'Messages from reporters', area: 'reports' }],
    match: ['reports', 'inbox'],
  },
  research: {
    label: 'Research', icon: 'flask', count: 'toApprove', href: '#/experiments',
    about: 'Studies the public can take part in (surveys and experiments), from design and pre-registration to live responses and results, plus anonymised data exports for research partners.',
    tabs: [{ href: '#/experiments', label: 'Experiments', area: 'experiments' }, { href: '#/research', label: 'Research data export', area: 'research' }],
    match: ['experiments', 'research'],
  },
  hub: {
    label: 'Intelligence Hub', icon: 'globe', count: 'policy', href: '#/hub-overview',
    about: 'The country-by-country database of AI laws, strategies, guidance and enforcement. A daily crawl of governments, regulators and press in every country proposes additions and changes; you approve them before they reach the website and the app.',
    tabs: [{ href: '#/hub-overview', label: 'Overview & sources', area: 'hub' }, { href: '#/policy', label: 'Proposals to review', area: 'hub' }, { href: '#/countries', label: 'Country database', area: 'hub' },
      { href: '#/hub', label: 'Document library', area: 'hub' }, { href: '#/monitor', label: 'Raw crawler finds', area: 'hub' }],
    match: ['hub-overview', 'policy', 'countries', 'hub', 'monitor', 'news'],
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
    about: 'The AI models, the automatic schedule and the source lists; who has access; and a log of every action taken in this panel.',
    tabs: [{ href: '#/automation', label: 'AI & automation', area: 'automation' }, { href: '#/team', label: 'Team & access', area: 'team' }, { href: '#/activity', label: 'Activity log', area: 'activity' }],
    match: ['automation', 'team', 'activity'],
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
