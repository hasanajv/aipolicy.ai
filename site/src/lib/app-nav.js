// App navigation (app redesign, 2 Dec 2026; owner's tab order): which tab a page lights, which pages are the first page
// of a tab, and where the back button of a deeper page goes when there is no history to go back to (a shared link, a
// fresh start). Used by the app's top bar (components/app/AppHeader.astro). The arm of a page is the website's own rule
// (lib/arm-of.js), so the app and the website header always agree.
import { armOf } from './arm-of.js';
import { on } from './features.js';

// Arm (lib/arm-of.js) → tab id (content/app.json tabs).
const ARM_TAB = { databases: 'databases', observatories: 'observatories', research: 'research', publications: 'news' };

/** The tab a page lights: 'home' on the home page, the tab of its arm, or '' (search, account, About, legal: no tab). */
export const tabOf = (p) => (p === '/' ? 'home' : ARM_TAB[armOf(p) ?? ''] ?? '');

/** The first page of each tab: these pages show the aipolicy mark instead of a back button. */
export const TAB_ROOTS = ['/', '/research/', '/databases/', '/observatories/', '/app/news/'];

// The databases outside /registry/ and /intelligence-hub/ sit under their arm's tab (content/arms/databases.json): a
// database's own page goes up to its tab, its other pages to the database's own page.
const BIAS_DBS = ['/evaluations/', '/accountability/'];
const HUB_DBS = ['/enforcement/', '/rules-in-practice/', '/governance-implementation/', '/standards-implementation/', '/impact-assessments/'];
// Phase 1 regrouping (7 Dec 2026): the pages that stayed at an old address (records, methods, codebook) go up to the
// part's new page (docs/REDIRECTS-2026-12.md).
const MOVED = { '/governance-implementation/': '/rules-in-practice/', '/standards-implementation/': '/rules-in-practice/standards/', '/impact-assessments/': '/intelligence-hub/algorithm-register/impact-assessments/', '/research-publications/': '/research/library/publications/' };
const dbOf = (p) => [...BIAS_DBS, ...HUB_DBS].find((r) => p.startsWith(r));

/** The page one level up from `p` (moved here from components/Header.astro; pages of no arm now go Home). */
export const upOf = (p) =>
  p === '/registry/' || p === '/intelligence-hub/' ? '/databases/'
  : p.startsWith('/observatories/') && p !== '/observatories/' ? '/observatories/'
  : p === '/publications/' ? '/app/news/'
  : p === '/app/more/' ? '/'
  : p.startsWith('/ai-law-provisions/') ? (p === '/ai-law-provisions/' ? '/databases/' : '/ai-law-provisions/')
  : p.startsWith('/intelligence-hub/countries/') && p !== '/intelligence-hub/countries/' ? '/intelligence-hub/countries/'
  : armOf(p) === 'research' && p.startsWith('/intelligence-hub/') ? '/research/'
  : Object.keys(MOVED).find((r) => p.startsWith(r)) ? MOVED[Object.keys(MOVED).find((r) => p.startsWith(r))]
  : p === '/rules-in-practice/standards/' ? '/rules-in-practice/'
  : p === '/rules-in-practice/' ? '/databases/'
  : dbOf(p) ? (p === dbOf(p) ? (BIAS_DBS.includes(dbOf(p)) ? '/databases/' : '/intelligence-hub/') : dbOf(p))
  : p === '/research-assistant/' || p === '/app/experiments/' || p === '/ask/' ? '/research/'
  : p.startsWith('/registry/incident-map/') ? (p === '/registry/incident-map/' ? '/databases/' : '/registry/incident-map/')
  : p === '/report-bias/status/' ? '/report-bias/'
  : p.startsWith('/registry/') || p.startsWith('/report-bias/') ? (on('biasReporting') ? '/registry/' : '/databases/')
  : p.startsWith('/intelligence-hub/algorithm-register/') ? (p === '/intelligence-hub/algorithm-register/' ? '/intelligence-hub/' : '/intelligence-hub/algorithm-register/')
  : p.startsWith('/intelligence-hub/') ? (p === '/intelligence-hub/law-and-standards/' ? '/intelligence-hub/' : '/intelligence-hub/law-and-standards/')
  : p.startsWith('/experiments/') ? '/app/experiments/'
  : p.startsWith('/news/') || p.startsWith('/newsroom/') || p === '/newsletter/' ? '/app/news/'
  : p.startsWith('/newsletter/') ? '/newsletter/'
  : p.startsWith('/research/') && p !== '/research/' ? '/research/'
  : '/';
