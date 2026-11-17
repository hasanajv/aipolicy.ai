// European Commission JRC / DIGIT Public Sector Tech Watch (PSTW) case dataset, CC BY 4.0.
// Kept, as in the research collector europe/collect_eu_pstw.py: cases with Artificial Intelligence as primary or
// secondary technology AND a responsible organisation the source itself classifies as government or a European body.
import type { Adapter } from './types.js';
import { Row, newRow, csvRecords, utf8, clip, isoSeconds, strip, cp } from './common.js';
import * as derive from '../derive.js';

const SID = 'eu-jrc-pstw';
const LANDING = 'https://data.jrc.ec.europa.eu/dataset/e8e7bddd-8510-4936-9fa6-7e1b399cbd92';
export const PSTW_URL = 'https://interoperable-europe.ec.europa.eu/sites/default/files/custom-page/attachment/2026-09/pstw_dataset.csv';
const ISO: Record<string, string> = { Albania: 'AL', Andorra: 'AD', Austria: 'AT', Belgium: 'BE', 'Bosnia and Herzegovina': 'BA', Bulgaria: 'BG', Croatia: 'HR', Cyprus: 'CY', Czechia: 'CZ', Denmark: 'DK', Estonia: 'EE',
  'European Union': 'EU', Finland: 'FI', France: 'FR', Georgia: 'GE', Germany: 'DE', Greece: 'GR', Hungary: 'HU', Iceland: 'IS', Ireland: 'IE', Italy: 'IT', Latvia: 'LV', Lithuania: 'LT', Luxembourg: 'LU', Malta: 'MT',
  Moldova: 'MD', Monaco: 'MC', Netherlands: 'NL', 'North Macedonia': 'MK', Norway: 'NO', Poland: 'PL', Portugal: 'PT', Romania: 'RO', 'San Marino': 'SM', Serbia: 'RS', Slovakia: 'SK', Slovenia: 'SI', Spain: 'ES',
  Sweden: 'SE', Switzerland: 'CH', 'Türkiye': 'TR', Ukraine: 'UA', 'United Kingdom': 'GB', 'Vatican City': 'VA' };
const ORG: Record<string, string | null> = { 'Central-Government': null, 'Local Government': 'municipality', 'Regional Government': 'regional_government', 'European Institution/Agency': 'other',
  'European intergovernmental organisation': 'other' };
const LEVEL: Record<string, string> = { National: 'national', Local: 'local', Regional: 'regional', 'Across Countries': 'supranational' };
const COLLAB: Record<string, string> = { 'Fully internal': 'in_house', 'Private corporation': 'external', GovTech: 'external', 'Universities/Research organisations': 'external', 'Other PAs': 'external',
  'Consortium (research institutions, private sector and other PAs)': 'mixed', 'Other PAs + Private corporation': 'external', 'GovTech + Private corporation': 'external',
  'GovTech + Private corporation + Other PAs': 'external', 'Other PAs + Universities/Research organisations': 'external' };
const has = (m: object, k: string | null): k is string => k != null && Object.prototype.hasOwnProperty.call(m, k);

export function mapPstw(records: Record<string, string>[], retrieved: string): { rows: Row[]; inSource: number; skipped: Record<string, number>; unknown: string[] } {
  const rows: Row[] = [], skipped: Record<string, number> = {}, unknown: string[] = [];
  const source = records.filter((a) => a['PSTW ID']);
  for (const a of source) {
    const g = (k: string) => strip(a[k] ?? '') || null;
    if (g('Primary Technology') !== 'Artificial Intelligence' && g('Secondary Technology') !== 'Artificial Intelligence') { skipped.not_ai = (skipped.not_ai ?? 0) + 1; continue; }
    const cat = g('Responsible organisation category');
    if (!has(ORG, cat)) { skipped.non_government_body = (skipped.non_government_body ?? 0) + 1; continue; }
    const country = g('Geographical coverage (country)'), extent = g('Geographical extent');
    const level = cat.startsWith('European') ? 'supranational' : has(LEVEL, extent) ? LEVEL[extent]! : null;
    if (!has(ISO, country) || !level) { unknown.push(`${a['PSTW ID']}: country "${country}", extent "${extent}"`); continue; }   // a value the mapping does not know: the row is left out and reported
    const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(g('Date updated') ?? '');
    const nuts = g('NUTS 2024');
    const [description, cut] = clip(g('Description'));
    const c1 = g('Functions of Government (COFOG level I)'), c2 = g('Functions of Government (COFOG level II)');
    const r = newRow({ source_id: SID, source_record_id: a['PSTW ID'], entry_url: `${LANDING}#${a['PSTW ID']}`, retrieved_at: retrieved, source_updated: m ? `${m[3]}-${m[2]}-${m[1]}` : null, jurisdiction: ISO[country]!, level,
      subnational_unit: (level === 'regional' || level === 'local') && nuts && nuts.length > 2 ? `NUTS ${nuts}` : null, public_body: g('Responsible organisation'), public_body_type: ORG[cat],
      name_original: g('Name'), name_en: g('Name'), language: 'en', description_original: description, src_category: [c1, c2].filter(Boolean).join(' > ') || null, src_status: g(' Status'), status: derive.status(g(' Status')),
      start_date: /^\d{4}$/.test(g('Start Year') ?? '') ? g('Start Year') : null, end_date: /^\d{4}$/.test(g('End Year') ?? '') ? g('End Year') : null, developer: g('Company name'),
      developer_type: COLLAB[g('Collaboration type') ?? ''] ?? 'not_stated' });
    const text = [g('Name'), g('Description')].filter(Boolean).join(' ');
    [r.policy_area, r.policy_area_basis] = derive.policyArea(text, [c2, c1].filter(Boolean));
    [r.function, r.function_basis] = derive.functionOf(`${text} ${g('AI Keywords') ?? ''}`);
    const sub = ['(main)', '(Other I)', '(Other II)', '(Other III)'].map((x) => g(`AI Classification Subdomain (II) ${x}`)).filter(Boolean);
    const [t] = derive.technology(sub.join(' ; '), 'en');
    if (t !== 'not_stated') { r.technology = t; r.technology_basis = 'source_field'; }
    const notes = ['source_type: EU observatory compilation (European Commission JRC/DIGIT, Public Sector Tech Watch) built from desk research, not declared by the using body; may duplicate entries of national registers',
      `responsible organisation category: ${cat}`, `geographical extent: ${extent ?? 'None'}`];
    for (const [lab, k] of [['process type', 'Process type'], ['application type', 'Application type'], ['AI classification', 'AI Classification (I)'], ['AI subdomain', 'AI Classification Subdomain (II) (main)'],
      ['collaboration type', 'Collaboration type'], ['funding', 'Funding source'], ['case website', 'Website'], ['PSTW sources', 'Source']] as const) {
      const v = g(k);
      if (v) notes.push(`${lab}: ${cp(v.replace(/[\s\u001c-\u001f\u0085]+/g, ' ')).slice(0, 300).join('')}`);
    }
    if (cut) notes.push('description truncated');
    r.notes = notes.join('; ');
    rows.push(r);
  }
  return { rows, inSource: source.length, skipped, unknown };
}

export const euPstw: Adapter = {
  name: 'EU JRC Public Sector Tech Watch',
  sources: [SID],
  async run(ctx) {
    const res = await ctx.get(PSTW_URL, { accept: 'text/csv,text/plain' });
    const m = mapPstw(csvRecords(utf8(res.data), ',', false), isoSeconds(ctx.now))   // line breaks inside a description are kept as the file has them;
    return { rows: { [SID]: m.rows }, raw: [{ name: 'pstw_dataset.csv', url: res.url, data: res.data }], entriesInSource: { [SID]: m.inSource },
      notes: [`cases in the file: ${m.inSource}; not AI: ${m.skipped.not_ai ?? 0}; body not classified by the source as government or European institution: ${m.skipped.non_government_body ?? 0}`,
        ...(m.unknown.length ? [`left out, country or extent not in the mapping: ${m.unknown.slice(0, 10).join(' | ')}`] : [])] };
  },
};
