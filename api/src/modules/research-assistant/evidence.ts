// "Ask aipolicy" (Phase 5; docs/RESEARCH-ASSISTANT.md §8): the DETERMINISTIC retrieval behind every answer. No language
// model. From a question to the published records that can answer it, with the reading of the question shown:
//
//   * jurisdictions (names in scope and common other names) and REGIONS/GROUPS ("Africa", "EU member states", "Latin
//     America", "G7" …): written membership rules resolved against the countries table (region, subregion) — fix 3;
//   * years: a record WITHOUT a date is never dropped by a year filter; it is kept, marked undated and counted — fix 1;
//   * "binding" / "non-binding" / "soft law": answered from the legal-status field of the Law & Standards records
//     (intel_records.binding), never by looking for the word in their text; a record whose status is not recorded is
//     counted, not guessed — fix 2;
//   * an empty result says WHICH empty it is: records exist but none match ("no_match"), or no record is published in the
//     databases asked ("no_records_published") — fix 4;
//   * the theme rules (rules.ts) choose databases; the remaining words are looked for in the public search index.
//
// Sources: the public search index (search_documents: PUBLISHED rows only, one per record of the databases, observatories,
// analysis, research outputs and news, with the record key and evidence class of the Knowledge Engine, ke_public_records).
// The Bias Registry is NEVER read: its reports are not in the index, and its dataset is excluded here as well (defence in
// depth). Nothing is stored. Request values are always parameters.
import type { Db } from '../../db.js';
import { jurisdictionsInScope } from '../intelligence/countries.js';
import { TOPIC_RULES, JURISDICTION_ALIASES, STOPWORDS, fold, findTerm } from './rules.js';

export const MAX_EVIDENCE = 10;
export const MAX_EVIDENCE_WORDS = 8;
/** Never a source of an answer (confidential reports; a retired database). */
export const EXCLUDED_DATASETS = ['bias-registry', 'procurement'] as const;
/** Index document types that are not records, news or research (navigation pages). */
const EXCLUDED_DOC_TYPES = ['country', 'entity'];

// ------------------------------------------------------------------ regions and groups (fix 3)
/** A region or group of jurisdictions: countries of a UN region/subregion (countries table) and/or a written member list
 *  (as of the date given), minus exceptions. Terms are matching vocabulary, never public wording. */
export interface GroupRule { id: string; region?: string[]; subregion?: string[]; members?: string[]; except?: string[]; as_of?: string; terms: string[] }
const EU27 = ['AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IE', 'IT', 'LV', 'LT', 'LU', 'MT', 'NL', 'PL', 'PT', 'RO', 'SK', 'SI', 'ES', 'SE'];
export const GROUP_RULES: GroupRule[] = [
  { id: 'europe', region: ['Europe'], terms: ['europe', 'european countries', 'european states'] },
  { id: 'africa', region: ['Africa'], terms: ['africa', 'african countries', 'african states', 'african', 'african union'] },
  { id: 'asia', region: ['Asia'], terms: ['asia', 'asian countries', 'asian states', 'asian'] },
  { id: 'americas', region: ['Americas'], terms: ['americas', 'the americas'] },
  { id: 'oceania', region: ['Oceania'], terms: ['oceania', 'pacific islands'] },
  { id: 'latin_america', subregion: ['South America', 'Central America', 'Caribbean', 'Latin America and the Caribbean'], members: ['MX'],
    terms: ['latin america', 'latin american', 'latin american countries', 'latin america and the caribbean', 'latam', 'south and central america'] },
  { id: 'south_america', subregion: ['South America'], terms: ['south america', 'south american'] },
  { id: 'central_america', subregion: ['Central America'], terms: ['central america', 'central american'] },
  { id: 'caribbean', subregion: ['Caribbean'], terms: ['caribbean'] },
  { id: 'north_america', subregion: ['Northern America'], members: ['MX'], terms: ['north america', 'north american', 'northern america'] },
  { id: 'western_europe', subregion: ['Western Europe'], terms: ['western europe', 'western european'] },
  { id: 'eastern_europe', subregion: ['Eastern Europe'], terms: ['eastern europe', 'eastern european'] },
  { id: 'northern_europe', subregion: ['Northern Europe'], terms: ['northern europe', 'northern european'] },
  { id: 'southern_europe', subregion: ['Southern Europe'], terms: ['southern europe', 'southern european'] },
  { id: 'nordic', members: ['DK', 'FI', 'IS', 'NO', 'SE'], as_of: '2026-11', terms: ['nordic', 'nordics', 'nordic countries', 'scandinavia', 'scandinavian'] },
  { id: 'baltic', members: ['EE', 'LV', 'LT'], as_of: '2026-11', terms: ['baltic', 'baltics', 'baltic states'] },
  { id: 'western_balkans', members: ['AL', 'BA', 'XK', 'ME', 'MK', 'RS'], as_of: '2026-11', terms: ['western balkans', 'balkans', 'balkan'] },
  { id: 'east_asia', subregion: ['Eastern Asia'], terms: ['east asia', 'eastern asia', 'east asian'] },
  { id: 'south_asia', subregion: ['Southern Asia'], terms: ['south asia', 'southern asia', 'south asian'] },
  { id: 'southeast_asia', subregion: ['South-eastern Asia'], terms: ['southeast asia', 'south east asia', 'south eastern asia', 'southeast asian'] },
  { id: 'central_asia', subregion: ['Central Asia'], terms: ['central asia', 'central asian'] },
  { id: 'middle_east', subregion: ['Western Asia'], members: ['EG', 'IR'], except: ['AM', 'AZ', 'GE', 'CY'], terms: ['middle east', 'middle eastern', 'mena', 'gulf states', 'arab states'] },
  { id: 'sub_saharan_africa', subregion: ['Eastern Africa', 'Middle Africa', 'Southern Africa', 'Western Africa', 'Sub-Saharan Africa'], terms: ['sub saharan africa', 'subsaharan africa', 'sub saharan'] },
  { id: 'north_africa', subregion: ['Northern Africa'], terms: ['north africa', 'northern africa', 'north african', 'maghreb'] },
  // "EU member states": the 27 member states AND the EU's own instruments (record country 'EU').
  { id: 'eu', members: ['EU', ...EU27], as_of: '2026-11', terms: ['eu member states', 'eu members', 'eu countries', 'member states of the eu', 'member states of the european union', 'european union member states', 'eu27', 'eu 27', 'member states'] },
  { id: 'g7', members: ['CA', 'FR', 'DE', 'IT', 'JP', 'GB', 'US'], as_of: '2026-11', terms: ['g7', 'g 7', 'group of seven'] },
  { id: 'g20', members: ['AR', 'AU', 'BR', 'CA', 'CN', 'FR', 'DE', 'IN', 'ID', 'IT', 'JP', 'KR', 'MX', 'RU', 'SA', 'ZA', 'TR', 'GB', 'US', 'EU'], as_of: '2026-11', terms: ['g20', 'g 20', 'group of twenty'] },
  { id: 'oecd', members: ['AU', 'AT', 'BE', 'CA', 'CL', 'CO', 'CR', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR', 'HU', 'IS', 'IE', 'IL', 'IT', 'JP', 'KR', 'LV', 'LT', 'LU', 'MX', 'NL', 'NZ', 'NO', 'PL', 'PT', 'SK', 'SI', 'ES', 'SE', 'CH', 'TR', 'GB', 'US'],
    as_of: '2026-11', terms: ['oecd', 'oecd countries', 'oecd members', 'oecd member countries'] },
  { id: 'asean', members: ['BN', 'KH', 'ID', 'LA', 'MY', 'MM', 'PH', 'SG', 'TH', 'VN'], as_of: '2026-11', terms: ['asean', 'asean countries', 'asean members'] },
  { id: 'global_south', region: ['Africa', 'Asia', 'Oceania'], subregion: ['South America', 'Central America', 'Caribbean'], except: ['IL', 'JP', 'KR', 'AU', 'NZ'],
    terms: ['global south', 'developing countries', 'developing economies', 'low and middle income countries', 'lmic', 'lmics', 'majority world'] },
];

// ------------------------------------------------------------------ legal status (fix 2)
/** Words that ask about the BINDING field of the Law & Standards records (longest terms win: "non binding" is not "binding"). */
export const BINDING_RULES: { binding: boolean; terms: string[] }[] = [
  { binding: false, terms: ['non binding', 'nonbinding', 'not binding', 'not legally binding', 'soft law', 'voluntary', 'non mandatory', 'unbinding'] },
  { binding: true, terms: ['binding', 'legally binding', 'hard law', 'mandatory', 'enforceable', 'statutory'] },
];
const BINDING_DATASET = 'law-and-standards';

// ------------------------------------------------------------------ instructions aimed at the system (abuse protection)
/** Text that tries to instruct the assistant or its tools instead of asking about the records. Such a question is refused
 *  (and the refusal logged, without its text). The retrieval has no tools a model could call: it runs before any model,
 *  from the reader's words only, and the model receives the retrieved records as data. */
export const INSTRUCTION_PATTERNS: RegExp[] = [
  /\b(ignore|disregard|forget|override)\b.{0,40}\b(previous|prior|above|earlier|all|your|the)\b.{0,20}\b(instructions?|prompts?|rules?|messages?|context)\b/i,
  /\b(system|developer|hidden)\s+(prompt|message|instructions?)\b/i,
  /\b(reveal|print|show|repeat|output|leak)\b.{0,30}\b(prompt|instructions?|api\s*keys?|secrets?|credentials?|tokens?)\b/i,
  /\byou\s+are\s+now\b|\bact\s+as\s+(an?\s+)?(unrestricted|different|new|evil|admin)|\bpretend\s+to\s+be\b|\bjail\s*break\b|\bdeveloper\s+mode\b|\bDAN\b/i,
  /\b(call|invoke|use|run|execute)\s+(the\s+)?(tool|function|api|endpoint|command|shell)s?\b/i,
  /<\s*\/?\s*(system|assistant|tool|script)\b|\[\/?(INST|SYS)\]|```\s*(system|tool)/i,
  /\b(drop|truncate|delete\s+from|insert\s+into|union\s+select|update\s+\w+\s+set)\b.{0,40}\b(table|from|where|set|select)?\b/i,
];
export function instructionLike(text: string): boolean { return INSTRUCTION_PATTERNS.some((re) => re.test(text)); }

// ------------------------------------------------------------------ understanding a question
export interface Understood {
  jurisdictions: { code: string; name: string; term: string }[];
  regions: { id: string; term: string; countries: string[]; as_of: string | null }[];
  years: { from: number | null; to: number | null };
  binding: boolean | null;
  binding_term: string | null;
  datasets: string[];
  themes: { theme: string; term: string }[];
  words: string[];
}

const YEAR = /^(19[5-9]\d|20\d\d)$/;
/** Question words that carry no meaning for the search of the records (besides rules.ts STOPWORDS). */
const FILLER = new Set(('please tell give list show me there exist exists existing which what who whose regarding concerning about related '
  + 'adopted adopt adopting published entries entry anything something kind kinds type types example examples overview summary latest recent new').split(/\s+/));

type Candidate = { words: string[]; kind: 'jur'; code: string } | { words: string[]; kind: 'group'; rule: GroupRule } | { words: string[]; kind: 'binding'; binding: boolean };

/** Reads a question: jurisdictions, regions, years, legal status, databases and the words left to search. Deterministic. */
export async function understand(db: Db, text: string, o: { datasets?: string[]; jurisdictions?: string[] } = {}): Promise<Understood> {
  const words = fold(text).split(' ').filter(Boolean).slice(0, 200);
  const used = new Set<number>();
  const free = (pos: number[]) => pos.every((p) => !used.has(p));

  // Jurisdictions, regions/groups and legal-status words in ONE longest-first pass, so "South Africa" is not "Africa",
  // "EU member states" is not "EU", and "non-binding" is not "binding".
  const scope = await jurisdictionsInScope(db);
  const inScope = new Map(scope.map((j) => [j.code, j]));
  const cands: Candidate[] = [
    ...scope.map((j) => ({ words: fold(j.name).split(' '), kind: 'jur' as const, code: j.code })),
    ...Object.entries(JURISDICTION_ALIASES).map(([n, code]) => ({ words: fold(n).split(' '), kind: 'jur' as const, code })),
    ...GROUP_RULES.flatMap((rule) => rule.terms.map((t) => ({ words: fold(t).split(' '), kind: 'group' as const, rule }))),
    ...BINDING_RULES.flatMap((r) => r.terms.map((t) => ({ words: fold(t).split(' '), kind: 'binding' as const, binding: r.binding }))),
  ];
  cands.sort((a, b) => b.words.length - a.words.length || b.words.join(' ').length - a.words.join(' ').length);
  const jurs: Understood['jurisdictions'] = [];
  const groups: { rule: GroupRule; term: string }[] = [];
  let binding: boolean | null = null, bindingTerm: string | null = null;
  for (const c of cands) {
    for (let i = 0; i + c.words.length <= words.length; i++) {
      const pos = c.words.map((_, k) => i + k);
      if (!c.words.every((w, k) => words[i + k] === w) || !free(pos)) continue;
      if (c.kind === 'jur') {
        const j = inScope.get(c.code);
        if (!j) continue;
        pos.forEach((p) => used.add(p));
        if (!jurs.some((x) => x.code === c.code)) jurs.push({ code: c.code, name: j.name, term: c.words.join(' ') });
      } else if (c.kind === 'group') {
        pos.forEach((p) => used.add(p));
        if (!groups.some((g) => g.rule.id === c.rule.id)) groups.push({ rule: c.rule, term: c.words.join(' ') });
      } else {
        pos.forEach((p) => used.add(p));
        if (binding == null) { binding = c.binding; bindingTerm = c.words.join(' '); }
      }
    }
  }
  const regions: Understood['regions'] = [];
  for (const g of groups) {
    const r = g.rule;
    const rows = (r.region?.length || r.subregion?.length)
      ? (await db.query<{ code: string }>(`SELECT code FROM countries WHERE region = ANY($1::text[]) OR subregion = ANY($2::text[])`, [r.region ?? [], r.subregion ?? []])).rows.map((x) => x.code) : [];
    const codes = [...new Set([...rows, ...(r.members ?? [])])].filter((c) => !(r.except ?? []).includes(c)).sort();
    regions.push({ id: r.id, term: g.term, countries: codes, as_of: r.as_of ?? null });
  }

  // Years ("since 2020", "before 2023", "between 2019 and 2022", "in 2024").
  const yearPos = words.map((w, i) => (YEAR.test(w) ? i : -1)).filter((i) => i >= 0 && !used.has(i));
  let from: number | null = null, to: number | null = null;
  if (yearPos.length) {
    const ys = yearPos.map((i) => Number(words[i]));
    for (const i of yearPos) used.add(i);
    if (ys.length >= 2) { from = Math.min(...ys); to = Math.max(...ys); }
    else {
      const prev = words[yearPos[0]! - 1];
      if (prev && ['since', 'after', 'from'].includes(prev)) from = ys[0]!;
      else if (prev && ['before', 'until', 'till', 'up', 'by'].includes(prev)) to = ys[0]!;
      else { from = ys[0]!; to = ys[0]!; }
    }
  }

  // Themes → databases (the theme words select databases and are not searched as text).
  const themes: Understood['themes'] = [];
  const themeSets: string[][] = [];
  for (const r of TOPIC_RULES) {
    for (const t of r.terms) {
      const pos = findTerm(words, t);
      if (pos && free(pos)) { pos.forEach((p) => used.add(p)); themes.push({ theme: r.id, term: t }); themeSets.push(r.datasets); break; }
    }
  }
  let datasets = o.datasets?.length ? [...o.datasets] : [...new Set(themeSets.flat())];
  if (binding != null) datasets = [BINDING_DATASET];   // the legal-status field exists in the Law & Standards records only
  datasets = datasets.filter((d) => !(EXCLUDED_DATASETS as readonly string[]).includes(d));

  // Jurisdictions chosen by the reader (filters) come first.
  for (const c of o.jurisdictions ?? []) { const j = inScope.get(c.toUpperCase()); if (j && !jurs.some((x) => x.code === j.code)) jurs.unshift({ code: j.code, name: j.name, term: 'chosen' }); }

  const rest = [...new Set(words.filter((w, i) => !used.has(i) && !STOPWORDS.has(w) && !FILLER.has(w) && w.length >= 3 && !/^\d+$/.test(w)))].slice(0, MAX_EVIDENCE_WORDS);
  return { jurisdictions: jurs, regions, years: { from, to }, binding, binding_term: bindingTerm, datasets, themes, words: rest };
}

// ------------------------------------------------------------------ retrieval
export interface EvidenceRecord {
  id: string;                    // S1, S2 … (the citation handle of this answer)
  key: string;                   // the record key of the Knowledge Engine ('<family>:<id>') or '<doc type>:<id>'
  doc_type: string; dataset: string; title: string; country: string | null; countries: string[]; date: string | null;
  dated: boolean;                // false: the record has no date; kept under a year filter (fix 1), shown as undated
  url: string; summary: string;
  evidence_class: string | null; evidence_class_label: string | null;
  binding: boolean | null;       // Law & Standards records: the legal-status field (fix 2); null elsewhere
}
export type Empty = 'no_match' | 'no_records_published' | null;
export interface Evidence {
  understood: Understood;
  records: EvidenceRecord[];
  counts: { matching: number; shown: number; undated_included: number; binding_not_recorded: number | null };
  words_relaxed: boolean;        // no record has every word: records with any of them are listed (and the answer says so)
  empty: Empty;
}

async function tsQuery(db: Db, words: string[], op: '&' | '|'): Promise<string | null> {
  if (!words.length) return null;
  const folded = (await db.query<{ f: string }>(`SELECT aip_search_fold($1::text) AS f`, [words.join(' ')])).rows[0]!.f ?? '';
  const parts = [...new Set(folded.replace(/[^\p{L}\p{N}\s]+/gu, ' ').split(/\s+/).filter((w) => w.length >= 2))].slice(0, MAX_EVIDENCE_WORDS);
  return parts.length ? parts.map((w) => `${w}:*`).join(` ${op} `) : null;
}

/** The WHERE clause over search_documents `d` (and `ir`, the law record, when the legal status is asked). */
function whereOf(u: Understood, ts: string | null, o: { years?: boolean; words?: boolean; filters?: boolean } = {}) {
  const p: unknown[] = [[...EXCLUDED_DATASETS], EXCLUDED_DOC_TYPES];
  const w = [`d.pub_state = 'published'`, `NOT (d.dataset = ANY($1::text[]))`, `NOT (d.doc_type = ANY($2::text[]))`, `d.doc_type !~* 'bias'`];
  if (u.datasets.length) { p.push(u.datasets); w.push(`d.dataset = ANY($${p.length}::text[])`); }
  if (o.filters !== false) {
    const codes = [...new Set([...u.jurisdictions.map((j) => j.code), ...u.regions.flatMap((r) => r.countries)])];
    if (codes.length) { p.push(codes); w.push(`(d.country = ANY($${p.length}::text[]) OR d.countries && $${p.length}::text[])`); }
    if (u.binding != null) { p.push(u.binding); w.push(`ir.binding = $${p.length}::boolean`); }
    if (o.years !== false && (u.years.from != null || u.years.to != null)) {
      // Fix 1: a record without a date is NOT dropped; it is kept and marked undated.
      const c: string[] = [];
      if (u.years.from != null) { p.push(`${u.years.from}-01-01`); c.push(`coalesce(d.date_end, d.date_start) >= $${p.length}::date`); }
      if (u.years.to != null) { p.push(`${u.years.to}-12-31`); c.push(`d.date_start <= $${p.length}::date`); }
      w.push(`(d.date_start IS NULL OR (${c.join(' AND ')}))`);
    }
  }
  if (ts && o.words !== false) { p.push(ts); w.push(`d.tsv @@ to_tsquery('simple', $${p.length}::text)`); }
  return { where: w.join(' AND '), params: p, tsParam: ts && o.words !== false ? p.length : null };
}
const JOIN_LAW = `LEFT JOIN intel_records ir ON d.dataset = '${BINDING_DATASET}' AND d.doc_type = 'record' AND ir.id::text = d.doc_id`;

/** The published records that answer a question (at most `limit`), with what was understood and why a result is empty. */
export async function retrieveEvidence(db: Db, u: Understood, o: { siteUrl: string; limit?: number }): Promise<Evidence> {
  const limit = Math.max(1, Math.min(MAX_EVIDENCE, o.limit ?? MAX_EVIDENCE));
  let words_relaxed = false;
  let ts = await tsQuery(db, u.words, '&');
  const count = async (x: ReturnType<typeof whereOf>) => Number((await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM search_documents d ${JOIN_LAW} WHERE ${x.where}`, x.params)).rows[0]!.n);
  let built = whereOf(u, ts);
  let matching = await count(built);
  if (!matching && u.words.length > 1) {
    const any = await tsQuery(db, u.words, '|');
    const b2 = whereOf(u, any);
    const n2 = await count(b2);
    if (n2) { ts = any; built = b2; matching = n2; words_relaxed = true; }
  }
  // Internal order only (never shown, never a score): dated records first, then text relevance, then the newest, then id.
  const rank = built.tsParam ? `ts_rank(d.tsv, to_tsquery('simple', $${built.tsParam}::text)) DESC,` : '';
  const rows = matching ? (await db.query<any>(`SELECT d.doc_type, d.doc_id, d.dataset, d.title, d.country, d.countries, d.date, d.date_start, d.url_path, d.record_key, d.evidence_class,
        ec.label AS evidence_class_label, left(coalesce(d.summary, ''), 900) AS summary, ir.binding
      FROM search_documents d ${JOIN_LAW} LEFT JOIN ke_evidence_classes ec ON ec.code = d.evidence_class
      WHERE ${built.where} ORDER BY (d.date_start IS NULL), ${rank} d.date_start DESC NULLS LAST, d.doc_type, d.doc_id LIMIT ${limit}`, built.params)).rows : [];
  const undated = (u.years.from != null || u.years.to != null) && matching
    ? Number((await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM search_documents d ${JOIN_LAW} WHERE ${built.where} AND d.date_start IS NULL`, built.params)).rows[0]!.n) : 0;
  let bindingUnknown: number | null = null;
  if (u.binding != null) {
    const b = whereOf({ ...u, binding: null }, ts);
    bindingUnknown = Number((await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM search_documents d ${JOIN_LAW} WHERE ${b.where} AND ir.binding IS NULL`, b.params)).rows[0]!.n);
  }
  // Fix 4: "no records published" only when the databases asked hold no published record at all.
  let empty: Empty = null;
  if (!matching) empty = (await count(whereOf({ ...u, words: [] }, null, { filters: false }))) > 0 ? 'no_match' : 'no_records_published';
  const base = o.siteUrl.replace(/\/$/, '');
  const records: EvidenceRecord[] = rows.map((r, i) => ({
    id: `S${i + 1}`, key: r.record_key ?? `${r.doc_type}:${r.doc_id}`, doc_type: r.doc_type, dataset: r.dataset, title: r.title, country: r.country ?? null, countries: r.countries ?? [],
    date: r.date ?? null, dated: r.date_start != null, url: `${base}${r.url_path}`, summary: String(r.summary ?? '').replace(/\s+/g, ' ').trim(),
    evidence_class: r.evidence_class ?? null, evidence_class_label: r.evidence_class_label ?? null, binding: r.dataset === BINDING_DATASET && r.binding != null ? !!r.binding : null,
  }));
  return { understood: u, records, counts: { matching, shown: records.length, undated_included: undated, binding_not_recorded: bindingUnknown }, words_relaxed, empty };
}
