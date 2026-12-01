// The methodology pages of the databases (design pass, part 2): which page shows which content block of
// content/methodology/<key>.json (DRAFT). One list, used by the pages themselves and by /how-we-verify/.
// A page that is hidden (content/features.json) is left out.
import { hiddenHref } from '../../../lib/features.js';

const files = import.meta.glob('../../../content/methodology/*.json', { eager: true });
const BY_KEY = Object.fromEntries(Object.values(files).map((m) => { const d = m.default ?? m; return [d.key, d]; }).filter(([k]) => k));

/** Where each database's methodology page is. */
export const METHOD_HREF = {
  'law-and-standards': '/intelligence-hub/methodology/',
  'algorithm-register': '/intelligence-hub/algorithm-register/methodology/',
  'incident-map': '/registry/incident-map/methodology/',
  enforcement: '/enforcement/methodology/',
  evaluations: '/evaluations/methodology/',
  'impact-assessments': '/impact-assessments/methodology/',
  accountability: '/accountability/methodology/',
  'standards-implementation': '/standards-implementation/methodology/',
  'governance-implementation': '/governance-implementation/codebook/',   // the codebook page is this database's methodology page
  'research-publications': '/research-publications/methodology/',
};
export const methodology = (key) => BY_KEY[key] ?? null;
export const methodologyPages = () => Object.entries(METHOD_HREF).filter(([k, href]) => BY_KEY[k] && !hiddenHref(href)).map(([key, href]) => ({ key, href, name: BY_KEY[key].name }));
