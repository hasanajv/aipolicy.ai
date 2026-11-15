// Generated sources: one press-discovery search per country, so the Intelligence Hub hears about AI policy news from
// every country, in any language GDELT covers. Discovery only — an item found here never enters the database without
// an official source and a person's approval (see policy/pipeline.ts).
import { COUNTRIES } from '../countries.js';
import type { SourceConfig } from './ingest.js';

export function countrySearchSources(): SourceConfig[] {
  return COUNTRIES.filter((c) => c.kind === 'country').map((c) => ({
    id: `policy-search-${c.code.toLowerCase()}`,
    name: `Policy search — ${c.name}`,
    homepage: 'https://www.gdeltproject.org',
    kind: 'gdelt' as const,
    query: `"${c.name.replace(/"/g, '')}" ("artificial intelligence" OR "AI law" OR "AI act" OR "AI regulation" OR "AI strategy" OR "AI policy" OR "AI bill")`,
    jurisdiction: c.code === 'GB' ? 'UK' : c.code,
    country: c.code,
    region: c.region,
    category: 'search',
    tier: 3,
    purpose: 'policy' as const,
    aiOnly: true,
    toNewsroom: false,
    active: true,
  }));
}
