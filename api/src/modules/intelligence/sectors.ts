// Sector profiles (M5.5; brief §9). Each database codes sectors in its own vocabulary; this table of correspondences says,
// openly and in full, which code of which database is counted under which profile sector. It is published with every
// sector response (`crosswalk`) so a reader can check every count. A code is counted under one sector only. Codes that
// name no sector (other, not stated, not coded, general-purpose, cross-sector) are counted under none ("no sector").
//
// The profile sectors follow the brief's list (health, welfare, employment, education, migration, policing and justice,
// finance, insurance, housing, public administration, transport, defence where evidenced, others); where a database has a
// sector the list does not name, it is kept as its own sector rather than folded into another.
export interface SectorDef { code: string; label: string; codes: Record<string, string[]>; note?: string }

/** Labels of the source codes, copied from each database's own vocabulary (incidents/constants.ts SECTORS, algorithms/constants.ts
 *  POLICY_AREAS, intel_sectors, the observatories' SECTOR lists) so the crosswalk shows them as each database names them. */
export const SOURCE_LABELS: Record<string, Record<string, string>> = {
  'incident-map': {
    social_benefits: 'Social benefits', employment: 'Employment', tax_and_revenue: 'Tax and revenue', policing_and_security: 'Policing and security', justice_and_courts: 'Justice and courts',
    migration_and_borders: 'Migration and borders', health: 'Health', education: 'Education', transport_and_mobility: 'Transport and mobility', housing_and_planning: 'Housing and planning',
    finance_credit_insurance: 'Finance, credit and insurance', consumer_and_platforms: 'Consumer services and platforms', media_and_information: 'Media and information', public_services: 'Public services', other: 'Other',
  },
  'algorithm-register': {
    social_benefits: 'Social benefits', employment: 'Employment', tax_and_revenue: 'Tax and revenue', policing_and_security: 'Policing and security', justice_and_courts: 'Justice and courts',
    migration_and_borders: 'Migration and borders', health: 'Health', education: 'Education', transport_and_mobility: 'Transport and mobility', environment_and_energy: 'Environment and energy',
    housing_and_planning: 'Housing and planning', public_services_and_customer_contact: 'Public services and customer contact', internal_administration: 'Internal administration', defence: 'Defence',
    agriculture_and_food: 'Agriculture and food', economy_and_business: 'Economy and business', culture_and_archives: 'Culture and archives', statistics_and_research: 'Statistics and research',
    other: 'Other', not_coded: 'Not coded',
  },
  'law-and-standards': {
    public_administration: 'Public administration', social_protection: 'Social protection and welfare services', employment: 'Employment and labour markets', healthcare: 'Healthcare', education: 'Education',
    finance: 'Finance and banking', criminal_justice: 'Criminal justice', policing: 'Policing and surveillance', migration: 'Immigration and border management', defence: 'Defence and national security',
    agriculture: 'Agriculture', energy_climate: 'Energy and climate', transport: 'Transportation', media: 'Media and information', elections: 'Elections and democracy', consumer: 'Consumer protection',
    data_protection: 'Data protection and privacy',
  },
  observatories: {
    health: 'Health', welfare: 'Welfare and social services', employment: 'Employment', education: 'Education', migration: 'Migration and borders', policing_justice: 'Policing and justice',
    finance: 'Public finance (Accountability: finance and credit)', tax: 'Tax and customs', insurance: 'Insurance', housing: 'Housing', public_administration: 'Public administration', transport: 'Transport',
    defence: 'Defence', research: 'Research', online_platforms: 'Online platforms', general_purpose: 'General-purpose (not one sector)', cross_sector: 'Not one sector', other: 'Other', not_stated: 'Not stated',
  },
};

const OBS = (c: string) => ({ 'impact-assessments': [c], procurement: [c], evaluations: [c], 'standards-implementation': [c], accountability: [c] });

export const SECTORS: SectorDef[] = ([
  { code: 'health', label: 'Health', codes: { 'incident-map': ['health'], 'algorithm-register': ['health'], 'law-and-standards': ['healthcare'], ...OBS('health') } },
  { code: 'welfare', label: 'Welfare and social protection', codes: { 'incident-map': ['social_benefits'], 'algorithm-register': ['social_benefits'], 'law-and-standards': ['social_protection'], ...OBS('welfare') } },
  { code: 'employment', label: 'Employment', codes: { 'incident-map': ['employment'], 'algorithm-register': ['employment'], 'law-and-standards': ['employment'], ...OBS('employment') } },
  { code: 'education', label: 'Education', codes: { 'incident-map': ['education'], 'algorithm-register': ['education'], 'law-and-standards': ['education'], ...OBS('education') } },
  { code: 'migration', label: 'Migration and borders', codes: { 'incident-map': ['migration_and_borders'], 'algorithm-register': ['migration_and_borders'], 'law-and-standards': ['migration'], ...OBS('migration') } },
  { code: 'policing_justice', label: 'Policing and justice', codes: { 'incident-map': ['policing_and_security', 'justice_and_courts'], 'algorithm-register': ['policing_and_security', 'justice_and_courts'], 'law-and-standards': ['policing', 'criminal_justice'], ...OBS('policing_justice') } },
  { code: 'finance', label: 'Finance', codes: { 'incident-map': ['finance_credit_insurance'], 'law-and-standards': ['finance'], ...OBS('finance') },
    note: 'The Incident Map codes finance, credit and insurance together; those cases are counted here and not under Insurance. In the observatories this code means public finance (Accountability: finance and credit).' },
  { code: 'insurance', label: 'Insurance', codes: OBS('insurance') },
  { code: 'tax', label: 'Tax and revenue', codes: { 'incident-map': ['tax_and_revenue'], 'algorithm-register': ['tax_and_revenue'], ...OBS('tax') } },
  { code: 'housing', label: 'Housing', codes: { 'incident-map': ['housing_and_planning'], 'algorithm-register': ['housing_and_planning'], ...OBS('housing') } },
  { code: 'public_administration', label: 'Public administration and services', codes: { 'incident-map': ['public_services'], 'algorithm-register': ['internal_administration', 'public_services_and_customer_contact'], 'law-and-standards': ['public_administration'], ...OBS('public_administration') } },
  { code: 'transport', label: 'Transport', codes: { 'incident-map': ['transport_and_mobility'], 'algorithm-register': ['transport_and_mobility'], 'law-and-standards': ['transport'], ...OBS('transport') } },
  { code: 'defence', label: 'Defence', codes: { 'algorithm-register': ['defence'], 'law-and-standards': ['defence'], ...OBS('defence') } },
  { code: 'research', label: 'Research and statistics', codes: { 'algorithm-register': ['statistics_and_research'], ...OBS('research') } },
  { code: 'consumer_platforms', label: 'Consumer services and online platforms', codes: { 'incident-map': ['consumer_and_platforms'], 'law-and-standards': ['consumer'], accountability: ['online_platforms'] } },
  { code: 'media', label: 'Media and information', codes: { 'incident-map': ['media_and_information'], 'law-and-standards': ['media'] } },
  { code: 'elections', label: 'Elections and democracy', codes: { 'law-and-standards': ['elections'] } },
  { code: 'data_protection', label: 'Data protection and privacy', codes: { 'law-and-standards': ['data_protection'] } },
  { code: 'environment_energy', label: 'Environment and energy', codes: { 'algorithm-register': ['environment_and_energy'], 'law-and-standards': ['energy_climate'] } },
  { code: 'agriculture', label: 'Agriculture and food', codes: { 'algorithm-register': ['agriculture_and_food'], 'law-and-standards': ['agriculture'] } },
  { code: 'economy', label: 'Economy and business', codes: { 'algorithm-register': ['economy_and_business'] } },
  { code: 'culture', label: 'Culture and archives', codes: { 'algorithm-register': ['culture_and_archives'] } },
] as SectorDef[]).sort((a, b) => a.label.localeCompare(b.label, 'en'));

export const sectorOf = (code: string) => SECTORS.find((s) => s.code === code);

/** The crosswalk as published: per sector, per database, its codes with each database's own label. Ordered by sector name. */
export function crosswalk(datasetIds: string[]) {
  return SECTORS.map((s) => ({
    code: s.code, label: s.label, note: s.note ?? null,
    codes: datasetIds.filter((d) => s.codes[d]?.length).map((d) => ({ dataset: d, codes: s.codes[d]!.map((c) => ({ code: c, label: (SOURCE_LABELS[d] ?? SOURCE_LABELS.observatories)![c] ?? c })) })),
  }));
}
