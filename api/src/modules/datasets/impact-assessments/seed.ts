// First CANDIDATES of the AI Impact Assessment Registry from our own data, where the evidence already exists (M3.10):
//
//   Algorithm Register  entries (not withdrawn, not hidden) whose source states an impact assessment
//                       (algo_systems.impact_assessment = 'yes'), in two cases only:
//                       (a) the entry's impact-assessment field gives an ADDRESS. Each address the source labels as the
//                           document ("results document:", "PIA link:", "AIPD publique :") is one candidate with that
//                           document ("published"); the entry's other addresses (a privacy policy, a guidance page …) are
//                           only cited — on the labelled candidate, or together on one candidate of the entry for a
//                           person to check; an address next to "pending", "to be posted" … is never the document;
//                       (b) the source states in a STRUCTURED field that an assessment was completed (US federal AI
//                           use-case inventory "AI impact assessment completed: Yes"; Connecticut "Impact Assessed: Yes";
//                           French ODAP inventory "AIPD publique : Non (mais réalisée)" — carried out, not published).
//                       Entries that only name an assessment in free text, without an address, are counted and left for
//                       a person (a register sentence such as "a DPIA will be carried out" is not an assessment record).
//
// The kind is read by written keyword rules (DPIA, IAMA, PIA, AIA, equality impact assessment …; "keyword rule" until a
// person confirms it, except where the source's own label names it). Completion is set only where the source states it
// (case b; Canadian published AIA results, whose release the Directive on Automated Decision-Making requires once the
// assessment is complete). A level is copied only from the Register's own extraction of a Canadian results document,
// with the basis "copied from the Algorithm Register's extraction" — a blocking checklist item until a person checks it
// in the document. Nothing else is inferred: no conclusion, no contents, no legal framework except where the source names
// it. Each candidate carries a PROPOSED link to its register entry (two signals: the entry itself states the assessment,
// and it names the same public body); a person confirms it. A second run creates nothing new and never changes a
// candidate a person has touched. Reads the Algorithm Register in SQL only (module rule R1). No AI.
import crypto from 'node:crypto';
import type { Db } from '../../../db.js';
import { createRecord, type Actor } from '../../observatory/store.js';
import type { ObsSource } from '../../observatory/types.js';
import { IMPACT_ASSESSMENTS, PLANNED_WORDS, TYPE } from './definition.js';
import { alreadyCited } from './collect.js';

export const SEED_ACTOR: Actor = { name: 'impact assessment seed (from the Algorithm Register)', kind: 'system' };

/** Written keyword rules for the kind of assessment (first match wins; case-insensitive except the abbreviations). */
export const TYPE_RULES: [RegExp, string][] = [
  [/algorithmic impact assessment|\bAIA\b|évaluation de l.incidence algorithmique/i, 'algorithmic_impact'],
  [/fundamental[- ]rights impact assessment|\bFRIA\b|\bIAMA\b|impact assessment mensenrechten|grondrechten/i, 'fundamental_rights'],
  [/privacy impact assessment|\bPIA\b/, 'privacy_impact'],
  [/data protection impact assessment|\bDPIA\b|gegevensbeschermingseffectbeoordeling|\bGEB\b|analyse d.impact relative à la protection des données|\bAIPD\b/i, 'dpia'],
  [/human rights impact assessment|\bHRIA\b/i, 'human_rights'],
  [/equality impact assessment|\bEqIA\b|\bEIA\b|equality analysis|public sector equality duty|\bPSED\b/i, 'equality'],
  [/AI impact assessment|impact assessed|AI impact analysis/i, 'algorithmic_impact'],
  [/\bDEDA\b|ethische data assistent|ethics (impact )?assessment|data ethics framework/i, 'ethics'],
];
export const typeByRule = (text: string) => TYPE_RULES.find(([re]) => re.test(text))?.[1] ?? null;
/** A source's own label that names the address as the assessment document. */
const DOC_LABEL = /(results document|assessment (document|report)|\(PIA\)\s*link|PIA link|impact assessment link|DPIA link|AIPD publique)\s*:\s*$/i;
const URL_RE = /https?:\/\/[^\s<>"'|;)\]]+/g;
const EMAIL = /[\w.+-]+@[\w-]+(\.[\w-]+)+/g;
/** Structured statements of a source's own field (the source states completion; nothing is read from free text). */
const STRUCTURED: { source: string; re: RegExp; label: string; type: string; availability?: 'not_published' }[] = [
  { source: 'us-federal-ai-inventory-2025', re: /AI impact assessment completed:\s*Yes\b/i, label: 'US federal AI use-case inventory, field "AI impact assessment completed: Yes"', type: 'algorithmic_impact' },
  { source: 'us-ct-ai-inventory', re: /Impact Assessed[^:]*:\s*Yes\b/i, label: 'Connecticut AI inventory, field "Impact Assessed: Yes"', type: 'algorithmic_impact' },
  { source: 'fr-odap-inventaire', re: /AIPD publique\s*:\s*Non \(mais réalisée\)/i, label: 'ODAP inventory, field "AIPD publique : Non (mais réalisée)" — a DPIA carried out, not published', type: 'dpia', availability: 'not_published' },
];
const hash8 = (s: string) => crypto.createHash('md5').update(s).digest('hex').slice(0, 8);
const clean = (u: string) => u.replace(/[.,:]+$/, '');

export interface SeedCandidate {
  rule: 'address' | 'structured'; url: string | null; document: boolean; pending: boolean; segment: string; type: string | null; typeStated: boolean; label?: string;
  /** Further addresses of the entry, cited for a person to check (never the document). */
  extra: { url: string; text: string }[];
  availability?: 'not_published';
}
const peerReview = /peer review/i;
/**
 * The candidates one register entry gives (pure; exported for the tests):
 *   - each address the source labels as the document ("results document:", "PIA link:", "AIPD publique :") → one candidate;
 *   - the entry's other addresses → cited on the first labelled candidate, or together on ONE candidate of the entry
 *     ("check whether one of them is the document"); an address in a sentence about a planned or pending assessment is
 *     never the document;
 *   - a structured completion statement of the source → one candidate (completion stated, no document).
 */
export function candidatesOf(a: { source_id: string; impact_assessment_detail: string | null }): SeedCandidate[] {
  const detail = a.impact_assessment_detail ?? '';
  const out: SeedCandidate[] = [];
  const loose: { url: string; text: string; pending: boolean; type: string | null }[] = [];
  const seen = new Set<string>();
  const ca = a.source_id === 'ca-aia-open-government';
  for (const seg of detail.split(/\s\|\s|\n/)) {
    for (const m of seg.matchAll(URL_RE)) {
      const url = clean(m[0]);
      if (seen.has(url)) continue;
      seen.add(url);
      const before = seg.slice(0, m.index);
      const pending = PLANNED_WORDS.test(seg);
      const text = seg.replace(EMAIL, '[e-mail removed]').slice(0, 600);
      if (DOC_LABEL.test(before) && !pending) {
        const t = ca ? 'algorithmic_impact' : typeByRule(before);
        out.push({ rule: 'address', url, document: true, pending: false, segment: text, type: t ?? typeByRule(seg), typeStated: ca || !!t, extra: [] });
      } else loose.push({ url, text, pending, type: typeByRule(before) ?? typeByRule(seg) });
    }
  }
  if (loose.length) {
    const extra = loose.slice(0, 8).map((l) => ({ url: l.url, text: l.text }));
    if (out.length) out[0]!.extra.push(...extra);
    else if (!ca) {
      const first = loose[0]!;
      out.push({ rule: 'address', url: first.url, document: false, pending: loose.some((l) => l.pending), segment: loose.map((l) => l.text).filter((t, i, all) => all.indexOf(t) === i).join(' … ').slice(0, 600),
        type: loose.find((l) => l.type)?.type ?? null, typeStated: false, extra: extra.slice(1) });
    }
  }
  for (const st of STRUCTURED.filter((s) => s.source === a.source_id && s.re.test(detail)))
    out.push({ rule: 'structured', url: null, document: false, pending: false, segment: detail.match(st.re)![0], type: st.type, typeStated: true, label: st.label, extra: [], availability: st.availability });
  return out;
}
export const isPeerReview = (t: string) => peerReview.test(t);

export async function seedFromAlgorithmRegister(db: Db) {
  const rows = (await db.query<any>(`SELECT a.id, a.source_id, a.entry_url, a.source_updated, a.retrieved_at, a.jurisdiction, a.subnational_unit, a.public_body, a.name_original, a.name_en,
      a.src_risk_label, a.impact_assessment_detail, a.notes,
      (SELECT m.entity_id FROM ent_mentions m JOIN ent_entities e ON e.id = m.entity_id WHERE m.subject_type = 'algo_systems' AND m.subject_id = a.id AND m.field = 'public_body' AND m.gone_at IS NULL
         AND e.status NOT IN ('merged','rejected') AND e.type IN ('AUTH','INST','DEPT','ORG','CO') ORDER BY m.ordinal LIMIT 1) AS body_entity
    FROM algo_systems a WHERE a.impact_assessment = 'yes' AND a.withdrawn_at IS NULL AND a.hidden_at IS NULL ORDER BY a.id`)).rows;
  const stats = { considered: rows.length, created: 0, existing: 0, already_cited: 0, no_address: 0, by_rule: { address_document: 0, address_cited: 0, structured: 0 },
    by_type: {} as Record<string, number>, failed: [] as { id: string; error: string }[] };
  for (const a of rows) {
    const cands = candidatesOf(a);
    if (!cands.length) { stats.no_address++; continue; }
    const name = (a.name_en || a.name_original || '').trim();
    const country = /^[A-Z]{2}$/.test(a.jurisdiction ?? '') ? a.jurisdiction : null;
    const asOf = String(a.source_updated ?? '').slice(0, 10) || (a.retrieved_at ? new Date(a.retrieved_at).toISOString().slice(0, 10) : null);
    const published = /first published (\d{4}-\d{2}-\d{2})/.exec(a.notes ?? '')?.[1] ?? null;
    for (const c of cands) {
      const key = `algorithm-register:${a.id}:${c.url ? hash8(c.url) : 'stated'}`;
      const exists = (await db.query(`SELECT 1 FROM obs_records WHERE key = $1`, [key])).rows.length > 0;
      if (!exists && ((c.url && c.document && await alreadyCited(db, c.url)) || (a.source_id === 'ca-aia-open-government' && await alreadyCited(db, a.entry_url)))) { stats.already_cited++; continue; }
      const isCa = a.source_id === 'ca-aia-open-government' && c.document;
      const done = c.rule === 'structured' || isCa;
      const doneSource = c.rule === 'structured' ? a.entry_url : isCa ? c.url : null;
      const level = isCa && /^Impact Level:\s*[1-4IV]+$/i.test(String(a.src_risk_label ?? '').trim()) ? String(a.src_risk_label).trim() : null;
      const typeLabel = c.type ? TYPE[c.type]!.label : 'Impact assessment';
      const title = `${a.public_body} — ${typeLabel}${name && !name.toLowerCase().includes(typeLabel.toLowerCase()) ? `: ${name}` : name ? ` (${name})` : ''}`.slice(0, 300);
      const sources: ObsSource[] = [{ url: a.entry_url, title: `Algorithm Register source entry: ${name}`.slice(0, 600), publisher: a.public_body, source_type: 'official_register', role: 'establishes_status',
        date: asOf, source_id: a.source_id, origin: 'seed:algorithm-register' }];
      if (c.url && c.url !== a.entry_url) sources.push({ url: c.url, title: c.document ? `${typeLabel} (document linked by the register entry)` : 'Address given in the register entry’s impact-assessment field',
        publisher: a.public_body, source_type: c.document ? 'assessment_document' : 'other', role: 'supporting', origin: 'seed:algorithm-register' });
      for (const x of c.extra) if (!sources.some((s) => s.url === x.url)) sources.push({ url: x.url, title: x.text.slice(0, 600), publisher: a.public_body,
        source_type: isPeerReview(x.text) ? 'peer_review' : 'other', role: 'background', origin: 'seed:algorithm-register' });
      const note = [
        `Candidate from Algorithm Register entry ${a.id} (${a.source_id}). The entry says: “${c.segment}”.`,
        c.rule === 'structured' ? `Completion is stated by the source (${c.label}); no assessment document is linked.` : c.document ? 'The source labels the address as the assessment document.'
          : c.pending ? 'The entry speaks of a planned or pending assessment: a planned assessment is not a completed one; the address is not the document.' : 'Check whether one of the cited addresses is the assessment document (it may be a privacy policy, a blog post or a guidance page); record it as the document only if it is.',
        c.extra.length ? `${c.extra.length} further address(es) of the entry are cited as background.` : '',
        c.type ? (c.typeStated ? '' : `The kind (${typeLabel}) was read by a keyword rule: confirm it.`) : 'The kind could not be read by the keyword rules: set it from the document.',
        level ? `The Register read “${level}” from the results document by a written rule: check it in the document (blocking until a person does).` : '',
        'Record the legal framework, the sector and the six contents (quote each from the document, or mark it not stated). Confirm the link to the register entry.',
      ].filter(Boolean).join(' ');
      try {
        const r = await createRecord(db, IMPACT_ASSESSMENTS, {
          key, origin: 'seed:algorithm-register', origin_ref: a.id,
          methodNote: `copied from Algorithm Register entry ${a.id} (its impact-assessment field, ${c.rule === 'structured' ? 'a structured statement' : 'an address'}); not yet reviewed for the registry`,
          fields: {
            title, country, jurisdiction: a.subnational_unit ?? null,
            assessment_type: c.type, type_basis: c.type ? (c.typeStated ? 'stated_by_source' : 'keyword_rule') : null,
            legal_framework: a.source_id === 'ca-aia-open-government' ? 'ca_directive_adm' : null,
            legal_framework_detail: a.source_id === 'ca-aia-open-government' ? 'Directive on Automated Decision-Making (Treasury Board of Canada)' : null,
            completion_status: done ? 'completed' : 'not_stated', completion_basis: done ? 'stated_by_source' : null, completion_source_url: done ? doneSource : null,
            published_on: a.source_id === 'ca-aia-open-government' ? published : null,
            authority_name: String(a.public_body).slice(0, 300), authority_entity_id: a.body_entity ?? null, ai_system_name: name.slice(0, 300) || null,
            document_url: c.document ? c.url : null, document_availability: c.document ? 'published' : c.availability ?? 'not_stated',
            risk_level_stated: level, risk_level_scheme: level ? 'Canada, Algorithmic Impact Assessment impact levels (I–IV)' : null, risk_level_source: level ? c.url : null, risk_level_basis: level ? 'register_extract' : null,
            status_as_of: asOf, review_note: note,
            selection_basis: `Algorithm Register seed: ${c.rule === 'structured' ? c.label : c.document ? 'document address labelled by the source' : 'address in the impact-assessment field'}`,
          },
          seedMatch: { authority_entity_id: 'same_name' },
          sources,
          links: [{ target_type: 'algo_systems', target_id: a.id, relation: 'ASSESSES', basis: 'seed_origin', state: 'proposed',
            note: 'Two signals: the register entry itself states this assessment (its impact-assessment field) and names the same public body. Proposed until a person confirms it.' }],
        }, SEED_ACTOR);
        if (r.created) {
          stats.created++;
          stats.by_rule[c.rule === 'structured' ? 'structured' : c.document ? 'address_document' : 'address_cited'] += 1;
          stats.by_type[c.type ?? 'not_read'] = (stats.by_type[c.type ?? 'not_read'] ?? 0) + 1;
        } else stats.existing++;
      } catch (e) { stats.failed.push({ id: a.id, error: (e as Error).message.slice(0, 200) }); }
    }
  }
  // The register link points at the entry's page as the shared document.
  await db.query(`UPDATE obs_links l SET document_id = s.document_id FROM obs_sources s, obs_records o
    WHERE o.id = l.record_id AND o.origin = 'seed:algorithm-register' AND l.target_type = 'algo_systems' AND l.document_id IS NULL AND s.record_id = l.record_id AND s.position = 0 AND s.document_id IS NOT NULL`);
  return stats;
}
