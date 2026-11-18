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
  /** Generic-connector settings (connector_config), for sources collected by configuration. */
  config?: Record<string, unknown>; licence?: string | null;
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

// ------------------------------------------------------------------ Enforcement & Litigation Tracker (M3.2)
// Free official publication pages, registers and case-law portals of enforcement authorities and courts that were not in
// the registry yet (the DPA, regulator and court feeds already registered are linked to the tracker in
// modules/datasets/enforcement/sources.ts). Only free public sources (owner's rule, 18 Nov 2026). Sources without a
// tested connector configuration are 'manual' (read by a person) until one is set and tested in the registry.
const ENF = { datasets: ['enforcement'], official: true, tier: 1 as const };
CODE_SOURCES.push(
  { ...ENF, id: 'gb-cma-cases-api', name: 'UK Competition and Markets Authority: cases (GOV.UK search API)', category: 'regulator', basis: 'code:regulator',
    website: 'https://www.gov.uk/cma-cases', api_url: 'https://www.gov.uk/api/search.json', connector: 'api_json', collection: 'automatic', access: 'public', licence: 'OGL-UK-3.0',
    terms_note: 'GOV.UK content is published under the Open Government Licence v3.0; the search API is public and needs no key.', enabled: true, ref: 'modules/datasets/enforcement/sources.ts', country: 'GB', languages: ['en'], frequency_hours: 24 * 7,
    config: { url: 'https://www.gov.uk/api/search.json', params: { filter_format: 'cma_case', count: 100, order: '-public_timestamp', fields: 'title,link,public_timestamp,description' }, rowsPath: 'results',
      mapping: { url: 'link', title: 'title', published: 'public_timestamp', summary: 'description', key: 'link' }, max_items: 100 } },
  { ...ENF, id: 'eu-edpb-oss-decisions', name: 'EDPB register of final one-stop-shop decisions (Art. 60 GDPR)', category: 'regulator', basis: 'code:regulator',
    website: 'https://www.edpb.europa.eu/registers/register-of-final-one-stop-shop-decisions_en', connector: 'html_listing', collection: 'manual', access: 'public',
    access_note: 'Read by a person until a link pattern for the listing has been set and tested.', enabled: false, ref: 'modules/datasets/enforcement/sources.ts', country: 'EU', languages: ['en'] },
  { ...ENF, id: 'eu-edpb-binding-decisions', name: 'EDPB binding decisions and other enforcement documents', category: 'regulator', basis: 'code:regulator',
    website: 'https://www.edpb.europa.eu/documents_en?type%5Benforcement%5D=enforcement', connector: 'html_listing', collection: 'manual', access: 'public',
    access_note: 'Read by a person until a link pattern for the listing has been set and tested.', enabled: false, ref: 'modules/datasets/enforcement/sources.ts', country: 'EU', languages: ['en'] },
  { ...ENF, id: 'eu-curia-infocuria', name: 'Court of Justice of the EU: InfoCuria case-law search', category: 'court', basis: 'code:court',
    website: 'https://infocuria.curia.europa.eu/', connector: 'search_api', collection: 'manual', access: 'public',
    access_note: 'Free public search; no documented machine interface, so searched by a person (the CJEU press feed eu-cjeu-press is collected automatically).', enabled: false, ref: 'modules/datasets/enforcement/sources.ts', country: 'EU' },
  { ...ENF, id: 'eu-cellar-sparql', name: 'EU Publications Office Cellar SPARQL endpoint (EUR-Lex case law metadata)', category: 'gazette', basis: 'code:gazette',
    website: 'https://eur-lex.europa.eu/collection/eu-law/eu-case-law.html', api_url: 'https://publications.europa.eu/webapi/rdf/sparql', connector: 'search_api', collection: 'manual', access: 'public',
    terms_note: 'EUR-Lex reuse is free (Commission Decision 2011/833/EU).', access_note: 'Free, no key; a query for AI-related judgments is to be written and tested before automatic collection.', enabled: false, ref: 'modules/datasets/enforcement/sources.ts', country: 'EU' },
  { ...ENF, id: 'coe-hudoc', name: 'European Court of Human Rights: HUDOC case-law database', category: 'court', basis: 'code:court',
    website: 'https://hudoc.echr.coe.int/', connector: 'search_api', collection: 'manual', access: 'public',
    access_note: 'Free public database; searched by a person. Terms of automated reuse to be confirmed before any automatic collection.', enabled: false, ref: 'modules/datasets/enforcement/sources.ts', country: 'INT' },
  { ...ENF, id: 'us-courtlistener-api', name: 'CourtListener (Free Law Project): US court opinions and dockets API', category: 'court', official: false, tier: 3, basis: 'code:court_portal',
    website: 'https://www.courtlistener.com/', api_url: 'https://www.courtlistener.com/api/rest/v4/search/', connector: 'api_json', collection: 'automatic', access: 'free_registration',
    access_note: 'needs free account — owner creates (CourtListener API token, migration-plan M3.2). Not collected until the token can be configured as a secret (M6.7); the API answers 401 without it.',
    terms_note: 'Free Law Project data are free to reuse; API use needs a free account and token.', enabled: false, ref: 'modules/datasets/enforcement/sources.ts', country: 'US', languages: ['en'] },
  { ...ENF, id: 'us-ftc-cases-proceedings', name: 'US Federal Trade Commission: cases and proceedings', category: 'regulator', basis: 'code:regulator',
    website: 'https://www.ftc.gov/legal-library/browse/cases-proceedings', connector: 'html_listing', collection: 'manual', access: 'public',
    access_note: 'Read by a person (the FTC press feed is collected automatically).', enabled: false, ref: 'modules/datasets/enforcement/sources.ts', country: 'US', languages: ['en'] },
  { ...ENF, id: 'fr-cnil-sanctions', name: 'CNIL: les sanctions prononcées par la CNIL', category: 'regulator', basis: 'code:regulator',
    website: 'https://www.cnil.fr/fr/les-sanctions-prononcees-par-la-cnil', connector: 'html_page', collection: 'manual', access: 'public', enabled: false, ref: 'modules/datasets/enforcement/sources.ts', country: 'FR', languages: ['fr'] },
  { ...ENF, id: 'es-aepd-resoluciones', name: 'AEPD: resoluciones', category: 'regulator', basis: 'code:regulator',
    website: 'https://www.aepd.es/informes-y-resoluciones/resoluciones', connector: 'html_listing', collection: 'manual', access: 'public', enabled: false, ref: 'modules/datasets/enforcement/sources.ts', country: 'ES', languages: ['es'] },
  { ...ENF, id: 'ca-opc-investigations', name: 'Office of the Privacy Commissioner of Canada: investigations and decisions', category: 'regulator', basis: 'code:regulator',
    website: 'https://www.priv.gc.ca/en/opc-actions-and-decisions/investigations/', connector: 'html_listing', collection: 'manual', access: 'public', enabled: false, ref: 'modules/datasets/enforcement/sources.ts', country: 'CA', languages: ['en', 'fr'] },
  { id: 'int-commercial-legal-databases', name: 'Commercial legal research databases (subscription case-law and enforcement trackers)', category: 'company', official: false, tier: 4, basis: 'code:company',
    website: null, datasets: ['enforcement'], connector: 'manual', collection: 'none', access: 'not_collected_paid',
    access_note: 'not collected: paid access. Subscription legal databases are never bought or used; only free official publications are collected.', enabled: false, ref: 'owner data-access rule, 18 Nov 2026', country: 'INT' },
);

export const FAMILIES = CODE_SOURCES.filter((s) => s.family);
