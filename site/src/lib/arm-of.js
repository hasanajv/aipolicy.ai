// Which of the four arms a page belongs to, from its address: the main menu item the website header marks
// (components/Header.astro) and the tab the app's bottom bar lights (components/AppTabBar.astro), so both always agree.
// Research & Analysis (owner, 1 Dec 2026: Analysis merged into Research) holds /research/ with its analysis tools,
// Ask aipolicy and the Hub's analysis pages (content/arms/analysis.json `more`); the Hub's databases and every other
// database page sit under Databases. Returns 'databases' | 'observatories' | 'research' | 'publications' | 'services'
// or undefined (search, account, legal pages: no arm).
const ANALYSIS = ['/intelligence-hub/profiles/', '/intelligence-hub/atlas/', '/intelligence-hub/coverage/',
  '/intelligence-hub/implementation/', '/intelligence-hub/countries/'];
export const armOf = (p) =>
  p.startsWith('/observatories/') ? 'observatories'
  : ANALYSIS.some((r) => p.startsWith(r)) ? 'research'
  : ['/publications/', '/news/', '/newsletter/', '/newsroom/', '/intelligence-hub/reports/', '/app/news/'].some((r) => p.startsWith(r)) ? 'publications'
  : ['/research/', '/research-assistant/', '/experiments/', '/app/experiments/', '/ask/'].some((r) => p.startsWith(r)) ? 'research'
  : ['/databases/', '/registry/', '/report-bias/', '/evaluations/', '/accountability/', '/intelligence-hub/', '/enforcement/', '/intelligence-hub/algorithm-register/impact-assessments/',
     '/rules-in-practice/', '/governance-implementation/', '/standards-implementation/', '/impact-assessments/', '/ai-law-provisions/'].some((r) => p.startsWith(r)) ? 'databases'
  : ['/about/', '/advisory/', '/contact/', '/services/'].some((r) => p.startsWith(r)) ? 'services'
  : undefined;
