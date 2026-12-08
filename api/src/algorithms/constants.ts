// Global Algorithm Register: codes, plain-English labels and the column list shared by the import, the public API
// (/v1/algorithms) and the Excel export. The codes are those of the data specification (research SPEC.md); the labels
// are ours and only describe the code. Nothing here classifies a system.
export const BASELINE_SNAPSHOT = '2026-11';

type Labels = Record<string, string>;

/** "Kind of record": what sort of source an entry comes from. Decided per source, never per row. */
export const KINDS: Record<string, { label: string; workbook: string; definition: string }> = {
  official_register: { label: 'Official register entry', workbook: 'Official register entry',
    definition: 'An entry in a register or inventory kept by the public body itself or by its government.' },
  research_compilation: { label: 'Research compilation', workbook: 'Research compilation (European Commission JRC)',
    definition: 'A case collected by a public research body from public material (the European Commission Joint Research Centre\'s Public Sector Tech Watch). It overlaps with official registers and is included for breadth, not for counting.' },
  commercial_ai_category: { label: 'Category of commercial AI use', workbook: 'Category of commercial AI use (not one system)',
    definition: 'A category of off-the-shelf commercial AI that an agency reports using, as published in the United States federal inventory. It is not one system.' },
  oversight_compendium: { label: 'Oversight-body compendium', workbook: 'Oversight-body compendium (official)',
    definition: 'A system listed in a compendium published by an official oversight body (for example an ombudsman), from what agencies reported to it.' },
  academic_repository: { label: 'Academic open repository', workbook: 'Academic open repository',
    definition: 'A system described in an openly licensed repository kept by a university research group.' },
  non_official_open_database: { label: 'Non-official open database', workbook: 'Non-official open database',
    definition: 'A system listed in an openly licensed database kept by a civil-society observatory, not by the public body.' },
  official_survey: { label: 'Official survey', workbook: 'Official survey of court AI projects',
    definition: 'A project reported in an official survey (for example a national council\'s survey of AI projects in courts).' },
};
/** Kind by source id, for the sources whose entries are in the register: every such source not listed is an official
 *  register (build/build_workbook.py TIERS + build/tiers.json). A source that is only listed, with no entry taken from
 *  it, has no kind of record: the public list of sources gives none (routes/algorithms.ts sourceItem). */
const SOURCE_KINDS: Record<string, string> = {
  'eu-jrc-pstw': 'research_compilation',
  'fr-odap-inventaire': 'non_official_open_database',
  'us-federal-ai-inventory-2025-cots': 'commercial_ai_category',
  'cl-goblab-algoritmos-publicos': 'academic_repository',
  'au-nsw-ombudsman-adm-compendium': 'oversight_compendium',
  'us-ky-lrc-ai-report': 'oversight_compendium',   // Kentucky LRC staff inventory (deep research round 2, 8 Dec 2026)
  'br-cnj-pesquisa-ia-2024': 'official_survey',
};
export const kindOf = (sourceId: string) => SOURCE_KINDS[sourceId] ?? 'official_register';

export const LEVELS: Labels = { national: 'National', regional: 'Regional (state, province, region)', local: 'Local (city, municipality)', supranational: 'Supranational', other_public: 'Other public body' };
export const STATUSES: Labels = { in_use: 'In use', in_development: 'In development', pilot: 'Pilot', planned: 'Planned', decommissioned: 'Ended', not_stated: 'Not stated' };
export const BODY_TYPES: Labels = { ministry_or_department: 'Ministry or department', agency_or_regulator: 'Agency or regulator', municipality: 'Municipality', regional_government: 'Regional government',
  police_or_justice: 'Police or justice', health_body: 'Health body', education_body: 'Education body', social_security_body: 'Social security body', tax_or_customs: 'Tax or customs', other: 'Other' };
export const DEVELOPER_TYPES: Labels = { in_house: 'In-house', external: 'External supplier', mixed: 'In-house and external', not_stated: 'Not stated' };
export const YES_NO: Labels = { yes: 'Yes', no: 'No', not_stated: 'Not stated' };
export const POLICY_AREAS: Labels = {
  social_benefits: 'Social benefits', employment: 'Employment', tax_and_revenue: 'Tax and revenue', policing_and_security: 'Policing and security', justice_and_courts: 'Justice and courts',
  migration_and_borders: 'Migration and borders', health: 'Health', education: 'Education', transport_and_mobility: 'Transport and mobility', environment_and_energy: 'Environment and energy',
  housing_and_planning: 'Housing and planning', public_services_and_customer_contact: 'Public services and customer contact', internal_administration: 'Internal administration', defence: 'Defence',
  agriculture_and_food: 'Agriculture and food', economy_and_business: 'Economy and business', culture_and_archives: 'Culture and archives', statistics_and_research: 'Statistics and research',
  other: 'Other', not_coded: 'Not coded',
};
export const FUNCTIONS: Labels = {
  eligibility_or_entitlement_decision: 'Eligibility or entitlement decision', risk_scoring_or_fraud_detection: 'Risk scoring or fraud detection', prioritisation_or_triage: 'Prioritisation or triage',
  prediction_or_forecasting: 'Prediction or forecasting', classification_or_detection: 'Classification or detection', matching_or_allocation: 'Matching or allocation',
  chatbot_or_virtual_assistant: 'Chatbot or virtual assistant', text_generation_or_summarisation: 'Text generation or summarisation', translation_or_transcription: 'Translation or transcription',
  image_or_video_analysis: 'Image or video analysis', search_or_information_retrieval: 'Search or information retrieval', process_automation: 'Process automation', other: 'Other', not_coded: 'Not coded',
};
export const TECHNOLOGIES: Labels = {
  rule_based: 'Rule-based', machine_learning: 'Machine learning', generative_ai: 'Generative AI', computer_vision: 'Computer vision', natural_language_processing: 'Natural language processing',
  robotic_process_automation: 'Robotic process automation', statistical_model: 'Statistical model', mixed: 'Mixed (rules and learning)', not_stated: 'Not stated',
};
export const AUTOMATION_LEVELS: Labels = {
  fully_automated_decision: 'Fully automated', human_decides_with_support: 'A person decides, with support from the system', no_decision_about_individuals: 'No decision about individuals', not_stated: 'Not stated',
};
export const BASES: Labels = { source_field: 'Mapped from the source\'s own category', rule: 'Keyword rule on the source text', not_coded: 'Not coded',
  extracted: 'Extracted from a structured source field', human_confirmed: 'Confirmed by a person',
  // Public basis of a withheld value (migration 205): policy area, function and role in decisions from a keyword rule are not shown until a person checks them.
  not_checked: 'Keyword rule, not yet checked by a person: not shown' };
export const CHANGE_TYPES: Labels = { new: 'New', changed: 'Changed', withdrawn: 'Withdrawn' };
const REFRESH_MODES: Labels = { automatic: 'Downloaded again automatically each month', manual: 'Carried forward; updated by hand', none: 'Not in the register' };
const AUTOMATION_FEASIBILITY: Labels = { high: 'Stable file or API', medium: 'Structured web pages', low: 'PDF or manual' };
const titled = (code: string) => { const s = code.replace(/_/g, ' '); return s.charAt(0).toUpperCase() + s.slice(1); };
export const labelOf = (map: Labels, code: string | null | undefined) => (code == null || code === '' ? null : map[code] ?? titled(code));
export const kindLabel = (code: string | null | undefined) => (code ? KINDS[code]?.label ?? titled(code) : null);

/** The enums the public API publishes under /meta (code → label), keyed as in the contract. */
export const ENUMS: Record<string, Labels> = {
  status: STATUSES, level: LEVELS, policy_area: POLICY_AREAS, function: FUNCTIONS, technology: TECHNOLOGIES, automation_level: AUTOMATION_LEVELS,
  public_body_type: BODY_TYPES, developer_type: DEVELOPER_TYPES, impact_assessment: YES_NO, personal_data: YES_NO, basis: BASES, change: CHANGE_TYPES,
  refresh_mode: REFRESH_MODES, automation_feasibility: AUTOMATION_FEASIBILITY,
};

/** Language names for the codes that occur (ISO 639-1). */
const langNames = new Intl.DisplayNames(['en'], { type: 'language' });
export const languageName = (code: string | null | undefined) => { if (!code) return null; try { return langNames.of(code) ?? code; } catch { return code; } };

// Country names as used in the Excel deliverable (build_workbook.py); anything else from the runtime's ISO 3166 data.
const COUNTRY_NAMES: Record<string, string> = { EU: 'European Union (institutions)', GB: 'United Kingdom', UK: 'United Kingdom', US: 'United States', CZ: 'Czechia', KR: 'South Korea', TR: 'Türkiye',
  HK: 'Hong Kong', VA: 'Holy See', BA: 'Bosnia and Herzegovina', XK: 'Kosovo', MD: 'Moldova', TW: 'Taiwan' };
const regionNames = new Intl.DisplayNames(['en'], { type: 'region' });
export function countryName(code: string | null | undefined): string {
  if (!code) return '';
  if (COUNTRY_NAMES[code]) return COUNTRY_NAMES[code]!;
  try { return regionNames.of(code) ?? code; } catch { return code; }
}

/** The fields of one register row, in the order of the data specification. */
export const SPEC_FIELDS = ['source_id', 'source_record_id', 'entry_url', 'retrieved_at', 'source_updated', 'jurisdiction', 'level', 'subnational_unit', 'public_body', 'public_body_type',
  'name_original', 'name_en', 'language', 'description_original', 'src_category', 'src_status', 'status', 'start_date', 'end_date', 'developer', 'developer_type', 'src_risk_label',
  'impact_assessment', 'impact_assessment_detail', 'personal_data', 'human_oversight_original', 'legal_basis_original', 'contact_original',
  'policy_area', 'policy_area_basis', 'function', 'function_basis', 'technology', 'technology_basis', 'automation_level', 'automation_basis', 'notes'] as const;
export type SpecField = (typeof SPEC_FIELDS)[number];
/** Fields compared from one month to the next. The retrieval time always changes and is not a change of the entry. */
export const DIFF_FIELDS: SpecField[] = SPEC_FIELDS.filter((f) => !['source_id', 'source_record_id', 'retrieved_at'].includes(f));

export const FIELD_LABELS: Record<string, string> = {
  id: 'Register ID', kind: 'Kind of record', jurisdiction: 'Country code', country: 'Country', level: 'Level of government', subnational_unit: 'State / region / city',
  public_body: 'Public body', public_body_type: 'Type of body', name_original: 'System name (as published)', name_en: 'English name (if the source gives one)', language: 'Language',
  description_original: 'Description (as published)', status: 'Status', src_status: 'Status (source wording)', start_date: 'In use since', end_date: 'Ended',
  policy_area: 'Policy area (derived)', policy_area_basis: 'Policy area: basis', function: 'What it does (derived)', function_basis: 'Function: basis',
  technology: 'Technology (derived)', technology_basis: 'Technology: basis', automation_level: 'Role in decisions', automation_basis: 'Role: basis',
  src_category: 'Category (source wording)', src_risk_label: 'Risk / impact label (source wording)', impact_assessment: 'Impact assessment', impact_assessment_detail: 'Impact assessment: detail',
  personal_data: 'Personal data', human_oversight_original: 'Human oversight (as published)', legal_basis_original: 'Legal basis (as published)', developer: 'Developer / supplier', developer_type: 'Developed',
  contact_original: 'Contact (organisation)', source_name: 'Source register', source_id: 'Source ID', source_record_id: 'ID in source', entry_url: 'Link to the entry',
  source_updated: 'Source last updated', retrieved_at: 'Retrieved (UTC)', possible_duplicate_of: 'Possibly the same system as', notes: 'Notes',
  first_published: 'First published in the register (source date)', first_seen: 'First seen (snapshot)', last_seen: 'Last seen (snapshot)', withdrawn_at: 'Withdrawn from the source',
};
/** Register sheet / CSV export columns: [field, width]. Same order as the Excel deliverable, plus the three tracking columns. */
export const EXPORT_COLUMNS: [string, number][] = [
  ['id', 15], ['kind', 24], ['jurisdiction', 9], ['country', 18], ['level', 14], ['subnational_unit', 20], ['public_body', 34], ['public_body_type', 20], ['name_original', 40], ['name_en', 32],
  ['language', 8], ['description_original', 70], ['status', 15], ['src_status', 20], ['start_date', 12], ['end_date', 12], ['policy_area', 24], ['policy_area_basis', 12], ['function', 28], ['function_basis', 12],
  ['technology', 22], ['technology_basis', 12], ['automation_level', 26], ['automation_basis', 12], ['src_category', 26], ['src_risk_label', 26], ['impact_assessment', 12], ['impact_assessment_detail', 36],
  ['personal_data', 11], ['human_oversight_original', 44], ['legal_basis_original', 36], ['developer', 26], ['developer_type', 12], ['contact_original', 26], ['source_name', 34], ['source_id', 22],
  ['source_record_id', 18], ['entry_url', 46], ['source_updated', 14], ['retrieved_at', 18], ['possible_duplicate_of', 16], ['notes', 36], ['first_seen', 10], ['last_seen', 10], ['withdrawn_at', 14],
];

/** What is done to the source's names and descriptions (methodology, codebook, Excel "Read me"; owner, 24 Nov 2026: "make it exact"). */
export const DESCRIPTION_RULE = 'From the register\'s own fields, in the original language; nothing is translated. Where a register describes a system in several fields, they are joined into one description, usually each under a label naming the field. Formatting such as HTML tags is removed. Descriptions longer than about 4,000 characters are cut; the cut is marked in the text or in the notes.';
/** Policy area, function and role in decisions from a keyword rule are withheld (owner, 24 Nov 2026; migration 205). */
export const WITHHELD_RULE = 'A code assigned only by a keyword rule is not published until a person has checked it: the cell is empty and the basis reads not_checked.';
/** The codebook, as in the Excel deliverable: column, meaning, kind (source / mapped / derived / provenance / ours). */
export const CODEBOOK: [string, string, string][] = [
  ['Register ID', 'Our identifier for the row. It is derived from the source and the entry\'s id in that source, so it stays the same from one monthly snapshot to the next.', 'ours'],
  ['Kind of record', 'What sort of source the row comes from: an official register entry, a research compilation, a category of commercial AI use, an oversight-body compendium, an academic repository, a non-official open database or an official survey. Decided per source.', 'ours'],
  ['Country code / Country', 'ISO 3166-1 alpha-2 code of the country of the public body; EU for EU institutions.', 'source'],
  ['Level of government', 'national, regional, local, supranational, other_public.', 'source'],
  ['Public body', 'The body that uses or owns the system, as the source writes it.', 'source'],
  ['Type of body', 'Filled only where it follows from a source field; otherwise empty.', 'derived'],
  ['System name / Description', DESCRIPTION_RULE, 'source'],
  ['English name', 'Only where the source itself provides an English version.', 'source'],
  ['Status', 'in_use, in_development, pilot, decommissioned, planned, not_stated; mapped from the source wording shown next to it.', 'mapped'],
  ['In use since / Ended', 'As stated by the source.', 'source'],
  ['Policy area (derived)', `One of 19 areas. Basis source_field = mapped from the source\'s own category; human_confirmed = confirmed by a person; not_coded = no rule fired. ${WITHHELD_RULE}`, 'derived'],
  ['What it does (derived)', `Function of the system, from the source\'s own task label (source_field) or confirmed by a person (human_confirmed). ${WITHHELD_RULE}`, 'derived'],
  ['Technology (derived)', 'rule_based, machine_learning, generative_ai, computer_vision, natural_language_processing, robotic_process_automation, statistical_model, mixed, not_stated.', 'derived'],
  ['Role in decisions', `Only from explicit source statements: fully_automated_decision, human_decides_with_support, no_decision_about_individuals, not_stated. Shown where the source has a field for it (source_field) or a person has confirmed it (human_confirmed). ${WITHHELD_RULE}`, 'derived'],
  ['Risk / impact label', 'The source\'s own classification, verbatim (for example a Canadian impact level or a US "rights-impacting" flag). Labels from different sources are not comparable.', 'source'],
  ['Impact assessment / Personal data', 'yes or no only where the source has an explicit field; otherwise not_stated.', 'source'],
  ['Human oversight / Legal basis', 'The source\'s own text.', 'source'],
  ['Developer / Developed', 'Supplier as written; in_house, external, mixed or not_stated.', 'source'],
  ['Contact', 'Organisational contact only. Personal names and personal e-mail addresses are removed.', 'source'],
  ['Link to the entry', 'The entry\'s page in the official source, or the file it was taken from.', 'provenance'],
  ['Source last updated / Retrieved', 'The source\'s own date for the entry, and when we retrieved it (UTC).', 'provenance'],
  ['Possibly the same system as', 'Another row with the same country, body and name from a different source. A flag for review; nothing was merged.', 'ours'],
  ['First seen / Last seen', 'The monthly snapshot in which the row first appeared, and the latest snapshot in which its source still listed it.', 'ours'],
  ['Withdrawn from the source', 'The date on which a monthly update no longer found the entry in its source. The row is kept, never deleted.', 'ours'],
];
