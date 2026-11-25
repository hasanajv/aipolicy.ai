// Inventories published as one CSV file on an open-data portal (Socrata): New York City, Connecticut, New York State,
// San Francisco (research north_america/collect_nyc.py and collect_states_cities.py) and Catalonia
// (europe/collect_es_cat.py). Each adapter downloads the portal's description of the dataset (for the date the rows
// were last updated and the column names) and the rows.
//
// Socrata retired the export address /api/views/<id>/rows.csv?accessType=DOWNLOAD in October 2026 (HTTP 410,
// "feature_deprecated"; final data and link audit of 25 November 2026). The rows now come from the dataset's SODA
// address /resource/<id>.csv. That file names each column by its API field name ("tool_name", "system_name",
// "numero_registre") and writes calendar dates as ISO timestamps ("2024-12-01T00:00:00.000"); the old export used the
// column's display name ("System Name", "Número de registre") and the portal's date form ("12/01/2024 12:00:00 AM",
// "01/12/2024"). fromResource() maps the field names back to the display names with the dataset description's own
// column list and writes the dates back in the old form, so the mappers below read exactly the columns and values they
// read before and the monthly update gives the same records. The rows keep the portal's default order (the order of the
// old export, which decides the suffix of a repeated San Francisco inventory id); "$order=:id" would change it.
import type { Adapter, AdapterContext } from './types.js';
import { Row, newRow, csvRecords, utf8, clean, clip, hid, cleanContactNA, codeDerivedNA, isoSeconds, strip, cp } from './common.js';
import * as derive from '../derive.js';

const py = (v: unknown) => (v == null ? 'None' : String(v));
const lab = (pairs: [string, string | null][]) => pairs.filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`).join('\n') || null;

/** At most this many rows are asked for; a file that reaches it is refused (it may be cut off). */
export const SOCRATA_ROW_LIMIT = 50000;
/** The SODA address of a dataset's rows (CSV), as the adapters request it. */
export const socrataRowsUrl = (host: string, id: string) => `https://${host}/resource/${id}.csv?$limit=${SOCRATA_ROW_LIMIT}`;
/** The form the retired export gave a calendar date: "us" = MM/DD/YYYY hh:mm:ss AM (Connecticut), "dmy" = DD/MM/YYYY (Catalonia). */
export type LegacyDate = 'us' | 'dmy';
const ISO_FLOATING = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d+)?$/;
/** An ISO floating timestamp of the SODA file in the old export's form; any other value unchanged. Pure. */
export function legacyDate(v: string, style: LegacyDate): string {
  const m = ISO_FLOATING.exec(v ?? '');
  if (!m) return v;
  const [, y, mo, d, hh, mi, ss] = m;
  if (style === 'dmy') return `${d}/${mo}/${y}`;
  const h = Number(hh), h12 = h % 12 === 0 ? 12 : h % 12;
  return `${mo}/${d}/${y} ${String(h12).padStart(2, '0')}:${mi}:${ss} ${h < 12 ? 'AM' : 'PM'}`;
}
/**
 * The rows of a SODA file with the column names and date form of the retired export (see the header). `columns` is the
 * dataset description's column list ({ name, fieldName, dataTypeName }). A file column the description does not list
 * makes the run fail: the mapping can no longer be trusted. Pure.
 */
export function fromResource(rows: Record<string, string>[], columns: { name: string; fieldName: string; dataTypeName?: string }[], dates: LegacyDate): Record<string, string>[] {
  const byField = new Map(columns.filter((c) => c && typeof c.fieldName === 'string' && !c.fieldName.startsWith(':')).map((c) => [c.fieldName, c]));
  if (rows.length) {
    const unknown = Object.keys(rows[0]!).filter((k) => !byField.has(k));
    if (unknown.length) throw new Error(`the dataset description does not list the file column(s): ${unknown.join(', ')}`);
  }
  return rows.map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => {
    const c = byField.get(k)!;
    return [c.name, c.dataTypeName === 'calendar_date' ? legacyDate(v, dates) : v];
  })));
}
async function socrata(ctx: AdapterContext, host: string, id: string, o: { dates: LegacyDate; universalNewlines?: boolean }) {
  const meta = await ctx.get(`https://${host}/api/views/${id}.json`, { accept: 'application/json' });
  const file = await ctx.get(socrataRowsUrl(host, id), { accept: 'text/csv,text/plain' });
  const m = JSON.parse(meta.data.toString('utf8'));
  if (typeof m.rowsUpdatedAt !== 'number') throw new Error('the dataset description has no "rows updated" date');
  if (!Array.isArray(m.columns)) throw new Error('the dataset description has no column list');
  const rows = csvRecords(utf8(file.data), ',', o.universalNewlines ?? true);
  if (rows.length >= SOCRATA_ROW_LIMIT) throw new Error(`the file has ${rows.length} rows, the most one request returns: it may be cut off`);
  return { m, updated: new Date(m.rowsUpdatedAt * 1000).toISOString().slice(0, 10), records: fromResource(rows, m.columns, o.dates),
    raw: [{ name: 'view_metadata.json', url: meta.url, data: meta.data }, { name: `${id}_resource.csv`, url: file.url, data: file.data }] };
}
const need = (records: Record<string, string>[], ...cols: string[]) => {
  if (!records.length) throw new Error('the file has no rows');
  const missing = cols.filter((c) => !(c in records[0]!));
  if (missing.length) throw new Error(`the file no longer has the column(s): ${missing.join(', ')}`);
};

// ---------------------------------------------------------------- New York City (Local Law 35 of 2022)
const COMP_TO_FUNCTION: Record<string, string> = { matching: 'matching_or_allocation', classification: 'classification_or_detection', ranking: 'prioritisation_or_triage', forecasting: 'prediction_or_forecasting' };
function mapNyc(all: Record<string, string>[], updated: string, retrieved: string): { rows: Row[]; latest: string } {
  const latest = all.reduce((m, r) => (r.year! > m ? r.year! : m), '');
  const out: Row[] = [], seen = new Map<string, number>();
  for (const r of all.filter((x) => x.year === latest)) {
    const g = (k: string) => (['NA', 'Not specified'].includes(strip(r[k] ?? '')) ? null : clean(r[k]));
    const dept = g('department'), notes: string[] = [];
    let rid = `${latest}|${r.agency}|${r.tool_name}`;
    seen.set(rid, (seen.get(rid) ?? 0) + 1);
    if (seen.get(rid)! > 1) rid += '|' + hid(r.department, r.tool_desc);
    const [desc, tr] = clip(lab([['Tool description', g('tool_desc')], ['Purpose', g('purpose_desc')], ['Training data', g('data_training')], ['Input data', g('data_input')], ['Output data', g('data_output')]]));
    if (tr) notes.push('description_original truncated to 4,000 characters.');
    const ii = g('identifying_info');
    const pd = !ii ? 'not_stated' : ii.toLowerCase().startsWith('no identifying') || ii.toLowerCase() === 'false' ? 'no' : 'yes';
    let vendor = g('vendor_name');
    if (vendor && vendor.toLowerCase() === 'none') vendor = null;
    const vdesc = g('vendor_desc');
    const dtype = derive.developerType(vdesc ?? '', !!vendor);
    const aut = g('autonomy'), freq = g('frequency');
    if (ii) notes.push(`Identifying information (NYC Identifying Information Law) – source value: ${ii}.`);
    if (g('vendor_type')) notes.push(`Vendor type (source): ${g('vendor_type')}.`);
    if (vdesc) notes.push(`Vendor involvement (source): ${clip(vdesc, 500)[0]}`);
    if (g('updated')) notes.push(`Updated in the past year (source): ${g('updated')}.` + (g('updated_desc') ? ` ${clip(g('updated_desc'), 300)[0]}` : ''));
    const pop = [g('population_type'), g('population_type_individual'), g('population_type_other')].filter(Boolean).join('; ');
    if (pop) notes.push(`Population reviewed/affected (source): ${pop}.`);
    if (freq) notes.push(`Frequency of use in the calendar year (source): ${freq}.`);
    if (g('website')) notes.push(`More information (source): ${g('website')}`);
    notes.push(`status=in_use by rule: Local Law 35 requires agencies to report tools used one or more times during the calendar year; this row is in the reporting year ${latest} list (no status field in the source).`);
    const cat = [g('purpose_type') ? `Purpose type: ${g('purpose_type')}` : null, g('computation_type') ? `Computation type: ${g('computation_type')}` : null].filter(Boolean).join('; ') || null;
    const d = g('date_first_use');
    const e = newRow({ source_id: 'us-nyc-algorithmic-tools', source_record_id: rid, entry_url: `https://data.cityofnewyork.us/City-Government/Algorithmic-Tools-Compliance-Report/jaw4-yuem#${hid(rid)}`, retrieved_at: retrieved,
      source_updated: updated, jurisdiction: 'US', level: 'local', subnational_unit: 'New York City, New York', public_body: strip(r.agency ?? '') + (dept ? ` — ${dept}` : ''),
      public_body_type: (r.agency ?? '').includes('Police') ? 'police_or_justice' : 'municipality', name_original: strip(r.tool_name ?? ''), name_en: strip(r.tool_name ?? ''), language: 'en', description_original: desc,
      src_category: cat, src_status: null, status: 'in_use', start_date: d && /^\d{4}\/\d{2}$/.test(d) ? d.replace(/\//g, '-') : d, developer: vendor, developer_type: dtype, personal_data: pd,
      human_oversight_original: aut ? `Autonomy (level of autonomy the tool has): ${aut}` : null, contact_original: null });
    codeDerivedNA(e, [r.tool_name, g('tool_desc'), g('purpose_desc'), g('data_output')].filter(Boolean).join(' \n '));
    const f = COMP_TO_FUNCTION[(g('computation_type') ?? '').toLowerCase()];
    if (f) { e.function = f; e.function_basis = 'source_field'; }
    e.notes = notes.join(' ');
    out.push(e);
  }
  return { rows: out, latest };
}
export const usNyc: Adapter = {
  name: 'NYC Algorithmic Tools Compliance Report', sources: ['us-nyc-algorithmic-tools'],
  rekeys: true,   // the record id starts with the reporting year: every yearly list gives every tool a new id
  async run(ctx) {
    const s = await socrata(ctx, 'data.cityofnewyork.us', 'jaw4-yuem', { dates: 'us' });
    need(s.records, 'year', 'agency', 'tool_name');
    const m = mapNyc(s.records, s.updated, isoSeconds(ctx.now));
    return { rows: { 'us-nyc-algorithmic-tools': m.rows }, raw: s.raw, entriesInSource: { 'us-nyc-algorithmic-tools': s.records.length }, notes: [`latest reporting year in the file: ${m.latest} (only that year is taken)`] };
  },
};

// ---------------------------------------------------------------- Connecticut (Public Act 23-16)
function mapCt(all: Record<string, string>[], updated: string, retrieved: string): Row[] {
  const key = (r: Record<string, string>) => { const m = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(r['Inventory Date'] ?? ''); if (!m) throw new Error(`Inventory Date is not a date: ${r['Inventory Date']}`); return `${m[3]}-${m[1]}-${m[2]}`; };
  const latest = all.reduce((m, r) => (key(r) > m ? key(r) : m), '');
  const out: Row[] = [], seen = new Map<string, number>();
  for (const r of all.filter((x) => key(x) === latest)) {
    const g = (k: string) => clean(r[k]);
    const vendor = g('Vendor'), dm = g('Decision Making'), ia = (g('Impact Assessed') ?? '').toLowerCase();
    let rid = `${latest}|${r.Agency}|${r['System Name']}`;
    seen.set(rid, (seen.get(rid) ?? 0) + 1);
    if (seen.get(rid)! > 1) rid += '|' + hid(r['Primary Purpose']);
    const e = newRow({ source_id: 'us-ct-ai-inventory', source_record_id: rid, entry_url: `https://data.ct.gov/d/8kut-uzcx#${hid(rid)}`, retrieved_at: retrieved, source_updated: updated, jurisdiction: 'US', level: 'regional',
      subnational_unit: 'Connecticut', public_body: strip(r.Agency ?? ''), public_body_type: null, name_original: strip(r['System Name'] ?? ''), name_en: strip(r['System Name'] ?? ''), language: 'en',
      description_original: g('Primary Purpose'), src_status: null, status: 'in_use', developer: vendor, developer_type: vendor ? 'external' : 'not_stated', impact_assessment: ia === 'yes' ? 'yes' : ia === 'no' ? 'no' : 'not_stated',
      impact_assessment_detail: ia ? `Impact Assessed (an AI impact analysis has been completed for this system): ${g('Impact Assessed')}` : null,
      human_oversight_original: dm ? `Decision Making (yes if the system can independently make, inform or materially support a conclusion, decision or judgment): ${dm}` : null,
      notes: `Inventory date ${latest}. Agency is given as an abbreviation or "Multiple"/"All" in the source. status=in_use by rule: Public Act 23-16 inventories systems that "are used by any state agency" (no status field).` });
    codeDerivedNA(e, `${r['System Name']} \n ${g('Primary Purpose') ?? ''}`);
    out.push(e);
  }
  return out;
}
export const usCt: Adapter = {
  name: 'Connecticut AI system inventory', sources: ['us-ct-ai-inventory'],
  rekeys: true,   // the record id starts with the inventory year
  async run(ctx) {
    const s = await socrata(ctx, 'data.ct.gov', '8kut-uzcx', { dates: 'us' });
    need(s.records, 'Inventory Date', 'Agency', 'System Name', 'Primary Purpose');
    return { rows: { 'us-ct-ai-inventory': mapCt(s.records, s.updated, isoSeconds(ctx.now)) }, raw: s.raw, entriesInSource: { 'us-ct-ai-inventory': s.records.length } };
  },
};

// ---------------------------------------------------------------- New York State
function mapNys(all: Record<string, string>[], meta: any, updated: string, retrieved: string): Row[] {
  return all.map((r) => {
    const g = (k: string) => clean((r[k] ?? '').replace(/ /g, ' '));
    const man = g('AI System Manufacturer Name'), cap = g('Primary AI System Capability'), oth = g('AI System Capability (if State Entity selected Other)');
    const purpose = g('Purpose and Uses of the AI System within the State Entity'), name = g('AI System Product Name');
    const rid = `${r['State Entity/Agency Name']}|${py(name)}`;
    const e = newRow({ source_id: 'us-ny-state-ai-inventory', source_record_id: rid, entry_url: `https://data.ny.gov/d/fgvt-qr4i#${hid(rid)}`, retrieved_at: retrieved, source_updated: updated, jurisdiction: 'US', level: 'regional',
      subnational_unit: 'New York', public_body: strip(r['State Entity/Agency Name'] ?? ''), public_body_type: null, name_original: name, name_en: name, language: 'en', description_original: purpose,
      src_category: cap ? cap + (oth ? ` — ${oth}` : '') : oth, src_status: null, status: 'in_use', developer: man, developer_type: derive.developerType(man ?? '', !!man),
      contact_original: cleanContactNA(meta?.metadata?.custom_fields?.['Dataset Summary']?.['Contact Information']),
      notes: 'status=in_use by rule: the dataset documents "AI systems used by New York State entities"; "each row represents a unique AI system deployed by a single agency" (no status field). Scope: only AI systems that directly impact the public; back-office/internal tools are excluded; data self-reported by agencies.' });
    codeDerivedNA(e, `${py(name)} \n ${purpose ?? ''} \n ${cap ?? ''} ${oth ?? ''}`);
    return e;
  });
}
export const usNyState: Adapter = {
  name: 'New York State AI systems inventory', sources: ['us-ny-state-ai-inventory'],
  async run(ctx) {
    const s = await socrata(ctx, 'data.ny.gov', 'fgvt-qr4i', { dates: 'us' });
    need(s.records, 'State Entity/Agency Name', 'AI System Product Name');
    return { rows: { 'us-ny-state-ai-inventory': mapNys(s.records, s.m, s.updated, isoSeconds(ctx.now)) }, raw: s.raw, entriesInSource: { 'us-ny-state-ai-inventory': s.records.length } };
  },
};

// ---------------------------------------------------------------- San Francisco (Administrative Code Chapter 22J)
function mapSf(all: Record<string, string>[], updated: string, retrieved: string): Row[] {
  const out: Row[] = [], seen = new Map<string, number>();
  for (const raw of all) {
    const r: Record<string, string> = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k.replace(/ /g, ''), v]));
    const g = (k: string) => clean(r[k]);
    const notes: string[] = [];
    let rid = strip(r.id ?? '');
    seen.set(rid, (seen.get(rid) ?? 0) + 1);
    if (seen.get(rid)! > 1) { rid += '#' + hid(r.q2_purpose, r.q4_context); notes.push('Inventory ID is used by more than one row in the source; record id suffixed.'); }
    const [desc, tr] = clip(lab([['Purpose and function (Q2)', g('q2_purpose')], ['Intended use (Q3)', g('q3_intended_use')], ['Context or domain (Q4)', g('q4_context')], ['How it works (Q6)', g('q6_how_it_works')],
      ['Output data (Q7)', g('q7_output_data')], ['Why the City needs it (Q21)', g('q21_why_the_city_needs_it')]]));
    if (tr) notes.push('description_original truncated to 4,000 characters.');
    const [detail] = clip(lab([['Bias testing (Q11)', g('q11_bias_testing')], ['Testing conditions (Q13)', g('q13_testing_conditions')], ['Adverse incident monitoring (Q14)', g('q14_incident_monitoring')],
      ['Risks and mitigations (Q22)', g('q22_risks_and_mitigations')]]), 3000);
    for (const [k, l] of [['q18_public_or_worker_impact', 'Impact on the public (Q18)'], ['q20_job_impact', 'Job impact (Q20)'], ['q17_users', 'Users (Q17)']] as const) if (g(k)) notes.push(`${l}: ${clip(g(k), 400)[0]}`);
    notes.push(`Source field data_as_of: ${py(r.data_as_of)}. Chapter 22J covers AI technologies in use (excluding those used solely for internal administration or cybersecurity); the intake form also captures systems under consideration, and the dataset has no status field.`);
    const dept = strip(r.department ?? ''), name = g('q1_tool_vendor_name') || rid;
    const e = newRow({ source_id: 'us-sf-ai-use-inventory', source_record_id: rid, entry_url: `https://data.sf.gov/d/9tj4-z32q#${rid.replace(/ /g, '_')}`, retrieved_at: retrieved, source_updated: updated, jurisdiction: 'US', level: 'local',
      subnational_unit: 'San Francisco, California', public_body: dept, public_body_type: dept === 'POL' ? 'police_or_justice' : 'municipality', name_original: name, name_en: name, language: 'en', description_original: desc,
      src_category: null, impact_assessment: 'not_stated', impact_assessment_detail: detail, human_oversight_original: clip(g('q15_human_oversight'), 2000)[0], notes: notes.join(' ') });
    codeDerivedNA(e, [g('q1_tool_vendor_name'), g('q2_purpose'), g('q3_intended_use'), g('q6_how_it_works'), g('q7_output_data')].filter(Boolean).join(' \n '),
      { autoText: [g('q15_human_oversight'), g('q2_purpose')].filter(Boolean).join(' ') });
    out.push(e);
  }
  return out;
}
export const usSf: Adapter = {
  name: 'San Francisco AI use inventory', sources: ['us-sf-ai-use-inventory'],
  async run(ctx) {
    const s = await socrata(ctx, 'data.sf.gov', '9tj4-z32q', { dates: 'us' });
    need(s.records, 'id', 'department');
    return { rows: { 'us-sf-ai-use-inventory': mapSf(s.records, s.updated, isoSeconds(ctx.now)) }, raw: s.raw, entriesInSource: { 'us-sf-ai-use-inventory': s.records.length } };
  },
};

// ---------------------------------------------------------------- Catalonia (Registre de sistemes d'IA i altres algorismes)
const CAT_URL = 'https://analisi.transparenciacatalunya.cat/d/2auv-ctwd';
const CAT_DEV: Record<string, string> = { "L'Administració ha desenvolupat el sistema.": 'in_house', "Un proveïdor extern ha desenvolupat el sistema i l'ha integrat.": 'external',
  "L'Administració ha comprat el sistema i ha fet un procés per integrar-lo internament.": 'external' };
const CAT_AUTO: Record<string, string> = { 'El resultat és totalment automatitzat.': 'fully_automated_decision', "El resultat és automatitzat, però una persona n'ha fet una validació final.": 'human_decides_with_support',
  'Una persona en determina el resultat amb el suport del sistema.': 'human_decides_with_support' };
const PD_NO = /(no tracta dades de caràcter personal|no demana cap dada personal)/i;
const PD_YES = /(^sí(?![\p{L}\p{N}_])|tracta dades de caràcter personal|tracta dades personals|tracta les dades personals|accedeixen a dades personals|es tractaran aquelles dades personals)/iu;
const own = <T>(m: Record<string, T>, k: string | null): T | undefined => (k != null && Object.prototype.hasOwnProperty.call(m, k) ? m[k] : undefined);
const flat = (s: string) => cp(s.replace(/[\s\u001c-\u001f\u0085]+/g, ' ')).slice(0, 300).join('');
function mapCatalonia(all: Record<string, string>[], retrieved: string): Row[] {
  const na = (x: string | undefined) => { const v = strip(x ?? ''); return v === '' || v === 'NA' ? null : v; };
  const iso = (x: string | undefined) => { const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(strip(x ?? '')); return m ? `${m[3]}-${m[2]}-${m[1]}` : null; };
  return all.map((a) => {
    const g = (k: string) => na(a[k]);
    const id = a['Número de registre']!;
    const r = newRow({ source_id: 'es-ct-registre-ia', source_record_id: id, entry_url: `${CAT_URL}#registre=${id}`, retrieved_at: retrieved, jurisdiction: 'ES', level: 'regional', subnational_unit: 'Catalunya',
      public_body: g('Unitat responsable'), public_body_type: 'regional_government', name_original: strip(a.Nom ?? ''), language: 'ca' });
    const short = g('Descripció breu'), func = g('Funcionament');
    const [desc, truncated] = clip(((short ?? '') + (func ? `\n\nFuncionament: ${func}` : '')) || null);
    r.description_original = desc;
    r.src_category = (a.Tema ?? '').split('|').map((p) => strip(p)).filter(Boolean).join('; ') || null;
    r.src_status = g('Estat');
    r.status = derive.status(g('Estat'));
    r.start_date = iso(a['Data de la posada en funcionament']);
    r.end_date = iso(a['Data de retirada']);
    r.developer = g('Desenvolupador');
    const fd = g('Forma de desenvolupament');
    r.developer_type = own(CAT_DEV, fd) ?? 'not_stated';
    if (r.developer_type === 'in_house' && !r.developer) r.developer = 'in-house';
    r.src_risk_label = g('Nivell de risc');
    const ev = [a["Data de l'última avaluació"] ? `Data de l'última avaluació: ${a["Data de l'última avaluació"]}` : null, g("Avaluació de l'execució") ? `Avaluació de l'execució: ${g("Avaluació de l'execució")}` : null].filter(Boolean);
    r.impact_assessment_detail = clip(ev.join(' | ') || null, 1500)[0];      // evaluations, not an explicit impact-assessment field
    const pd = g('Dades personals');
    if (pd) r.personal_data = PD_NO.test(pd) ? 'no' : PD_YES.test(pd) ? 'yes' : 'not_stated';
    const ho = g("Intervenció o supervisió d'una  persona en els resultats");
    r.human_oversight_original = ho;
    const auto = own(CAT_AUTO, ho);
    if (auto) { r.automation_level = auto; r.automation_basis = 'source_field'; }
    r.legal_basis_original = clip(g('Normativa'), 2000)[0];
    r.contact_original = g('Fitxa informativa de la unitat  responsable');
    const text = [a.Nom, short, func, g('Etiquetes')].filter(Boolean).join(' ');
    [r.policy_area, r.policy_area_basis] = derive.policyArea(text, r.src_category);
    [r.function, r.function_basis] = derive.functionOf(text);
    if (g('Tipus de sistema') === 'Algorisme determinista') { r.technology = 'rule_based'; r.technology_basis = 'source_field'; }
    else [r.technology, r.technology_basis] = derive.technology([a.Nom, short, func, g('Característiques tècniques'), g('Etiquetes')].filter(Boolean).join(' '), 'ca');
    const notes = [`Departament: ${py(g('Departament'))}`, `Tipus de sistema: ${py(g('Tipus de sistema'))}`, `Versió: ${py(g('Versió'))}`];
    if (fd) notes.push(`Forma de desenvolupament: ${fd}`);
    if (pd) notes.push(`Dades personals (source text): ${flat(pd)}`);
    const aaa = g('Actuació administrativa automatitzada');
    if (aaa) notes.push(`Actuació administrativa automatitzada: ${flat(aaa)}`);
    if (truncated) notes.push('description truncated');
    r.notes = notes.join('; ');
    return r;
  });
}
export const esCatalonia: Adapter = {
  name: 'Catalonia register of AI systems and algorithms', sources: ['es-ct-registre-ia'],
  async run(ctx) {
    // The register gives no "rows updated" date of its own in the records (source_updated stays empty, as before).
    const s = await socrata(ctx, 'analisi.transparenciacatalunya.cat', '2auv-ctwd', { dates: 'dmy', universalNewlines: false });
    need(s.records, 'Número de registre', 'Nom', 'Unitat responsable');
    return { rows: { 'es-ct-registre-ia': mapCatalonia(s.records, isoSeconds(ctx.now)) }, raw: s.raw, entriesInSource: { 'es-ct-registre-ia': s.records.length } };
  },
};
