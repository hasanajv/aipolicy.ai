// The platform name in page text, for Preact (owner brand rule, 24 Nov 2026; lib/brand.js).
//   <Brand />                 the name on its own
//   {brandify(ui.intro)}      a string from content json, with every "aipolicy" in it styled
// Hydrated islands must use these (src/middleware.js leaves island HTML alone so server and browser renders match).
import { brandSplit } from '../lib/brand.js';

export function Brand() {
  return <span class="brand"><span class="brand-ai">ai</span>policy</span>;
}

export function brandify(text) {
  const parts = brandSplit(text);
  if (parts.length === 1 && parts[0] !== true) return text;
  return parts.map((p) => (p === true ? <Brand /> : p));
}

export default Brand;
