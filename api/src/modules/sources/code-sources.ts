// Sources that are defined in code rather than in a connector table, registered so that the registry is complete:
//   * the two OECD indexes read by intel/oecd.ts (test/sources.test.ts checks the addresses still match that file);
//   * the GDELT search families generated per country (one registry row per family instead of ~600 generated rows;
//     each generated news_sources row points at its family through registry_id);
//   * sources known to require payment, recorded as "not collected: paid access" (owner's data-access rule,
//     18 Nov 2026) so coverage reports can state the gap. They are never fetched.
import type { Access, Category, Connector } from './vocab.js';

export interface CodeSource {
  id: string; name: string; category: Category; official: boolean; tier: 1 | 2 | 3 | 4; basis: string;
  website: string | null; api_url?: string | null; data_url?: string | null; feed_url?: string | null;
  datasets: string[]; connector: Connector; collection: 'automatic' | 'manual' | 'none'; access: Access; access_note?: string | null;
  terms_note?: string | null; enabled: boolean; ref: string;
  /** For a generated family: the news_sources ids that belong to it (SQL LIKE pattern) and where they are generated. */
  family?: { pattern: string; generated_by: string; per: string };
  country?: string | null; languages?: string[]; frequency_hours?: number | null;
}

export const OECD_AI_API_URL = 'https://api.oecd.ai/policy-initiatives/public';
export const STIP_CSV_URL = 'https://stip.oecd.org/assets/downloads/STIP_Survey.csv';

export const CODE_SOURCES: CodeSource[] = [
  { id: 'oecd-ai-policy-navigator', name: 'OECD.AI Policy Navigator (public policy-initiatives endpoint)', category: 'igo', official: true, tier: 2, basis: 'code:igo',
    website: 'https://oecd.ai', api_url: OECD_AI_API_URL, datasets: ['law-and-standards'], connector: 'api_json', collection: 'automatic',
    access: 'public', terms_note: 'Reuse terms of the texts not yet confirmed with the OECD: imported entries stay internal (pointers for research) until confirmed.',
    enabled: true, ref: 'src/intel/oecd.ts OECD_AI_API (job hub-oecd)', country: 'INT', frequency_hours: 28 * 24 },
  { id: 'oecd-stip-compass', name: 'EC-OECD STIP Compass survey (CSV)', category: 'igo', official: true, tier: 2, basis: 'code:igo',
    website: 'https://stip.oecd.org', data_url: STIP_CSV_URL, datasets: ['law-and-standards'], connector: 'csv', collection: 'automatic',
    access: 'public', terms_note: 'Reuse terms of the texts not yet confirmed with the OECD: imported entries stay internal (pointers for research) until confirmed.',
    enabled: true, ref: 'src/intel/oecd.ts STIP_URL (job hub-oecd)', country: 'INT', frequency_hours: 28 * 24 },
  { id: 'gdelt-country-news', name: 'GDELT press search per country: AI policy news (generated)', category: 'search_index', official: false, tier: 4, basis: 'code:search_index',
    website: 'https://www.gdeltproject.org', api_url: 'https://api.gdeltproject.org/api/v2/doc/doc', datasets: ['news'], connector: 'search_api', collection: 'automatic', access: 'public',
    enabled: true, ref: 'src/news/sources.ts countrySearchSources', family: { pattern: 'policy-search-%', generated_by: 'src/news/sources.ts countrySearchSources()', per: 'country' } },
  { id: 'gdelt-country-policy', name: 'GDELT press search per country: AI regulation and policy news (generated, discovery)', category: 'search_index', official: false, tier: 4, basis: 'code:search_index',
    website: 'https://www.gdeltproject.org', api_url: 'https://api.gdeltproject.org/api/v2/doc/doc', datasets: ['law-and-standards'], connector: 'search_api', collection: 'automatic', access: 'public',
    enabled: true, ref: 'src/intel/discovery.ts searchQueries (search_policy)', family: { pattern: 'gdelt-%-policy', generated_by: 'src/intel/discovery.ts syncSearchSources()', per: 'country' } },
  { id: 'gdelt-country-debate', name: 'GDELT press search per country: AI policy debate (generated, discovery)', category: 'search_index', official: false, tier: 4, basis: 'code:search_index',
    website: 'https://www.gdeltproject.org', api_url: 'https://api.gdeltproject.org/api/v2/doc/doc', datasets: ['law-and-standards'], connector: 'search_api', collection: 'automatic', access: 'public',
    enabled: true, ref: 'src/intel/discovery.ts searchQueries (search_debate)', family: { pattern: 'gdelt-%-debate', generated_by: 'src/intel/discovery.ts syncSearchSources()', per: 'country' } },
  { id: 'gdelt-eu-ai-act', name: 'GDELT press search per EU member state: national implementation of the EU AI Act (generated, discovery)', category: 'search_index', official: false, tier: 4, basis: 'code:search_index',
    website: 'https://www.gdeltproject.org', api_url: 'https://api.gdeltproject.org/api/v2/doc/doc', datasets: ['law-and-standards'], connector: 'search_api', collection: 'automatic', access: 'public',
    enabled: true, ref: 'src/intel/discovery.ts searchQueries (search_eu)', family: { pattern: 'gdelt-%-eu', generated_by: 'src/intel/discovery.ts syncSearchSources()', per: 'EU member state' } },
  // Paid: standards texts are sold by the standards bodies (migration-plan M3.17). Only free catalogue metadata may be
  // used later, registered as separate sources in the Standards Implementation b-step.
  { id: 'int-iso-standards-texts', name: 'ISO standards (full texts)', category: 'standards_body', official: true, tier: 2, basis: 'code:standards_body',
    website: 'https://www.iso.org/standards.html', datasets: ['standards-implementation'], connector: 'manual', collection: 'none', access: 'not_collected_paid',
    access_note: 'not collected: paid access. Standards texts are sold; only free catalogue metadata may be used.', enabled: false, ref: 'migration-plan M3.17', country: 'INT' },
  { id: 'int-iec-standards-texts', name: 'IEC standards (full texts)', category: 'standards_body', official: true, tier: 2, basis: 'code:standards_body',
    website: 'https://webstore.iec.ch', datasets: ['standards-implementation'], connector: 'manual', collection: 'none', access: 'not_collected_paid',
    access_note: 'not collected: paid access. Standards texts are sold; only free catalogue metadata may be used.', enabled: false, ref: 'migration-plan M3.17', country: 'INT' },
  { id: 'eu-cen-cenelec-standards-texts', name: 'CEN and CENELEC European standards (full texts, sold by national standards bodies)', category: 'standards_body', official: true, tier: 2, basis: 'code:standards_body',
    website: 'https://www.cencenelec.eu', datasets: ['standards-implementation'], connector: 'manual', collection: 'none', access: 'not_collected_paid',
    access_note: 'not collected: paid access. Standards texts are sold; only free catalogue metadata may be used.', enabled: false, ref: 'migration-plan M3.17', country: 'EU' },
];

export const FAMILIES = CODE_SOURCES.filter((s) => s.family);
