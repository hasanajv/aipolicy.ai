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
  /** The date the licence statement was read on the publisher's site (src_sources.licence_checked_on); see LICENCE_CHECKED_ON. */
  licence_checked_on?: string | null;
}

export const OECD_AI_API_URL = 'https://api.oecd.ai/policy-initiatives/public';
export const STIP_CSV_URL = 'https://stip.oecd.org/assets/downloads/STIP_Survey.csv';

// `official` follows OFFICIAL_CATEGORIES (vocab.ts): intergovernmental organisations and standards bodies are not "official"
// (tier 2), as for their news_sources rows (source audit, 24 Nov 2026).
export const CODE_SOURCES: CodeSource[] = [
  { id: 'oecd-ai-policy-navigator', name: 'OECD.AI Policy Navigator (public policy-initiatives endpoint)', category: 'igo', official: false, tier: 2, basis: 'code:igo',
    website: 'https://oecd.ai', api_url: OECD_AI_API_URL, datasets: ['law-and-standards'], connector: 'api_json', collection: 'automatic',
    access: 'public', terms_note: 'Reuse terms of the texts not yet confirmed with the OECD: imported entries stay internal (pointers for research) until confirmed.',
    enabled: true, ref: 'src/intel/oecd.ts OECD_AI_API (job hub-oecd)', country: 'INT', frequency_hours: 28 * 24 },
  { id: 'oecd-stip-compass', name: 'EC-OECD STIP Compass survey (CSV)', category: 'igo', official: false, tier: 2, basis: 'code:igo',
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
  { id: 'int-iso-standards-texts', name: 'ISO standards (full texts)', category: 'standards_body', official: false, tier: 2, basis: 'code:standards_body',
    website: 'https://www.iso.org/standards.html', datasets: ['standards-implementation'], connector: 'manual', collection: 'none', access: 'not_collected_paid',
    access_note: 'not collected: paid access. Standards texts are sold; only free catalogue metadata may be used.', enabled: false, ref: 'migration-plan M3.17', country: 'INT' },
  { id: 'int-iec-standards-texts', name: 'IEC standards (full texts)', category: 'standards_body', official: false, tier: 2, basis: 'code:standards_body',
    website: 'https://webstore.iec.ch', datasets: ['standards-implementation'], connector: 'manual', collection: 'none', access: 'not_collected_paid',
    access_note: 'not collected: paid access. Standards texts are sold; only free catalogue metadata may be used.', enabled: false, ref: 'migration-plan M3.17', country: 'INT' },
  { id: 'eu-cen-cenelec-standards-texts', name: 'CEN and CENELEC European standards (full texts, sold by national standards bodies)', category: 'standards_body', official: false, tier: 2, basis: 'code:standards_body',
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

// ------------------------------------------------------------------ AI Procurement & Vendor Database (M3.6)
// Free public procurement sources only (owner's rule, 18 Nov 2026). Four are collected by the database's own job through
// its dataset connectors (modules/datasets/procurement/connectors.ts; connector_config.adapter); SAM.gov is collected
// once the owner stores the free api.data.gov key in the configuration centre (off without it); national OCDS publishers
// listed by the Open Contracting Partnership's Data Registry are registered with their stated licence and read by a
// person (bulk files) until a streaming reader for their bulk downloads exists — including, by the owner's decision of
// 18 Nov 2026 (evening), Rwanda (its own CC BY-NC-SA licence kept per record) and the publishers that state no licence
// (shown as "licence not stated by the publisher"). Addresses checked with one request each on 18 Nov 2026.
const PR = { datasets: ['procurement'], official: true, tier: 1 as const, category: 'procurement_portal' as const, basis: 'code:procurement_portal', ref: 'modules/datasets/procurement/sources.ts' };
const OCP = 'https://data.open-contracting.org/en/publication/';
const ocpSource = (id: string, pub: number, name: string, country: string, licence: string | null, languages: string[], o: { access?: 'public' | 'not_collected_terms' | 'not_collected_robots'; note?: string } = {}): CodeSource => ({
  ...PR, id, name, website: `${OCP}${pub}`, data_url: `${OCP}${pub}`, connector: 'manual', collection: o.access && o.access !== 'public' ? 'none' : 'manual', access: o.access ?? 'public', licence,
  access_note: o.note ?? 'OCDS data (compiled releases) as bulk downloads from the OCP Data Registry, read by a person until a streaming reader for the bulk files exists; candidates follow the same selection rules.',
  terms_note: licence ? `Licence stated by the publisher in the OCP Data Registry: ${licence}.` : 'Licence not stated by the publisher (none given in the OCP Data Registry).', enabled: false, country, languages,
});
const NO_LICENCE_NOTE = 'included (owner decision, 18 Nov 2026): public official data, OCDS bulk file from the OCP Data Registry, read by a person, with full source attribution; "licence not stated by the publisher" is shown per record and in downloads.';
CODE_SOURCES.push(
  { ...PR, id: 'eu-ted-search-api', name: 'EU Tenders Electronic Daily (TED): Search API v3', website: 'https://ted.europa.eu', api_url: 'https://api.ted.europa.eu/v3/notices/search', connector: 'api_json', collection: 'automatic',
    access: 'public', licence: 'EU reuse: Commission Decision 2011/833/EU', terms_note: 'TED data: reuse is free, with acknowledgement of the source (© European Union, Commission Decision 2011/833/EU). The search API is anonymous and needs no key.',
    enabled: true, country: 'EU', languages: ['en', 'de', 'fr', 'es', 'it', 'nl', 'pl', 'pt', 'ro', 'sv', 'cs', 'da', 'fi', 'el', 'bg', 'hu', 'sk', 'sl', 'lt', 'lv', 'et', 'hr', 'mt', 'ga'], frequency_hours: 24 * 7,
    config: { adapter: 'ted-search-v3', url: 'https://api.ted.europa.eu/v3/notices/search', lookback_days: 8, max_pages: 5, limit: 100, scope: 'ALL' } },
  { ...PR, id: 'eu-ted-bulk-packages', name: 'EU Tenders Electronic Daily (TED): daily notice packages (bulk XML)', website: 'https://ted.europa.eu/en/simap/developers-corner-for-reusers', connector: 'manual', collection: 'manual',
    access: 'public', licence: 'EU reuse: Commission Decision 2011/833/EU', terms_note: 'Free bulk download, no key; reuse is free with acknowledgement.', access_note: 'Registered for reconciliation and back-filling; the Search API is collected automatically. An eForms XML reader for the packages is a follow-up.',
    enabled: false, country: 'EU' },
  { ...PR, id: 'gb-contracts-finder-ocds', name: 'UK Contracts Finder: OCDS search API', website: 'https://www.contractsfinder.service.gov.uk', api_url: 'https://www.contractsfinder.service.gov.uk/Published/Notices/OCDS/Search',
    connector: 'api_json', collection: 'automatic', access: 'public', licence: 'OGL-UK-3.0', terms_note: 'Published under the Open Government Licence v3.0; the OCDS API is public and needs no key.', enabled: true, country: 'GB', languages: ['en'], frequency_hours: 24 * 7,
    config: { adapter: 'ocds-releases', url: 'https://www.contractsfinder.service.gov.uk/Published/Notices/OCDS/Search', from_param: 'publishedFrom', to_param: 'publishedTo', limit: 100, lookback_days: 8, max_pages: 20, country: 'GB', publisher: 'Contracts Finder (Cabinet Office)' } },
  { ...PR, id: 'gb-find-a-tender-ocds', name: 'UK Find a Tender service: OCDS release packages API', website: 'https://www.find-tender.service.gov.uk', api_url: 'https://www.find-tender.service.gov.uk/api/1.0/ocdsReleasePackages',
    connector: 'api_json', collection: 'automatic', access: 'public', licence: 'OGL-UK-3.0', terms_note: 'Published under the Open Government Licence v3.0; the OCDS API is public and needs no key. Answers can take close to a minute.', enabled: true, country: 'GB', languages: ['en'], frequency_hours: 24 * 7,
    config: { adapter: 'ocds-releases', url: 'https://www.find-tender.service.gov.uk/api/1.0/ocdsReleasePackages', from_param: 'updatedFrom', to_param: 'updatedTo', limit: 100, lookback_days: 8, max_pages: 30, timeout_ms: 120000, country: 'GB', publisher: 'Find a Tender (Cabinet Office)' } },
  { ...PR, id: 'us-usaspending-awards-api', name: 'USAspending.gov: awards search API (federal contracts)', website: 'https://www.usaspending.gov', api_url: 'https://api.usaspending.gov/api/v2/search/spending_by_award/',
    connector: 'api_json', collection: 'automatic', access: 'public', licence: 'US government work, public domain (17 U.S.C. 105)', terms_note: 'Public domain; the API is free and needs no key.', enabled: true, country: 'US', languages: ['en'], frequency_hours: 24 * 7,
    config: { adapter: 'usaspending-awards', url: 'https://api.usaspending.gov/api/v2/search/spending_by_award/', keywords: ['artificial intelligence', 'machine learning', 'generative AI', 'large language model', 'computer vision', 'facial recognition'], lookback_days: 8, max_pages: 10, limit: 100 } },
  // Owner decision of 18 Nov 2026, evening (item 4): included. The connector reads the key through the configuration
  // centre (resolveSecret 'api_data_gov_key'; the API_DATA_GOV_KEY environment variable wins); without a key nothing is
  // requested and the source is left out of every collection run.
  { ...PR, id: 'us-sam-opportunities-api', name: 'SAM.gov: contract opportunities API (US federal tenders)', website: 'https://sam.gov', api_url: 'https://api.sam.gov/opportunities/v2/search', connector: 'api_json', collection: 'automatic',
    access: 'free_registration', access_note: 'included — switches on when the owner stores the api.data.gov key in the configuration centre (Free data-portal keys → api.data.gov key). Without the key nothing is requested.',
    licence: 'US government work, public domain (17 U.S.C. 105)', terms_note: 'Free; requires an API key from a free SAM.gov / api.data.gov account. The key is sent in the X-Api-Key header, never in a stored address.', enabled: true, country: 'US', languages: ['en'], frequency_hours: 24 * 7,
    config: { adapter: 'sam-opportunities', secret: 'api_data_gov_key', url: 'https://api.sam.gov/opportunities/v2/search', keywords: ['artificial intelligence', 'machine learning'], lookback_days: 8, max_pages: 5, limit: 100 } },
  { ...PR, id: 'int-ocp-data-registry', name: 'Open Contracting Partnership: Data Registry (index of OCDS publishers, bulk downloads)', category: 'civil_society', official: false, tier: 3, basis: 'code:civil_society',
    website: 'https://data.open-contracting.org', connector: 'manual', collection: 'manual', access: 'public', licence: null, terms_note: 'Each dataset keeps its publisher’s licence (listed per publication).',
    access_note: 'Discovery: lists OCDS publishers with their coverage and licence; the national publishers below were registered from it.', enabled: false, country: 'INT' },
  ocpSource('ca-qc-seao-ocds', 79, 'Québec: Secrétariat du Conseil du trésor, SEAO (OCDS)', 'CA', 'CC-BY-4.0', ['fr']),
  ocpSource('bg-ppa-ocds', 162, 'Bulgaria: Public Procurement Agency, CAIS EPP (OCDS)', 'BG', 'CC0-1.0', ['bg']),
  ocpSource('br-compras-gov-ocds', 157, 'Brazil: Compras.gov.br, federal public procurement (OCDS)', 'BR', 'CC-BY-4.0', ['pt']),
  ocpSource('cl-chilecompra-ocds', 144, 'Chile: Dirección ChileCompra (OCDS)', 'CL', 'CC0-1.0', ['es']),
  ocpSource('de-bmi-beschaffungsamt-ocds', 136, 'Germany: Procurement Office of the Federal Ministry of the Interior (OCDS)', 'DE', 'CC0-1.0', ['de']),
  ocpSource('nl-tenderned-ocds', 133, 'Netherlands: TenderNed, Ministry of Economic Affairs (OCDS)', 'NL', 'CC0-1.0', ['nl']),
  ocpSource('pe-oece-ocds', 135, 'Peru: Organismo Especializado para las Contrataciones Públicas Eficientes (OCDS)', 'PE', 'CC-BY-4.0', ['es']),
  ocpSource('za-treasury-etenders-ocds', 143, 'South Africa: National Treasury eTenders (OCDS)', 'ZA', 'PDDL-1.0', ['en']),
  ocpSource('gb-sct-public-contracts-ocds', 39, 'Scotland: Public Contracts Scotland (OCDS)', 'GB', 'OGL-UK-3.0', ['en']),
  ocpSource('zm-zppa-ocds', 3, 'Zambia: Public Procurement Authority (OCDS)', 'ZM', 'CC-BY-4.0', ['en']),
  ocpSource('ec-sercop-ocds', 110, 'Ecuador: Servicio Nacional de Contratación Pública (OCDS)', 'EC', 'CC-BY-3.0-EC', ['es']),
  ocpSource('gt-minfin-ocds', 142, 'Guatemala: Ministerio de Finanzas Públicas, Guatecompras (OCDS)', 'GT', 'CC-BY-4.0', ['es']),
  ocpSource('hn-oncae-ocds', 122, 'Honduras: ONCAE, HonduCompras (OCDS)', 'HN', 'CC-BY-4.0', ['es']),
  ocpSource('gr-diavgeia-ocds', 161, 'Greece: Diavgeia (OCDS)', 'GR', 'CC-BY-4.0', ['el']),
  ocpSource('do-dgcp-ocds', 22, 'Dominican Republic: Dirección General de Contrataciones Públicas (OCDS)', 'DO', 'ODbL-1.0', ['es']),
  ocpSource('ug-ppda-ocds', 130, 'Uganda: Public Procurement and Disposal of Public Assets Authority (OCDS)', 'UG', 'ODC-BY-1.0', ['en']),
  ocpSource('au-austender-ocds', 19, 'Australia: AusTender, Department of Finance (OCDS API)', 'AU', 'CC-BY-3.0-AU', ['en'], { access: 'not_collected_robots',
    note: 'not collected automatically: the robots.txt of the API host answers 403, which the shared HTTP client treats as closed. The bulk file in the OCP Data Registry (CC BY 3.0 AU) may be read by a person.' }),
  // Owner decisions of 18 Nov 2026, evening (items 2 and 3): included. Rwanda's records keep their own licence
  // (CC BY-NC-SA 4.0: non-commercial, share-alike; our CC BY 4.0 does not apply to them), shown per record and in the
  // downloads; Prozorro, Kenya PPRA and Croatia are public official data with full attribution and "licence not stated
  // by the publisher" shown per record.
  ocpSource('rw-rppa-ocds', 145, 'Rwanda: Public Procurement Authority, Umucyo (OCDS)', 'RW', 'CC-BY-NC-SA-4.0', ['en'], {
    note: 'included (owner decision, 18 Nov 2026): OCDS bulk file from the OCP Data Registry, read by a person. Its records keep their own licence, CC BY-NC-SA 4.0 (non-commercial, share-alike), shown per record and in downloads; aipolicy’s CC BY 4.0 does not apply to them.' }),
  ocpSource('ua-prozorro-ocds', 154, 'Ukraine: Prozorro (OCDS)', 'UA', null, ['uk'], { note: NO_LICENCE_NOTE }),
  ocpSource('ke-ppra-ocds', 147, 'Kenya: Public Procurement Regulatory Authority (OCDS)', 'KE', null, ['en'], { note: NO_LICENCE_NOTE }),
  ocpSource('hr-narodne-novine-ocds', 80, 'Croatia: Narodne Novine, Electronic Public Procurement Classifieds (OCDS)', 'HR', null, ['hr'], { note: NO_LICENCE_NOTE }),
  { id: 'int-commercial-tender-databases', name: 'Commercial tender and contract-award databases (subscription aggregators)', category: 'company', official: false, tier: 4, basis: 'code:company',
    website: null, datasets: ['procurement'], connector: 'manual', collection: 'none', access: 'not_collected_paid',
    access_note: 'not collected: paid access. Subscription tender aggregators are never bought or used; only free official portals and open data are collected.', enabled: false, ref: 'owner data-access rule, 18 Nov 2026', country: 'INT' },
);

// ------------------------------------------------------------------ AI Impact Assessment Registry (M3.10)
// Free public sources only (owner's rule, 18 Nov 2026). Canada's Open Government Portal is collected by the registry's
// own job (modules/datasets/impact-assessments/connectors.ts; connector_config.adapter 'ckan-aia'); the algorithm
// registers that state assessments are already registered (Algorithm Register) and linked in that module's sources.ts.
// Addresses checked with one request each on 18 Nov 2026 through the session proxy.
const IA = { datasets: ['impact-assessments'], official: true, tier: 1 as const, ref: 'modules/datasets/impact-assessments/sources.ts' };
CODE_SOURCES.push(
  { ...IA, id: 'ca-open-government-aia-ckan', name: 'Canada Open Government Portal: Algorithmic Impact Assessment results (CKAN API, collection "aia")', category: 'register', basis: 'code:register',
    website: 'https://search.open.canada.ca/opendata/?search_text=%22Algorithmic+Impact+Assessment%22', api_url: 'https://open.canada.ca/data/api/3/action/package_search', connector: 'ckan', collection: 'automatic',
    access: 'public', licence: 'OGL-Canada-2.0', terms_note: 'Open Government Licence – Canada (stated on each dataset). The CKAN API is public and needs no key; robots.txt allows /data/api (crawl-delay 20 s; one search a week).',
    access_note: 'Catalogue metadata only (title, institution, dates, file list). The assessment documents are linked, not downloaded; the JSON questionnaire files (respondent names, answers) are never read.',
    enabled: true, country: 'CA', languages: ['en', 'fr'], frequency_hours: 24 * 7,
    config: { adapter: 'ckan-aia', url: 'https://open.canada.ca/data/api/3/action/package_search', fq: 'collection:aia', rows: 100, max_pages: 5 } },
  { ...IA, id: 'nl-rijksoverheid-dpia', name: 'Netherlands: DPIAs published by the central government (rijksoverheid.nl)', category: 'government', basis: 'code:government',
    website: 'https://www.rijksoverheid.nl/documenten?trefwoord=DPIA', connector: 'manual', collection: 'manual', access: 'public', licence: 'CC0-1.0',
    terms_note: 'rijksoverheid.nl: "Voor deze website geldt de Creative Commons zero-verklaring (CC0 1.0)" (copyright page, 18 Nov 2026), except texts marked otherwise.',
    access_note: 'Read by a person: DPIAs of AI and algorithmic systems (for example of generative AI services) published as reports; no machine-readable listing.', enabled: false, country: 'NL', languages: ['nl', 'en'] },
  { ...IA, id: 'us-dhs-privacy-impact-assessments', name: 'US Department of Homeland Security: privacy impact assessments', category: 'government', basis: 'code:government',
    website: 'https://www.dhs.gov/privacy-impact-assessments', connector: 'manual', collection: 'none', access: 'not_collected_robots', licence: 'US government work, public domain (17 U.S.C. 105)',
    access_note: 'not collected automatically: the site answered HTTP 403 to an automated request on 18 Nov 2026. PIA links named in the federal AI use-case inventory reach the registry through the Algorithm Register seed; a person may read the page.',
    enabled: false, country: 'US', languages: ['en'] },
  { id: 'int-commercial-ai-assessment-databases', name: 'Commercial AI risk, audit and assessment databases (subscription services)', category: 'company', official: false, tier: 4, basis: 'code:company',
    website: null, datasets: ['impact-assessments'], connector: 'manual', collection: 'none', access: 'not_collected_paid',
    access_note: 'not collected: paid access. Subscription AI-governance and audit databases are never bought or used; only free official publications are collected.', enabled: false, ref: 'owner data-access rule, 18 Nov 2026', country: 'INT' },
);

// ------------------------------------------------------------------ AI System Evaluation & Audit Observatory (M3.14)
// Free public sources only (owner's rule, 18 Nov 2026); official publishers first. Two are collected by the observatory's
// own job through GENERIC connectors (configuration only; modules/datasets/evaluations/collect.ts); the algorithm
// registers that link evaluation, audit and peer-review reports are already registered (Algorithm Register) and linked
// in that module's sources.ts. Addresses and licences checked with one request each on 18 Nov 2026 through the session proxy.
const EV = { datasets: ['evaluations'], official: true, tier: 1 as const, ref: 'modules/datasets/evaluations/sources.ts' };
CODE_SOURCES.push(
  { ...EV, id: 'gb-aisi-evaluations', name: 'UK AI Security Institute: published evaluations of named models (sitemap)', category: 'government', basis: 'code:government',
    website: 'https://www.aisi.gov.uk', feed_url: 'https://www.aisi.gov.uk/sitemap.xml', connector: 'sitemap', collection: 'automatic', access: 'public', licence: null,
    terms_note: 'robots.txt (18 Nov 2026) only declares the sitemap. No licence is stated on the site: records link to and cite the pages; no text is copied (raw copies: metadata and checksum only).',
    access_note: 'Only addresses of evaluations of named models are read (link pattern: /blog/pre-deployment-evaluation-of-…, /blog/our-evaluation-of-…, the international joint testing exercise). The sitemap gives no titles: a person replaces the title read from the address.',
    enabled: true, country: 'GB', languages: ['en'], frequency_hours: 24 * 7,
    config: { url: 'https://www.aisi.gov.uk/sitemap.xml', link_pattern: '^https://(www\\.)?aisi\\.gov\\.uk/blog/(pre-deployment-evaluation-of-|our-evaluation-of-|international-joint-testing-exercise)', max_items: 100 } },
  { ...EV, id: 'us-nist-caissi-evaluations', name: 'NIST Center for Advancing Innovation and Standards for Super Intelligence (CAISSI, formerly CAISI): published assessments of named models', category: 'government', basis: 'code:government',
    website: 'https://www.nist.gov/caissi', connector: 'html_listing', collection: 'automatic', access: 'public', licence: 'US-Gov-public-information',
    terms_note: 'NIST: "With the exception of material marked as copyrighted, information presented on NIST sites are considered public information and may be distributed or copied" (copyrights-disclaimers page, 18 Nov 2026). robots.txt allows /caissi and /news-events.',
    access_note: 'The CAISSI page lists its news; only links whose address names an assessment or evaluation are read (link pattern). /caisi redirects to /caissi.',
    enabled: true, country: 'US', languages: ['en'], frequency_hours: 24 * 7,
    config: { url: 'https://www.nist.gov/caissi', link_pattern: '^https://(www\\.)?nist\\.gov/news-events/news/\\d{4}/\\d{2}/[a-z0-9-]*(assessment|evaluation)[a-z0-9-]*$', min_text: 0, max_items: 50 } },
  { ...EV, id: 'us-nist-frte', name: 'NIST Face Recognition Technology Evaluation (FRTE): results per algorithm version', category: 'government', basis: 'code:government',
    website: 'https://pages.nist.gov/frvt/html/frvt11.html', connector: 'manual', collection: 'manual', access: 'public', licence: 'US-Gov-public-information',
    terms_note: 'NIST public information (copyrights-disclaimers page, 18 Nov 2026).',
    access_note: 'Read by a person: a government testing programme whose results apply to each submitted algorithm version and test date; one record per published report, never a ranking across metrics.', enabled: false, country: 'US', languages: ['en'] },
  { ...EV, id: 'uk-ico-audits', name: 'UK Information Commissioner’s Office: audits and overview reports', category: 'regulator', basis: 'code:regulator',
    website: 'https://ico.org.uk/action-weve-taken/audits-and-overview-reports/', connector: 'manual', collection: 'manual', access: 'public', licence: 'OGL-UK-3.0',
    terms_note: '"All text content is available under the Open Government Licence v3.0, except where otherwise stated" (ico.org.uk footer, 18 Nov 2026).',
    access_note: 'Read by a person: the listing is loaded by a script (no machine-readable list); audits of AI use (for example AI in recruitment) are recorded by hand.', enabled: false, country: 'GB', languages: ['en'] },
  { ...EV, id: 'nl-rekenkamer-algoritmes', name: 'Netherlands Court of Audit (Algemene Rekenkamer): audits of government algorithms', category: 'government', basis: 'code:government',
    website: 'https://www.rekenkamer.nl/onderwerpen/a/algoritmes', connector: 'manual', collection: 'manual', access: 'public', licence: 'CC0-1.0',
    terms_note: 'rekenkamer.nl: "Tenzij anders vermeld is op de inhoud van deze website de Creative Commons zero verklaring (CC0) van toepassing" (copyright page, 18 Nov 2026); credit requested.',
    access_note: 'Read by a person: audit reports and the list of algorithms audited; no machine-readable listing.', enabled: false, country: 'NL', languages: ['nl', 'en'] },
  { ...EV, id: 'sg-aiverify-foundation', name: 'AI Verify Foundation (Singapore): testing programmes and published testing reports', category: 'other', official: false, tier: 3, basis: 'code:other',
    website: 'https://aiverifyfoundation.sg/', connector: 'manual', collection: 'manual', access: 'public', licence: '© AI Verify Foundation (no open licence stated)',
    terms_note: '"© 2026 AI Verify Foundation"; no open licence stated (home page, 18 Nov 2026): linked and cited only.',
    access_note: 'Read by a person: reports of its testing programmes (testers and developers are named in each report; independence only as stated).', enabled: false, country: 'SG', languages: ['en'] },
  { ...EV, id: 'us-gao-reports', name: 'US Government Accountability Office: reports (RSS)', category: 'government', basis: 'code:government',
    website: 'https://www.gao.gov', feed_url: 'https://www.gao.gov/rss/reports.xml', connector: 'rss', collection: 'none', access: 'not_collected_robots', licence: 'US government work, public domain (17 U.S.C. 105)',
    access_note: 'not collected automatically: robots.txt answered HTTP 403 to an automated request on 18 Nov 2026 (the feed itself answered 200); the platform treats a refused robots.txt as "everything disallowed". A person may read GAO audits of agency AI use.',
    enabled: false, country: 'US', languages: ['en'] },
  { ...EV, id: 'int-arxiv-api', name: 'arXiv API (research papers: descriptive metadata)', category: 'research', official: false, tier: 4, basis: 'code:research',
    website: 'https://arxiv.org', api_url: 'https://export.arxiv.org/api/query', connector: 'api_xml', collection: 'manual', access: 'public', licence: 'CC0-1.0',
    terms_note: '"You are free to use descriptive metadata about arXiv e-prints under the terms of the Creative Commons Universal (CC0 1.0) Public Domain Declaration" (API terms of use, 18 Nov 2026); papers keep their own licences; one request every three seconds.',
    access_note: 'Discovery only: a person may cite a research evaluation found here. Not collected (official publishers first).', enabled: false, country: 'INT', languages: ['en'] },
  { ...EV, id: 'int-openalex-api', name: 'OpenAlex API (research works)', category: 'research', official: false, tier: 4, basis: 'code:research',
    website: 'https://openalex.org', api_url: 'https://api.openalex.org/works', connector: 'api_json', collection: 'none', access: 'free_registration', licence: 'CC0-1.0',
    access_note: 'needs a free API key — the owner creates it (an unauthenticated request was refused on 18 Nov 2026: "This request has no API key"). Not collected until a key is configured.',
    enabled: false, country: 'INT', languages: ['en'] },
  { id: 'int-commercial-ai-evaluation-services', name: 'Commercial AI evaluation, benchmark and audit services (subscription leaderboards and audit databases)', category: 'company', official: false, tier: 4, basis: 'code:company',
    website: null, datasets: ['evaluations'], connector: 'manual', collection: 'none', access: 'not_collected_paid',
    access_note: 'not collected: paid access. Subscription evaluation and audit databases are never bought or used; only free public publications are collected.', enabled: false, ref: 'owner data-access rule, 18 Nov 2026', country: 'INT' },
);

// ------------------------------------------------------------------ Standards Implementation Tracker (M3.18)
// Free public sources only (owner's rule, 18 Nov 2026); standards texts are sold and stay "not collected: paid access"
// (the three rows above). Only free public metadata and official acts are used. One source is collected by the tracker's
// own job through a GENERIC connector (configuration only; modules/datasets/standards-implementation/collect.ts); the
// algorithm registers whose entries name a standard are already registered and are linked in that module's sources.ts.
// Addresses, robots rules and licences checked with one request each on 23 Nov 2026 through the session proxy.
const STD = { datasets: ['standards-implementation'], official: true, tier: 1 as const, ref: 'modules/datasets/standards-implementation/sources.ts' };
CODE_SOURCES.push(
  { ...STD, id: 'eu-ec-ai-act-standardisation', name: 'European Commission: Standardisation of the AI Act (links to the Official Journal acts on harmonised standards)', category: 'government', basis: 'code:government',
    website: 'https://digital-strategy.ec.europa.eu/en/policies/ai-act-standardisation', connector: 'html_listing', collection: 'automatic', access: 'public', licence: 'CC-BY-4.0',
    terms_note: 'Commission legal notice (23 Nov 2026): "content owned by the EU on this website is licensed under the Creative Commons Attribution 4.0 International (CC BY 4.0) licence". robots.txt allows /en/policies/.',
    access_note: 'Only links to Official Journal acts (EUR-Lex ELI or OJ L addresses) are read (link pattern); each becomes a candidate for a person to check against the act.',
    enabled: true, country: 'EU', languages: ['en'], frequency_hours: 24 * 30,
    config: { url: 'https://digital-strategy.ec.europa.eu/en/policies/ai-act-standardisation', any_host: true, min_text: 0, max_items: 50,
      link_pattern: '^https://eur-lex\\.europa\\.eu/(eli/(dec_impl|dec|reg_impl)/\\d{4}/\\d+|legal-content/[A-Z]{2}/TXT/((PDF|HTML)/?)?\\?uri=OJ(:|%3A)L_\\d{9})' } },
  { ...STD, id: 'eu-oj-harmonised-standards-ai', name: 'EU Official Journal (EUR-Lex): Commission implementing decisions on harmonised standards for AI', category: 'gazette', basis: 'code:gazette',
    website: 'https://eur-lex.europa.eu/', connector: 'manual', collection: 'manual', access: 'public', licence: 'EU-reuse-2011/833',
    terms_note: 'EUR-Lex reuse is free with acknowledgement (Commission Decision 2011/833/EU).',
    access_note: 'EUR-Lex answered an automated request with an empty challenge response (HTTP 202) on 23 Nov 2026. Acts are read through the documents already retrieved for Law & Standards records (the seed) and by a person; the Cellar SPARQL endpoint answered (no result yet for the 2026 act) and the EUR-Lex web service needs the free account the owner creates (eu-eurlex-webservice).',
    enabled: false, country: 'EU', languages: ['en'] },
  { ...STD, id: 'eu-cen-cenelec-ai-topic', official: false, name: 'CEN and CENELEC: Artificial Intelligence (JTC 21) topic page', category: 'standards_body', tier: 2, basis: 'code:standards_body',
    website: 'https://www.cencenelec.eu/areas-of-work/cen-cenelec-topics/artificial-intelligence/', connector: 'manual', collection: 'manual', access: 'public', licence: null,
    terms_note: 'No licence stated (the legal-notice address answered "Page not found", 23 Nov 2026): linked and cited only, no text copied.',
    access_note: 'Read by a person: the work of JTC 21 and the standards under development. A standard under development is not an adopted one.', enabled: false, country: 'EU', languages: ['en'] },
  { ...STD, id: 'eu-cen-cenelec-catalogue', official: false, name: 'CEN and CENELEC: standards search (catalogue)', category: 'standards_body', tier: 2, basis: 'code:standards_body',
    website: 'https://standards.cencenelec.eu/', connector: 'manual', collection: 'none', access: 'not_collected_robots', licence: null,
    access_note: 'not collected automatically: robots.txt says "Disallow: /" for every agent (23 Nov 2026). A person may look up a reference.', enabled: false, country: 'EU' },
  { ...STD, id: 'int-iso-catalogue', official: false, name: 'ISO: online catalogue and ISO Open Data (metadata of ISO standards)', category: 'standards_body', tier: 2, basis: 'code:standards_body',
    website: 'https://www.iso.org/open-data.html', connector: 'manual', collection: 'none', access: 'not_collected_robots', licence: null,
    access_note: 'not collected automatically: iso.org answered a challenge page (HTTP 403) to automated requests for robots.txt and the open-data page (23 Nov 2026). A person may read the free catalogue entries; standards texts are sold (int-iso-standards-texts).',
    enabled: false, country: 'INT' },
  { ...STD, id: 'int-etsi-sai', official: false, name: 'ETSI Technical Committee Securing AI (SAI): published deliverables', category: 'standards_body', tier: 2, basis: 'code:standards_body',
    website: 'https://www.etsi.org/committee/sai', connector: 'manual', collection: 'manual', access: 'public', licence: 'deliverables free to download; reproduction needs an ETSI copyright licence',
    terms_note: 'robots.txt allows the committee pages (23 Nov 2026). ETSI deliverables can be downloaded free of charge; reproduction needs an ETSI copyright licence: metadata only, no text copied.',
    access_note: 'Read by a person: references and versions of published deliverables (EN, TS, TR). A published deliverable is not an adoption.', enabled: false, country: 'INT', languages: ['en'] },
  { ...STD, id: 'int-ieee-sa-standards', official: false, name: 'IEEE Standards Association: standard pages (metadata)', category: 'standards_body', tier: 2, basis: 'code:standards_body',
    website: 'https://standards.ieee.org/', connector: 'manual', collection: 'manual', access: 'public', licence: null,
    terms_note: 'robots.txt allows standard pages for general agents (23 Nov 2026). Metadata only (status, dates, access); some standards are free through the IEEE GET Program.',
    access_note: 'Read by a person: status and dates of IEEE AI-related standards.', enabled: false, country: 'INT', languages: ['en'] },
  { ...STD, id: 'us-nist-ai-rmf', name: 'NIST AI Risk Management Framework (AI RMF) pages', category: 'government', basis: 'code:government',
    website: 'https://www.nist.gov/itl/ai-risk-management-framework', connector: 'manual', collection: 'manual', access: 'public', licence: 'US-Gov-public-information',
    terms_note: 'NIST public information (copyrights-disclaimers page); the page answered 200 on 23 Nov 2026.',
    access_note: 'Read by a person: versions and profiles of the framework. Statements by public bodies that they use it are recorded from those bodies\' own sources.', enabled: false, country: 'US', languages: ['en'] },
);

// ------------------------------------------------------------------ Law & Standards change monitoring (M2.7)
// Free official legislative sources read by the law monitor (jobs/change-detect.ts law_listing) for amendments, repeals,
// drafts, consultations, guidance and entry-into-force dates (fixed rules, no AI). The Hub's own gazette and parliament
// feeds (legislation.gov.uk new legislation, UK Parliament bills, 16 parliaments) are already in the registry and are
// read too. Sources that need a key are registered switched off until the owner creates the free account and keys can
// be configured (M6.7).
const LAW = { datasets: ['law-and-standards'], official: true, tier: 1 as const };
CODE_SOURCES.push(
  { ...LAW, id: 'gb-legislation-ukpga-feed', name: 'legislation.gov.uk: UK Public General Acts (Atom feed)', category: 'gazette', basis: 'code:gazette',
    website: 'https://www.legislation.gov.uk/ukpga', feed_url: 'https://www.legislation.gov.uk/ukpga/data.feed', connector: 'rss', collection: 'automatic', access: 'public', licence: 'OGL-UK-3.0',
    terms_note: 'legislation.gov.uk content is published under the Open Government Licence v3.0; the feeds and the API are free and need no key.', enabled: true, ref: 'jobs/change-detect.ts (law_listing)', country: 'GB', languages: ['en'], frequency_hours: 24 * 7 },
  { ...LAW, id: 'gb-legislation-uksi-feed', name: 'legislation.gov.uk: UK Statutory Instruments (Atom feed)', category: 'gazette', basis: 'code:gazette',
    website: 'https://www.legislation.gov.uk/uksi', feed_url: 'https://www.legislation.gov.uk/uksi/data.feed', connector: 'rss', collection: 'automatic', access: 'public', licence: 'OGL-UK-3.0',
    terms_note: 'legislation.gov.uk content is published under the Open Government Licence v3.0; the feeds and the API are free and need no key.', enabled: true, ref: 'jobs/change-detect.ts (law_listing)', country: 'GB', languages: ['en'], frequency_hours: 24 * 7 },
  { ...LAW, id: 'eu-eurlex-rss', name: 'EUR-Lex RSS feeds (Official Journal, legislative procedures)', category: 'gazette', basis: 'code:gazette',
    website: 'https://eur-lex.europa.eu/content/help/search/predefined-rss.html', connector: 'rss', collection: 'manual', access: 'public',
    terms_note: 'EUR-Lex reuse is free (Commission Decision 2011/833/EU); the RSS feeds need no account.',
    access_note: 'Free, no key. The feed addresses (Official Journal L series, procedures on AI) are to be chosen on the EUR-Lex feed page and tested in the registry before automatic collection.', enabled: false, ref: 'jobs/change-detect.ts (law_listing)', country: 'EU' },
  { ...LAW, id: 'eu-eurlex-webservice', name: 'EUR-Lex web service (SOAP search)', category: 'gazette', basis: 'code:gazette',
    website: 'https://eur-lex.europa.eu/content/tools/webservices/SearchWebServiceUserManual_v2.00.pdf', api_url: 'https://eur-lex.europa.eu/EURLexWebService', connector: 'search_api', collection: 'automatic', access: 'free_registration',
    access_note: 'needs free account — owner creates (an EUR-Lex user account registered for the web service). Switched off until the credentials can be configured as a secret (M6.7); the RSS feeds and the Cellar SPARQL endpoint need no account.',
    terms_note: 'EUR-Lex reuse is free (Commission Decision 2011/833/EU).', enabled: false, ref: 'jobs/change-detect.ts (law_listing)', country: 'EU' },
  { ...LAW, id: 'us-congress-api', name: 'Congress.gov API (bills, amendments, actions)', category: 'parliament', basis: 'code:parliament',
    website: 'https://api.congress.gov/', api_url: 'https://api.congress.gov/v3/bill', connector: 'api_json', collection: 'automatic', access: 'free_registration',
    access_note: 'needs free account — owner creates (a free api.data.gov key, migration-plan M2.7 and M3.6). Switched off until the key can be configured as a secret (M6.7); the API answers 403 without it.',
    terms_note: 'US government works are in the public domain (17 U.S.C. § 105); the API is free with a key.', enabled: false, ref: 'jobs/change-detect.ts (law_listing)', country: 'US', languages: ['en'] },
);

// ------------------------------------------------------------------ AI Accountability & Remedy Observatory (M3.22)
// Free public sources only (owner's rule, 18 Nov 2026): official legal texts and the official complaint and help pages of
// institutions. The data protection authorities already registered (uk-ico, fr-cnil, it-garante, de-bfdi, ke-odpc, ca-opc,
// ie-dpc, edps) and the paid legal databases row of the Enforcement tracker (int-commercial-legal-databases) are linked in
// modules/datasets/accountability/sources.ts. Addresses and licences checked with one request
// each on 23 Nov 2026 through the session proxy.
const ACC = { datasets: ['accountability'], official: true, tier: 1 as const, ref: 'modules/datasets/accountability/sources.ts' };
CODE_SOURCES.push(
  { ...ACC, id: 'eu-publications-cellar-legal-texts', name: 'Publications Office of the EU (Cellar): official texts of EU acts by CELEX number (XHTML)', category: 'gazette', basis: 'code:gazette',
    website: 'https://publications.europa.eu/', api_url: 'https://publications.europa.eu/resource/celex/', connector: 'html_page', collection: 'manual', access: 'public', licence: 'EU-reuse-2011/833',
    terms_note: 'Reuse of EU documents is free with acknowledgement (Commission Decision 2011/833/EU). The CELEX address answered 303 to the version of the act and its XHTML 200 (23 Nov 2026); EUR-Lex itself answered automated requests with an empty challenge (HTTP 202).',
    access_note: 'Read by the observatory\'s legal-text step when an administrator runs "prepare": one request per act; only the provisions of a written list are quoted.', enabled: true, country: 'EU', languages: ['en'] },
  { ...ACC, id: 'nl-ap-complaints', name: 'Autoriteit Persoonsgegevens (Netherlands): complaint page', category: 'regulator', basis: 'code:regulator',
    website: 'https://www.autoriteitpersoonsgegevens.nl/een-tip-of-klacht-indienen-bij-de-ap', connector: 'manual', collection: 'manual', access: 'public', licence: 'copyright AP; own use including copying permitted on conditions (copyright page)',
    terms_note: 'Copyright page (23 Nov 2026): the texts are protected by copyright; own use including copying is permitted on conditions. Linked and cited, no text copied.',
    access_note: 'Read by a person; the page answered 200 (23 Nov 2026).', enabled: false, country: 'NL', languages: ['nl', 'en'] },
  { ...ACC, id: 'eu-ombudsman-complaints', name: 'European Ombudsman: make a complaint', category: 'government', basis: 'code:government',
    website: 'https://www.ombudsman.europa.eu/en/make-a-complaint', connector: 'manual', collection: 'manual', access: 'public', licence: null,
    access_note: 'The page is rendered by a script: the address answered 200 (23 Nov 2026) but its text cannot be read without a browser. Read by a person.', enabled: false, country: 'EU', languages: ['en'] },
  { ...ACC, id: 'gb-phso-complaints', name: 'Parliamentary and Health Service Ombudsman (UK): making a complaint', category: 'government', basis: 'code:government',
    website: 'https://www.ombudsman.org.uk/making-complaint', connector: 'manual', collection: 'manual', access: 'public', licence: 'all rights reserved',
    terms_note: '"© 2026. All rights reserved" (page footer, 23 Nov 2026): linked and cited only.', access_note: 'Read by a person; the page answered 200 (23 Nov 2026).', enabled: false, country: 'GB', languages: ['en'] },
  { ...ACC, id: 'nl-nationale-ombudsman-complaints', name: 'Nationale ombudsman (Netherlands): complaint page', category: 'government', basis: 'code:government',
    website: 'https://www.nationaleombudsman.nl/klacht-indienen/uw-klacht', connector: 'manual', collection: 'manual', access: 'public', licence: null,
    terms_note: 'No licence stated (the /copyright address answered 404, 23 Nov 2026): linked and cited only.', access_note: 'Read by a person; the page answered 200 (23 Nov 2026).', enabled: false, country: 'NL', languages: ['nl'] },
  { ...ACC, id: 'fr-defenseur-des-droits', name: 'Défenseur des droits (France): request help', category: 'government', basis: 'code:government',
    website: 'https://www.defenseurdesdroits.fr/demander-de-laide-au-defenseur-des-droits-146', connector: 'manual', collection: 'manual', access: 'public', licence: 'FR-public-information',
    terms_note: 'Legal notice (23 Nov 2026): the contents are public information freely reusable under the code des relations entre le public et l\'administration, except third-party rights and personal data.',
    access_note: 'Read by a person; the page answered 200 (23 Nov 2026).', enabled: false, country: 'FR', languages: ['fr'] },
  { ...ACC, id: 'nl-college-rechten-mens', name: 'College voor de Rechten van de Mens (Netherlands): reporting form', category: 'government', basis: 'code:government',
    website: 'https://klachtenformulier.mensenrechten.nl/meldformulier', connector: 'manual', collection: 'manual', access: 'public', licence: 'reuse permitted unless stated otherwise (copyright page)',
    terms_note: 'Copyright page (23 Nov 2026): reuse of the site\'s content is permitted unless a part states a copyright restriction.',
    access_note: 'Read by a person; the page answered 200 (23 Nov 2026).', enabled: false, country: 'NL', languages: ['nl'] },
  { ...ACC, id: 'int-coe-treaty-office', official: false, name: 'Council of Europe Treaty Office: Framework Convention on Artificial Intelligence (CETS No. 225)', category: 'igo', tier: 2, basis: 'code:igo',
    website: 'https://www.coe.int/en/web/conventions/full-list?module=treaty-detail&treatynum=225', connector: 'manual', collection: 'none', access: 'not_collected_robots', licence: null,
    access_note: 'not collected automatically: the treaty page and the text answered HTTP 403 to automated requests (23 Nov 2026). A person may read the convention (remedies, procedural safeguards).', enabled: false, country: 'INT', languages: ['en', 'fr'] },
);

// ------------------------------------------------------------------ when the licences above were checked
// The date each section (and its doc) records for the one request that read the publisher's licence statement. A source
// listed here with `licence: null` was checked and states no licence (it stays restricted for quotations); a source not
// listed has no recorded check (the OECD indexes, the GDELT families, the law-monitor feeds, pages that could not be
// read). The sync writes the date to src_sources.licence_checked_on (docs/SOURCE-REGISTRY.md §11).
const LICENCE_CHECKED_ON: Record<string, string[]> = {
  // docs/ENFORCEMENT.md §3, docs/PROCUREMENT.md §3, docs/IMPACT-ASSESSMENTS.md §3, docs/EVALUATIONS.md §3 (18 Nov 2026)
  '2026-11-18': ['gb-cma-cases-api',
    'eu-ted-search-api', 'eu-ted-bulk-packages', 'gb-contracts-finder-ocds', 'gb-find-a-tender-ocds', 'us-usaspending-awards-api', 'us-sam-opportunities-api',
    'ca-qc-seao-ocds', 'bg-ppa-ocds', 'br-compras-gov-ocds', 'cl-chilecompra-ocds', 'de-bmi-beschaffungsamt-ocds', 'nl-tenderned-ocds', 'pe-oece-ocds', 'za-treasury-etenders-ocds',
    'gb-sct-public-contracts-ocds', 'zm-zppa-ocds', 'ec-sercop-ocds', 'gt-minfin-ocds', 'hn-oncae-ocds', 'gr-diavgeia-ocds', 'do-dgcp-ocds', 'ug-ppda-ocds', 'au-austender-ocds',
    'rw-rppa-ocds', 'ua-prozorro-ocds', 'ke-ppra-ocds', 'hr-narodne-novine-ocds',
    'ca-open-government-aia-ckan', 'nl-rijksoverheid-dpia', 'us-dhs-privacy-impact-assessments',
    'gb-aisi-evaluations', 'us-nist-caissi-evaluations', 'us-nist-frte', 'uk-ico-audits', 'nl-rekenkamer-algoritmes', 'sg-aiverify-foundation', 'us-gao-reports', 'int-arxiv-api', 'int-openalex-api'],
  // docs/STANDARDS-IMPLEMENTATION.md §3, docs/ACCOUNTABILITY-REMEDY.md §3 (23 Nov 2026)
  '2026-11-23': ['eu-ec-ai-act-standardisation', 'eu-oj-harmonised-standards-ai', 'eu-cen-cenelec-ai-topic', 'int-etsi-sai', 'us-nist-ai-rmf',
    'eu-publications-cellar-legal-texts', 'nl-ap-complaints', 'gb-phso-complaints', 'nl-nationale-ombudsman-complaints', 'fr-defenseur-des-droits', 'nl-college-rechten-mens'],
};
for (const [on, ids] of Object.entries(LICENCE_CHECKED_ON)) for (const id of ids) {
  const s = CODE_SOURCES.find((x) => x.id === id);
  if (!s) throw new Error(`LICENCE_CHECKED_ON: unknown code source ${id}`);
  s.licence_checked_on = on;
}

export const FAMILIES = CODE_SOURCES.filter((s) => s.family);
