// App home (app redesign, 2 Dec 2026; owner: "the homepage as in the website but organized better in app format", with
// Ask aipolicy and Report AI bias apparent). The website home's own content (components/HomePage.jsx), arranged as
// compact native sections:
//   the hero line · two action buttons, Ask aipolicy and Report AI bias (each only while its feature operates,
//   lib/features.js; with one of them off the other takes the full width, with both off the row is not drawn) ·
//   Four arms, one record (four tiles, each opening its tab) · What brings you here? (the six doors as list rows) ·
//   See how aipolicy is built, Advisory (rows). Owner, 2 Dec 2026: the first screen is minimal (heading, line, two
//   buttons); everything else comes only on scrolling, and the folded "four checks" rows were dropped.
// Every word is the website's own (content/home.json, home-design.json, navigation.json, architecture.json); no new
// wording. The website home shows no live figures, so neither does this screen. Rendered on the server, no script.
// Styles: styles/app-shell.css (app pages only); app-home.css stays imported for the website build's file names.
import home from '../content/home.json';
import nav from '../content/navigation.json';
import H from '../content/home-design.json';
import ARCH from '../content/architecture.json';
import { on, hiddenHref } from '../lib/features.js';
import OFL from '../content/office-lookup.json';   // Phase 9 A: Look up a public office (shown only while its feature is on)
import '../styles/app-home.css';
import '../styles/kinetic.css';
import KineticWord from './home/KineticWord.jsx';
import { brandify } from './Brand.jsx';
import HomePage from './HomePage.jsx';

const P = home.page;
const open = (l) => l && l.href && !hiddenHref(l.href);
const LIVE = Object.fromEntries(ARCH.arms.map((a) => [a.href, a.status === 'live']));
// The news front page is the News tab in the app (/app/news/), so its tab lights.
const to = (h) => (h === '/news/' ? '/app/news/' : h);
const BUILT = '/how-we-verify/#how-aipolicy-is-built';   // About's drawing (the footer's "How aipolicy is built")
const Go = () => <span class="hx-go" aria-hidden="true">›</span>;

export default function AppHome({ film }) {
  const arms = P.hero.arms.filter(open);
  const doors = H.start.doors.filter(open);
  const actions = [
    on('ask') && open(nav.cta) && { key: 'ask', ...nav.cta, icon: <path d="M3.5 5h13v8.5h-7L6 16.5v-3H3.5z" /> },
    on('biasReporting') && open(nav.report) && { key: 'report', ...nav.report, icon: <path d="M5 17.5V3.5M5 4h9l-2 3.5 2 3.5H5" /> },
    on('officeLookup') && open(OFL.header) && { key: 'lookup', label: OFL.home.cta, href: OFL.header.href, icon: <><circle cx="8.5" cy="8.5" r="5.5" /><path d="M12.6 12.6 17 17" /></> },
  ].filter(Boolean);
  return (
    <>
    <div class="hx">
      {/* The first screen (owner, 2 Dec 2026: "extremely minimalist … relatively similar to the landing page home; only if
          someone scrolls down they would see other info"): the heading, the line and the two buttons, centred in the
          space between the top bar and the tab bar, on the website hero's drafting grid, with its red rule and the red
          section mark at the foot. */}
      <section class="hx-first">
        {/* 1. The heading, centred: "Fair AI," (the red word turns to "Safe" and back, components/home/KineticWord.jsx), then "for all." underlined in red */}
        <div class="hx-hero">
          <h1 class="hx-title hx-title--poster"><span class="visually-hidden">aipolicy: {home.kineticStill} {P.hero.titleRest}</span><span aria-hidden="true"><KineticWord class="hx-ai" />{' '}
            {P.hero.titleRest.split(/(?<=,)\s+/).map((w, i) => <>{i > 0 && <br />}<span class={`hx-title__w hx-title__w--${i}`}>{w}</span>{' '}</>)}</span></h1>
          <p class="hx-line">{brandify(H.hero.line)}</p>
        </div>
        {/* 2. The film as a clean screen, the silent loop starting by itself (components/home/HeroFilm.astro) */}
        {film && <div class="hx-film">{film}</div>}
        {/* 3. Ask aipolicy as the app's prompt bar; Report AI bias as a quiet second action beside it */}
        {actions.length > 0 && (
          <div class="hx-do">
            {actions.map((a) => (
              <a class={`hx-do__${a.key}`} href={a.href}>
                <span class="hx-do__ic" aria-hidden="true"><svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round">{a.icon}</svg></span>
                <span class="hx-do__t">{brandify(a.label)}</span>
                {a.key === 'ask' && <span class="hx-do__go" aria-hidden="true"><svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 15.5v-11M5.5 9 10 4.5 14.5 9" /></svg></span>}
              </a>
            ))}
          </div>
        )}
      </section>

    </div>
    {/* Below the first screen: everything the website home shows, in the same order (owner, 2 Dec 2026: "100% all the
        information that the landing page includes"), from the website's own component without its hero. */}
    <HomePage noHero />
    </>
  );
}
