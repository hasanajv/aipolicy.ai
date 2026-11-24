// "Ask aipolicy" guided research: from what a researcher writes (and chooses) to a query (docs/RESEARCH-ASSISTANT.md §3).
// Deterministic and transparent: every suggestion says which rule and which words produced it. No language model.
//   * topic rules (rules.ts)            → databases
//   * sector rules (rules.ts)           → profile sectors (intelligence layer's table of correspondences)
//   * names of jurisdictions in scope   → jurisdictions (the countries table, plus a short list of common other names)
//   * four-digit years                  → a year range ("since 2020" → from 2020)
//   * the data dictionaries             → fields whose label, or one of whose value labels, contains a word of the text
//   * the remaining words               → words to look for in the published records (search index), which the reader can drop
// Nothing is stored. When no rule matches, the plan says so plainly.
import type { Db } from '../../db.js';
import { jurisdictionsInScope } from '../intelligence/countries.js';
import { publicDatasets } from '../intelligence/datasets.js';
import { SECTORS, sectorOf } from '../intelligence/sectors.js';
import { TOPIC_RULES, SECTOR_RULES, JURISDICTION_ALIASES, STOPWORDS, fold, findTerm } from './rules.js';
import { MAX_JURISDICTIONS, MAX_SECTORS, MAX_WORDS, type DictionaryOf, type Query } from './query.js';

export interface Choices { datasets?: string[]; jurisdictions?: string[]; sectors?: string[]; from?: number | null; to?: number | null }

const YEAR = /^(19[5-9]\d|20\d\d)$/;

export async function interpret(db: Db, text: string, choices: Choices, o: { dictionaryOf?: DictionaryOf } = {}) {
  const words = fold(text).split(' ').filter(Boolean).slice(0, 200);
  const used = new Set<number>();
  const mark = (pos: number[] | null) => { if (pos) for (const p of pos) used.add(p); return pos; };
  const listedIds = new Set((await publicDatasets(db)).map((d) => d.id));

  // Topic rules → databases.
  const topics: { theme: string; term: string; datasets: string[] }[] = [];
  for (const r of TOPIC_RULES) {
    const hits = r.terms.filter((t) => mark(findTerm(words, t)));
    if (hits.length) topics.push({ theme: r.id, term: hits[0]!, datasets: r.datasets.filter((d) => listedIds.has(d)) });
  }
  // Sector rules → sectors.
  const sectorHits: { sector: string; label: string; term: string }[] = [];
  for (const r of SECTOR_RULES) {
    const hits = r.terms.filter((t) => mark(findTerm(words, t)));
    const s = sectorOf(r.sector);
    if (hits.length && s) sectorHits.push({ sector: s.code, label: s.label, term: hits[0]! });
  }
  // Jurisdictions named in the text (longest names first, so "South Africa" is not read as "Africa").
  const scope = await jurisdictionsInScope(db);
  const names: [string, string][] = [...scope.map((j) => [fold(j.name), j.code] as [string, string]), ...Object.entries(JURISDICTION_ALIASES)];
  names.sort((a, b) => b[0].split(' ').length - a[0].split(' ').length || b[0].length - a[0].length);
  const inScope = new Set(scope.map((j) => j.code));
  const jurHits: { code: string; name: string; term: string }[] = [];
  for (const [n, code] of names) {
    if (!inScope.has(code) || jurHits.some((h) => h.code === code)) continue;
    const pos = findTerm(words, n);
    if (pos && !pos.some((p) => used.has(p))) { mark(pos); jurHits.push({ code, name: scope.find((j) => j.code === code)!.name, term: n }); }
  }
  // Years.
  const yearPos = words.map((w, i) => (YEAR.test(w) ? i : -1)).filter((i) => i >= 0);
  let from: number | null = null, to: number | null = null;
  if (yearPos.length) {
    const ys = yearPos.map((i) => Number(words[i]));
    for (const i of yearPos) used.add(i);
    if (ys.length >= 2) { from = Math.min(...ys); to = Math.max(...ys); }
    else {
      const prev = words[yearPos[0]! - 1];
      if (prev && ['since', 'after', 'from'].includes(prev)) from = ys[0]!;
      else if (prev && ['before', 'until', 'till', 'up'].includes(prev)) to = ys[0]!;
      else { from = ys[0]!; to = ys[0]!; }
    }
  }
  // The remaining words.
  const rest = [...new Set(words.filter((w, i) => !used.has(i) && !STOPWORDS.has(w) && w.length >= 3 && !/^\d+$/.test(w)))].slice(0, MAX_WORDS);

  // Databases: those chosen, then those a rule suggested; with neither, every database that lists records.
  const chosen = (choices.datasets ?? []).filter((d) => listedIds.has(d));
  const suggested = [...new Set(topics.flatMap((t) => t.datasets))].filter((d) => !chosen.includes(d));
  const datasets = chosen.length || suggested.length ? [...chosen, ...suggested] : [...listedIds];
  const datasetReasons = datasets.map((id) => ({ dataset: id, reason: chosen.includes(id) ? 'chosen' : suggested.includes(id) ? 'rule' : 'no_rule_matched',
    themes: topics.filter((t) => t.datasets.includes(id)).map((t) => ({ theme: t.theme, term: t.term })) }));

  // Fields of the data dictionaries whose label or value labels contain a word of the text.
  const fieldHits: { dataset: string; table: string; field: string; label: string; via: 'label' | 'value'; value?: string; term: string; description: string | null }[] = [];
  if (o.dictionaryOf) {
    const terms = [...new Set([...rest, ...topics.map((t) => fold(t.term)), ...sectorHits.map((s) => fold(s.term))])].filter((t) => t.length >= 4);
    for (const id of datasets) {
      const tables = (await o.dictionaryOf(id)) ?? [];
      for (const t of tables) for (const f of t.fields) {
        const lw = fold(f.label).split(' ');
        const term = terms.find((x) => findTerm(lw, x));
        if (term) { fieldHits.push({ dataset: id, table: t.name, field: f.name, label: f.label, via: 'label', term, description: f.description }); continue; }
        for (const v of f.values ?? []) {
          const vt = terms.find((x) => findTerm(fold(v.label).split(' '), x));
          if (vt) { fieldHits.push({ dataset: id, table: t.name, field: f.name, label: f.label, via: 'value', value: v.label, term: vt, description: f.description }); break; }
        }
      }
    }
  }

  const validSector = (s: string) => !!sectorOf(s);
  const jurs = [...new Set([...(choices.jurisdictions ?? []).map((c) => c.toUpperCase()).filter((c) => inScope.has(c)), ...jurHits.map((h) => h.code)])].slice(0, MAX_JURISDICTIONS);
  const sectors = [...new Set([...(choices.sectors ?? []).filter(validSector), ...sectorHits.map((s) => s.sector)])].slice(0, MAX_SECTORS);
  const query: Query = {
    datasets, jurisdictions: jurs, sectors,
    from: choices.from ?? from, to: choices.to ?? to, words: rest,
  };
  return {
    matched: { themes: topics, sectors: sectorHits, jurisdictions: jurHits, years: { from, to }, fields: fieldHits.slice(0, 40), words: rest },
    matched_nothing: !topics.length && !sectorHits.length && !jurHits.length && from == null && to == null,
    datasets: datasetReasons, query,
    rules_url: '/v1/research-assistant/meta',
    sector_names: Object.fromEntries(SECTORS.map((s) => [s.code, s.label])),
  };
}
