// Sources of the AI Accountability & Remedy Observatory (M3.22). Free public sources only (owner's rule, 18 Nov 2026);
// official publishers first. New ones are defined in modules/sources/code-sources.ts (registered by sources-sync); the data
// protection authorities already in the registry (from the newsroom and the Enforcement tracker) are linked here.
//   collect: true   read by the observatory's own step (legal texts of the EU Publications Office, legal-text.ts) when an
//                   administrator runs "prepare"; candidates only;
//   collect: false  read through the seeds (institution pages listed below, Law & Standards records) or by a person.
// Every address below was checked with ONE request through the session proxy on 23 Nov 2026 (status, page title, licence
// statement); the results are in docs/ACCOUNTABILITY-REMEDY.md §3.
import type { Db } from '../../../db.js';

export interface AccountabilitySource { id: string; role: 'official' | 'discovery' | 'secondary'; collect: boolean; note?: string }
export const ACCOUNTABILITY_SOURCES: AccountabilitySource[] = [
  // official legal texts (EU Publications Office, Cellar): read by the legal-text step
  { id: 'eu-publications-cellar-legal-texts', role: 'official', collect: true, note: 'official texts of EU regulations (XHTML) by CELEX number; the written list of provisions in sources.ts; EU reuse policy (Decision 2011/833/EU)' },
  // data protection authorities already registered: their complaint pages (institution seed)
  { id: 'uk-ico', role: 'official', collect: false, note: 'complaint page read through the institution seed (OGL v3.0)' },
  { id: 'fr-cnil', role: 'official', collect: false, note: 'complaint page read through the institution seed (texts CC BY-ND 4.0 FR)' },
  { id: 'it-garante', role: 'official', collect: false, note: 'complaint page read through the institution seed (no licence stated on the page: linked and cited)' },
  { id: 'de-bfdi', role: 'official', collect: false, note: 'guidance page on complaints read through the institution seed (© BfDI: linked and cited)' },
  { id: 'ke-odpc', role: 'official', collect: false, note: 'complaint page read through the institution seed (all rights reserved: linked and cited)' },
  { id: 'ca-opc', role: 'official', collect: false, note: 'complaint page not reached from the sandbox (no answer, 23 Nov 2026): read by a person' },
  { id: 'ie-dpc', role: 'official', collect: false, note: 'complaint page address not found (HTTP 404, 23 Nov 2026): read by a person' },
  { id: 'edps', role: 'official', collect: false, note: 'complaint page refused the automated request (HTTP 403, 23 Nov 2026): read by a person' },
  // new institution pages (code-sources.ts)
  { id: 'nl-ap-complaints', role: 'official', collect: false, note: 'complaint page read through the institution seed' },
  { id: 'eu-ombudsman-complaints', role: 'official', collect: false, note: 'complaint page (rendered by a script) read through the institution seed' },
  { id: 'gb-phso-complaints', role: 'official', collect: false, note: 'complaint page read through the institution seed' },
  { id: 'nl-nationale-ombudsman-complaints', role: 'official', collect: false, note: 'complaint page read through the institution seed' },
  { id: 'fr-defenseur-des-droits', role: 'official', collect: false, note: 'request-for-help page read through the institution seed' },
  { id: 'nl-college-rechten-mens', role: 'official', collect: false, note: 'reporting form page read through the institution seed' },
  // read by a person / not collected
  { id: 'int-coe-treaty-office', role: 'official', collect: false, note: 'Council of Europe Framework Convention (CETS 225): automated requests refused (HTTP 403, 23 Nov 2026); read by a person' },
  // Phase 3 research, AI Remedy Database batch 1 (7 Dec 2026): sources of remedy outcomes, read in the monthly research run
  // (api/data/research-2026-12/p3-remedy/SEARCH-RULES.md, REM-1..REM-6); new ones are defined in code-sources.ts
  { id: 'nl-officielebekendmakingen-kamerstukken', role: 'official', collect: false, note: 'letters to parliament on compensation schemes (REM-3)' },
  { id: 'nl-rijksoverheid-news', role: 'discovery', collect: false, note: 'government news, to find the decision or letter (REM-3)' },
  { id: 'nl-duo-news', role: 'official', collect: false, note: 'DUO compensation and repayment progress (REM-3)' },
  { id: 'us-ftc-refunds', role: 'official', collect: false, note: 'FTC refund programmes (REM-1)' },
  { id: 'au-fedcourt-judgments', role: 'official', collect: false, note: 'class action settlements and judgments; refused automated requests on 7 Dec 2026 (HTTP 403) (REM-2)' },
  { id: 'us-ftc-press', role: 'official', collect: false, note: 'FTC orders with redress, refunds and deletion of data (REM-1)' },
  { id: 'us-ftc-cases-proceedings', role: 'official', collect: false, note: 'whether a proposed FTC order was entered by the court (REM-1)' },
  { id: 'us-eeoc-newsroom', role: 'official', collect: false, note: 'EEOC settlements and consent decrees (REM-2)' },
  { id: 'uk-ico-enforcement', role: 'official', collect: false, note: 'ICO enforcement notices that order a practice to stop or data to be deleted (REM-4)' },
  { id: 'im-se-imy', role: 'official', collect: false, note: 'IMY decisions recording a withdrawn system (REM-4)' },
  { id: 'int-commercial-legal-databases', role: 'secondary', collect: false, note: 'not collected: paid access' },
  // Deep research round 2, AI Remedy Database (8 Dec 2026): official texts and pages of remedy ROUTES (search rule REM-7);
  // new ones are defined in code-sources.ts, the others were already registered (Law & Standards, Where to turn, the Register)
  { id: 'au-legislation-federal', role: 'official', collect: false, note: 'Australian Acts as made (Privacy Act amendments, APP 1.7 to 1.9) (REM-7)' },
  { id: 'cl-leychile', role: 'official', collect: false, note: 'Chilean laws, consolidated text (Ley 21.719) (REM-7)' },
  { id: 'br-planalto-legislacao', role: 'official', collect: false, note: 'Brazilian federal laws (LGPD Art. 20) (REM-7)' },
  { id: 'za-gov-acts', role: 'official', collect: false, note: 'South African Acts as gazetted (POPIA) (REM-7)' },
  { id: 'ng-ndpc', role: 'official', collect: false, note: 'Nigeria Data Protection Act 2023 (REM-7)' },
  { id: 'ch-fedlex', role: 'official', collect: false, note: 'Swiss federal law (FADP Art. 21); the English version has no legal force (REM-7)' },
  { id: 'cn-npc-laws', role: 'official', collect: false, note: 'Chinese laws (PIPL Art. 24) (REM-7)' },
  { id: 'ar-argentina-normativa', role: 'official', collect: false, note: 'Argentine national laws, updated text (Ley 25.326) (REM-7)' },
  { id: 'mx-diputados-leyes', role: 'official', collect: false, note: 'Mexican federal laws in force (data protection law of 2025) (REM-7)' },
  { id: 'us-mn-revisor', role: 'official', collect: false, note: 'Minnesota statutes (325M.14) (REM-7)' },
  { id: 'us-co-general-assembly', role: 'official', collect: false, note: 'Colorado bill pages and session laws (SB26-189) (REM-7)' },
  { id: 'eu-dsa-out-of-court-dispute-settlement', role: 'official', collect: false, note: 'certified out-of-court dispute settlement bodies, DSA Article 21 (REM-7)' },
  { id: 'gb-legislation-ukpga-feed', role: 'official', collect: false, note: 'UK legislation (UK GDPR Art. 22C, DPA 2018 s. 164A) on legislation.gov.uk (REM-7)' },
  { id: 'ca-qc-legisquebec', role: 'official', collect: false, note: 'Quebec laws (public-sector access and privacy act, s. 65.2) (REM-7)' },
  { id: 'uy-impo-normativa', role: 'official', collect: false, note: 'Uruguayan laws (Ley 18.331 Art. 16) (REM-7)' },
  { id: 'za-inforegulator', role: 'official', collect: false, note: 'Information Regulator (South Africa) complaint page (REM-7)' },
  { id: 'p2-wtt-www-edps-europa-eu-data-protection-our-role-supervisor-compl', role: 'official', collect: false, note: 'EDPS data protection complaint page (Regulation (EU) 2018/1725 Art. 63) (REM-7)' },
  { id: 'p2-wtt-www-edps-europa-eu-our-work-our-role-under-ai-act-complaints', role: 'official', collect: false, note: 'EDPS complaint page under the AI Act (Art. 85) (REM-7)' },
  { id: 'nz-algorithm-charter-other-agencies', role: 'official', collect: false, note: 'Algorithm Charter for Aotearoa New Zealand on data.govt.nz (a voluntary commitment, no legal basis) (REM-7)' },
];

/** An official page of an institution that documents a complaint or help route (checked with one request on 23 Nov 2026). */
export interface InstitutionPage {
  key: string; country: string; institution: string; kind: string; type: string; url: string; title: string; language: string; sourceId: string;
  /** Other names the institution goes by (folded comparison; the link rules). */
  aliases: string[]; host: string; licence: string; note?: string;
}
const CHECKED = '2026-11-23';
export const PAGES_CHECKED_ON = CHECKED;
export const INSTITUTION_PAGES: InstitutionPage[] = [
  { key: 'gb-ico-complaint', country: 'GB', institution: 'Information Commissioner’s Office', kind: 'data_protection_authority', type: 'administrative_complaint', url: 'https://ico.org.uk/make-a-complaint/',
    title: 'Make a complaint | ICO', language: 'en', sourceId: 'uk-ico', aliases: ['Information Commissioner’s Office', "Information Commissioner's Office", 'ICO', 'Information Commissioner'], host: 'ico.org.uk', licence: 'OGL-UK-3.0' },
  { key: 'fr-cnil-complaint', country: 'FR', institution: 'Commission nationale de l’informatique et des libertés (CNIL)', kind: 'data_protection_authority', type: 'administrative_complaint', url: 'https://www.cnil.fr/fr/plaintes',
    title: 'Plaintes | CNIL', language: 'fr', sourceId: 'fr-cnil', aliases: ['CNIL', 'Commission nationale de l’informatique et des libertés', "Commission nationale de l'informatique et des libertés"], host: 'cnil.fr', licence: 'CC-BY-ND-4.0-FR (texts)' },
  { key: 'it-garante-complaint', country: 'IT', institution: 'Garante per la protezione dei dati personali', kind: 'data_protection_authority', type: 'administrative_complaint',
    url: 'https://www.garanteprivacy.it/diritti/come-agire-per-tutelare-i-tuoi-dati-personali/reclamo', title: 'Reclami - Garante Privacy', language: 'it', sourceId: 'it-garante',
    aliases: ['Garante per la protezione dei dati personali', 'Garante privacy', 'Garante', 'Italian data protection authority'], host: 'garanteprivacy.it', licence: 'not stated' },
  { key: 'nl-ap-complaint', country: 'NL', institution: 'Autoriteit Persoonsgegevens', kind: 'data_protection_authority', type: 'administrative_complaint', url: 'https://www.autoriteitpersoonsgegevens.nl/een-tip-of-klacht-indienen-bij-de-ap',
    title: 'Een tip of klacht indienen bij de AP | Autoriteit Persoonsgegevens', language: 'nl', sourceId: 'nl-ap-complaints', aliases: ['Autoriteit Persoonsgegevens', 'Dutch data protection authority', 'Dutch DPA'], host: 'autoriteitpersoonsgegevens.nl',
    licence: 'copyright AP; own use including copying permitted on conditions (copyright page)' },
  { key: 'de-bfdi-complaint', country: 'DE', institution: 'Bundesbeauftragte für den Datenschutz und die Informationsfreiheit (BfDI)', kind: 'data_protection_authority', type: 'administrative_complaint',
    url: 'https://www.bfdi.bund.de/DE/Buerger/Inhalte/Allgemein/Datenschutz/BeschwerdeBeiDatenschutzbehoereden.html', title: 'BfDI - Basiswissen zum Datenschutz - Beschwerde über Datenschutzverstöße bei den Aufsichtsbehörden',
    language: 'de', sourceId: 'de-bfdi', aliases: ['BfDI', 'Bundesbeauftragte für den Datenschutz und die Informationsfreiheit', 'Federal Data Protection Commissioner'], host: 'bfdi.bund.de', licence: '© BfDI (not stated)',
    note: 'A guidance page on complaints to the data protection authorities (it also explains which authority is competent).' },
  { key: 'ke-odpc-complaint', country: 'KE', institution: 'Office of the Data Protection Commissioner (ODPC)', kind: 'data_protection_authority', type: 'administrative_complaint', url: 'https://www.odpc.go.ke/file-a-complaint/',
    title: 'File a Complaint - Office of the Data Protection Commissioner (ODPC)', language: 'en', sourceId: 'ke-odpc', aliases: ['Office of the Data Protection Commissioner', 'ODPC'], host: 'odpc.go.ke', licence: 'all rights reserved' },
  { key: 'eu-ombudsman-complaint', country: 'EU', institution: 'European Ombudsman', kind: 'ombuds', type: 'ombuds_complaint', url: 'https://www.ombudsman.europa.eu/en/make-a-complaint',
    title: 'European Ombudsman — Make a complaint', language: 'en', sourceId: 'eu-ombudsman-complaints', aliases: ['European Ombudsman'], host: 'ombudsman.europa.eu', licence: 'not checked',
    note: 'The page is rendered by a script: the address answered, its text was not read automatically.' },
  { key: 'gb-phso-complaint', country: 'GB', institution: 'Parliamentary and Health Service Ombudsman', kind: 'ombuds', type: 'ombuds_complaint', url: 'https://www.ombudsman.org.uk/making-complaint',
    title: 'Making a complaint | Public Service Ombudsman', language: 'en', sourceId: 'gb-phso-complaints', aliases: ['Parliamentary and Health Service Ombudsman', 'PHSO', 'Public Service Ombudsman'], host: 'ombudsman.org.uk', licence: 'all rights reserved' },
  { key: 'nl-nationale-ombudsman-complaint', country: 'NL', institution: 'Nationale ombudsman', kind: 'ombuds', type: 'ombuds_complaint', url: 'https://www.nationaleombudsman.nl/klacht-indienen/uw-klacht',
    title: 'Uw klacht | Nationale ombudsman', language: 'nl', sourceId: 'nl-nationale-ombudsman-complaints', aliases: ['Nationale ombudsman', 'National Ombudsman of the Netherlands'], host: 'nationaleombudsman.nl', licence: 'not stated' },
  { key: 'fr-defenseur-des-droits-help', country: 'FR', institution: 'Défenseur des droits', kind: 'ombuds', type: 'ombuds_complaint', url: 'https://www.defenseurdesdroits.fr/demander-de-laide-au-defenseur-des-droits-146',
    title: 'Demander de l’aide au Défenseur des droits | Défenseur des Droits', language: 'fr', sourceId: 'fr-defenseur-des-droits', aliases: ['Défenseur des droits', 'Defender of Rights', 'Defenseur des droits'], host: 'defenseurdesdroits.fr',
    licence: 'public information freely reusable (legal notice, French code des relations entre le public et l’administration)', note: 'The Défenseur des droits is the French ombuds institution and also handles discrimination.' },
  { key: 'nl-college-rechten-mens-report', country: 'NL', institution: 'College voor de Rechten van de Mens', kind: 'equality_body', type: 'equality_body_complaint', url: 'https://klachtenformulier.mensenrechten.nl/meldformulier',
    title: 'Signaal doorgeven | College voor de Rechten van de Mens', language: 'nl', sourceId: 'nl-college-rechten-mens', aliases: ['College voor de Rechten van de Mens', 'Netherlands Institute for Human Rights'], host: 'mensenrechten.nl',
    licence: 'reuse permitted unless stated otherwise (copyright page)', note: 'The page is a form to pass on a report ("signaal"); a request for a ruling may be a separate route — confirm the kind.' },
];

/** One provision of an official legal text that provides a mechanism (written list; the text is read from the official document). */
export interface LegalProvision { celex: string; instrument: string; eli: string; article: number; paragraphs?: number[]; type: string; institutionKind: string; country: string }
const AI_ACT = { celex: '32024R1689', instrument: 'Regulation (EU) 2024/1689 (Artificial Intelligence Act)', eli: 'https://eur-lex.europa.eu/eli/reg/2024/1689/oj', country: 'EU' };
const GDPR = { celex: '32016R0679', instrument: 'Regulation (EU) 2016/679 (General Data Protection Regulation)', eli: 'https://eur-lex.europa.eu/eli/reg/2016/679/oj', country: 'EU' };
export const LEGAL_PROVISIONS: LegalProvision[] = [
  // Whether and from when each article applies (AI Act Art. 113, later amendments) is not inferred: a person records it with its source.
  { ...AI_ACT, article: 85, type: 'administrative_complaint', institutionKind: 'ai_or_market_surveillance_authority' },
  { ...AI_ACT, article: 86, type: 'right_to_explanation', institutionKind: 'deploying_organisation' },
  { ...AI_ACT, article: 26, paragraphs: [11], type: 'information_notice', institutionKind: 'deploying_organisation' },
  { ...AI_ACT, article: 50, paragraphs: [1], type: 'transparency_obligation', institutionKind: 'not_named' },
  { ...GDPR, article: 15, paragraphs: [1], type: 'access_to_information', institutionKind: 'deploying_organisation' },
  { ...GDPR, article: 21, paragraphs: [1], type: 'contest_or_object', institutionKind: 'deploying_organisation' },
  { ...GDPR, article: 22, paragraphs: [1, 3], type: 'human_review', institutionKind: 'deploying_organisation' },
  { ...GDPR, article: 77, paragraphs: [1], type: 'administrative_complaint', institutionKind: 'data_protection_authority' },
  { ...GDPR, article: 78, paragraphs: [1], type: 'judicial_remedy', institutionKind: 'court_or_tribunal' },
  { ...GDPR, article: 79, paragraphs: [1], type: 'judicial_remedy', institutionKind: 'court_or_tribunal' },
  { ...GDPR, article: 82, paragraphs: [1], type: 'compensation', institutionKind: 'court_or_tribunal' },
];
export const cellarUrl = (celex: string) => `https://publications.europa.eu/resource/celex/${celex}`;

/** Link the observatory's sources that exist in the registry (idempotent; a person's later change of `collect` is kept). */
export async function linkAccountabilitySources(db: Db, by = 'accountability sources') {
  let linked = 0;
  const missing: string[] = [];
  for (const s of ACCOUNTABILITY_SOURCES) {
    const r = await db.query(`INSERT INTO obs_dataset_sources (dataset, source_id, role, collect, keywords, note, added_by) SELECT 'accountability', id, $2, $3, '{}'::text[], $4, $5 FROM src_sources WHERE id = $1
      ON CONFLICT (dataset, source_id) DO NOTHING RETURNING source_id`, [s.id, s.role, s.collect, s.note ?? null, by]);
    if (r.rows.length) linked++;
    else if (!(await db.query(`SELECT 1 FROM src_sources WHERE id = $1`, [s.id])).rows.length) missing.push(s.id);
  }
  await db.query(`UPDATE src_sources s SET datasets = ARRAY(SELECT DISTINCT x FROM unnest(s.datasets || ARRAY['accountability']) x ORDER BY 1)
    WHERE s.id IN (SELECT source_id FROM obs_dataset_sources WHERE dataset = 'accountability') AND NOT ('accountability' = ANY(s.datasets))`);
  const total = Number((await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM obs_dataset_sources WHERE dataset = 'accountability'`)).rows[0]!.n);
  return { linked, total, missing };
}
