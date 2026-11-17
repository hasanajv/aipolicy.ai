// United States: 2025 Federal Agency AI Use Case Inventory (OMB consolidation, public GitHub repository ombegov).
// Two files, two sources: the individually reported use cases, and the consolidated commercial off-the-shelf (COTS)
// table, of which only the rows with "Agency Use = Y" are taken. Field mappings: research collect_us_federal.py.
import type { Adapter } from './types.js';
import { Row, newRow, csvRecords, utf8, clean, clip, labelled, hid, normDate, cleanContactNA, codeDerivedNA, pyList, isoSeconds, strip } from './common.js';

const REPO = 'https://github.com/ombegov/2025-Federal-Agency-AI-Use-Case-Inventory';
const RAW = 'https://raw.githubusercontent.com/ombegov/2025-Federal-Agency-AI-Use-Case-Inventory/main/Data';
const URL_IND = `${REPO}/blob/main/Data/2025_individually_reported_AI_use_cases.csv`;
const URL_COTS = `${REPO}/blob/main/Data/2025_consolidated_COTS_AI_use_cases.csv`;

// Source value (lower case) → our code; basis source_field. null = deliberately unmapped: the keyword rule decides.
const TOPIC_TO_POLICY: Record<string, string | null> = {
  'admin functions': 'internal_administration', 'administrative functions': 'internal_administration', it: 'internal_administration', cybersecurity: 'internal_administration', hr: 'internal_administration',
  'procurement and finance mgmt': 'internal_administration', 'law enforcement': 'policing_and_security', 'health and medical': 'health', science: 'statistics_and_research',
  'service delivery': 'public_services_and_customer_contact', 'energy and environment': 'environment_and_energy', transportation: 'transport_and_mobility', 'benefits processing': 'social_benefits',
  'other – economic & financial': 'economy_and_business', 'other - applied mathematical sciences': 'statistics_and_research',
  'emergency mgmt': null, 'international affairs': null, other: null, 'other (use other text field)': null,
};
const CLASS_TO_TECH: Record<string, string | null> = { 'classical ml': 'machine_learning', 'generative ai': 'generative_ai', nlp: 'natural_language_processing', 'computer vision': 'computer_vision',
  'reinforcement learning': 'machine_learning', 'agentic ai': null, other: null };
const STAGE_TO_STATUS: Record<string, string> = { 'pre-deployment': 'in_development', pilot: 'pilot', deployed: 'in_use', retired: 'decommissioned' };
const CONTRACT_TO_DEV: Record<string, string> = { 'vendor purchased': 'external', 'in-house development': 'in_house', 'contracting and in house': 'mixed' };
const bodyType = (agency: string) => (agency === 'Social Security Administration' ? 'social_security_body' : agency.startsWith('Department of') ? 'ministry_or_department' : 'agency_or_regulator');
const lst = (v: string | undefined) => { const s = clean(v); if (!s || s === '[]') return null; const l = pyList(s); return l ? l.map((x) => strip(x)).join('; ') || null : s; };

export function mapIndividual(records: Record<string, string>[], retrieved: string): { rows: Row[]; droppedExact: number } {
  const out: Row[] = [], seen = new Map<string, number>(), exact = new Set<string>();
  let droppedExact = 0;
  for (const r of records) {
    const key = JSON.stringify(Object.entries(r).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
    if (exact.has(key)) { droppedExact++; continue; }      // an exact duplicate row in the source file
    exact.add(key);
    const g = (k: string) => clean(r[k]);
    const notes: string[] = [];
    const ridSrc = g('id');
    let rid = ridSrc ? `${r.agency}:${ridSrc}` : `${r.agency}:${hid(r.agency, r.agency_bureau, r.use_case_name, r.problem_solved, r.system_outputs)}`;
    seen.set(rid, (seen.get(rid) ?? 0) + 1);
    if (seen.get(rid)! > 1) {
      notes.push(`Use case ID "${ridSrc ?? 'None'}" is used by more than one row in the source file; record id suffixed.`);
      rid = `${rid}#${hid(r.use_case_name, r.problem_solved, r.development_stage, String(seen.get(rid)))}`;
    }
    if (!ridSrc) notes.push('Agency removed the use case ID from its public inventory (permitted by OMB); record id is a hash of agency, bureau, name, problem and outputs.');
    let name = g('use_case_name');
    if (!name) { name = `[Name not stated in source] (${ridSrc ?? 'None'})`; notes.push('Use case name is blank in the source file.'); }
    const [desc, tr] = clip(labelled([['What problem is the AI intended to solve?', g('problem_solved')], ['Expected benefits and positive outcomes', g('benefits')], ['AI system outputs', g('system_outputs')],
      ['Data used to train, fine-tune and/or evaluate', g('data_description')]]));
    if (tr) notes.push('description_original truncated to 4,000 characters.');
    const stage = g('development_stage'), topic = g('topic_area'), cls = g('classification');
    const devSrc = g('contracting_usage'), vendor = g('vendor_name');
    const dtype = CONTRACT_TO_DEV[(devSrc ?? '').toLowerCase()] ?? 'not_stated';
    const developer = vendor ? vendor : dtype === 'in_house' ? 'in-house' : null;
    const hiAssess = g('hi_assessment_completed'), pia = g('pia_url');
    let ia = 'not_stated';
    if ((hiAssess ?? '').toLowerCase() === 'yes' || (pia && /https?:\/\/|www\./.test(pia))) ia = 'yes';
    else if ((hiAssess ?? '').toLowerCase() === 'no') ia = 'no';
    const [iaDetail] = clip(labelled([['AI impact assessment completed', hiAssess], ['Pre-deployment testing conducted', g('hi_testing_conducted')], ['Independent review', g('hi_independent_review')],
      ['Ongoing monitoring', g('hi_ongoing_monitoring')], ['Potential impacts and how identified', g('hi_potential_impacts')], ['Privacy Impact Assessment (PIA) link', pia],
      ['Consultation / feedback from end users and the public', lst(r.hi_public_consultation)]]));
    const oversight = labelled([['Fail-safe that minimises the risk of significant harm', g('hi_failsafe_presence')], ['Appeal process for impacted individuals', g('hi_appeal_process')],
      ['Training for operators of the AI', g('hi_training_established')]]);
    const pii = (g('has_pii') ?? '').toLowerCase();
    const withheld = g('is_withheld');
    if (withheld && withheld.toLowerCase() !== 'no') notes.push(`Source field "withheld from public reporting": ${withheld} (row is nevertheless present in the public consolidated file, with details reduced).`);
    const hij = g('HI_justification');
    if (hij) notes.push('High-impact justification (source): ' + clip(hij, 600)[0]);
    const ato = g('have_ato'), bureau = g('agency_bureau');
    const e = newRow({
      source_id: 'us-federal-ai-inventory-2025', source_record_id: rid, entry_url: `${URL_IND}#record=${ridSrc || rid.split(':').slice(1).join(':')}`, retrieved_at: retrieved,
      source_updated: undefined,   // the date of the repository's last commit: not in the file, so the register's value is kept
      jurisdiction: 'US', level: 'national', subnational_unit: null, public_body: r.agency_name + (bureau ? ` — ${bureau}` : ''), public_body_type: bodyType(r.agency_name ?? ''),
      name_original: name, name_en: g('use_case_name') ? name : null, language: 'en', description_original: desc, src_category: topic, src_status: stage,
      status: STAGE_TO_STATUS[(stage ?? '').toLowerCase()] ?? 'not_stated', start_date: normDate(r.operational_date), end_date: null, developer, developer_type: dtype,
      src_risk_label: g('is_high_impact'), impact_assessment: ia, impact_assessment_detail: iaDetail, personal_data: pii === 'yes' ? 'yes' : pii === 'no' ? 'no' : 'not_stated',
      human_oversight_original: oversight, legal_basis_original: null, contact_original: cleanContactNA(r.contact_email) });
    const text = [name, g('problem_solved'), g('system_outputs'), g('benefits')].filter(Boolean).join(' \n ');
    codeDerivedNA(e, text, { srcCategory: topic, policyMap: TOPIC_TO_POLICY, tech: CLASS_TO_TECH[(cls ?? '').toLowerCase()] });
    if (cls) notes.push(`AI classification (source): ${cls}.`);
    if (ato) notes.push(`Authorization to Operate (source): ${ato}.`);
    e.notes = notes.join(' ') || null;
    out.push(e);
  }
  return { rows: out, droppedExact };
}

export function mapCots(records: Record<string, string>[], retrieved: string): Row[] {
  const out: Row[] = [];
  for (const r of records) {
    if (clean(r['Agency Use (Y/N)?']) !== 'Y') continue;
    const prod = clean(r['Name of Commercial Product or Service Used']), lic = clean(r['Estimated # of Licenses/Users']);
    const useCase = r['AI Use Case'] ?? '';
    const rid = `${r.Agency}|${hid(useCase)}`;
    const e = newRow({ source_id: 'us-federal-ai-inventory-2025-cots', source_record_id: rid, entry_url: `${URL_COTS}#record=${rid.replace(/ /g, '_')}`, retrieved_at: retrieved, source_updated: undefined,
      jurisdiction: 'US', level: 'national', public_body: r.Agency, public_body_type: bodyType(r.Agency ?? ''), name_original: strip(useCase), name_en: strip(useCase), language: 'en', description_original: null,
      src_category: 'Consolidated commercial off-the-shelf (COTS) AI use case', src_status: 'Agency Use (Y/N)?: Y', status: 'in_use', developer: prod,
      developer_type: 'external',   // the source table is by definition about commercial off-the-shelf products
      notes: 'Consolidated COTS reporting (M-25-21): one row = one agency confirming use of commercial AI products for a common task category; not an individually described system.'
        + (lic ? ` Estimated number of licences/users (source): ${lic}.` : '') });
    codeDerivedNA(e, useCase);
    out.push(e);
  }
  return out;
}

export const usFederal: Adapter = {
  name: 'US federal AI inventory 2025',
  sources: ['us-federal-ai-inventory-2025', 'us-federal-ai-inventory-2025-cots'],
  async run(ctx) {
    const retrieved = isoSeconds(ctx.now);
    const ind = await ctx.get(`${RAW}/2025_individually_reported_AI_use_cases.csv`, { accept: 'text/csv,text/plain' });
    const cots = await ctx.get(`${RAW}/2025_consolidated_COTS_AI_use_cases.csv`, { accept: 'text/csv,text/plain' });
    const indRecords = csvRecords(utf8(ind.data)), cotsRecords = csvRecords(utf8(cots.data));
    const m = mapIndividual(indRecords, retrieved);
    return {
      rows: { 'us-federal-ai-inventory-2025': m.rows, 'us-federal-ai-inventory-2025-cots': mapCots(cotsRecords, retrieved) },
      raw: [{ name: '2025_individually_reported_AI_use_cases.csv', url: ind.url, data: ind.data }, { name: '2025_consolidated_COTS_AI_use_cases.csv', url: cots.url, data: cots.data }],
      entriesInSource: { 'us-federal-ai-inventory-2025': indRecords.length, 'us-federal-ai-inventory-2025-cots': cotsRecords.length },
      notes: m.droppedExact ? [`${m.droppedExact} exact duplicate rows in the source file dropped`] : [],
    };
  },
};
