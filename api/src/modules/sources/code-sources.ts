// Sources that are defined in code rather than in a connector table, registered so that the registry is complete:
//   * the two OECD indexes read by intel/oecd.ts (test/sources.test.ts checks the addresses still match that file);
//   * the GDELT search families generated per country (one registry row per family instead of ~600 generated rows;
//     each generated news_sources row points at its family through registry_id);
//   * sources known to require payment, recorded as "not collected: paid access" (owner's data-access rule,
//     18 Nov 2026) so coverage reports can state the gap. They are never fetched.
import type { Access, Category, Connector } from './vocab.js';
import { RISK_CODE_SOURCES } from '../datasets/ai-risk/sources.js';
import { SOCIO_CODE_SOURCES } from '../datasets/socioeconomic/sources.js';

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
  // Phase 3 research, batch 1 (7 Dec 2026): official sources the research read that were not yet registered. Searched in the
  // monthly research run with the written search rules (api/data/research-2026-12/p3-enforcement/SEARCH-RULES.md, ENF-1..ENF-6).
  { ...ENF, id: 'us-or-doj-news', name: 'Oregon Department of Justice: news releases', category: 'regulator', basis: 'code:regulator',
    website: 'https://www.doj.state.or.us/media-home/news-media-releases/', connector: 'html_listing', collection: 'manual', access: 'public',
    access_note: 'Read by a person in the monthly research run (search rule ENF-3); state lawsuits and the complaints filed with them.', enabled: false, ref: 'modules/datasets/enforcement/sources.ts', country: 'US', languages: ['en'] },
  { ...ENF, id: 'us-ca-oag-news', name: 'California Attorney General: press releases', category: 'regulator', basis: 'code:regulator',
    website: 'https://oag.ca.gov/media/news', connector: 'html_listing', collection: 'manual', access: 'public',
    access_note: 'Read by a person (search rule ENF-3). On 7 Dec 2026 the site answered HTTP 500 to the release and complaint addresses; retry in the next run.', enabled: false, ref: 'modules/datasets/enforcement/sources.ts', country: 'US', languages: ['en'] },
  { ...ENF, id: 'us-mn-ag-news', name: 'Minnesota Attorney General: news releases', category: 'regulator', basis: 'code:regulator',
    website: 'https://www.ag.state.mn.us/Office/Communications/', connector: 'html_listing', collection: 'manual', access: 'public',
    access_note: 'Read by a person (search rule ENF-3); multistate actions (Character.AI coalition).', enabled: false, ref: 'modules/datasets/enforcement/sources.ts', country: 'US', languages: ['en'] },
  { ...ENF, id: 'us-co-ag-news', name: 'Colorado Attorney General: news and filings', category: 'regulator', basis: 'code:regulator',
    website: 'https://coag.gov/', connector: 'html_listing', collection: 'manual', access: 'public',
    access_note: 'Read by a person (search rule ENF-3). On 7 Dec 2026 a filed PDF opened but returned no readable text.', enabled: false, ref: 'modules/datasets/enforcement/sources.ts', country: 'US', languages: ['en'] },
  { ...ENF, id: 'us-tx-oag-news', name: 'Texas Attorney General: news releases', category: 'regulator', basis: 'code:regulator',
    website: 'https://www.texasattorneygeneral.gov/news', connector: 'html_listing', collection: 'manual', access: 'public',
    access_note: 'Read by a person (search rule ENF-3). Refused automated requests on 7 Dec 2026 (HTTP 402; research-2026-12/BLOCKED.md); not worked around.', enabled: false, ref: 'modules/datasets/enforcement/sources.ts', country: 'US', languages: ['en'] },
  { ...ENF, id: 'us-fl-ag-news', name: 'Florida Attorney General: news releases', category: 'regulator', basis: 'code:regulator',
    website: 'https://www.myfloridalegal.com/', connector: 'html_listing', collection: 'manual', access: 'public',
    access_note: 'Read by a person (search rule ENF-3). Refused automated requests on 7 Dec 2026 (HTTP 403; research-2026-12/BLOCKED.md); not worked around.', enabled: false, ref: 'modules/datasets/enforcement/sources.ts', country: 'US', languages: ['en'] },
  { ...ENF, id: 'br-anpd-noticias', name: 'ANPD (Brazil): notícias', category: 'regulator', basis: 'code:regulator',
    website: 'https://www.gov.br/anpd/pt-br/assuntos/noticias', connector: 'html_listing', collection: 'manual', access: 'public',
    access_note: 'Read by a person (search rule ENF-5); preventive measures and sanctions of the data protection authority. Quotes kept in Portuguese with a marked translation.', enabled: false, ref: 'modules/datasets/enforcement/sources.ts', country: 'BR', languages: ['pt'] },
  { ...ENF, id: 'br-mpf-noticias', name: 'Ministério Público Federal (Brazil): notícias', category: 'government', basis: 'code:government',
    website: 'https://www.mpf.mp.br/', connector: 'html_listing', collection: 'manual', access: 'public',
    access_note: 'Read by a person (search rule ENF-5); joint measures with the ANPD and Senacon, and federal lawsuits.', enabled: false, ref: 'modules/datasets/enforcement/sources.ts', country: 'BR', languages: ['pt'] },
  // Deep research round 2, Europe (8 Dec 2026): official sources the research read that were not yet registered (search rules
  // ENF-2, ENF-6 and ENF-7 in api/data/research-2026-12/p3-enforcement/SEARCH-RULES.md). Addresses opened on 8 Dec 2026.
  { ...ENF, id: 'de-hmbbfdi-news', name: 'Hamburg Commissioner for Data Protection and Freedom of Information (HmbBfDI): news', category: 'regulator', basis: 'code:regulator',
    website: 'https://datenschutz-hamburg.de/service-information/aktuelles', connector: 'html_listing', collection: 'manual', access: 'public',
    access_note: 'Read by a person (search rule ENF-2); fines and interim reports of the Hamburg data protection authority.', enabled: false, ref: 'modules/datasets/enforcement/sources.ts', country: 'DE', languages: ['de'] },
  { ...ENF, id: 'it-agcm-press', name: 'Autorità Garante della Concorrenza e del Mercato (AGCM, Italy): press releases', category: 'regulator', basis: 'code:regulator',
    website: 'https://en.agcm.it/en/media/press-releases/', connector: 'html_listing', collection: 'manual', access: 'public',
    access_note: 'Read by a person (search rule ENF-7); competition and consumer-protection proceedings (Italian releases at www.agcm.it).', enabled: false, ref: 'modules/datasets/enforcement/sources.ts', country: 'IT', languages: ['it', 'en'] },
  { ...ENF, id: 'eu-commission-presscorner', name: 'European Commission: press corner (competition and DMA decisions)', category: 'government', basis: 'code:government',
    website: 'https://ec.europa.eu/commission/presscorner/home/en', connector: 'html_listing', collection: 'manual', access: 'public',
    access_note: 'Read by a person (search rule ENF-7). Pages load by script; the text is read through the press corner\'s own document service.', enabled: false, ref: 'modules/datasets/enforcement/sources.ts', country: 'EU', languages: ['en'] },
  { ...ENF, id: 'uk-find-case-law', name: 'The National Archives (UK): Find Case Law', category: 'court', basis: 'code:court',
    website: 'https://caselaw.nationalarchives.gov.uk/', connector: 'html_listing', collection: 'manual', access: 'public',
    access_note: 'Read by a person (search rule ENF-6); judgments of the courts of England and Wales and UK tribunals.', enabled: false, ref: 'modules/datasets/enforcement/sources.ts', country: 'GB', languages: ['en'] },
  { ...ENF, id: 'de-nrwe-rechtsprechung', name: 'Justiz NRW: Rechtsprechungsdatenbank (NRWE, judgments of the courts of North Rhine-Westphalia)', category: 'court', basis: 'code:court',
    website: 'https://www.justiz.nrw.de/', connector: 'manual', collection: 'manual', access: 'public',
    access_note: 'Read by a person (search rule ENF-6); judgment pages at nrwe.justiz.nrw.de (its start page answered 404 on 8 Dec 2026; judgment addresses open).', enabled: false, ref: 'modules/datasets/enforcement/sources.ts', country: 'DE', languages: ['de'] },
  { ...ENF, id: 'de-olg-koeln-presse', name: 'Oberlandesgericht Köln: press releases', category: 'court', basis: 'code:court',
    website: 'https://www.olg-koeln.nrw.de/behoerde/presse/index.php', connector: 'html_listing', collection: 'manual', access: 'public',
    access_note: 'Read by a person (search rule ENF-6).', enabled: false, ref: 'modules/datasets/enforcement/sources.ts', country: 'DE', languages: ['de'] },
  { ...ENF, id: 'de-lg-muenchen1-presse', name: 'Landgericht München I: press releases', category: 'court', basis: 'code:court',
    website: 'https://www.justiz.bayern.de/gerichte-und-behoerden/landgericht/muenchen-1/presse.php', connector: 'html_listing', collection: 'manual', access: 'public',
    access_note: 'Read by a person (search rule ENF-6); AI copyright and competition rulings (GEMA v. OpenAI, GEMA v. Suno).', enabled: false, ref: 'modules/datasets/enforcement/sources.ts', country: 'DE', languages: ['de'] },
  { ...ENF, id: 'de-gesetze-bayern', name: 'Bayern.Recht (gesetze-bayern.de): case law of the Bavarian courts', category: 'court', basis: 'code:court',
    website: 'https://www.gesetze-bayern.de/', connector: 'manual', collection: 'manual', access: 'public',
    access_note: 'Read by a person (search rule ENF-6); the published judgments of the Bavarian courts.', enabled: false, ref: 'modules/datasets/enforcement/sources.ts', country: 'DE', languages: ['de'] },
  // Deep research round 2, Americas / Asia-Pacific / rest (8 Dec 2026): sources the research read (SEARCH-RULES.md ENF-3, ENF-5).
  // Listing addresses opened on 8 Dec 2026 (HTTP 200).
  { ...ENF, id: 'us-ny-ag-news', name: 'New York State Attorney General: press releases', category: 'regulator', basis: 'code:regulator',
    website: 'https://ag.ny.gov/press-releases', connector: 'html_listing', collection: 'manual', access: 'public',
    access_note: 'Read by a person (search rule ENF-3); investigations, letters and lawsuits of the New York Attorney General.', enabled: false, ref: 'modules/datasets/enforcement/sources.ts', country: 'US', languages: ['en'] },
  { ...ENF, id: 'us-va-oag-news', name: 'Virginia Office of the Attorney General: news releases', category: 'regulator', basis: 'code:regulator',
    website: 'https://www.oag.state.va.us/media-center/news-releases', connector: 'html_listing', collection: 'manual', access: 'public',
    access_note: 'Read by a person (search rule ENF-3); state lawsuits and the complaints filed with them (Virginia v. SpaceX, xAI and X over Grok).', enabled: false, ref: 'modules/datasets/enforcement/sources.ts', country: 'US', languages: ['en'] },
  { ...ENF, id: 'us-az-ag-news', name: 'Arizona Attorney General: press releases', category: 'regulator', basis: 'code:regulator',
    website: 'https://www.azag.gov/press-releases', connector: 'html_listing', collection: 'manual', access: 'public',
    access_note: 'Read by a person (search rule ENF-3); consumer fraud lawsuits (Arizona v. OpenAI).', enabled: false, ref: 'modules/datasets/enforcement/sources.ts', country: 'US', languages: ['en'] },
  { ...ENF, id: 'kr-korea-kr-press', name: 'Korea.kr (Government of the Republic of Korea): ministry press releases', category: 'government', basis: 'code:government',
    website: 'https://www.korea.kr/briefing/pressReleaseList.do', connector: 'html_listing', collection: 'manual', access: 'public',
    access_note: 'Read by a person (search rule ENF-5); the Korean originals of PIPC releases (figures checked against the Korean text; quotes kept in Korean with a marked translation).', enabled: false, ref: 'modules/datasets/enforcement/sources.ts', country: 'KR', languages: ['ko'] },
  { id: 'int-commercial-legal-databases', name: 'Commercial legal research databases (subscription case-law and enforcement trackers)', category: 'company', official: false, tier: 4, basis: 'code:company',
    website: null, datasets: ['enforcement'], connector: 'manual', collection: 'none', access: 'not_collected_paid',
    access_note: 'not collected: paid access. Subscription legal databases are never bought or used; only free official publications are collected.', enabled: false, ref: 'owner data-access rule, 18 Nov 2026', country: 'INT' },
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
    datasets: ['evaluations', 'research-publications', 'ai-research-observatory'],
    website: 'https://arxiv.org', api_url: 'https://export.arxiv.org/api/query', connector: 'api_xml', collection: 'none', access: 'not_collected_robots', licence: 'CC0-1.0',
    terms_note: '"You are free to use descriptive metadata about arXiv e-prints under the terms of the Creative Commons Universal (CC0 1.0) Public Domain Declaration" (API terms of use, 18 Nov 2026); papers keep their own licences; one request every three seconds.',
    access_note: 'not collected automatically: robots.txt of export.arxiv.org says "Disallow: /" for every agent and arxiv.org disallows /api (checked 30 Nov 2026); the platform honours robots.txt. arXiv papers are collected through the arXiv listing feeds (int-arxiv-rss) and OpenAlex instead; a person may still cite a paper found here.',
    enabled: false, country: 'INT', languages: ['en'] },
  { ...EV, id: 'int-openalex-api', name: 'OpenAlex API (research works: bibliographic metadata)', category: 'research', official: false, tier: 4, basis: 'code:research',
    datasets: ['evaluations', 'research-publications', 'ai-research-observatory', 'ai-safety-observatory', 'ai-risk-observatory', 'ai-geopolitics-observatory', 'ai-socioeconomic-observatory', 'frontier-ai-observatory'],
    website: 'https://openalex.org', api_url: 'https://api.openalex.org/works', connector: 'api_json', collection: 'automatic', access: 'public', licence: 'CC0-1.0',
    terms_note: 'OpenAlex data is CC0. On 30 Nov 2026 the API answered without a key (HTTP 200) and robots.txt allows every path; each request is counted against a free daily allowance (response header x-ratelimit-cost-usd 0.001, no payment and no prepaid balance). The collector caps its requests per monthly cycle (modules/datasets/research-publications/sources.ts). Abstracts are kept only where the work\'s own licence is CC BY, CC BY-SA, CC0 or public domain.',
    access_note: 'Collected once a month inside the monthly update (mode B) by the Research Publications collector: written topic queries per observatory, works published since the last collection, newest first. A free key (owner) would only raise the allowance.',
    enabled: true, country: 'INT', languages: ['en'], frequency_hours: 24 * 30,
    config: { per_page: 25, max_requests: 12 } },
  { id: 'int-commercial-ai-evaluation-services', name: 'Commercial AI evaluation, benchmark and audit services (subscription leaderboards and audit databases)', category: 'company', official: false, tier: 4, basis: 'code:company',
    website: null, datasets: ['evaluations'], connector: 'manual', collection: 'none', access: 'not_collected_paid',
    access_note: 'not collected: paid access. Subscription evaluation and audit databases are never bought or used; only free public publications are collected.', enabled: false, ref: 'owner data-access rule, 18 Nov 2026', country: 'INT' },
);
// Phase 3 research, AI Evaluation & Audit Database batch 1 (7 Dec 2026): evaluators' own publication lists the research read that
// were not yet registered. Read by a person in the monthly research run (api/data/research-2026-12/p3-evaluation-audit/SEARCH-RULES.md,
// EVA-1..EVA-6); switched off until a connector is tested. Third-party evaluators are not official bodies: independence only as stated.
CODE_SOURCES.push(
  { ...EV, id: 'gb-aisi-research', name: 'UK AI Security Institute: research and blog lists (all publications)', category: 'government', basis: 'code:government',
    website: 'https://www.aisi.gov.uk/research', connector: 'manual', collection: 'manual', access: 'public', licence: null,
    terms_note: 'No licence is stated on the site (18 Nov 2026): records link to and cite the pages; only short supporting passages are quoted.',
    access_note: 'Read by a person (search rule EVA-1): the research and blog lists, newest first; evaluations, red-teaming, benchmark and research studies of named models. The sitemap source gb-aisi-evaluations only reads pre-deployment evaluation addresses. Both lists answered on 7 Dec 2026.',
    enabled: false, country: 'GB', languages: ['en'] },
  { ...EV, id: 'us-metr-updates', name: 'METR (Model Evaluation & Threat Research): published evaluation reports and updates', category: 'research', official: false, tier: 2, basis: 'code:research',
    website: 'https://metr.org/blog/', connector: 'manual', collection: 'manual', access: 'public', licence: null,
    terms_note: 'No open licence found (7 Dec 2026): linked and cited only; short supporting passages quoted.',
    access_note: 'Read by a person (search rule EVA-3): pre-deployment and red-teaming reports on named models, including joint reports (e.g. with Redwood Research). Independence is recorded only as the page states it (the developer may review the text before publication). Answered on 7 Dec 2026.',
    enabled: false, country: 'US', languages: ['en'] },
  { ...EV, id: 'us-apollo-research', name: 'Apollo Research: published research and red-teaming reports', category: 'research', official: false, tier: 2, basis: 'code:research',
    website: 'https://www.apolloresearch.ai/research', connector: 'manual', collection: 'manual', access: 'public', licence: null,
    terms_note: 'No open licence found (7 Dec 2026): linked and cited only; short supporting passages quoted.',
    access_note: 'Read by a person (search rule EVA-3): evaluations and red-teaming of named models. A post without published results or scope is held for the owner (the brief asks for results bound to their stated scope). Answered on 7 Dec 2026.',
    enabled: false, country: 'GB', languages: ['en'] },
);
// Deep research round 2, AI Evaluation & Audit Database (8 Dec 2026): publication lists the research read that were not yet
// registered (search rules EVA-7..EVA-9 in api/data/research-2026-12/p3-evaluation-audit/SEARCH-RULES.md). Manual, switched
// off until a connector is tested. Third-party evaluators and developers are not official bodies: independence only as stated.
CODE_SOURCES.push(
  { ...EV, id: 'int-irregular-research', name: 'Irregular: published model assessments and offensive-security research', category: 'research', official: false, tier: 2, basis: 'code:research',
    website: 'https://www.irregular.com/research', connector: 'manual', collection: 'manual', access: 'public', licence: null,
    terms_note: 'No open licence found (8 Dec 2026): linked and cited only; short supporting passages quoted.',
    access_note: 'Read by a person (search rule EVA-7): every model-specific assessment page, newest first (oldest Feb 2025). Pages where the developer ran the benchmark itself are developer self-reports (held for the owner). The evaluator\'s country is not stated on the pages read; never guessed. Answered on 8 Dec 2026.',
    enabled: false, country: null, languages: ['en'] },
  { ...EV, id: 'sg-aisi-resources', name: 'Singapore AI Safety Institute: resources (evaluation and joint testing reports)', category: 'government', basis: 'code:government',
    website: 'https://sgaisi.sg/resources', connector: 'manual', collection: 'manual', access: 'public', licence: null,
    terms_note: 'No licence is stated on the site (8 Dec 2026): records link to and cite the pages; only short supporting passages are quoted.',
    access_note: 'Read by a person (search rule EVA-4): evaluation reports and international joint testing reports (with the International Network of AI Safety Institutes and the Korea AISI); the list was read through the site\'s public interface. Answered on 8 Dec 2026.',
    enabled: false, country: 'SG', languages: ['en'] },
  { ...EV, id: 'sg-aiverify-sandbox-case-studies', name: 'AI Verify Foundation: Global AI Assurance Sandbox case studies', category: 'other', official: false, tier: 3, basis: 'code:other',
    website: 'https://aiverifyfoundation.sg/ai-assurance/case-studies/', connector: 'manual', collection: 'manual', access: 'public', licence: '© AI Verify Foundation (no open licence stated)',
    terms_note: 'No open licence stated (8 Dec 2026): linked and cited only; short supporting passages quoted.',
    access_note: 'Read by a person (search rule EVA-8): one record per case study PDF (go.gov.sg links); third-party technical tests of generative AI applications; the PDFs carry no date (year only, as listed). A tester comparing its own product is held. 2026 list read in full on 8 Dec 2026; 2025 pilot case studies not yet read.',
    enabled: false, country: 'SG', languages: ['en'] },
  { ...EV, id: 'us-openai-deployment-safety-hub', name: 'OpenAI Deployment Safety Hub: system cards (developer self-reports)', category: 'company', official: false, tier: 3, basis: 'code:company',
    website: 'https://deploymentsafety.openai.com/', connector: 'manual', collection: 'manual', access: 'public', licence: null,
    terms_note: 'No open licence found (8 Dec 2026): linked and cited only; short supporting passages quoted.',
    access_note: 'Read by a person (search rule EVA-9): system cards are the developer\'s own self-reported evaluations; held for the owner (decision pending on self-reports), never auto-published. Answered on 8 Dec 2026.',
    enabled: false, country: 'US', languages: ['en'] },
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
  { ...STD, id: 'eu-cen-cenelec-ai-topic', official: false, datasets: [...STD.datasets, 'law-and-standards'], name: 'CEN and CENELEC: Artificial Intelligence (JTC 21) topic page', category: 'standards_body', tier: 2, basis: 'code:standards_body',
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
  { ...STD, id: 'int-etsi-sai', official: false, datasets: [...STD.datasets, 'law-and-standards'], name: 'ETSI Technical Committee Securing AI (SAI): published deliverables', category: 'standards_body', tier: 2, basis: 'code:standards_body',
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

// Phase 3 research, AI Law & Standards Database batch 1 (7 Dec 2026): official sources the research read that were not yet
// registered. Read by a person in the monthly research run (api/data/research-2026-12/p3-law-standards/SEARCH-RULES.md,
// LAW-1..LAW-7); switched off for automatic collection until a person has tested each address in the registry.
CODE_SOURCES.push(
  { ...LAW, id: 'us-ca-governor-news', name: 'Governor of California: news releases (bill signings, executive orders)', category: 'government', basis: 'code:government',
    website: 'https://www.gov.ca.gov/newsroom/', api_url: 'https://www.gov.ca.gov/wp-json/wp/v2/posts?search=artificial+intelligence', connector: 'api_json', collection: 'manual', access: 'public', licence: null,
    access_note: 'Read by a person (search rule LAW-2): the site\'s public posts endpoint answered on 7 Dec 2026. A release supports signing dates and subjects; the bill text is the source for duties and dates.', enabled: false, ref: 'api/data/research-2026-12/p3-law-standards/SEARCH-RULES.md', country: 'US', languages: ['en'] },
  { ...LAW, id: 'us-ca-leginfo', name: 'California Legislative Information (leginfo): bill texts and status', category: 'parliament', basis: 'code:parliament',
    website: 'https://leginfo.legislature.ca.gov/', connector: 'manual', collection: 'manual', access: 'public', licence: null,
    access_note: 'Refused automated requests on 7 Dec 2026 (HTTP 403; research-2026-12/BLOCKED.md); not worked around. A person reads the chaptered texts (search rule LAW-2).', enabled: false, ref: 'api/data/research-2026-12/p3-law-standards/SEARCH-RULES.md', country: 'US', languages: ['en'] },
  { ...LAW, id: 'us-ny-governor-news', name: 'Governor of New York: news', category: 'government', basis: 'code:government',
    website: 'https://www.governor.ny.gov/news', connector: 'html_listing', collection: 'manual', access: 'public', licence: null,
    access_note: 'Read by a person (search rule LAW-3); the release of 28 Oct 2026 answered on 7 Dec 2026.', enabled: false, ref: 'api/data/research-2026-12/p3-law-standards/SEARCH-RULES.md', country: 'US', languages: ['en'] },
  { ...LAW, id: 'us-ny-senate-legislation', name: 'New York State Senate: legislation (bill texts and status)', category: 'parliament', basis: 'code:parliament',
    website: 'https://www.nysenate.gov/legislation', connector: 'manual', collection: 'manual', access: 'public', licence: null,
    access_note: 'Refused automated requests on 7 Dec 2026 (HTTP 403; research-2026-12/BLOCKED.md); not worked around. A person reads the bill pages (search rule LAW-3).', enabled: false, ref: 'api/data/research-2026-12/p3-law-standards/SEARCH-RULES.md', country: 'US', languages: ['en'] },
  { ...LAW, id: 'us-govinfo-federal-register', name: 'govinfo (US GPO): Federal Register texts (HTML) of presidential documents and rules', category: 'gazette', basis: 'code:gazette',
    website: 'https://www.govinfo.gov/app/collection/fr', connector: 'html_page', collection: 'manual', access: 'public', licence: 'US government work, public domain (17 U.S.C. 105)',
    terms_note: 'US government works are in the public domain (17 U.S.C. § 105).',
    access_note: 'Read by a person (search rule LAW-1): the texts of documents found through the Federal Register API (us-federal-register); www.federalregister.gov full-text pages showed a challenge page on 7 Dec 2026.', enabled: false, ref: 'api/data/research-2026-12/p3-law-standards/SEARCH-RULES.md', country: 'US', languages: ['en'] },
  { ...LAW, id: 'gb-parliament-bills-api', name: 'UK Parliament Bills API (bills, stages, sittings)', category: 'parliament', basis: 'code:parliament',
    website: 'https://bills.parliament.uk/', api_url: 'https://bills-api.parliament.uk/api/v1/Bills?SearchTerm=artificial%20intelligence', connector: 'api_json', collection: 'manual', access: 'public', licence: 'Open Parliament Licence v3.0',
    terms_note: 'UK Parliament data is published under the Open Parliament Licence v3.0.',
    access_note: 'Read by a person (search rule LAW-4); the API answered on 7 Dec 2026, while the public bill pages refused scripts (HTTP 403).', enabled: false, ref: 'api/data/research-2026-12/p3-law-standards/SEARCH-RULES.md', country: 'GB', languages: ['en'] },
  { ...LAW, id: 'ch-kmu-admin-news', name: 'Swiss federal SME portal (KMU portal): notices on AI regulation', category: 'government', basis: 'code:government',
    website: 'https://www.kmu.admin.ch/en', connector: 'html_listing', collection: 'manual', access: 'public', licence: null,
    access_note: 'Read by a person (search rule LAW-6): the notice of 23 Sep 2026 was read on screen; www.admin.ch refused automated requests (HTTP 403) on 7 Dec 2026.', enabled: false, ref: 'api/data/research-2026-12/p3-law-standards/SEARCH-RULES.md', country: 'CH', languages: ['en', 'de', 'fr', 'it'] },
  // Deep research round 2 (8 Dec 2026): read by both the AI Law & Standards round (HB26-1263, search rule LAW-3) and the AI
  // Remedy Database round (SB26-189, REM-7); linked to accountability in modules/datasets/accountability/sources.ts.
  { ...LAW, id: 'us-co-general-assembly', name: 'Colorado General Assembly: bill pages and session laws', category: 'parliament', basis: 'code:parliament',
    website: 'https://leg.colorado.gov/', connector: 'manual', collection: 'manual', access: 'public', licence: null,
    access_note: 'Read by a person (search rules LAW-3 and REM-7): bill pages (summary, history) and session-law downloads answered on 8 Dec 2026. A bill page is summary level; the enacted text is the source for duties and dates.', enabled: false, ref: 'api/data/research-2026-12/p3-law-standards/SEARCH-RULES.md', country: 'US', languages: ['en'] },
  // Deep research round 2, AI Law & Standards Database (8 Dec 2026; deep-r2-law-standards.md "New sources for the source
  // registry"): read by a person (search rules LAW-8 and LAW-9); switched off until a person has tested each address.
  // The research did not record licences: licence not stated, facts, titles and short quotes only.
  { ...LAW, id: 'int-iso-open-data-deliverables', official: false, tier: 2, name: 'ISO Open Data: deliverables metadata file (JSON Lines; reference, title, committee, stage code, publication date)', category: 'standards_body', basis: 'code:standards_body',
    website: 'https://www.iso.org/open-data.html', data_url: 'https://isopublicstorageprod.blob.core.windows.net/opendata/_latest/iso_deliverables_metadata/json/iso_deliverables_metadata.jsonl',
    connector: 'manual', collection: 'manual', access: 'public', licence: null,
    terms_note: 'Metadata only (titles, stage codes, dates, the first scope sentence); standards texts are sold (int-iso-standards-texts). The open-data terms page on www.iso.org could not be opened (HTTP 403).',
    access_note: 'Read by a person (search rule LAW-8): the file answered on 8 Dec 2026 (last modified 2 Dec 2026; 81,945 entries); filter ownerCommittee "ISO/IEC JTC 1/SC 42" and AI in the title, compare currentStage and publicationDate month to month. www.iso.org itself answers HTTP 403 (int-iso-catalogue), so record links built from the ISO id are tested from another network.', enabled: false, ref: 'api/data/research-2026-12/p3-law-standards/SEARCH-RULES.md', country: 'INT', languages: ['en'] },
  { ...LAW, id: 'int-etsi-newsroom', official: false, tier: 2, name: 'ETSI newsroom: press releases', category: 'standards_body', basis: 'code:standards_body',
    website: 'https://www.etsi.org/newsroom', connector: 'manual', collection: 'manual', access: 'public', licence: null,
    access_note: 'Read by a person (search rule LAW-8): releases on TC SAI deliverables (EN 304 223, TS 104 223 and later); the committee page is int-etsi-sai. Read on 8 Dec 2026.', enabled: false, ref: 'api/data/research-2026-12/p3-law-standards/SEARCH-RULES.md', country: 'INT', languages: ['en'] },
  { ...LAW, id: 'eu-jtc21-blog', official: false, tier: 2, name: 'CEN-CENELEC JTC 21 secretariat: news posts (jtc21.eu)', category: 'standards_body', basis: 'code:standards_body',
    website: 'https://jtc21.eu/jtc21-blog/', connector: 'manual', collection: 'manual', access: 'public', licence: null,
    access_note: 'Read by a person (search rule LAW-8): posts of 14 Oct and 18 Nov 2026 read on 8 Dec 2026 (numbers, titles and status of the European AI standards); the catalogue interface answered HTTP 406. Titles and status only.', enabled: false, ref: 'api/data/research-2026-12/p3-law-standards/SEARCH-RULES.md', country: 'EU', languages: ['en'] },
  { ...LAW, id: 'us-nist-ai-standards-pages', name: 'NIST: AI standards, CAISSI guidelines and related pages', category: 'government', basis: 'code:government',
    website: 'https://www.nist.gov/super-intelligence/super-intelligence-standards', connector: 'manual', collection: 'manual', access: 'public', licence: 'US-Gov-public-information',
    terms_note: 'NIST public information (as for us-nist-ai-rmf).',
    access_note: 'Read by a person (search rule LAW-8): the standards page, www.nist.gov/caissi/guidelines, the zero-drafts page, the agent standards initiative page and the AI security page, current to 9 Nov 2026, read on 8 Dec 2026. Since late 2026 the pages say "Super Intelligence (SI)" and "CAISSI".', enabled: false, ref: 'api/data/research-2026-12/p3-law-standards/SEARCH-RULES.md', country: 'US', languages: ['en'] },
  { ...LAW, id: 'us-nist-nvlpubs-ai', name: 'NIST Technical Series publications: AI series (nvlpubs, PDF)', category: 'government', basis: 'code:government',
    website: 'https://nvlpubs.nist.gov/nistpubs/ai/', connector: 'manual', collection: 'manual', access: 'public', licence: 'US-Gov-public-information',
    terms_note: 'NIST public information (as for us-nist-ai-rmf).',
    access_note: 'Read by a person (search rule LAW-8): the PDFs of NIST AI 100-2, AI 100-5 and the AI 800-2 initial public draft answered on 8 Dec 2026.', enabled: false, ref: 'api/data/research-2026-12/p3-law-standards/SEARCH-RULES.md', country: 'US', languages: ['en'] },
  { ...LAW, id: 'pl-sejm-eli-dziennik-ustaw', name: 'Sejm (Poland): legal acts register, ELI API (Dziennik Ustaw texts)', category: 'gazette', basis: 'code:gazette',
    website: 'https://isap.sejm.gov.pl/', api_url: 'https://api.sejm.gov.pl/eli/acts/search?title=sztucznej%20inteligencji', connector: 'manual', collection: 'manual', access: 'public', licence: null,
    access_note: 'Read by a person (search rule LAW-9): the ELI search for acts titled "sztucznej inteligencji" and the text of Dz.U. 2026 item 1003 answered on 8 Dec 2026.', enabled: false, ref: 'api/data/research-2026-12/p3-law-standards/SEARCH-RULES.md', country: 'PL', languages: ['pl'] },
  { ...LAW, id: 'it-normattiva', name: 'Normattiva (Italy): official portal of Italian legislation in force', category: 'gazette', basis: 'code:gazette',
    website: 'https://www.normattiva.it/', connector: 'manual', collection: 'manual', access: 'public', licence: null,
    access_note: 'Read by a person (search rule LAW-9): the page of Legislative Decree 160/2026 (heading block and chapter titles) answered on 8 Dec 2026.', enabled: false, ref: 'api/data/research-2026-12/p3-law-standards/SEARCH-RULES.md', country: 'IT', languages: ['it'] },
  { ...LAW, id: 'us-id-legislature', name: 'Idaho Legislature: bill status pages and legislation', category: 'parliament', basis: 'code:parliament',
    website: 'https://legislature.idaho.gov/', connector: 'manual', collection: 'manual', access: 'public', licence: null,
    access_note: 'Read by a person (search rule LAW-3): the bill status page of S1297 (2026) answered on 8 Dec 2026; the enacted text is the source for duties and penalties.', enabled: false, ref: 'api/data/research-2026-12/p3-law-standards/SEARCH-RULES.md', country: 'US', languages: ['en'] },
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
  // Phase 3 research, AI Remedy Database batch 1 (7 Dec 2026): official sources of remedy OUTCOMES the research read that were not
  // yet registered. Read by a person in the monthly research run (api/data/research-2026-12/p3-remedy/SEARCH-RULES.md, REM-1..REM-6).
  { ...ACC, id: 'nl-officielebekendmakingen-kamerstukken', name: 'Officiële bekendmakingen (Netherlands): parliamentary papers (Kamerstukken)', category: 'gazette', basis: 'code:gazette',
    website: 'https://zoek.officielebekendmakingen.nl/', connector: 'manual', collection: 'manual', access: 'public', licence: null,
    access_note: 'Read by a person (search rule REM-3): letters to parliament on compensation and recovery schemes; the full PDF answered on 7 Dec 2026.', enabled: false, country: 'NL', languages: ['nl'] },
  { ...ACC, id: 'nl-rijksoverheid-news', name: 'Rijksoverheid (Netherlands): government news', category: 'government', basis: 'code:government',
    website: 'https://www.rijksoverheid.nl/actueel/nieuws', connector: 'html_listing', collection: 'manual', access: 'public', licence: null,
    access_note: 'Read by a person (search rule REM-3); used to find the decision or letter, which is the source.', enabled: false, country: 'NL', languages: ['nl'] },
  { ...ACC, id: 'nl-duo-news', name: 'DUO (Netherlands): news on student finance', category: 'government', basis: 'code:government',
    website: 'https://duo.nl/particulier/home/actueel/', connector: 'html_listing', collection: 'manual', access: 'public', licence: null,
    access_note: 'Read by a person (search rule REM-3): DUO compensation and repayment progress (living-away grant checks).', enabled: false, country: 'NL', languages: ['nl'] },
  { ...ACC, id: 'us-ftc-refunds', name: 'US Federal Trade Commission: refund programmes', category: 'regulator', basis: 'code:regulator',
    website: 'https://www.ftc.gov/enforcement/refunds', connector: 'html_listing', collection: 'manual', access: 'public', licence: null,
    access_note: 'Read by a person (search rule REM-1). ftc.gov refused direct automated requests on 7 Dec 2026; read through the page-reading tool.', enabled: false, country: 'US', languages: ['en'] },
  { ...ACC, id: 'au-fedcourt-judgments', name: 'Federal Court of Australia: judgments and class action orders', category: 'court', basis: 'code:court',
    website: 'https://www.judgments.fedcourt.gov.au/', connector: 'manual', collection: 'manual', access: 'public', licence: null,
    access_note: 'Read by a person (search rule REM-2). Refused automated requests on 7 Dec 2026 (HTTP 403; research-2026-12/BLOCKED.md); not worked around. A person reads the judgment or order on the court\'s own site (search rule REM-2).', enabled: false, country: 'AU', languages: ['en'] },
  // Deep research round 2, AI Remedy Database (8 Dec 2026): official texts of the laws that give a remedy ROUTE (a right to
  // an explanation, a human review or a challenge; a complaint route), read by a person (search rule REM-7). The research did
  // not record the licence or terms of these sites (deep-r2-remedy.md): licence not stated, facts and short quotes only.
  // Switched off for automatic collection until a person has tested each address in the registry.
  { ...ACC, id: 'au-legislation-federal', name: 'Federal Register of Legislation (Australia): Acts as made and compiled', category: 'gazette', basis: 'code:gazette',
    website: 'https://www.legislation.gov.au/', connector: 'manual', collection: 'manual', access: 'public', licence: null,
    access_note: 'Read by a person (search rule REM-7): the authorised PDF of the Privacy and Other Legislation Amendment Act 2024 and the title API answered on 8 Dec 2026.', enabled: false, country: 'AU', languages: ['en'] },
  { ...ACC, id: 'cl-leychile', name: 'Ley Chile (Biblioteca del Congreso Nacional de Chile): consolidated texts of laws (XML and JSON services)', category: 'gazette', basis: 'code:gazette',
    website: 'https://www.bcn.cl/leychile', api_url: 'https://nuevo.leychile.cl/servicios/Navegar/get_norma_json', connector: 'manual', collection: 'manual', access: 'public', licence: null,
    access_note: 'Read by a person (search rule REM-7): Ley 21.719 read through www.leychile.cl (XML) and nuevo.leychile.cl (JSON) on 8 Dec 2026; the www.bcn.cl/leychile page loads its text by script.', enabled: false, country: 'CL', languages: ['es'] },
  { ...ACC, id: 'br-planalto-legislacao', name: 'Presidência da República (Brazil): federal legislation portal (Planalto)', category: 'gazette', basis: 'code:gazette',
    website: 'https://www.planalto.gov.br/ccivil_03/', connector: 'manual', collection: 'manual', access: 'public', licence: null,
    access_note: 'Read by a person (search rule REM-7): the text of the LGPD (Lei nº 13.709/2018) answered on 8 Dec 2026.', enabled: false, country: 'BR', languages: ['pt'] },
  { ...ACC, id: 'za-gov-acts', name: 'South African Government (gov.za): Acts as published in the Government Gazette', category: 'gazette', basis: 'code:gazette',
    website: 'https://www.gov.za/documents/acts', connector: 'manual', collection: 'manual', access: 'public', licence: null,
    access_note: 'Read by a person (search rule REM-7): the gazetted PDF of the Protection of Personal Information Act 4 of 2013 answered on 8 Dec 2026; margin notes print inside sentences, so quotes are shorter passages.', enabled: false, country: 'ZA', languages: ['en'] },
  { ...ACC, id: 'ng-ndpc', name: 'Nigeria Data Protection Commission (NDPC): the Act and regulations', category: 'regulator', basis: 'code:regulator',
    website: 'https://ndpc.gov.ng/', connector: 'manual', collection: 'manual', access: 'public', licence: null,
    access_note: 'Read by a person (search rule REM-7): the gazetted PDF of the Nigeria Data Protection Act 2023 answered on 8 Dec 2026.', enabled: false, country: 'NG', languages: ['en'] },
  { ...ACC, id: 'ch-fedlex', name: 'Fedlex (Switzerland): classified compilation of federal law', category: 'gazette', basis: 'code:gazette',
    website: 'https://www.fedlex.admin.ch/', data_url: 'https://fedlex.data.admin.ch/', connector: 'manual', collection: 'manual', access: 'public', licence: null,
    access_note: 'Read by a person (search rule REM-7): the Federal Act on Data Protection read from the fedlex.data.admin.ch file store on 8 Dec 2026. The English version has no legal force (only German, French and Italian are official).', enabled: false, country: 'CH', languages: ['de', 'fr', 'it', 'en'] },
  { ...ACC, id: 'cn-npc-laws', name: "National People's Congress of the People's Republic of China: texts of laws", category: 'parliament', basis: 'code:parliament',
    website: 'http://www.npc.gov.cn/', connector: 'manual', collection: 'manual', access: 'public', licence: null,
    access_note: 'Read by a person (search rule REM-7): the Personal Information Protection Law answered on 8 Dec 2026; quotes kept in Chinese with an English translation marked "translation: aipolicy".', enabled: false, country: 'CN', languages: ['zh'] },
  { ...ACC, id: 'ar-argentina-normativa', name: 'Argentina.gob.ar: national legislation (updated texts)', category: 'gazette', basis: 'code:gazette',
    website: 'https://www.argentina.gob.ar/normativa', connector: 'manual', collection: 'manual', access: 'public', licence: null,
    access_note: 'Read by a person (search rule REM-7): the updated text of Ley 25.326 answered on 8 Dec 2026 (servicios.infoleg.gob.ar timed out; research-2026-12/BLOCKED.md).', enabled: false, country: 'AR', languages: ['es'] },
  { ...ACC, id: 'mx-diputados-leyes', name: 'Cámara de Diputados (Mexico): federal laws in force (Leyes Federales Vigentes)', category: 'parliament', basis: 'code:parliament',
    website: 'https://www.diputados.gob.mx/LeyesBiblio/index.htm', connector: 'manual', collection: 'manual', access: 'public', licence: null,
    access_note: 'Read by a person (search rule REM-7): the PDF of the federal data protection law (published 20 Mar 2025) answered on 8 Dec 2026.', enabled: false, country: 'MX', languages: ['es'] },
  { ...ACC, id: 'us-mn-revisor', name: 'Minnesota Office of the Revisor of Statutes: statutes', category: 'parliament', basis: 'code:parliament',
    website: 'https://www.revisor.mn.gov/statutes/', connector: 'manual', collection: 'manual', access: 'public', licence: null,
    access_note: 'Read by a person (search rule REM-7): section 325M.14 answered on 8 Dec 2026.', enabled: false, country: 'US', languages: ['en'] },
  { ...ACC, id: 'eu-dsa-out-of-court-dispute-settlement', name: 'European Commission: out-of-court dispute settlement bodies under the Digital Services Act', category: 'government', basis: 'code:government',
    website: 'https://digital-strategy.ec.europa.eu/en/policies/dsa-out-court-dispute-settlement', connector: 'manual', collection: 'manual', access: 'public', licence: null,
    access_note: 'Read by a person (search rule REM-7): the Commission page on certified out-of-court dispute settlement bodies (DSA Article 21) answered on 8 Dec 2026.', enabled: false, country: 'EU', languages: ['en'] },
);

// Phase 3 research, Rules in Practice Tracker batch 1 (7 Dec 2026): official sources of acts of implementation (designations,
// guidelines, implementing acts, plans, reports) the research read that were not yet registered. Read by a person in the
// monthly research run (api/data/research-2026-12/p3-rules-in-practice/SEARCH-RULES.md, RIP-1..RIP-7); switched off for
// automatic collection until a person has tested each address. Linked to the tracker in
// modules/datasets/governance-implementation/sources.ts (with the registered sources it also reads).
const RIP = { datasets: ['governance-implementation'], official: true, tier: 1 as const, ref: 'api/data/research-2026-12/p3-rules-in-practice/SEARCH-RULES.md' };
CODE_SOURCES.push(
  { ...RIP, id: 'us-ca-assembly-privacy-committee', name: 'California State Assembly, Committee on Privacy and Consumer Protection: background papers and hearings', category: 'parliament', basis: 'code:parliament',
    website: 'https://apcp.assembly.ca.gov/', connector: 'manual', collection: 'manual', access: 'public', licence: null,
    access_note: 'Read by a person (search rule RIP-4): oversight background papers report on state duties (SB 53 CalCompute). The bill texts are the source for duties (leginfo, which refused automated requests on 7 Dec 2026).', enabled: false, country: 'US', languages: ['en'] },
  { ...RIP, id: 'us-omb-memoranda', name: 'US Office of Management and Budget: memoranda to agencies', category: 'government', basis: 'code:government',
    website: 'https://www.whitehouse.gov/omb/information-resources/guidance/memoranda/', connector: 'html_listing', collection: 'manual', access: 'public', licence: 'US government work, public domain (17 U.S.C. § 105)',
    access_note: 'Read by a person (search rule RIP-3): AI memoranda and agency deliveries under executive orders.', enabled: false, country: 'US', languages: ['en'] },
  { ...RIP, id: 'gb-govuk-ai-publications', name: 'GOV.UK: publications with "artificial intelligence" in the title (search)', category: 'government', basis: 'code:government',
    website: 'https://www.gov.uk/search/all?keywords=artificial+intelligence&order=updated-newest', connector: 'manual', collection: 'manual', access: 'public', licence: 'Open Government Licence v3.0',
    access_note: 'Read by a person (search rule RIP-5): government responses, regulators\' implementation reports and guidance. Search-based, so "as found", not exhaustive.', enabled: false, country: 'GB', languages: ['en'] },
);

// Phase 3 deep research round 2, Rules in Practice Tracker (8 Dec 2026): official sources the round read that were not yet
// registered (api/data/research-2026-12/p3-rules-in-practice/deep-r2-rules-in-practice.md; search rules RIP-8..RIP-10).
// Read by a person; switched off for automatic collection until a person has tested each address.
CODE_SOURCES.push(
  { ...RIP, id: 'eu-ai-act-service-desk', name: 'European Commission: AI Act Service Desk (timeline, resources, national resources)', category: 'government', basis: 'code:government',
    website: 'https://ai-act-service-desk.ec.europa.eu/en', connector: 'manual', collection: 'manual', access: 'public', licence: null,
    access_note: 'Read by a person (search rule RIP-8): the application timeline, the resources list (pages 1 to 4 read on 8 Dec 2026) and the national resources list of Member States\' authorities.', enabled: false, country: 'EU', languages: ['en'] },
  { ...RIP, id: 'us-doj-ag-memoranda', name: 'US Department of Justice, Office of the Attorney General: memoranda and directives', category: 'government', basis: 'code:government',
    website: 'https://www.justice.gov/ag', connector: 'manual', collection: 'manual', access: 'public', licence: 'US government work, public domain (17 U.S.C. § 105)',
    access_note: 'Read by a person (search rule RIP-3): deliveries by the Attorney General under executive orders (memorandum of 9 January 2026 under EO 14365). Some memoranda are scans; quote only clean passages.', enabled: false, country: 'US', languages: ['en'] },
  { ...RIP, id: 'us-ca-cppa-regulations', name: 'California Privacy Protection Agency: regulations and rule-makings', category: 'regulator', basis: 'code:regulator',
    website: 'https://cppa.ca.gov/regulations/', connector: 'manual', collection: 'manual', access: 'public', licence: null,
    access_note: 'Read by a person (search rule RIP-9): rule-makings on automated decision-making technology and their comment periods (index only read on 8 Dec 2026).', enabled: false, country: 'US', languages: ['en'] },
  { ...RIP, id: 'us-tx-dir-public-sector-ai', name: 'Texas Department of Information Resources: public sector AI pages (AI sandbox programme)', category: 'government', basis: 'code:government',
    website: 'https://dir.texas.gov/public-sector-ai-sandbox-program', connector: 'manual', collection: 'manual', access: 'public', licence: null,
    access_note: 'Read by a person (search rule RIP-9): the agency\'s own account of programmes set up under Government Code § 2054.706 (Senate Bill 1964, 2025). The bill text is the source for the duty.', enabled: false, country: 'US', languages: ['en'] },
  { ...RIP, id: 'us-tx-legislature-online', name: 'Texas Legislature Online: bill texts and history', category: 'parliament', basis: 'code:parliament',
    website: 'https://capitol.texas.gov/', connector: 'manual', collection: 'manual', access: 'public', licence: null,
    access_note: 'Read by a person (search rule RIP-9): enrolled bill texts that set duties on the state (Senate Bill 1964, 89th Legislature, read on 8 Dec 2026).', enabled: false, country: 'US', languages: ['en'] },
);

// ------------------------------------------------------------------ The six intelligence observatories (aipolicy 2.0, WP3.2)
// Free official and primary sources per observatory (docs/OBSERVATORIES.md §6). Each row lists the observatory datasets it
// feeds (the lens ids, so each observatory's Sources tab shows it) and the record dataset it fills (ai-models,
// research-publications). Collected sources are read ONLY inside the monthly cycle (mode B): their collectors are
// registered job types (modules/datasets/ai-models/collect.ts, research-publications/collect.ts) that the monthly update
// queues (jobs/observatories-collect.ts scheduleObservatoryCollection; wiring into the cycle: Phase 4, docs/OBSERVATORIES.md
// §7). Everything else is read by a person. Never paid sources: paid ones are listed as "not collected: paid access".
// Addresses and robots.txt checked with one request each on 30 Nov 2026 through the session proxy. Sources ALREADY in the
// registry (the AI Office, the Japan AI Safety Institute, the OECD AI Incidents Monitor, research institutes, the developers'
// newsrooms …) are not defined again: modules/observatories/sources.ts links them to the observatories.
const OBSV = { ref: 'modules/observatories/sources.ts' };
const LENS = { frontier: 'frontier-ai-observatory', safety: 'ai-safety-observatory', risk: 'ai-risk-observatory', geo: 'ai-geopolitics-observatory', socio: 'ai-socioeconomic-observatory', research: 'ai-research-observatory' } as const;
CODE_SOURCES.push(
  // collected (monthly): research
  { ...OBSV, id: 'int-arxiv-rss', name: 'arXiv listing feeds (RSS) of new submissions: cs.AI, cs.CL, cs.LG, cs.CY', category: 'research', official: false, tier: 4, basis: 'code:research',
    website: 'https://info.arxiv.org/help/rss.html', feed_url: 'https://rss.arxiv.org/rss/cs.AI', datasets: ['research-publications', LENS.research, LENS.safety, LENS.risk, LENS.frontier],
    connector: 'rss', collection: 'automatic', access: 'public', licence: 'CC0-1.0',
    terms_note: 'Descriptive metadata of arXiv e-prints (titles, authors, abstracts) is CC0 under the arXiv API terms of use (read 18 Nov 2026); each paper keeps its own licence (the feed\'s dc:rights). rss.arxiv.org has no robots.txt (HTTP 404, 30 Nov 2026): allowed.',
    access_note: 'Collected once a month inside the monthly update: the day\'s announcements of four categories, filtered by the observatories\' written keyword rules; replacements of earlier versions are skipped. The arXiv API itself is not collected (robots.txt).',
    enabled: true, country: 'INT', languages: ['en'], frequency_hours: 24 * 30,
    config: { categories: ['cs.AI', 'cs.CL', 'cs.LG', 'cs.CY'], max_items: 1500 } },
  // collected (monthly): AI models
  { ...OBSV, id: 'int-huggingface-hub-models', name: 'Hugging Face Hub API: models of the official organisations of AI developers', category: 'other', official: false, tier: 4, basis: 'code:other',
    website: 'https://huggingface.co', api_url: 'https://huggingface.co/api/models', datasets: ['ai-models', LENS.frontier],
    connector: 'api_json', collection: 'automatic', access: 'public', licence: null,
    terms_note: 'Public API, no key (HTTP 200, 30 Nov 2026); robots.txt "Allow: /"; rate limit 500 requests per 5 minutes. Only repository metadata is read (name, dates, task, licence tag); model cards keep their own licences and no text is copied.',
    access_note: 'Collected once a month inside the monthly update: the newest models of a written list of developers\' OFFICIAL organisation accounts (modules/datasets/ai-models/sources.ts); quantised copies and adapters are skipped by written rules. A repository is the developer\'s own publication of open weights; a person checks each candidate against the model card.',
    enabled: true, country: 'INT', languages: ['en'], frequency_hours: 24 * 30, config: { per_org: 5 } },
  // collected (monthly): the AI Research observatory's conference calendar (owner decision of 1 Dec 2026: observatories
  // have their own sources). One source for the official pages of the curated list (modules/datasets/observatory-developments/
  // conferences.ts); each page and its robots.txt checked on 1 Dec 2026; only the dates line is compared, nothing is copied.
  { ...OBSV, id: 'int-observatory-conference-pages', name: 'Official pages of major AI and AI-policy conferences (curated list)', category: 'research', official: false, tier: 3, basis: 'code:research',
    website: 'https://neurips.cc/', datasets: ['observatory-developments', LENS.research], connector: 'html_listing', collection: 'automatic', access: 'public', licence: null,
    terms_note: 'Each official page answered 200 and its robots.txt allows the page (1 Dec 2026). Only the dates line is read and quoted; the pages keep their own terms.',
    access_note: 'Collected once a month inside the monthly update: a conference becomes a candidate only when its official page still shows the dates line checked by a person, word for word.',
    enabled: true, country: 'INT', languages: ['en'], frequency_hours: 24 * 30 },
  // collected (monthly): the step-2 trackers of AI Safety and AI Geopolitics (owner decision of 1 Dec 2026; docs/OBSERVATORIES.md §25–§26).
  // Curated lists of official pages and documents; each page and its robots.txt checked on 1 Dec 2026; only the quoted words are compared.
  { ...OBSV, id: 'int-obs-safety-framework-documents', name: 'Developers\' frontier safety framework documents (curated list)', category: 'company', official: false, tier: 3, basis: 'code:company',
    website: 'https://metr.org/fsp', datasets: ['safety-frameworks', LENS.safety], connector: 'html_listing', collection: 'automatic', access: 'public', licence: null,
    terms_note: 'Each developer\'s own document or page answered 200 and its robots.txt allows it (1 Dec 2026), except those named in frameworks.ts as left out. Only short quotations are kept; the documents keep their own terms. METR\'s list is a lead only.',
    access_note: 'Collected once a month inside the monthly update: a framework version is a candidate only when every quoted word is still in its document; a changed document is noted for a person.',
    enabled: true, country: 'INT', languages: ['en'], frequency_hours: 24 * 30 },
  { ...OBSV, id: 'int-obs-safety-commitment-pages', name: 'Official pages of safety-commitment instruments (curated list: Seoul commitments, US voluntary commitments, EU GPAI Code of Practice)', category: 'government', official: true, tier: 1, basis: 'code:government',
    website: 'https://www.gov.uk/government/publications/frontier-ai-safety-commitments-ai-seoul-summit-2024', datasets: ['safety-commitments', LENS.safety], connector: 'html_listing', collection: 'automatic', access: 'public', licence: null,
    terms_note: 'gov.uk (Open Government Licence v3.0), the archived White House site and the Commission\'s page answered 200 and allow robots (1 Dec 2026). Only the promise, the signatory lines and the date lines are quoted.',
    access_note: 'Collected once a month inside the monthly update: a promise is a candidate only when its words and the developer\'s name are still on the official page.',
    enabled: true, country: 'INT', languages: ['en'], frequency_hours: 24 * 30 },
  { ...OBSV, id: 'int-obs-geopolitics-official-pages', name: 'Official pages of legal thresholds, export controls and public AI investments (curated list)', category: 'government', official: true, tier: 1, basis: 'code:government',
    website: 'https://digital-strategy.ec.europa.eu/en/faqs/general-purpose-ai-models-ai-act-questions-answers', datasets: ['strategic-measures', LENS.geo], connector: 'html_listing', collection: 'automatic', access: 'public', licence: null,
    terms_note: 'Each official page or document answered 200 and its robots.txt allows it (1 Dec 2026); pages that could not be read are listed in curated.ts. Only the quoted words are kept.',
    access_note: 'Collected once a month inside the monthly update: an entry is a candidate only when every quoted word is still on its official page; a changed page is noted for a person.',
    enabled: true, country: 'INT', languages: ['en', 'pt'], frequency_hours: 24 * 30 },
  // registered, read by a person: safety and alignment
  { ...OBSV, id: 'ca-caisi', name: 'Canadian AI Safety Institute (ISED)', category: 'government', official: true, tier: 1, basis: 'code:government',
    website: 'https://ised-isde.canada.ca/site/ised/en/canadian-artificial-intelligence-safety-institute', datasets: [LENS.safety], connector: 'manual', collection: 'manual', access: 'public', licence: null,
    access_note: 'Read by a person; the page answered 200 on 30 Nov 2026 and robots.txt sets only crawl delays.', enabled: false, country: 'CA', languages: ['en', 'fr'] },
  { ...OBSV, id: 'int-ai-safety-report', name: 'International AI Safety Report (the independent report commissioned after the Bletchley summit)', category: 'research', official: false, tier: 3, basis: 'code:research',
    website: 'https://internationalaisafetyreport.org/', datasets: [LENS.safety, LENS.risk], connector: 'manual', collection: 'manual', access: 'public', licence: null,
    terms_note: 'robots.txt allows general agents (30 Nov 2026). No licence statement read yet: linked and cited only.', access_note: 'Read by a person: the report and its interim updates (a research synthesis, not an official decision).',
    enabled: false, country: 'INT', languages: ['en'] },
  // risk
  { ...OBSV, id: 'int-mitre-atlas', name: 'MITRE ATLAS: adversarial threat landscape for AI systems (case studies and techniques)', category: 'other', official: false, tier: 4, basis: 'code:other',
    website: 'https://atlas.mitre.org/', datasets: [LENS.risk], connector: 'manual', collection: 'manual', access: 'public', licence: null,
    terms_note: 'Page answered 200 and no robots.txt (404) on 30 Nov 2026. Licence of the site text not read yet: linked and cited only.',
    access_note: 'Read by a person: a taxonomy of attacks on AI systems (cybersecurity risks); case studies are leads to their own sources.', enabled: false, country: 'US', languages: ['en'] },
  { ...OBSV, id: 'us-cisa-ai', name: 'US Cybersecurity and Infrastructure Security Agency (CISA): artificial intelligence', category: 'government', official: true, tier: 1, basis: 'code:government',
    website: 'https://www.cisa.gov/ai', datasets: [LENS.risk], connector: 'manual', collection: 'none', access: 'not_collected_robots', licence: null,
    access_note: 'not collected automatically: robots.txt answered HTTP 403 to an automated request on 30 Nov 2026 (treated as "everything disallowed"). A person may read CISA guidance on AI and critical infrastructure.', enabled: false, country: 'US', languages: ['en'] },
  { ...OBSV, id: 'eu-enisa', name: 'ENISA (EU Agency for Cybersecurity): publications on AI', category: 'government', official: true, tier: 1, basis: 'code:government',
    website: 'https://www.enisa.europa.eu/publications', datasets: [LENS.risk], connector: 'manual', collection: 'manual', access: 'public', licence: null,
    access_note: 'Read by a person; the earlier topic address answered 404 on 30 Nov 2026 (robots.txt allows the site).', enabled: false, country: 'EU', languages: ['en'] },
  // geopolitics and strategy
  { ...OBSV, id: 'us-federal-register-bis', name: 'US Federal Register API: rules of the Bureau of Industry and Security (export controls on advanced computing and AI)', category: 'gazette', official: true, tier: 1, basis: 'code:gazette',
    website: 'https://www.federalregister.gov/agencies/industry-and-security-bureau', api_url: 'https://www.federalregister.gov/api/v1/documents.json', datasets: ['strategic-measures', LENS.geo], connector: 'api_json', collection: 'automatic', access: 'public', licence: 'US government work, public domain (17 U.S.C. 105)',
    terms_note: 'Checked again on 1 Dec 2026 through the platform client: robots.txt of www.federalregister.gov allows /api/v1/ and the API answered 200 without a key (on 30 Nov 2026 an automated request had been answered 403). The document pages (/documents/…) redirect to unblock.federalregister.gov, which disallows robots: they are linked for readers, never fetched.',
    access_note: 'Collected once a month inside the monthly update (Frontier AI & Commitments Observatory, part "Chips and export controls"): BIS rules found by two written term queries, kept only by the written inclusion rule (modules/datasets/strategic-measures/collect.ts). The quoted words are the Federal Register\'s own abstract.',
    enabled: true, country: 'US', languages: ['en'], frequency_hours: 24 * 30 },
  { ...OBSV, id: 'us-bis', name: 'US Bureau of Industry and Security: press releases and rules', category: 'government', official: true, tier: 1, basis: 'code:government',
    website: 'https://www.bis.gov/', datasets: [LENS.geo], connector: 'manual', collection: 'manual', access: 'public', licence: 'US government work, public domain (17 U.S.C. 105)',
    access_note: 'Read by a person; robots.txt allows the site (30 Nov 2026); the earlier news address answered 404, the listing address is to be set and tested before any automatic collection.', enabled: false, country: 'US', languages: ['en'] },
  { ...OBSV, id: 'eu-chips-act', name: 'European Commission: European Chips Act', category: 'government', official: true, tier: 1, basis: 'code:government',
    website: 'https://digital-strategy.ec.europa.eu/en/policies/european-chips-act', datasets: [LENS.geo], connector: 'manual', collection: 'manual', access: 'public', licence: 'CC-BY-4.0',
    terms_note: 'Commission legal notice: EU-owned content under CC BY 4.0. Page answered 200 on 30 Nov 2026.', access_note: 'Read by a person: semiconductor and compute policy of the EU.', enabled: false, country: 'EU', languages: ['en'] },
  { ...OBSV, id: 'un-ai-governance', name: 'United Nations: Global Digital Compact and the AI governance dialogue', category: 'igo', official: false, tier: 2, basis: 'code:igo',
    website: 'https://www.un.org/global-digital-compact/en', datasets: [LENS.geo], connector: 'manual', collection: 'none', access: 'not_collected_robots', licence: null,
    access_note: 'not collected automatically: the page answered HTTP 403 to an automated request on 30 Nov 2026. A person may read the UN texts on international AI governance.', enabled: false, country: 'INT', languages: ['en'] },
  // Phase 3 research, observatories batch 1 (8 Dec 2026; search rules OBS-1..OBS-8): read by a person, switched off until tested
  { ...OBSV, ref: 'api/data/research-2026-12/p3-observatories/SEARCH-RULES.md', id: 'eu-dsm-consultations', name: 'European Commission (Shaping Europe\'s digital future): consultations', category: 'government', official: true, tier: 1, basis: 'code:government',
    website: 'https://digital-strategy.ec.europa.eu/en/consultations', datasets: [LENS.geo, 'observatory-developments'], connector: 'html_listing', collection: 'manual', access: 'public', licence: 'CC-BY-4.0',
    terms_note: 'Commission legal notice: EU-owned content under CC BY 4.0. The consultation pages answered on 7 Dec 2026.',
    access_note: 'Read by a person (search rule OBS-4): consultations on AI with their opening and closing dates, newest first; closing dates in the next 60 days first.', enabled: false, country: 'EU', languages: ['en'] },
  { ...OBSV, ref: 'api/data/research-2026-12/p3-observatories/SEARCH-RULES.md', id: 'eu-dsm-ai-news', name: 'European Commission (Shaping Europe\'s digital future): news and calls on artificial intelligence', category: 'government', official: true, tier: 1, basis: 'code:government',
    website: 'https://digital-strategy.ec.europa.eu/en/news', datasets: [LENS.geo, LENS.safety, 'observatory-developments'], connector: 'html_listing', collection: 'manual', access: 'public', licence: 'CC-BY-4.0',
    terms_note: 'Commission legal notice: EU-owned content under CC BY 4.0. Pages answered on 7 Dec 2026.',
    access_note: 'Read by a person (search rule OBS-4): AI Act application dates, AI Office calls and workshops (dates as the page states them).', enabled: false, country: 'EU', languages: ['en'] },
  { ...OBSV, ref: 'api/data/research-2026-12/p3-observatories/SEARCH-RULES.md', id: 'gb-govuk-ai-consultations', name: 'GOV.UK: consultations naming artificial intelligence (search, newest first)', category: 'government', official: true, tier: 1, basis: 'code:government',
    website: 'https://www.gov.uk/search/policy-papers-and-consultations?keywords=artificial+intelligence&content_store_document_type=open_consultations&order=updated-newest',
    datasets: [LENS.geo, 'observatory-developments'], connector: 'manual', collection: 'manual', access: 'public', licence: 'OGL-UK-3.0',
    terms_note: 'GOV.UK content is published under the Open Government Licence v3.0 unless stated otherwise.',
    access_note: 'Read by a person (search rule OBS-5); dates and departments confirmed in the GOV.UK content API record (7 Dec 2026).', enabled: false, country: 'GB', languages: ['en'] },
  { ...OBSV, ref: 'api/data/research-2026-12/p3-observatories/SEARCH-RULES.md', id: 'int-pew-ai-topic', name: 'Pew Research Center: artificial intelligence topic page (its own surveys and analyses)', category: 'research', official: false, tier: 2, basis: 'code:research',
    website: 'https://www.pewresearch.org/topic/internet-technology/emerging-technology/artificial-intelligence/', datasets: [LENS.socio, 'observatory-developments', 'public-opinion-ai'], connector: 'manual', collection: 'manual', access: 'public', licence: null,
    terms_note: 'pewresearch.org: robots.txt allows the reports (1 Dec 2026); Pew permits use of its data with attribution. Primary only for Pew\'s own surveys.',
    access_note: 'Read by a person (search rule OBS-7): survey results with fieldwork dates and sample as Pew states them; six of eleven items of Sep-Dec 2026 read on 7 Dec 2026.', enabled: false, country: 'US', languages: ['en'] },
  { ...OBSV, ref: 'api/data/research-2026-12/p3-observatories/SEARCH-RULES.md', id: 'gb-ons-bics-ai', name: 'Office for National Statistics: Business insights and impact on the UK economy (AI use by businesses)', category: 'government', official: true, tier: 1, basis: 'code:government',
    website: 'https://www.ons.gov.uk/businessindustryandtrade/business/businessservices/bulletins/businessinsightsandimpactontheukeconomy/latest', datasets: [LENS.socio, 'observatory-developments'], connector: 'manual', collection: 'manual', access: 'public', licence: 'OGL-UK-3.0',
    terms_note: 'ONS content is published under the Open Government Licence v3.0.',
    access_note: 'Read by a person (search rule OBS-7): the self-reported AI use indicator of the Business Insights and Conditions Survey, each release as published.', enabled: false, country: 'GB', languages: ['en'] },
  // Deep research round 2, Frontier AI & Commitments (8 Dec 2026; search rules OBS-9..OBS-11): developers' own pages read by a
  // person, switched off until tested
  { ...OBSV, ref: 'api/data/research-2026-12/p3-observatories/SEARCH-RULES.md', id: 'us-microsoft-ai-news', name: 'Microsoft AI: news and blog (MAI models)', category: 'company', official: false, tier: 4, basis: 'code:company',
    website: 'https://microsoft.ai/news/', datasets: [LENS.frontier, 'ai-models', 'observatory-developments'], connector: 'manual', collection: 'manual', access: 'public', licence: null,
    terms_note: "Developer's own page; read for facts and short quotes only. Pages answered 200 on 8 Dec 2026.",
    access_note: 'Read by a person (search rule OBS-9): MAI model announcements with their own dates. The address now forwards to microsoft.ai/blog/ (8 Dec 2026); the feed microsoft.ai/feed/ answered an automated-access challenge (HTTP 403).', enabled: false, country: 'US', languages: ['en'] },
  { ...OBSV, ref: 'api/data/research-2026-12/p3-observatories/SEARCH-RULES.md', id: 'us-xai-api-release-notes', name: 'xAI: API release notes (model releases and retirements)', category: 'company', official: false, tier: 4, basis: 'code:company',
    website: 'https://docs.x.ai/docs/release-notes', datasets: [LENS.frontier, 'ai-models', 'observatory-developments'], connector: 'manual', collection: 'manual', access: 'public', licence: null,
    terms_note: "Developer's own documentation; facts and short quotes only. Answered 200 on 8 Dec 2026.",
    access_note: "Read by a person (search rule OBS-10): model releases by month (the year comes from the page's order); forwards to docs.grok.com/developers/release-notes (8 Dec 2026). x.ai/news answered HTTP 403.", enabled: false, country: 'US', languages: ['en'] },
  { ...OBSV, ref: 'api/data/research-2026-12/p3-observatories/SEARCH-RULES.md', id: 'cn-deepseek-api-news', name: 'DeepSeek: API documentation news (model releases and updates)', category: 'company', official: false, tier: 4, basis: 'code:company',
    website: 'https://api-docs.deepseek.com/', datasets: [LENS.frontier, 'ai-models', 'observatory-developments'], connector: 'manual', collection: 'manual', access: 'public', licence: null,
    terms_note: "Developer's own documentation; facts and short quotes only.",
    access_note: "Read by a person (search rule OBS-10): the documentation's News section (pages news/newsYYMMDD, each with its own date). The bare address api-docs.deepseek.com/news answered 404 on 8 Dec 2026; the news pages answered 200.", enabled: false, country: 'CN', languages: ['en'] },
  { ...OBSV, ref: 'api/data/research-2026-12/p3-observatories/SEARCH-RULES.md', id: 'ca-cohere-changelog', name: 'Cohere: developer changelog (models)', category: 'company', official: false, tier: 4, basis: 'code:company',
    website: 'https://docs.cohere.com/changelog', datasets: [LENS.frontier, 'ai-models', 'observatory-developments'], connector: 'manual', collection: 'manual', access: 'public', licence: null,
    terms_note: "Developer's own documentation; facts and short quotes only. Answered 200 on 8 Dec 2026.",
    access_note: 'Read by a person (search rule OBS-10): dated model entries, including fine-tunes (which the significant-release rule keeps out). Forwards to docs.cohere.com/v2/changelog (8 Dec 2026).', enabled: false, country: 'CA', languages: ['en'] },
  { ...OBSV, ref: 'api/data/research-2026-12/p3-observatories/SEARCH-RULES.md', id: 'cn-zai-release-notes', name: 'Z.ai (Zhipu AI): release notes', category: 'company', official: false, tier: 4, basis: 'code:company',
    website: 'https://docs.z.ai/release-notes/new-released', datasets: [LENS.frontier, 'ai-models', 'observatory-developments'], connector: 'manual', collection: 'manual', access: 'public', licence: null,
    terms_note: "Developer's own documentation; facts and short quotes only. Answered 200 on 8 Dec 2026.",
    access_note: 'Read by a person (search rule OBS-10): dated model releases (complete back to 30 Sep 2025 on 8 Dec 2026); weights and licence from the official Hugging Face account zai-org.', enabled: false, country: 'CN', languages: ['en'] },
  { ...OBSV, ref: 'api/data/research-2026-12/p3-observatories/SEARCH-RULES.md', id: 'cn-qwen-github', name: 'Alibaba Qwen: official GitHub repositories (series READMEs and news lines)', category: 'company', official: false, tier: 4, basis: 'code:company',
    website: 'https://github.com/QwenLM', datasets: [LENS.frontier, 'ai-models', 'observatory-developments'], connector: 'manual', collection: 'manual', access: 'public', licence: null,
    terms_note: "Developer's own repositories; facts and short quotes only.",
    access_note: "Read by a person (search rule OBS-10): the news lines of each series README; github.com answered HTTP 403 to a plain request on 8 Dec 2026, the raw README files (raw.githubusercontent.com) answered 200. Dates: the README's own news line, else the Hugging Face repository creation time, shown as such.", enabled: false, country: 'CN', languages: ['en'] },
  { ...OBSV, ref: 'api/data/research-2026-12/p3-observatories/SEARCH-RULES.md', id: 'us-amazon-news', name: 'Amazon: About Amazon newsroom (AI models and compute)', category: 'company', official: false, tier: 4, basis: 'code:company',
    website: 'https://www.aboutamazon.com/news', datasets: [LENS.frontier, 'ai-models', 'observatory-developments'], connector: 'manual', collection: 'manual', access: 'public', licence: null,
    terms_note: "Developer's own newsroom; facts and short quotes only.",
    access_note: 'Read by a person (search rules OBS-9, OBS-11): model announcements (Nova, Ergo), compute (Trainium) and partnerships with their own dates. Answered 200 on 8 Dec 2026.', enabled: false, country: 'US', languages: ['en'] },
  { ...OBSV, ref: 'api/data/research-2026-12/p3-observatories/SEARCH-RULES.md', id: 'us-aws-whats-new', name: "AWS: What's New (product and model availability headlines)", category: 'company', official: false, tier: 4, basis: 'code:company',
    website: 'https://aws.amazon.com/about-aws/whats-new/', datasets: [LENS.frontier, 'ai-models', 'observatory-developments'], connector: 'manual', collection: 'manual', access: 'public', licence: null,
    terms_note: "Developer's own pages; facts and short quotes only.",
    access_note: 'Read by a person (search rule OBS-10): headlines searched for Nova (30 Jun 2023-7 Dec 2026 on 8 Dec 2026); an availability headline is not a release by itself (significant-release rule). Forwards to aws.amazon.com/new/.', enabled: false, country: 'US', languages: ['en'] },
  { ...OBSV, ref: 'api/data/research-2026-12/p3-observatories/SEARCH-RULES.md', id: 'us-meta-newsroom', name: 'Meta: newsroom (about.fb.com), AI posts', category: 'company', official: false, tier: 4, basis: 'code:company',
    website: 'https://about.fb.com/news/', datasets: [LENS.frontier, 'ai-models', 'observatory-developments'], connector: 'manual', collection: 'manual', access: 'public', licence: null,
    terms_note: "Developer's own newsroom; facts and short quotes only. Answered 200 on 8 Dec 2026.",
    access_note: 'Read by a person (search rule OBS-9): model and product announcements with their own dates; the AI feed address answered 404 (7 Dec 2026) and ai.meta.com/blog lists nothing after 27 Jul 2026. Product deployments are not model releases (held).', enabled: false, country: 'US', languages: ['en'] },
  // Deep research round 2, AI Safety & Risk (8 Dec 2026; search rules OBS-12..OBS-14): official pages read by a person,
  // switched off until tested
  { ...OBSV, ref: 'api/data/research-2026-12/p3-observatories/SEARCH-RULES.md', id: 'gb-ncsc-ai', name: 'UK National Cyber Security Centre (NCSC): news, blogs and reports on AI', category: 'government', official: true, tier: 1, basis: 'code:government',
    website: 'https://www.ncsc.gov.uk/', datasets: [LENS.risk, LENS.safety, 'observatory-developments'], connector: 'manual', collection: 'manual', access: 'public', licence: null,
    terms_note: "The public body's own pages; facts and short quotes only (licence statement not read yet). Six pages answered 200 on 8 Dec 2026.",
    access_note: 'Read by a person (search rule OBS-12): the main feed reaches back only to 28 Sep 2026; topic listings load their text by script, so older posts are found through the site\'s own links.', enabled: false, country: 'GB', languages: ['en'] },
  { ...OBSV, ref: 'api/data/research-2026-12/p3-observatories/SEARCH-RULES.md', id: 'us-nist-caissi-research-blog', name: 'NIST CAISSI (formerly CAISI): research blog and news', category: 'government', official: true, tier: 1, basis: 'code:government',
    website: 'https://www.nist.gov/blogs/caissi-research-blog', datasets: [LENS.safety, LENS.risk, 'observatory-developments'], connector: 'manual', collection: 'manual', access: 'public', licence: null,
    terms_note: "The agency's own pages; facts and short quotes only. Pages answered 200 on 8 Dec 2026.",
    access_note: 'Read by a person (search rule OBS-13): research posts and evaluation guidance with their own dates; pages say "CAISSI" and "super intelligence (SI)" since late 2026, earlier posts "CAISI". Evaluations of named models stay with us-nist-caissi-evaluations.', enabled: false, country: 'US', languages: ['en'] },
  // Deep research round 2, AI Policy Pipeline (8 Dec 2026; search rules OBS-15..OBS-17): parliaments, governments and
  // international bodies read by a person, switched off until tested
  { ...OBSV, ref: 'api/data/research-2026-12/p3-observatories/SEARCH-RULES.md', id: 'br-camara-proposicoes', name: 'Câmara dos Deputados (Brazil): bill tracking pages (ficha de tramitação) and open data', category: 'parliament', official: true, tier: 1, basis: 'code:parliament',
    website: 'https://www.camara.leg.br/proposicoesWeb/', datasets: [LENS.geo, 'observatory-developments'], connector: 'manual', collection: 'manual', access: 'public', licence: null,
    terms_note: 'Câmara dos Deputados open data: free reuse with attribution (as recorded by the research, 8 Dec 2026); facts and short quotes only.',
    access_note: 'Read by a person (search rule OBS-15): the tracking page of each bill (stage, committee, dates); the newsroom feed is br-camara-news (Hub). Read on 8 Dec 2026.', enabled: false, country: 'BR', languages: ['pt'] },
  { ...OBSV, ref: 'api/data/research-2026-12/p3-observatories/SEARCH-RULES.md', id: 'lu-chd-dossiers', name: 'Chambre des Députés du Grand-Duché de Luxembourg: legislative dossiers', category: 'parliament', official: true, tier: 1, basis: 'code:parliament',
    website: 'https://www.chd.lu/en/', datasets: [LENS.geo, 'observatory-developments'], connector: 'manual', collection: 'manual', access: 'public', licence: null,
    terms_note: 'Licence not stated on the page; facts and short quotes only (original French quotes kept, translation marked "aipolicy").',
    access_note: 'Read by a person (search rule OBS-15): the dossier page of each bill (deposit, Council of State opinion, committee). Read on 8 Dec 2026.', enabled: false, country: 'LU', languages: ['fr', 'en'] },
  { ...OBSV, ref: 'api/data/research-2026-12/p3-observatories/SEARCH-RULES.md', id: 'no-stortinget-open-data', name: 'Stortinget (Norway): open data service, matters (saker) of the session', category: 'parliament', official: true, tier: 1, basis: 'code:parliament',
    website: 'https://data.stortinget.no/', datasets: [LENS.geo, 'observatory-developments'], connector: 'manual', collection: 'manual', access: 'public', licence: null,
    terms_note: 'Norwegian Licence for Open Government Data (NLOD), as recorded by the research (8 Dec 2026).',
    access_note: 'Read by a person (search rule OBS-15): all matters of session 2026-2027 searched by title; the export gives step codes without labels (the public page loads them by script), so a reading of a code is marked provisional.', enabled: false, country: 'NO', languages: ['no'] },
  { ...OBSV, ref: 'api/data/research-2026-12/p3-observatories/SEARCH-RULES.md', id: 'ca-consulting-with-canadians', name: 'Government of Canada: Consulting with Canadians (list of federal consultations)', category: 'government', official: true, tier: 1, basis: 'code:government',
    website: 'https://www.canada.ca/en/government/system/consultations/consultingcanadians.html', datasets: [LENS.geo, 'observatory-developments'], connector: 'manual', collection: 'manual', access: 'public', licence: null,
    terms_note: 'Government of Canada terms: non-commercial reproduction permitted with attribution; facts and short quotes only.',
    access_note: 'Read by a person (search rule OBS-16): the federal consultation list searched for AI, algorithm, automated (8 Dec 2026); a consultation without a page of its own is shown with this listing as its source.', enabled: false, country: 'CA', languages: ['en', 'fr'] },
  { ...OBSV, ref: 'api/data/research-2026-12/p3-observatories/SEARCH-RULES.md', id: 'au-ag-consultations', name: "Attorney-General's Department (Australia): consultations hub", category: 'government', official: true, tier: 1, basis: 'code:government',
    website: 'https://consultations.ag.gov.au/', datasets: [LENS.geo, 'observatory-developments'], connector: 'manual', collection: 'manual', access: 'public', licence: null,
    terms_note: 'Creative Commons Attribution 4.0 (Australian Government) unless stated otherwise, as recorded by the research; consultation papers may state their own terms.',
    access_note: 'Read by a person (search rule OBS-16): consultations with opening and closing dates and their papers; read on 8 Dec 2026.', enabled: false, country: 'AU', languages: ['en'] },
  { ...OBSV, ref: 'api/data/research-2026-12/p3-observatories/SEARCH-RULES.md', id: 'ke-mict', name: 'Ministry of Information, Communications and the Digital Economy (Kenya): policy documents', category: 'government', official: true, tier: 1, basis: 'code:government',
    website: 'https://ict.go.ke/', datasets: [LENS.geo, 'observatory-developments'], connector: 'manual', collection: 'manual', access: 'public', licence: null,
    terms_note: "Licence not stated; the ministry's own pages, facts and short quotes only.",
    access_note: 'Read by a person (search rule OBS-16): policy and strategy documents with their own dates; read on 8 Dec 2026.', enabled: false, country: 'KE', languages: ['en'] },
  { ...OBSV, ref: 'api/data/research-2026-12/p3-observatories/SEARCH-RULES.md', id: 'vn-most-english', name: 'Ministry of Science and Technology of Viet Nam: English news site', category: 'government', official: true, tier: 1, basis: 'code:government',
    website: 'https://english.mst.gov.vn/', datasets: [LENS.geo, 'observatory-developments'], connector: 'manual', collection: 'manual', access: 'public', licence: null,
    terms_note: "Licence not stated; the ministry's own pages, facts and short quotes only.",
    access_note: 'Read by a person (search rule OBS-16): cooperation agreements and strategies on AI as the ministry reports them; read on 8 Dec 2026.', enabled: false, country: 'VN', languages: ['en'] },
  { ...OBSV, ref: 'api/data/research-2026-12/p3-observatories/SEARCH-RULES.md', id: 'int-un-global-dialogue-ai', name: 'United Nations: Global Dialogue on AI Governance (programme and consultation pages)', category: 'igo', official: false, tier: 2, basis: 'code:igo',
    website: 'https://www.un.org/global-dialogue-ai-governance/en', datasets: [LENS.geo, 'observatory-developments'], connector: 'manual', collection: 'manual', access: 'public', licence: null,
    terms_note: 'United Nations terms of use: reproduction with attribution for non-commercial use; facts and short quotes only. Pages answered 200 on 8 Dec 2026 (the Global Digital Compact page, un-ai-governance, answered 403 on 30 Nov 2026).',
    access_note: 'Read by a person (search rule OBS-17): dates of sessions and consultations as published; programme pages show what was planned, not outcomes.', enabled: false, country: 'INT', languages: ['en'] },
  { ...OBSV, ref: 'api/data/research-2026-12/p3-observatories/SEARCH-RULES.md', id: 'int-itu-media-centre', name: 'International Telecommunication Union: media centre (press releases)', category: 'igo', official: false, tier: 2, basis: 'code:igo',
    website: 'https://www.itu.int/en/mediacentre/', datasets: [LENS.geo, 'observatory-developments'], connector: 'manual', collection: 'manual', access: 'public', licence: null,
    terms_note: 'ITU copyright: short quotation with attribution.',
    access_note: 'Read by a person (search rule OBS-17): conference outcomes and elections with their own dates; AI for Good is itu-aiforgood. Read on 8 Dec 2026.', enabled: false, country: 'INT', languages: ['en'] },
  { ...OBSV, ref: 'api/data/research-2026-12/p3-observatories/SEARCH-RULES.md', id: 'int-apec-ministerial-statements', name: 'Asia-Pacific Economic Cooperation (APEC): ministerial meeting statements', category: 'igo', official: false, tier: 2, basis: 'code:igo',
    website: 'https://www.apec.org/meeting-papers/sectoral-ministerial-meetings', datasets: [LENS.geo, 'observatory-developments'], connector: 'manual', collection: 'manual', access: 'public', licence: null,
    terms_note: 'APEC Secretariat copyright: short quotation with attribution.',
    access_note: 'Read by a person (search rule OBS-17): adopted ministerial statements on digital and AI; read on 8 Dec 2026.', enabled: false, country: 'INT', languages: ['en'] },
  { ...OBSV, ref: 'api/data/research-2026-12/p3-observatories/SEARCH-RULES.md', id: 'int-g20-presidency-site', name: 'G20 presidency website (g20.org; 2026: United States presidency)', category: 'government', official: true, tier: 1, basis: 'code:government',
    website: 'https://g20.org/', datasets: [LENS.geo, 'observatory-developments'], connector: 'manual', collection: 'manual', access: 'public', licence: null,
    terms_note: 'US Government work (public domain) for the 2026 presidency, as recorded by the research; the site changes with each presidency.',
    access_note: 'Read by a person (search rule OBS-17): summit and working-group dates; the AI documents it lists are hosted on www.commerce.gov (HTTP 403 on 8 Dec 2026), so their content is not stated.', enabled: false, country: 'INT', languages: ['en'] },
  // socioeconomic impact
  // step 2 (1 Dec 2026, docs/OBSERVATORIES.md §30): collected monthly for the socioeconomic indicators tracker (its datasets isoc_eb_ai and isoc_ai_iaiu)
  { ...OBSV, id: 'eu-eurostat-isoc-eb-ai', name: 'Eurostat dissemination API: use of artificial intelligence by enterprises (isoc_eb_ai) and individuals (isoc_ai_iaiu), JSON-stat', category: 'government', official: true, tier: 1, basis: 'code:government',
    website: 'https://ec.europa.eu/eurostat/databrowser/view/isoc_eb_ai/default/table', api_url: 'https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/isoc_eb_ai', datasets: [LENS.socio, 'socioeconomic-indicators'], connector: 'api_json', collection: 'automatic', access: 'public', licence: 'CC-BY-4.0',
    terms_note: 'Eurostat data are reusable under CC BY 4.0 (Commission reuse policy). The API answered 200 without a key on 30 Nov 2026 and 1 Dec 2026.',
    access_note: 'Collected once a month inside the monthly update: the series of modules/datasets/socioeconomic/curated.ts EUROSTAT_SERIES, stored as published; each new release is a candidate a person approves. Not a ranking.', enabled: true, country: 'EU', languages: ['en'], frequency_hours: 24 * 30 },
  { ...OBSV, id: 'int-ilo-ai-work', name: 'International Labour Organization: research on AI and the world of work', category: 'igo', official: false, tier: 2, basis: 'code:igo',
    website: 'https://www.ilo.org/artificial-intelligence', datasets: [LENS.socio], connector: 'manual', collection: 'manual', access: 'public', licence: null,
    access_note: 'Read by a person (the address redirects, HTTP 301, 30 Nov 2026; robots.txt allows the site): working papers and reports on AI and employment.', enabled: false, country: 'INT', languages: ['en'] },
  // Deep research round 2, AI & Society (8 Dec 2026; search rules OBS-18..OBS-20): official statistics offices and survey
  // bodies read by a person, switched off until tested. Licence terms were not re-read this round: facts and short quotes only.
  { ...OBSV, ref: 'api/data/research-2026-12/p3-observatories/SEARCH-RULES.md', id: 'gb-ons-ai-articles', name: 'Office for National Statistics: articles, methodologies and opinion bulletins naming artificial intelligence (site search)', category: 'government', official: true, tier: 1, basis: 'code:government',
    website: 'https://www.ons.gov.uk/search?q=artificial%20intelligence', datasets: [LENS.socio, 'observatory-developments'], connector: 'manual', collection: 'manual', access: 'public', licence: null,
    terms_note: 'ONS content is generally reusable under the Open Government Licence; not re-read this round, so facts and short quotes only.',
    access_note: 'Read by a person (search rule OBS-18): Public opinions and social trends bulletins (AI modules), national accounts methodologies (AI thematic account, data centres) and productivity articles; the dated page, never "latest". The business survey bulletins are gb-ons-bics-ai. Read on 8 Dec 2026.', enabled: false, country: 'GB', languages: ['en'] },
  { ...OBSV, ref: 'api/data/research-2026-12/p3-observatories/SEARCH-RULES.md', id: 'us-census-btos', name: 'US Census Bureau: Business Trends and Outlook Survey (BTOS), national data file and AI questions', category: 'government', official: true, tier: 1, basis: 'code:government',
    website: 'https://www.census.gov/hfp/btos/downloads/National.xlsx', datasets: [LENS.socio, 'observatory-developments'], connector: 'manual', collection: 'manual', access: 'public', licence: null,
    terms_note: 'US Government work; not re-read this round, so facts and short quotes only.',
    access_note: 'Read by a person (search rule OBS-19): the national spreadsheet is replaced every two weeks at the same address (record the collection period and the cell read); since Nov 2025 the questionnaire says "Super Intelligence or SI (formerly referred to as Artificial Intelligence or AI)". The AI supplement table and the Census stories are read the same way. Read on 8 Dec 2026.', enabled: false, country: 'US', languages: ['en'] },
  { ...OBSV, ref: 'api/data/research-2026-12/p3-observatories/SEARCH-RULES.md', id: 'de-destatis-ai-enterprises', name: 'Statistisches Bundesamt (Destatis): press releases and tables on AI use in enterprises (ICT survey, code 52911)', category: 'government', official: true, tier: 1, basis: 'code:government',
    website: 'https://www.destatis.de/DE/Themen/Branchen-Unternehmen/Unternehmen/IKT-in-Unternehmen-IKT-Branche/Tabellen/ikti-unternehmen-kuenstliche-intelligenz.html', datasets: [LENS.socio, 'observatory-developments'], connector: 'manual', collection: 'manual', access: 'public', licence: null,
    terms_note: 'Destatis terms not re-read this round; facts and short quotes only (German quotes kept, translation marked "aipolicy").',
    access_note: 'Read by a person (search rule OBS-19): press releases with code 52911 and the AI table; search forms answer 403, topic and press pages are readable (a first request may answer 403, a second with ordinary browser headers 200). Read on 8 Dec 2026.', enabled: false, country: 'DE', languages: ['de'] },
  { ...OBSV, ref: 'api/data/research-2026-12/p3-observatories/SEARCH-RULES.md', id: 'au-abs-business-characteristics', name: 'Australian Bureau of Statistics: Characteristics of Australian Business (technology use, incl. AI)', category: 'government', official: true, tier: 1, basis: 'code:government',
    website: 'https://www.abs.gov.au/statistics/industry/technology-and-innovation/characteristics-australian-business/latest-release', datasets: [LENS.socio, 'observatory-developments'], connector: 'manual', collection: 'manual', access: 'public', licence: null,
    terms_note: 'ABS terms not re-read this round; facts and short quotes only.',
    access_note: 'Read by a person (search rule OBS-19): cite the dated release (e.g. .../2024-25), never "latest-release"; comparison years as the release states them. Read on 8 Dec 2026.', enabled: false, country: 'AU', languages: ['en'] },
  { ...OBSV, ref: 'api/data/research-2026-12/p3-observatories/SEARCH-RULES.md', id: 'us-gallup-ai', name: 'Gallup: artificial intelligence topic page (its own surveys of US adults and workers)', category: 'research', official: false, tier: 2, basis: 'code:research',
    website: 'https://www.gallup.com/topic/artificial-intelligence.aspx', datasets: [LENS.socio, 'observatory-developments'], connector: 'manual', collection: 'manual', access: 'public', licence: null,
    terms_note: 'Commercial survey body; terms not re-read; facts and short quotes only.',
    access_note: 'Read by a person (search rule OBS-20): articles on news.gallup.com and gallup.com/workplace with fieldwork, sample and method as stated; primary only for its own surveys (shown as "reported by a third party", not an official statistic); a question about technology in general is not an AI question (held). Read on 8 Dec 2026.', enabled: false, country: 'US', languages: ['en'] },
  // research
  { ...OBSV, id: 'int-crossref-api', name: 'Crossref REST API (DOI metadata)', category: 'research', official: false, tier: 4, basis: 'code:research',
    website: 'https://www.crossref.org/documentation/retrieve-metadata/rest-api/', api_url: 'https://api.crossref.org/works', datasets: ['research-publications', LENS.research], connector: 'manual', collection: 'manual', access: 'public', licence: null,
    terms_note: 'Free, no key; no robots.txt (404) on 30 Nov 2026. The API answered 429 (rate limited) to one request: to be used gently, for DOI checks only.',
    access_note: 'Read by a person (and planned as a DOI check of publication candidates): the DOI\'s registered metadata confirms a publication\'s venue and date.', enabled: false, country: 'INT', languages: ['en'] },
  { ...OBSV, id: 'int-dblp', name: 'dblp computer science bibliography (search API)', category: 'research', official: false, tier: 4, basis: 'code:research',
    website: 'https://dblp.org/', api_url: 'https://dblp.org/search/publ/api', datasets: ['research-publications', LENS.research], connector: 'manual', collection: 'manual', access: 'public', licence: 'CC0-1.0',
    terms_note: 'dblp data is released under CC0 (dblp.org). The search API answered HTTP 500 to one request on 30 Nov 2026.', access_note: 'Read by a person: conference papers (venue and year) in computer science.',
    enabled: false, country: 'DE', languages: ['en'] },
  { ...OBSV, id: 'int-epoch-ai-data', name: 'Epoch AI: data on notable AI models (compilation)', category: 'research', official: false, tier: 3, basis: 'code:research',
    website: 'https://epoch.ai/data', datasets: ['ai-models', LENS.frontier], connector: 'manual', collection: 'none', access: 'not_collected_scope', licence: null,
    access_note: 'Listed for reference only: a third-party compilation. An AI model record cites the developer\'s own model card or announcement, so the compilation is a lead for a person, never a source of a record.', enabled: false, country: 'US', languages: ['en'] },
  { ...OBSV, id: 'int-semantic-scholar-api', name: 'Semantic Scholar Academic Graph API', category: 'research', official: false, tier: 4, basis: 'code:research',
    website: 'https://www.semanticscholar.org/product/api', api_url: 'https://api.semanticscholar.org/graph/v1/paper/search', datasets: ['research-publications', LENS.research], connector: 'manual', collection: 'none', access: 'not_collected_terms', licence: null,
    access_note: 'not collected: use is under the API licence agreement, which has not been accepted by the owner; the API answered 429 to one unauthenticated request on 30 Nov 2026. OpenAlex (CC0) is used instead.', enabled: false, country: 'US', languages: ['en'] },
  { ...OBSV, id: 'int-ssrn', name: 'SSRN working papers', category: 'research', official: false, tier: 4, basis: 'code:research',
    website: 'https://www.ssrn.com/', datasets: [LENS.research, LENS.socio], connector: 'manual', collection: 'none', access: 'not_collected_robots', licence: null,
    access_note: 'not collected automatically: the site answered HTTP 403 to an automated request on 30 Nov 2026. A person may cite a working paper found there; OpenAlex indexes many of them.', enabled: false, country: 'INT', languages: ['en'] },
  // paid: never collected
  { ...OBSV, id: 'int-commercial-model-intelligence', name: 'Commercial AI model intelligence and benchmark databases (subscription)', category: 'company', official: false, tier: 4, basis: 'code:company',
    website: null, datasets: ['ai-models', LENS.frontier], connector: 'manual', collection: 'none', access: 'not_collected_paid',
    access_note: 'not collected: paid access. Subscription model trackers and paid benchmark leaderboards are never bought or used; AI model records cite the developers\' own free publications.', enabled: false, country: 'INT' },
  { ...OBSV, id: 'int-commercial-citation-indexes', name: 'Commercial citation indexes (subscription bibliographic databases)', category: 'company', official: false, tier: 4, basis: 'code:company',
    website: null, datasets: ['research-publications', LENS.research], connector: 'manual', collection: 'none', access: 'not_collected_paid',
    access_note: 'not collected: paid access. Subscription citation databases are never bought or used; OpenAlex (CC0) and arXiv (CC0 metadata) are used instead.', enabled: false, country: 'INT' },
);

// step 2 (1 Dec 2026): the sources of the AI Risk Intelligence and AI Socioeconomic Impact trackers (docs/OBSERVATORIES.md §29–§30)
CODE_SOURCES.push(...RISK_CODE_SOURCES, ...SOCIO_CODE_SOURCES);

// ------------------------------------------------------------------ when the licences above were checked
// The date each section (and its doc) records for the one request that read the publisher's licence statement. A source
// listed here with `licence: null` was checked and states no licence (it stays restricted for quotations); a source not
// listed has no recorded check (the OECD indexes, the GDELT families, the law-monitor feeds, pages that could not be
// read). The sync writes the date to src_sources.licence_checked_on (docs/SOURCE-REGISTRY.md §11).
const LICENCE_CHECKED_ON: Record<string, string[]> = {
  // docs/ENFORCEMENT.md §3, docs/IMPACT-ASSESSMENTS.md §3, docs/EVALUATIONS.md §3 (18 Nov 2026)
  '2026-11-18': ['gb-cma-cases-api',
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
