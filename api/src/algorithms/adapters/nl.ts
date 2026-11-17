// Netherlands: Algoritmeregister van de Nederlandse overheid (algoritmes.overheid.nl), the register's own bulk JSON.
// Field mappings: research europe/collect_nl.py. Dutch text is kept as published.
import type { Adapter } from './types.js';
import { Row, newRow, stripHtml, clip, cleanContactEU, isoSeconds, strip, cp, pyRepr } from './common.js';
import * as derive from '../derive.js';

const SID = 'nl-algoritmeregister';
export const NL_URL = 'https://algoritmes.overheid.nl/api/downloads/site-data/json';
// Register van Overheidsorganisaties type (organisation_details.roo_type) → [type of body, level]
const ROO: Record<string, [string | null, string]> = {
  Gemeente: ['municipality', 'local'], Provincie: ['regional_government', 'regional'], Waterschap: ['other', 'regional'], 'Regionaal samenwerkingsorgaan': ['other', 'regional'],
  'Gemeenschappelijke regeling': ['other', 'regional'], Ministerie: ['ministry_or_department', 'national'], Agentschap: ['agency_or_regulator', 'national'], 'Agentschap;Inspectie': ['agency_or_regulator', 'national'],
  'Zelfstandig bestuursorgaan': ['agency_or_regulator', 'national'], 'Adviescollege;Zelfstandig bestuursorgaan': ['agency_or_regulator', 'national'], Inspectie: ['agency_or_regulator', 'national'],
  Adviescollege: ['agency_or_regulator', 'national'], Politie: ['police_or_justice', 'national'], Organisatieonderdeel: [null, 'national'], 'Organisatie met overheidsbemoeienis': ['other', 'other_public'],
};
const NO_ASSESSMENT_TITLES = new Set(['n.v.t', 'n.v.t.', 'nee', 'geen']);
const COLLAB = ['in samenwerking met', 'samen met', 'i.s.m.', 'en extern', 'externe leverancier'];
const DATE = /^\d{4}(-\d{2}){0,2}$/;
const join = (xs: (string | null | undefined)[], sep = ' ') => xs.filter(Boolean).join(sep);
const grouping = (list: any[] | null | undefined) => (list ?? []).filter((g) => strip(g.title ?? '')).map((g) => strip(g.title) + (strip(g.link ?? '') ? ` (${strip(g.link)})` : ''));

export function mapNl(d: any, retrieved: string): { rows: Row[]; unmapped: string[] } {
  const orgs = new Map<string, any>((d.organisation_details ?? []).map((o: any) => [o.org_id, o]));
  const rows: Row[] = [], unmapped = new Set<string>();
  for (const a of d.algoritme_versions ?? []) {
    if (a.state !== 'PUBLISHED') continue;
    const org = orgs.get(a.owner) ?? {};
    const roo: string | undefined = org.roo_type ?? undefined;
    const [btype, level] = (roo != null && ROO[roo]) || [null, 'other_public'];
    if (roo == null || !ROO[roo]) unmapped.add(String(roo));
    const r = newRow({ source_id: SID, source_record_id: a.lars, entry_url: `https://algoritmes.overheid.nl/nl/algoritme/${a.lars}`, retrieved_at: retrieved, source_updated: (a.create_dt ?? '').slice(0, 10) || null,
      jurisdiction: 'NL', level, subnational_unit: level === 'local' || level === 'regional' ? org.official_name_without_type ?? null : null, public_body: a.organization, public_body_type: btype,
      name_original: strip(a.name), language: 'nl' });
    const shortText = stripHtml(a.description_short), goal = stripHtml(a.goal);
    let desc = shortText ?? '';
    if (goal) desc += (desc ? '\n\n' : '') + 'Doel en impact: ' + goal;
    const [description, cut] = clip(desc || null);
    r.description_original = description;
    const cats: string[] = a.category ?? [];
    r.src_category = cats.join('; ') || null;
    r.src_status = a.status ?? null;
    r.status = derive.status(a.status);
    const bd = strip(a.begin_date ?? ''), ed = strip(a.end_date ?? '');
    r.start_date = DATE.test(bd) ? bd : null;
    r.end_date = DATE.test(ed) ? ed : null;
    const prov = stripHtml(a.provider);
    r.developer = prov;
    if (prov) {
      const inh = derive.developerType(prov) === 'in_house' || derive.normText(prov).trim() === derive.normText(a.organization).trim();
      const collab = COLLAB.some((k) => derive.normText(prov).includes(k));
      r.developer_type = inh && collab ? 'mixed' : inh ? 'in_house' : 'external';
    }
    r.src_risk_label = a.publication_category ?? null;
    const grp = (a.impacttoetsen_grouping ?? []).filter((g: any) => strip(g.title ?? ''));
    const named = grp.filter((g: any) => !NO_ASSESSMENT_TITLES.has(strip(g.title).toLowerCase()));
    const itxt = stripHtml(a.impacttoetsen);
    if (named.length) r.impact_assessment = 'yes';
    else if (grp.length) r.impact_assessment = 'no';       // the structured field itself says "Nee" / "Geen" / "N.v.t"
    let det = grouping(a.impacttoetsen_grouping).join('; ');
    if (itxt) det = (det ? det + ' | ' : '') + itxt;
    r.impact_assessment_detail = clip(det || null, 1500)[0];
    r.human_oversight_original = clip(stripHtml(a.human_intervention), 3000)[0];
    const lb = stripHtml(a.lawful_basis), lg = grouping(a.lawful_basis_grouping).join('; ');
    r.legal_basis_original = clip(join([lg, lb], ' | ') || null, 2000)[0];
    r.contact_original = cleanContactEU(stripHtml(a.contact_email));
    const text = join([a.name, shortText, goal]);
    [r.policy_area, r.policy_area_basis] = derive.policyArea(text, cats);
    [r.function, r.function_basis] = derive.functionOf(text);
    [r.technology, r.technology_basis] = derive.technology(join([a.name, shortText, stripHtml(a.methods_and_models)]), 'nl');
    [r.automation_level, r.automation_basis] = derive.automationLevel(r.human_oversight_original);
    const notes = [`first published in register ${String(a.first_publication_dt).slice(0, 10)}`];
    if (cut) notes.push('description truncated to 4000 chars');
    for (const [k, lab] of [['url', "organisation's own register page"], ['publiccode', 'source code'], ['source_id', "organisation's own id"], ['process_index_url', 'processing register']] as const) {
      const v = stripHtml(a[k]);
      if (v) notes.push(`${lab}: ${cp(v).slice(0, 300).join('')}`);
    }
    if (bd && !r.start_date) notes.push(`begin_date in source not a date: ${pyRepr(bd)}`);
    r.notes = notes.join('; ');
    rows.push(r);
  }
  return { rows, unmapped: [...unmapped] };
}

export const nlAlgoritmeregister: Adapter = {
  name: 'NL Algoritmeregister',
  sources: [SID],
  async run(ctx) {
    const res = await ctx.get(NL_URL, { accept: 'application/json' });
    const d = JSON.parse(res.data.toString('utf8'));
    if (!Array.isArray(d.algoritme_versions) || !Array.isArray(d.organisation_details)) throw new Error('the download does not have the expected lists (algoritme_versions, organisation_details)');
    const m = mapNl(d, isoSeconds(ctx.now));
    return { rows: { [SID]: m.rows }, raw: [{ name: 'nl_site_data.json', url: res.url, data: res.data }], entriesInSource: { [SID]: m.rows.length },
      notes: m.unmapped.length ? [`organisation types without a mapping (level set to other_public): ${m.unmapped.join(', ')}`] : [] };
  },
};
