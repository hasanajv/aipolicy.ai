// First CANDIDATES of the AI System Evaluation & Audit Observatory from our own data, where the evidence already exists
// (M3.14): Algorithm Register entries (not withdrawn, not hidden) whose source LINKS an evaluation, audit, peer-review or
// test report, i.e. an address in the entry's impact-assessment field that the source's own words just before it name as
// such ("Peer Review of …", "Auditrapport …:", "Fairness analyse:", "Protocol … i auditoria …:", "Bias testing (Q11): … study",
// "Third-party bias test (source): …"). One candidate per address; an address next to "pending", "to be posted", "will be
// carried out" … is never a report. Entries that only say in free text that a system was tested, without an address
// (for example the US federal inventory's "Pre-deployment testing conducted: Yes"), are counted and left for a person: a
// sentence that testing took place is not an evaluation record.
//
// What a candidate holds: the system and the organisation using it as the register entry names them, the report address
// and the source's own label as the report title, the kind and category by written keyword rules ("keyword rule" until a
// person confirms them), the register entry as the source that establishes the record. Nothing else: never who evaluated
// (the label may name a reviewer — that is written in the review note for the person, never recorded as the evaluator),
// never the independence, the version, the configuration or the test dates, never a result, a finding or an outcome.
// Each candidate carries a PROPOSED link to its register entry (two signals: the entry itself links the report and names
// the same public body); a person confirms it. A second run creates nothing new and never changes a candidate a person
// has touched. Reads the Algorithm Register in SQL only (module rule R1). No AI.
import crypto from 'node:crypto';
import type { Db } from '../../../db.js';
import { createRecord, type Actor } from '../../observatory/store.js';
import type { ObsSource } from '../../observatory/types.js';
import { EVALUATIONS } from './definition.js';
import { alreadyCited } from './collect.js';

export const SEED_ACTOR: Actor = { name: 'evaluation seed (from the Algorithm Register)', kind: 'system' };

/** The source's own words that name an address as an evaluation, audit, peer-review or test report. */
export const EVAL_LABEL = /(peer[- ]review|\baudit|auditrapport|auditoria|auditoría|fairness[- ]?analy[sz]|bias[- ]test|bias audit|technische review|technical review|evaluation (report|study)|evaluatierapport|validation (study|report)|validatiestudie|red[- ]team|test report|testrapport|double-blind study)/i;
/** Words that say an evaluation is planned or pending (such an address is never a report). */
export const PENDING = /\b(will be (carried out|conducted|completed|published|posted)|to be (carried out|conducted|completed|posted|published)|pending|planned|in progress|wordt uitgevoerd|gepland|in voorbereiding)\b/i;
/** Written keyword rules for the kind (first match wins). */
export const TYPE_RULES: [RegExp, string][] = [
  [/peer[- ]review/i, 'peer_review'],
  [/\baudit|auditrapport|auditoria|auditoría/i, 'audit'],
  [/red[- ]team/i, 'red_teaming'],
  [/validation (study|report)|validatiestudie|double-blind study|\bstudy\b|\bstudie\b/i, 'research_study'],
];
/** Written keyword rules for the main category (first match wins). */
export const CATEGORY_RULES: [RegExp, string][] = [
  [/fairness|\bbias|discriminat|gender-based analysis|\bGBA\b/i, 'bias_fairness'],
  [/privacy|personal data|persoonsgegevens|anonymi[sz]/i, 'privacy'],
  [/cyber|security|misuse|safeguard/i, 'security'],
  [/accuracy|nauwkeurigheid|error rate/i, 'reliability'],
];
export const typeByRule = (t: string) => TYPE_RULES.find(([re]) => re.test(t))?.[1] ?? null;
export const categoryByRule = (t: string) => CATEGORY_RULES.find(([re]) => re.test(t))?.[1] ?? null;
const URL_RE = /https?:\/\/[^\s<>"'|;)\]]+/g;
const EMAIL = /[\w.+-]+@[\w-]+(\.[\w-]+)+/g;
const hash8 = (s: string) => crypto.createHash('md5').update(s).digest('hex').slice(0, 8);
const clean = (u: string) => u.replace(/[.,:]+$/, '');
/** The label as a report title: the source's words just before the address, without list punctuation and field codes. */
const labelText = (l: string, seg: string) => {
  let t = l.replace(/^[\s;,|)]+|[\s(:–-]+$/g, '').replace(/^(other published documents|avaluació de l'execució)\s*:\s*/i, '').replace(/\s+/g, ' ').trim();
  // A label inside running text: keep its last sentence, with the source's field name when that sentence is short
  // ("Third-party bias test (source): … Recent test:" → "Third-party bias test (source): Recent test").
  const parts = t.split(/(?<=[.!?])\s+(?=[A-Z])/);
  if (parts.length > 1) {
    t = parts[parts.length - 1]!;
    const field = /^([^:]{3,60}):/.exec(seg)?.[1]?.trim();
    if (field && t.length < 30 && !t.toLowerCase().startsWith(field.toLowerCase())) t = `${field}: ${t}`;
  }
  return t;
};

export interface SeedCandidate { url: string; label: string; type: string | null; category: string | null; segment: string }
/**
 * The candidates one register entry gives (pure; exported for the tests): each address whose label — the source's text
 * between the previous address (or the start of the field's line) and this address — names an evaluation, audit, peer
 * review or test report, unless the line speaks of a planned or pending evaluation. The kind is read from the label
 * first, then from the whole line; the category from the label only.
 */
export function candidatesOf(a: { impact_assessment_detail: string | null }): SeedCandidate[] {
  const out: SeedCandidate[] = [];
  const seen = new Set<string>();
  for (const seg of String(a.impact_assessment_detail ?? '').split(/\s\|\s|\n/)) {
    let last = 0;
    for (const m of seg.matchAll(URL_RE)) {
      const url = clean(m[0]);
      const label = seg.slice(last, m.index).slice(-220);
      last = m.index! + m[0].length;
      if (seen.has(url) || !EVAL_LABEL.test(label) || PENDING.test(seg)) continue;
      seen.add(url);
      out.push({ url, label: labelText(label, seg).slice(0, 300) || 'Report linked by the register entry', type: typeByRule(label) ?? typeByRule(seg), category: categoryByRule(label),
        segment: seg.replace(EMAIL, '[e-mail removed]').slice(0, 600) });
    }
  }
  return out;
}

const sourceTypeOf = (type: string | null) => (type === 'peer_review' ? 'peer_review' : 'evaluation_report');

export async function seedFromAlgorithmRegister(db: Db) {
  const rows = (await db.query<any>(`SELECT a.id, a.source_id, a.entry_url, a.source_updated, a.retrieved_at, a.jurisdiction, a.subnational_unit, a.public_body, a.name_original, a.name_en, a.language,
      a.impact_assessment_detail,
      (SELECT m.entity_id FROM ent_mentions m JOIN ent_entities e ON e.id = m.entity_id WHERE m.subject_type = 'algo_systems' AND m.subject_id = a.id AND m.field = 'public_body' AND m.gone_at IS NULL
         AND e.status NOT IN ('merged','rejected') AND e.type IN ('AUTH','INST','DEPT','ORG','CO') ORDER BY m.ordinal LIMIT 1) AS body_entity
    FROM algo_systems a WHERE a.withdrawn_at IS NULL AND a.hidden_at IS NULL AND a.impact_assessment_detail ~ 'https?://' ORDER BY a.id`)).rows;
  const stats = { considered: rows.length, entries: 0, created: 0, existing: 0, already_cited: 0, by_type: {} as Record<string, number>, by_source: {} as Record<string, number>,
    failed: [] as { id: string; error: string }[] };
  for (const a of rows) {
    const cands = candidatesOf(a);
    if (!cands.length) continue;
    stats.entries++;
    const name = String(a.name_en || a.name_original || '').trim();
    const country = /^[A-Z]{2}$/.test(a.jurisdiction ?? '') ? a.jurisdiction : null;
    const asOf = String(a.source_updated ?? '').slice(0, 10) || (a.retrieved_at ? new Date(a.retrieved_at).toISOString().slice(0, 10) : null);
    for (const c of cands) {
      const key = `algorithm-register:${a.id}:${hash8(c.url)}`;
      const exists = (await db.query(`SELECT 1 FROM obs_records WHERE key = $1`, [key])).rows.length > 0;
      if (!exists && await alreadyCited(db, c.url)) { stats.already_cited++; continue; }
      const title = `${a.public_body} — ${c.label}${name && !c.label.toLowerCase().includes(name.toLowerCase()) ? ` (${name})` : ''}`.slice(0, 300);
      const sources: ObsSource[] = [
        { url: a.entry_url, title: `Algorithm Register source entry: ${name}`.slice(0, 600), publisher: a.public_body, source_type: 'official_register', role: 'establishes_status', date: asOf, source_id: a.source_id, origin: 'seed:algorithm-register' },
        { url: c.url, title: c.label.slice(0, 600), publisher: null, source_type: sourceTypeOf(c.type), role: 'supporting', origin: 'seed:algorithm-register' },
      ];
      const note = [
        `Candidate from Algorithm Register entry ${a.id} (${a.source_id}). The entry says: “${c.segment}”. The source's own label names the address as an evaluation, audit, peer-review or test report.`,
        'Read the report and record who performed it and whether they are independent, each with the report (or another source) that says so — never assumed from the label, the publisher or the address. If the developer of the system evaluated it, the record is labelled "self-reported by the developer".',
        'Record the version, the configuration and the test period as the report states them, or mark each "not stated": a result applies only to the version, configuration and date tested.',
        c.type ? 'The kind was read by a keyword rule: confirm it.' : 'The kind could not be read by the keyword rules: set it from the report.',
        c.category ? 'The category was read by a keyword rule: confirm it.' : 'Set the category from the report.',
        'Quote the methodology, results, findings and limitations from the report (or mark each not stated); record a pass/fail, score or rating only if the report states one. Confirm the link to the register entry.',
        'The country is the country of the register entry: the system is used there.',
      ].join(' ');
      try {
        const r = await createRecord(db, EVALUATIONS, {
          key, origin: 'seed:algorithm-register', origin_ref: a.id,
          methodNote: `copied from Algorithm Register entry ${a.id} (an address its source labels as an evaluation, audit, peer-review or test report); not yet reviewed for the observatory`,
          fields: {
            title, country, jurisdiction: a.subnational_unit ?? null,
            evaluation_type: c.type, type_basis: c.type ? 'keyword_rule' : null, category: c.category, category_basis: c.category ? 'keyword_rule' : null,
            system_name: name.slice(0, 300) || null, system_kind: 'public_sector_algorithm',
            deployer_name: String(a.public_body ?? '').slice(0, 300) || null, deployer_entity_id: a.body_entity ?? null,
            report_title: c.label.slice(0, 600), report_url: c.url, report_availability: 'published', report_language: /^[a-z]{2,3}$/.test(a.language ?? '') ? a.language : null,
            status_as_of: asOf, review_note: note,
            selection_basis: `Algorithm Register seed: address labelled by the source as an evaluation, audit, peer-review or test report (${a.source_id})`,
          },
          seedMatch: { deployer_entity_id: 'same_name' },
          sources,
          links: [{ target_type: 'algo_systems', target_id: a.id, relation: 'EVALUATES', basis: 'seed_origin', state: 'proposed',
            note: 'Two signals: the register entry itself links this report and names the same public body. Proposed until a person confirms it.' }],
        }, SEED_ACTOR);
        if (r.created) {
          stats.created++;
          stats.by_type[c.type ?? 'not_read'] = (stats.by_type[c.type ?? 'not_read'] ?? 0) + 1;
          stats.by_source[a.source_id] = (stats.by_source[a.source_id] ?? 0) + 1;
        } else stats.existing++;
      } catch (e) { stats.failed.push({ id: a.id, error: (e as Error).message.slice(0, 200) }); }
    }
  }
  // Counted, not seeded: entries whose source says only that the system was tested or reviewed (no report address).
  const statedOnly = Number((await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM algo_systems WHERE withdrawn_at IS NULL AND hidden_at IS NULL
    AND impact_assessment_detail ~* '(Pre-deployment testing conducted:\\s*Yes|Independent review:\\s*(Internal Independent Review|CAIO Review|Oversight Board Review))'`)).rows[0]!.n);
  // The register link points at the entry's page as the shared document.
  await db.query(`UPDATE obs_links l SET document_id = s.document_id FROM obs_sources s, obs_records o
    WHERE o.id = l.record_id AND o.dataset = 'evaluations' AND o.origin = 'seed:algorithm-register' AND l.target_type = 'algo_systems' AND l.document_id IS NULL AND s.record_id = l.record_id AND s.position = 0 AND s.document_id IS NOT NULL`);
  return { ...stats, stated_only_not_seeded: statedOnly };
}
