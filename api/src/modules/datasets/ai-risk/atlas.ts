// MITRE ATLAS case studies for the AI security incidents tracker (docs/OBSERVATORIES.md §29.2). The ATLAS data release
// (github.com/mitre-atlas/atlas-data, dist/v6, Apache License 2.0) is one YAML file; its release pointer
// `ATLAS-latest.yaml` names the current file. Only the parts the tracker needs are read — the case studies, the names of
// the techniques and the case studies' "employs" relationships — by a NARROW reader of the release's own layout (two-space
// indentation, plain or quoted scalars folded by the YAML rules, lists of mappings); it is checked against a full YAML
// parser in the tests. Only case studies of type "Incident" are kept: exercises and research are not attacks.
// Written rules (no AI) propose the kind of actor, the techniques and the risk categories; a person confirms them.

export interface AtlasCaseStudy {
  id: string; name: string; description: string; type: string | null; actor: string | null; target: string | null; reporter: string | null;
  start: string | null; startGranularity: string | null; created: string | null; modified: string | null; references: { title: string | null; url: string | null }[];
}
export interface AtlasRelease { version: string | null; modified: string | null; caseStudies: AtlasCaseStudy[]; techniqueNames: Map<string, string>; employs: Map<string, string[]> }

const unq = (s: string) => {
  const t = s.trim();
  if (t.startsWith("'") && t.endsWith("'") && t.length >= 2) return t.slice(1, -1).replace(/''/g, "'");
  return t;
};
/** A double-quoted scalar over several lines: an escaped line break ("\" at a line end) joins without a space, other
 *  breaks fold as in fold(); then the escapes (\n, \t, \", \\, "\ ", \/, \uXXXX) are resolved. */
function dq(lines: string[]): string {
  let raw = '', blanks = 0, joinNext = false;
  lines.forEach((l, i) => {
    const t = i === 0 ? l.trim() : l.replace(/^\s+/, '');
    if (!t.trim()) { blanks++; return; }
    if (i === 0) raw = t;
    else if (joinNext) raw += t;
    else raw += (blanks ? '\n'.repeat(blanks) : ' ') + t.trimEnd();
    blanks = 0;
    joinNext = /(^|[^\\])(\\\\)*\\$/.test(raw);
    if (joinNext) raw = raw.slice(0, -1);
  });
  const body = raw.trim().replace(/^"/, '').replace(/"$/, '');
  return body.replace(/\\(u[0-9a-fA-F]{4}|.)/g, (_, e: string) => (e[0] === 'u' ? String.fromCharCode(parseInt(e.slice(1), 16)) : ({ n: '\n', t: '\t', '"': '"', '\\': '\\', ' ': ' ', '/': '/', r: '\r', '0': '\0' } as Record<string, string>)[e] ?? e));
}
/** Fold a multi-line flow scalar: a single line break is a space, n empty lines are n line breaks (YAML 1.2 §7.3). */
function fold(lines: string[]): string {
  let out = '', blanks = 0;
  for (const l of lines) {
    const t = l.trim();
    if (!t) { blanks++; continue; }
    out += out ? (blanks ? '\n'.repeat(blanks) : ' ') + t : t;
    blanks = 0;
  }
  return out;
}

/** The top-level sections of the release: name → its lines (without the section header). */
function sections(text: string): Map<string, string[]> {
  const out = new Map<string, string[]>();
  let cur: string[] | null = null;
  for (const line of text.split(/\r?\n/)) {
    const m = /^([a-z][a-z-]*):\s*$/.exec(line) ?? /^([a-z][a-z-]*):\s+\S/.exec(line);
    if (m && !line.startsWith(' ')) { cur = []; out.set(m[1]!, cur); if (!/:\s*$/.test(line)) cur.push(line); continue; }
    cur?.push(line);
  }
  return out;
}
/** The entries of a section keyed at indent 2 ("  AML.CS0001:") → their lines (indent ≥ 4). */
function entries(lines: string[]): Map<string, string[]> {
  const out = new Map<string, string[]>();
  let cur: string[] | null = null;
  for (const l of lines) {
    const m = /^ {2}(\S[^:]*):\s*$/.exec(l);
    if (m) { cur = []; out.set(m[1]!, cur); continue; }
    cur?.push(l);
  }
  return out;
}
/** The scalar fields of a mapping at `indent` (value folded over its continuation lines; lists are skipped). */
function scalars(lines: string[], indent: number): Record<string, string> {
  const out: Record<string, string> = {};
  const pad = ' '.repeat(indent);
  for (let i = 0; i < lines.length; i++) {
    const m = new RegExp(`^${pad}([a-z][a-z-]*):(?: (.*))?$`).exec(lines[i]!);
    if (!m || m[2] == null || m[2] === '') continue;
    const cont: string[] = [m[2]];
    let j = i + 1;
    const quote = m[2].startsWith("'") ? "'" : m[2].startsWith('"') ? '"' : null;
    const closed = (s: string) => (quote === "'" ? /(^|[^'])('')*'\s*$/.test(s.trim()) && s.trim().length > 1 : quote === '"' ? /(^|[^\\])"\s*$/.test(s.trim()) && s.trim().length > 1 : true);
    if (quote ? !closed(m[2]) : true) {
      while (j < lines.length) {
        const l = lines[j]!;
        if (l.trim() && !l.startsWith(pad + '  ') && !(quote && l.startsWith(pad + ' '))) break;
        if (!quote && l.trim() && /^\s*-\s/.test(l)) break;
        cont.push(l); j++;
        if (quote && l.trim() && closed(l)) break;
      }
    }
    out[m[1]!] = quote === '"' ? dq(cont) : unq(fold(cont));
    i = j - 1;
  }
  return out;
}
/** A list of mappings under `key:` at `indent` ("- a: …" items at the same indent). */
function listOf(lines: string[], key: string, indent: number): Record<string, string>[] {
  const pad = ' '.repeat(indent);
  const start = lines.findIndex((l) => l === `${pad}${key}:`);
  if (start < 0) return [];
  const items: string[][] = [];
  for (let i = start + 1; i < lines.length; i++) {
    const l = lines[i]!;
    if (l.trim() && !l.startsWith(pad + '- ') && !l.startsWith(pad + '  ')) break;
    if (l.startsWith(pad + '- ')) items.push([pad + '  ' + l.slice(indent + 2)]);
    else items.at(-1)?.push(l);
  }
  return items.map((it) => scalars(it, indent + 2));
}

/** Read the parts of an ATLAS release the tracker uses. */
export function readAtlas(text: string): AtlasRelease {
  const sec = sections(text);
  const col = scalars(sec.get('collection') ?? [], 2);
  const techniqueNames = new Map<string, string>();
  for (const [id, lines] of entries(sec.get('techniques') ?? [])) { const s = scalars(lines, 4); if (s.name) techniqueNames.set(id, s.name); }
  const employs = new Map<string, string[]>();
  for (const [id, lines] of entries(sec.get('relationships') ?? [])) if (id.startsWith('AML.CS')) employs.set(id, listOf(lines, 'employs', 4).map((x) => x.target!).filter(Boolean));
  const caseStudies: AtlasCaseStudy[] = [];
  for (const [id, lines] of entries(sec.get('case-studies') ?? [])) {
    const s = scalars(lines, 4);
    caseStudies.push({ id, name: s.name ?? id, description: s.description ?? '', type: s.type ?? null, actor: s.actor ?? null, target: s.target ?? null, reporter: s.reporter ?? null,
      start: s['start-date'] ?? null, startGranularity: s['start-date-granularity'] ?? null, created: s['created-date'] ?? null, modified: s['modified-date'] ?? null,
      references: listOf(lines, 'references', 4).map((r) => ({ title: r.title ?? null, url: r.url ?? null })) });
  }
  return { version: col.version ?? null, modified: col['modified-date'] ?? null, caseStudies, techniqueNames, employs };
}

// ------------------------------------------------------------------ written coding rules (a person confirms)
export { atPrecision } from '../../observatories/trackers/dates.js';
/** Explicit attribution to a state, a government or a state-affiliated actor (never a country, a language or a place). */
export const STATE_ATTRIBUTION = /\b(state[- ](sponsored|linked|aligned|affiliated|backed)|nation[- ]state|government[- ](backed|linked|sponsored)|PRC-linked|DPRK|North Korean (state|government))\b/i;
/** The kind of actor, by written rule (reviewed after the independent fact-check of 1 Dec 2026):
 *  ATLAS "Unknown" (or no actor) is "not stated" unless the case study explicitly attributes the activity to a state;
 *  "criminal" only when the actor field or the description calls the actor criminal in so many words (never from "ransomware" or
 *  "fraud"); "researcher" only when the actor field says so. */
export function actorTypeOf(actor: string | null, text: string): 'state_linked' | 'criminal' | 'commercial' | 'researcher' | 'not_stated' {
  const a = (actor ?? '').trim();
  if (STATE_ATTRIBUTION.test(`${a} ${text}`)) return 'state_linked';
  if (/^unknown\b/i.test(a)) return 'not_stated';
  if (/\b(criminals?|cybercriminals?|financially motivated)\b/i.test(a) || /\b(cyber)?criminals\b|\bcriminal (groups?|gangs?|actors?|operators?)\b/i.test(text)) return 'criminal';
  if (!a || /^(none|n\/a)\b/i.test(a)) return 'not_stated';
  if (/\b(compan(y|ies)|commercial entit(y|ies))\b/i.test(a)) return 'commercial';
  if (/\bresearch(ers?| team)\b/i.test(a)) return 'researcher';
  return 'not_stated';
}
/** The written crosswalk from ATLAS technique names to the codebook (reviewed 1 Dec 2026). ATLAS's own labels are kept where
 *  they have no exact counterpart: "Impersonation" stays impersonation (never upgraded to a deepfake), "Financial Harm" stays
 *  financial harm (an impact, never upgraded to fraud). */
export const ATLAS_CROSSWALK: [string, RegExp][] = [
  ['prompt_injection', /prompt injection/i], ['jailbreak', /jailbreak/i], ['data_poisoning', /poison/i],
  ['model_extraction', /extract|replicate behavior|distill|intellectual property theft|exfiltration via ai inference/i], ['evasion', /^evade ai model$|adversarial data/i],
  ['supply_chain', /supply chain|malicious package|unsafe ai artifacts|embed malicious code|poisoned ai agent tool/i],
  ['deepfake_impersonation', /^generate deepfakes$/i], ['impersonation', /^impersonation$/i], ['financial_harm', /^financial harm$/i],
  ['phishing_social_engineering', /^phishing$|spearphishing/i], ['reconnaissance', /reconnaissance|active scanning|gather victim/i],
  ['vulnerability_research', /exploit development|vulnerabilit/i], ['malware_development', /malicious commands|malware/i],
  ['automated_intrusion', /^autonomous|deploy ai agent/i],
];
/** Techniques of the codebook matched by the names of the ATLAS techniques a case study employs (the crosswalk above). */
export function techniquesOf(names: string[]): string[] {
  return ATLAS_CROSSWALK.filter(([, re]) => names.some((n) => re.test(n.trim()))).map(([k]) => k);
}
/** Risk categories: every ATLAS incident is a cybersecurity case. Nothing else is added by rule (a person adds a category the
 *  case study supports). */
export function categoriesOf(_techniques: string[]): string[] {
  return ['cyber_risk'];
}
/** The first paragraph of an ATLAS description (the quote shown), cut at a sentence end within 1,500 characters. The
 *  release writes links in Markdown ("[text](address)"): the quote keeps the link text and drops the markup, nothing else. */
export const unMarkdown = (s: string) => s.replace(/\[([^\]]+)\]\((?:[^()]|\([^)]*\))*\)/g, '$1');
export function firstParagraph(desc: string): string {
  const p = unMarkdown(desc.split(/\n+/)[0]!.trim());
  if (p.length <= 1500) return p;
  const cut = p.slice(0, 1500);
  return cut.slice(0, Math.max(cut.lastIndexOf('. ') + 1, 200)).trim();
}
