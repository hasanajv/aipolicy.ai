// United Kingdom: Algorithmic Transparency Recording Standard (ATRS) records on GOV.UK, Open Government Licence.
// The GOV.UK search API lists the records; the GOV.UK Content API gives each record (one request per record, with a
// pause). Field mappings: research europe/collect_uk.py.
import type { Adapter } from './types.js';
import { Row, newRow, stripHtml, clip, cleanContactEU, isoSeconds, strip } from './common.js';
import * as derive from '../derive.js';

const SID = 'uk-atrs';
const SEARCH = 'https://www.gov.uk/api/search.json?filter_format=algorithmic_transparency_record&count=1000&fields=link,title';
// metadata algorithmic_transparency_record_organisation_type → [type of body, level]
const ORG_TYPE: Record<string, [string, string]> = { 'ministerial-department': ['ministry_or_department', 'national'], 'non-ministerial-department': ['agency_or_regulator', 'national'],
  'agency-or-public-body': ['agency_or_regulator', 'national'], 'local-authority': ['municipality', 'local'], 'devolved-administration': ['regional_government', 'regional'] };
const CAPABILITY_TECH: Record<string, string> = { 'computer-vision': 'computer_vision', 'computer-linguistics': 'natural_language_processing' };
const NA = /^\s*(n\/?a\b|none\b|not applicable|no\b[.\s]*$|nil\b|-+$)/i;
const IA_NAMED = /\b(dpia|impact assessment|eia\b|equalit|psed|aia\b|ethic\w* (assessment|review)|risk assessment)/i;
const IA_NEG = /(not (yet )?(been )?(completed|required|carried out|undertaken|needed|conducted|necessary|relevant)|no need for|isn.t relevant|no impact assessments?|no (dpia|data protection impact)|screened [^.]{0,60}out|there are no impact|was not completed|not considered necessary)/i;
const IA_NONE = /(no impact assessments? (have|has|were|was|completed)|there are no impact assessments)/i;
const IA_POS = /(completed|carried out|undertaken|conducted|approved|in place|signed off|produced|published|has been done|was done|reviewed|updated)/i;

/** The record's body, cut into its headed sections: heading id → plain text. */
export function sections(body: string): Map<string, string | null> {
  const raw = new Map<string, string>();
  let cur: string | null = null;
  for (const p of body.split(/(<h[234][^>]*id="[^"]+"[^>]*>[\s\S]*?<\/h[234]>)/)) {
    const m = /^<h([234])[^>]*id="([^"]+)"/.exec(p);
    if (m) { cur = m[2]!; if (!raw.has(cur)) raw.set(cur, ''); }
    else if (cur) raw.set(cur, raw.get(cur)! + p);
  }
  return new Map([...raw].map(([k, v]) => [k, stripHtml(v)]));
}
const first = (s: Map<string, string | null>, ...keys: string[]) => { for (const k of keys) { const v = s.get(k); if (v && !NA.test(v)) return v; } return null; };

export function mapAtrsRecord(d: any, retrieved: string): Row {
  const md = d.details?.metadata ?? {};
  const s = sections(d.details?.body ?? '');
  const title = strip(d.title ?? '');
  const cut = title.indexOf(': ');
  let tOrg = cut >= 0 ? title.slice(0, cut) : title, tName = cut >= 0 ? title.slice(cut + 2) : '';
  const r = newRow({ source_id: SID, source_record_id: d.content_id, entry_url: `https://www.gov.uk${d.base_path}`, retrieved_at: retrieved, source_updated: (d.public_updated_at ?? '').slice(0, 10) || null, jurisdiction: 'GB' });
  const otypes: string[] = md.algorithmic_transparency_record_organisation_type ?? [];
  let [btype, level]: [string | null, string] = otypes.length ? ORG_TYPE[otypes[0]!] ?? [null, 'national'] : [null, 'national'];
  let org = first(s, 'organisation-or-department', 'organisation-department') || tOrg;
  org = org.length < 200 ? strip(org.split('\n')[0]!) : tOrg;
  if (!tName) { tName = title; tOrg = org; }
  r.public_body = org;
  const orgslug: string = md.algorithmic_transparency_record_organisation ?? '';
  if (orgslug.includes('police')) { btype = 'police_or_justice'; level = 'regional'; }      // documented name rule: territorial police forces
  r.public_body_type = btype; r.level = level;
  const regions: string[] = md.algorithmic_transparency_record_region ?? [];
  if (level === 'local' || orgslug.includes('police')) r.subnational_unit = tOrg;
  else if (level === 'regional') r.subnational_unit = regions.join('; ') || null;
  const name = first(s, 'name') || tName;
  r.name_original = name.length < 300 ? strip(name.split('\n')[0]!) : tName;
  r.name_en = r.name_original;       // the source is in English
  r.language = 'en';
  const desc: string | null = first(s, 'description') || d.description || null;
  const [description, truncated] = clip(desc);
  r.description_original = description;
  const funcs: string[] = md.algorithmic_transparency_record_function ?? [];
  r.src_category = funcs.join('; ') || null;
  r.src_status = md.algorithmic_transparency_record_phase || first(s, 'phase');
  r.status = derive.status(md.algorithmic_transparency_record_phase);
  const inv = strip(s.get('external-supplier-involvement') || s.get('third-party-involvement') || '');
  const supplier = first(s, 'external-supplier', 'third-party', 'supplier-or-developer-of-the-algorithmic-tool');
  if (/^yes/i.test(inv)) { r.developer = clip(supplier, 500)[0]; r.developer_type = 'external'; }
  else if (/^no\b/i.test(inv) || inv.toLowerCase().includes('in house') || inv.toLowerCase().includes('in-house')) { r.developer = 'in-house'; r.developer_type = 'in_house'; }
  else if (supplier) { r.developer = clip(supplier, 500)[0]; r.developer_type = derive.developerType(supplier) === 'in_house' ? 'in_house' : 'external'; }
  const ia = s.get('impact-assessment') || s.get('impact-assessments')
    || ['impact-assessment-name', 'impact-assessment-description', 'impact-assessment-date', 'impact-assessment-link'].map((k) => s.get(k)).filter(Boolean).join(' | ') || null;
  if (ia) {
    r.impact_assessment_detail = clip(ia, 1500)[0];
    if (NA.test(ia)) r.impact_assessment = 'no';
    else if (IA_NAMED.test(ia) || IA_NEG.test(ia)) {
      const neg = IA_NEG.test(ia), pos = IA_POS.test(ia);
      if ((neg && !pos) || IA_NONE.test(ia)) r.impact_assessment = 'no';
      else if (!neg) r.impact_assessment = 'yes';
      // a negative and a positive statement together: ambiguous, left not_stated (the detail is kept)
    }
  }
  const ho = first(s, 'human-decisions-and-review', 'human-review', 'human-decisions', 'human-decision');
  r.human_oversight_original = clip(ho, 3000)[0];
  r.contact_original = cleanContactEU(first(s, 'contact-email'));
  const task: string | null = md.algorithmic_transparency_record_task ?? null;
  const caps: string[] = md.algorithmic_transparency_record_capability ?? [];
  const text = [r.name_original, desc].filter(Boolean).join(' ');
  const starts = (...prefixes: string[]) => [...s].filter(([k, v]) => v && prefixes.some((p) => k.startsWith(p))).map(([, v]) => v as string);
  [r.policy_area, r.policy_area_basis] = derive.policyArea(text, funcs);
  [r.function, r.function_basis] = derive.functionOf([text, task, starts('model-task').join(' ')].filter(Boolean).join(' '));
  const techText = [r.name_original, desc, task, md.algorithmic_transparency_record_other_tags, s.get('detailed-description'), s.get('system-architecture'), s.get('method'), s.get('type-of-model'), s.get('models'),
    ...starts('model-name', 'model-architecture', 'model-task')].filter(Boolean).join(' ');
  [r.technology, r.technology_basis] = derive.technology(techText, 'en');
  if (r.technology === 'not_stated') {
    const m = new Set(caps.filter((c) => CAPABILITY_TECH[c]).map((c) => CAPABILITY_TECH[c]!));
    if (m.size === 1) { r.technology = [...m][0]!; r.technology_basis = 'source_field'; }
  }
  [r.automation_level, r.automation_basis] = derive.automationLevel(ho);
  const py = (v: unknown) => (v == null ? 'None' : String(v));
  const notes = [`ATRS version ${py(md.algorithmic_transparency_record_atrs_version)}`, `record date published ${py(md.algorithmic_transparency_record_date_published)}`,
    `first published on GOV.UK ${(d.first_published_at ?? '').slice(0, 10)}`];
  if (caps.length) notes.push(`capability: ${caps.join(', ')}`);
  if (task) notes.push(`task: ${strip(task.replace(/[\s\u001c-\u001f\u0085]+/g, ' '))}`);
  if (regions.length) notes.push(`region: ${regions.join(', ')}`);
  if (truncated) notes.push('description truncated');
  if (/^yes/i.test(inv)) notes.push('source says third party/external supplier involved (may be alongside in-house work)');
  if (d.withdrawn_notice && Object.keys(d.withdrawn_notice).length) notes.push('withdrawn notice on GOV.UK');
  notes.push('ATRS has no start-date or legal-basis field');
  r.notes = notes.join('; ');
  return r;
}

export const ukAtrs: Adapter = {
  name: 'UK ATRS records (GOV.UK)',
  sources: [SID],
  async run(ctx) {
    const search = await ctx.get(SEARCH, { accept: 'application/json' });
    const list = JSON.parse(search.data.toString('utf8'));
    const links: string[] = (list.results ?? []).map((r: any) => r.link).filter((l: unknown): l is string => typeof l === 'string' && l.startsWith('/'));
    if (!links.length) throw new Error('the GOV.UK search returned no records');
    if (typeof list.total === 'number' && list.total > links.length) throw new Error(`the GOV.UK search lists ${list.total} records but returned ${links.length}`);
    const retrieved = isoSeconds(ctx.now);
    const rows: Row[] = [], items: unknown[] = [];
    for (const link of links) {
      // One record that cannot be read stops this source: a partial list would look like withdrawals.
      const res = await ctx.get(`https://www.gov.uk/api/content${link}`, { accept: 'application/json' });
      const d = JSON.parse(res.data.toString('utf8'));
      items.push(d);
      rows.push(mapAtrsRecord(d, retrieved));
    }
    return { rows: { [SID]: rows }, entriesInSource: { [SID]: links.length },
      raw: [{ name: 'uk_atrs_search.json', url: search.url, data: search.data }, { name: 'uk_atrs_records.json', url: 'https://www.gov.uk/api/content/…', data: Buffer.from(JSON.stringify(items)) }] };
  },
};
