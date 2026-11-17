// Canada: (a) Government of Canada AI Register (open.canada.ca, CSV, Open Government Licence – Canada);
// (b) Québec: Portrait public des utilisations de l'IA dans l'administration publique québécoise (Données Québec, CC BY 4.0).
// Field mappings: research north_america/collect_canada.py (register) and collect_quebec.py. Both use the portal's
// CKAN description of the dataset to find the file and its last-modified date.
import type { Adapter, AdapterContext } from './types.js';
import { Row, newRow, csvRecords, utf8, clean, clip, cleanContactNA, codeDerivedNA, isoSeconds, strip, hid, normDate } from './common.js';

async function ckanPackage(ctx: AdapterContext, api: string): Promise<{ pkg: any; raw: Buffer; url: string }> {
  const res = await ctx.get(api, { accept: 'application/json' });
  const j = JSON.parse(res.data.toString('utf8'));
  if (!j.success || !j.result) throw new Error('the open-data portal did not return the dataset description');
  return { pkg: j.result, raw: res.data, url: res.url };
}

// ---------------------------------------------------------------- Government of Canada AI Register
const REG_ID = 'fcbc0200-79ba-4fa4-94a6-00e32facea6b';
const GC_STATUS: Record<string, string> = { 'in production': 'in_use', 'in development': 'in_development', retired: 'decommissioned' };
const GC_DEV: Record<string, string> = { 'government of canada': 'in_house', vendor: 'external' };   // "Open source" and "Other" are not mapped

export function mapGcRegister(records: Record<string, string>[], pkg: any, res: any, retrieved: string): Row[] {
  const out: Row[] = [];
  for (const r of records) {
    const g = (k: string) => clean(r[k]);
    const notes = ['Source is bilingual (EN/FR columns); English text stored, French text available in the source file.'];
    const st = g('ai_system_status_en'), stc = GC_STATUS[(st ?? '').toLowerCase()] ?? 'not_stated', sd = g('status_date');
    if (st && st.toLowerCase() === 'in development') notes.push('Source status "In development" includes pilot and proof-of-concept projects (data dictionary).');
    if (sd && stc === 'in_development') notes.push(`Status date (calendar year the system entered its current status): ${sd}.`);
    const dv = g('developed_by_en'), vend = g('vendor_information');
    const developer = vend || (dv && dv.toLowerCase() === 'government of canada' ? 'in-house (Government of Canada)' : null) || dv;
    if (dv && vend) notes.push(`Developed by (source): ${dv}.`);
    const [desc, tr] = clip([['Description', g('description_ai_system_en')], ['Capabilities', g('ai_system_capabilities_en')], ['Data sources', g('data_sources_en')], ['Expected or actual results', g('ai_system_results_en')]]
      .filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`).join('\n') || null);
    if (tr) notes.push('description_original truncated to 4,000 characters.');
    if (g('ai_system_primary_users_en')) notes.push(`Primary users (source): ${g('ai_system_primary_users_en')}.`);
    if (g('notification_ai')) notes.push(`Users notified that they are interacting with an AI system (source): ${g('notification_ai')}.`);
    if (g('personal_information_banks_en')) notes.push(`Personal Information Banks (source): ${g('personal_information_banks_en')}.`);
    const id = strip(r.ai_register_id ?? ''), name = strip(r.name_ai_system_en ?? '');
    const pi = g('involves_personal_information') ?? '';
    const e = newRow({ source_id: 'ca-gc-ai-register', source_record_id: id, entry_url: `https://open.canada.ca/data/en/dataset/${REG_ID}/resource/${res.id}#ai_register_id=${id}`, retrieved_at: retrieved,
      source_updated: String(res.last_modified || pkg.metadata_modified || '').slice(0, 10) || null, jurisdiction: 'CA', level: 'national', public_body: strip(r.government_organization ?? ''), public_body_type: null,
      name_original: name, name_en: name, language: 'en', description_original: desc, src_category: null, src_status: st, status: stc, start_date: stc === 'in_use' ? sd : null, end_date: stc === 'decommissioned' ? sd : null,
      developer, developer_type: GC_DEV[(dv ?? '').toLowerCase()] ?? 'not_stated', personal_data: pi === 'Y' ? 'yes' : pi === 'N' ? 'no' : 'not_stated', contact_original: cleanContactNA(pkg.maintainer_email) });
    codeDerivedNA(e, [r.name_ai_system_en, g('description_ai_system_en'), g('ai_system_capabilities_en'), g('ai_system_results_en')].filter(Boolean).join(' \n '));
    e.notes = notes.join(' ');
    out.push(e);
  }
  return out;
}

export const caGcRegister: Adapter = {
  name: 'Government of Canada AI Register',
  sources: ['ca-gc-ai-register'],
  async run(ctx) {
    const { pkg, raw, url } = await ckanPackage(ctx, `https://open.canada.ca/data/api/3/action/package_show?id=${REG_ID}`);
    const res = (pkg.resources ?? []).find((r: any) => r.format === 'CSV');
    if (!res?.url) throw new Error('the dataset has no CSV file');
    const file = await ctx.get(res.url, { accept: 'text/csv,text/plain' });
    const records = csvRecords(utf8(file.data));
    return { rows: { 'ca-gc-ai-register': mapGcRegister(records, pkg, res, isoSeconds(ctx.now)) }, entriesInSource: { 'ca-gc-ai-register': records.length },
      raw: [{ name: 'package_show.json', url, data: raw }, { name: 'gc_ai_register.csv', url: file.url, data: file.data }] };
  },
};

// ---------------------------------------------------------------- Québec
const QC_PACKAGE = 'portrait-public-des-utilisations-de-l-ia-dans-l-administration-publique-quebecoise';
// The register holds the 2026 portrait. A later annual file is a new publication with its own numbering: it is not
// taken automatically (see docs/ALGORITHM-REGISTER.md, "Monthly refresh").
const QC_RESOURCE = '302dc7b6-f1c5-48bb-b05b-7b45ed964b2d';
const QC_FILE_URL = `https://www.donneesquebec.ca/recherche/dataset/1c9131d2-ab2a-4513-9a46-945b2bc96e1b/resource/${QC_RESOURCE}/download/portrait_public_utilisations_ia_gouvernement_quebec_2026.csv`;
// Portefeuille (the source's ministerial portfolio) → policy area, basis source_field. null: no matching code, the keyword rule decides.
const PORTFOLIO: Record<string, string | null> = {
  'santé québec': 'health', 'santé et services sociaux': 'health', "régie de l'assurance maladie du québec": 'health', "réseau de l'enseignement supérieur": 'education', "réseau de l'éducation": 'education',
  'éducation': 'education', 'enseignement supérieur': 'education', 'ressources naturelles et forêts': 'environment_and_energy',
  'environnement, lutte contre les changements climatiques, faune et parcs': 'environment_and_energy', 'agence du revenu du québec': 'tax_and_revenue', finances: 'tax_and_revenue',
  'transports et mobilité durable': 'transport_and_mobility', "société de l'assurance automobile du québec": 'transport_and_mobility', justice: 'justice_and_courts', 'sécurité intérieure': 'policing_and_security',
  'sûreté du québec': 'policing_and_security', 'culture et communications': 'culture_and_archives', 'langue française': 'culture_and_archives',
  "commission des normes, de l'équité, de la santé et de la sécurité du travail": 'employment', travail: 'employment', 'emploi et solidarité sociale': 'social_benefits', 'retraite québec': 'social_benefits',
  famille: 'social_benefits', 'agriculture, pêcheries et alimentation': 'agriculture_and_food', 'économie, innovation et énergie': 'economy_and_business', tourisme: 'economy_and_business',
  'affaires municipales et habitation': 'housing_and_planning', 'conseil du trésor et administration gouvernementale': 'internal_administration', 'cybersécurité et numérique': 'internal_administration',
  'conseil exécutif': null, 'relations internationales et francophonie': null };
// Catégorie (source) → function, basis source_field (definitions in the dataset description). null: the keyword rule decides.
const CATEGORY_FUNCTION: Record<string, string | null> = {
  'modélisation prédictive': 'prediction_or_forecasting', 'analyse et synthèse de texte': 'text_generation_or_summarisation', 'interaction conversationnelle': 'chatbot_or_virtual_assistant',
  'automatisation intelligente de processus': 'process_automation', 'création de contenu': 'text_generation_or_summarisation', 'vision par ordinateur': 'image_or_video_analysis',
  'traduction et traitement linguistique': 'translation_or_transcription', 'détection d’anomalies ou de fraude': 'risk_scoring_or_fraud_detection',
  'aide à la décision': null, 'analyse et exploitation de données': null, 'autre catégorie d’usage de l’ia': null, 'décision automatisée': null };
const CATEGORY_TECH: Record<string, string> = { 'vision par ordinateur': 'computer_vision', 'création de contenu': 'generative_ai' };
const QC_STATUS: Record<string, string> = { 'solution en production ou en exploitation': 'in_use', 'développement de la solution': 'in_development' };
function qcBodyType(port: string, org: string): string | null {
  const p = port.toLowerCase();
  if (p === 'santé québec' || p === "régie de l'assurance maladie du québec") return 'health_body';
  if (p === "réseau de l'enseignement supérieur" || p === "réseau de l'éducation") return 'education_body';
  if (p === 'agence du revenu du québec') return 'tax_or_customs';
  if (p === 'sûreté du québec') return 'police_or_justice';
  return org.startsWith('Ministère') ? 'ministry_or_department' : null;
}
const own = <T>(m: Record<string, T>, k: string): T | undefined => (Object.prototype.hasOwnProperty.call(m, k) ? m[k] : undefined);

export function mapQuebec(records: Record<string, string>[], pkg: any, res: any, retrieved: string): Row[] {
  const out: Row[] = [];
  for (const r of records) {
    const cat = clean(r.Categorie), c = (cat ?? '').toLowerCase(), ben = clean(r.Benefices), name = strip(r.Nom_actif_informationnel ?? '');
    const port = strip(r.Portefeuille ?? ''), org = strip(r.Organismes_publics ?? ''), num = strip(r.Numero ?? '');
    const [desc, tr] = clip(ben ? `Bénéfices : ${ben}` : null);
    const e = newRow({ source_id: 'ca-qc-portrait-ia', source_record_id: num, entry_url: `https://www.donneesquebec.ca/recherche/dataset/${pkg.name}/resource/${res.id}#Numero=${num}`, retrieved_at: retrieved,
      source_updated: String(res.last_modified ?? '').slice(0, 10), jurisdiction: 'CA', level: 'regional', subnational_unit: 'Québec', public_body: org, public_body_type: qcBodyType(port, org), name_original: name, name_en: null,
      language: 'fr', description_original: desc, src_category: `Portefeuille : ${port} ; Catégorie : ${cat ?? 'None'}`, src_status: clean(r.Statut), status: QC_STATUS[(clean(r.Statut) ?? '').toLowerCase()] ?? 'not_stated',
      notes: (tr ? 'description_original truncated to 4,000 characters. ' : '')
        + 'Source replaces commercial product and vendor names by generic names; "Développement de la solution" includes prototypes, tests and limited experiments (dataset description).' });
    codeDerivedNA(e, `${name} \n ${ben ?? ''}`, { lang: 'fr', tech: own(CATEGORY_TECH, c) });
    const pa = own(PORTFOLIO, port.toLowerCase());
    if (pa) { e.policy_area = pa; e.policy_area_basis = 'source_field'; }
    const fn = own(CATEGORY_FUNCTION, c);
    if (fn) { e.function = fn; e.function_basis = 'source_field'; }
    if (c === 'aide à la décision') { e.automation_level = 'human_decides_with_support'; e.automation_basis = 'source_field'; }   // the category is defined as supporting "la décision humaine finale"
    out.push(e);
  }
  return out;
}

export const caQuebec: Adapter = {
  name: 'Québec portrait of AI uses (2026)',
  sources: ['ca-qc-portrait-ia'],
  async run(ctx) {
    // The portal's robots.txt closes its API, so the dataset description is not read: the file is taken from its
    // published address. Its last-modified date is therefore not known here and the register's value is kept.
    const file = await ctx.get(QC_FILE_URL, { accept: 'text/csv,text/plain' });
    const records = csvRecords(utf8(file.data));
    if (!records.length || records[0]!.Numero === undefined) throw new Error('the file does not have the expected columns');
    const rows = mapQuebec(records, { name: QC_PACKAGE }, { id: QC_RESOURCE }, isoSeconds(ctx.now)).map((r) => ({ ...r, source_updated: undefined }));
    return { rows: { 'ca-qc-portrait-ia': rows }, entriesInSource: { 'ca-qc-portrait-ia': records.length },
      raw: [{ name: 'portrait_public_utilisations_ia_gouvernement_quebec_2026.csv', url: file.url, data: file.data }] };
  },
};

// ---------------------------------------------------------------- Ontario
// AI use cases in the Ontario Public Service (data.ontario.ca, Open Government Licence – Ontario). The portal's
// robots.txt closes its API, so the file is taken from its published address and its last-modified date is not read.
const ON_PACKAGE = 'artificial-intelligence-ai-use-cases-in-the-ontario-public-service';
const ON_RESOURCE = '70c67d83-ded3-45e5-adcc-8335db98e6b1';
const ON_FILE_URL = `https://data.ontario.ca/dataset/29c77a6b-22d3-434e-94d5-51b25d8d8cc0/resource/${ON_RESOURCE}/download/4._ai_use_cases_in_the_ops.csv`;
const pyNone = (v: string | null) => v ?? 'None';
export function mapOntario(records: Record<string, string>[], retrieved: string): Row[] {
  return records.map((raw) => {
    const r: Record<string, string> = Object.fromEntries(Object.entries(raw).map(([k, v]) => [strip(k), v]));
    const g = (k: string) => clean(r[k]);
    const cap = g('AI Capabilities'), name = strip(r['AI use case name'] ?? '');
    const lab = (pairs: [string, string | null][]) => pairs.filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`).join('\n') || null;
    const e = newRow({ source_id: 'ca-on-ai-use-cases', source_record_id: name, entry_url: `https://data.ontario.ca/dataset/${ON_PACKAGE}/resource/${ON_RESOURCE}#${hid(r['AI use case name'])}`, retrieved_at: retrieved,
      source_updated: undefined, jurisdiction: 'CA', level: 'regional', subnational_unit: 'Ontario', public_body: strip(r.Ministry ?? ''), public_body_type: 'ministry_or_department', name_original: name, name_en: name,
      language: 'en', description_original: lab([['Use case description', g('Use Case Description')], ['What data is used?', g('What data is used?')]]), src_category: cap, src_status: null, status: 'in_use',
      start_date: normDate(r['Launch Date']), human_oversight_original: lab([['Autonomous', g('Autonomous')], ['Human in the loop', g('Human in the loop')]]),
      notes: `User base (source): ${pyNone(g('User base'))}. status=in_use by rule: the dataset lists use cases 'implemented within the OPS' and excludes systems not yet deployed into production. A French version of the file is published alongside.` });
    codeDerivedNA(e, `${r['AI use case name']} \n ${g('Use Case Description') ?? ''} \n ${cap ?? ''}`, { autoText: `${g('Human in the loop') ?? ''} ${g('Use Case Description') ?? ''}` });
    return e;
  });
}
export const caOntario: Adapter = {
  name: 'Ontario AI use cases',
  sources: ['ca-on-ai-use-cases'],
  async run(ctx) {
    const file = await ctx.get(ON_FILE_URL, { accept: 'text/csv,text/plain' });
    const records = csvRecords(utf8(file.data));
    if (!records.length || !Object.keys(records[0]!).some((k) => strip(k) === 'AI use case name')) throw new Error('the file does not have the expected columns');
    return { rows: { 'ca-on-ai-use-cases': mapOntario(records, isoSeconds(ctx.now)) }, entriesInSource: { 'ca-on-ai-use-cases': records.length }, raw: [{ name: 'ai_use_cases_in_the_ops_en.csv', url: file.url, data: file.data }] };
  },
};
