// Helpers shared by the source adapters. They mirror the helpers of the research collectors (europe/common.py,
// north_america/na_common.py) so that an adapter produces the same row the collector produced from the same file.
import crypto from 'node:crypto';
import { SPEC_FIELDS } from '../constants.js';
import * as derive from '../derive.js';

export type Row = Record<string, string | null | undefined>;
export const sha1 = (s: string) => crypto.createHash('sha1').update(s, 'utf8').digest('hex');
export const isoSeconds = (d: Date) => d.toISOString().replace(/\.\d{3}Z$/, 'Z');
/** Decode a downloaded file as UTF-8, without a byte-order mark. */
export const utf8 = (b: Buffer) => { const s = b.toString('utf8'); return s.charCodeAt(0) === 0xfeff ? s.slice(1) : s; };
/** Python's str.strip(): Unicode white space, including U+001C to U+001F. */
export const strip = (s: string) => s.replace(/^[\s\u001c-\u001f\u0085]+|[\s\u001c-\u001f\u0085]+$/g, '');
export const cp = (s: string) => Array.from(s);   // Python counts code points, JavaScript UTF-16 units

/** A row with every field of the schema: empty, and the coded fields at "not stated". */
export function newRow(init: Row = {}): Row {
  const r: Row = Object.fromEntries(SPEC_FIELDS.map((f) => [f, null]));
  Object.assign(r, { status: 'not_stated', developer_type: 'not_stated', impact_assessment: 'not_stated', personal_data: 'not_stated', policy_area: 'not_coded', policy_area_basis: 'not_coded',
    function: 'not_coded', function_basis: 'not_coded', technology: 'not_stated', technology_basis: 'not_coded', automation_level: 'not_stated', automation_basis: 'not_coded' }, init);
  return r;
}

// ---------------------------------------------------------------- CSV (RFC 4180; quoted fields may hold line breaks)
/**
 * Parse CSV text into rows of cells. Line endings are unified to "\n" first, also inside quoted fields, as Python's
 * text mode does for the collectors.
 */
export function parseCsv(text: string, delimiter = ',', universalNewlines = true): string[][] {
  // Without universal newlines a line break inside a quoted field is kept as the file has it (\r\n stays \r\n).
  const s = universalNewlines ? text.replace(/\r\n?/g, '\n') : text.replace(/("(?:[^"]|"")*")|\r\n?/g, (m, q) => q ?? '\n');
  const rows: string[][] = [];
  let row: string[] = [], cell = '', i = 0, quoted = false, started = false;
  while (i < s.length) {
    const ch = s[i]!;
    if (quoted) {
      if (ch === '"') { if (s[i + 1] === '"') { cell += '"'; i += 2; continue; } quoted = false; i++; continue; }
      cell += ch; i++; continue;
    }
    if (ch === '"' && cell === '') { quoted = true; started = true; i++; continue; }
    if (ch === delimiter) { row.push(cell); cell = ''; started = true; i++; continue; }
    if (ch === '\n') { if (started || cell !== '' || row.length) { row.push(cell); rows.push(row); } row = []; cell = ''; started = false; i++; continue; }
    cell += ch; started = true; i++;
  }
  if (started || cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows;
}
/** Rows as objects keyed by the header line (like csv.DictReader: a short row leaves the missing cells undefined). */
export function csvRecords(text: string, delimiter = ',', universalNewlines = true): Record<string, string>[] {
  const [head, ...rest] = parseCsv(text, delimiter, universalNewlines);
  if (!head) return [];
  return rest.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i]] as [string, string]).filter(([, v]) => v !== undefined)));
}

// ---------------------------------------------------------------- text
/** North America collectors: strip; empty and "n/a"-like placeholders become null. The text itself is not altered. */
export function clean(v: unknown): string | null {
  if (v == null) return null;
  const s = strip(String(v).replace(/\r\n?/g, '\n'));
  if (s === '' || ['n/a', 'na', 'none', 'null', 'nan', '-', '--', 'not applicable', 'tbd', 'unknown', 'not available'].includes(s.toLowerCase())) return null;
  return s;
}
/** Cut to n characters and mark the cut. Returns [text, wasCut]. */
export function clip(s: string | null | undefined, n = 4000): [string | null, boolean] {
  if (s == null) return [null, false];
  const c = cp(s);
  if (c.length <= n) return [s, false];
  return [c.slice(0, n).join('').replace(/[\s\u001c-\u001f\u0085]+$/, '') + ' […]', true];
}
export const labelled = (pairs: [string, string | null | undefined][]) => { const out = pairs.filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`); return out.length ? out.join('\n') : null; };
/** 'h' + 12 hex of sha1 of the parts joined with "|" (the collectors' id for entries without one). */
export const hid = (...parts: (string | null | undefined)[]) => 'h' + sha1(parts.map((p) => p || '').join('|')).slice(0, 12);
/** 16 hex of sha1 of the parts joined with "|" (Europe collectors). */
export const stableHash = (...parts: (string | null | undefined)[]) => sha1(parts.map((p) => p || '').join('|')).slice(0, 16);

// HTML entities: numeric ones and the named ones that occur in the registers' HTML.
const NAMED: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', euro: '€', eacute: 'é', egrave: 'è', ecirc: 'ê', euml: 'ë', aacute: 'á', agrave: 'à', acirc: 'â', auml: 'ä', aring: 'å',
  iacute: 'í', igrave: 'ì', icirc: 'î', iuml: 'ï', oacute: 'ó', ograve: 'ò', ocirc: 'ô', ouml: 'ö', oslash: 'ø', uacute: 'ú', ugrave: 'ù', ucirc: 'û', uuml: 'ü', ccedil: 'ç', ntilde: 'ñ', szlig: 'ß',
  Eacute: 'É', Egrave: 'È', Aacute: 'Á', Agrave: 'À', Auml: 'Ä', Aring: 'Å', Ouml: 'Ö', Oslash: 'Ø', Uuml: 'Ü', Ccedil: 'Ç', Ntilde: 'Ñ', ndash: '–', mdash: '—', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”',
  hellip: '…', bull: '•', middot: '·', laquo: '«', raquo: '»', copy: '©', reg: '®', trade: '™', deg: '°', pound: '£', sect: '§', times: '×', frac12: '½', shy: '­', zwnj: '‌', zwj: '‍', rarr: '→', larr: '←',
  iexcl: '¡', iquest: '¿', ordm: 'º', ordf: 'ª', sup2: '²', sup3: '³', micro: 'µ', para: '¶', plusmn: '±', atilde: 'ã', otilde: 'õ', Atilde: 'Ã', Otilde: 'Õ', yacute: 'ý', aelig: 'æ', AElig: 'Æ', oelig: 'œ', OElig: 'Œ' };
export function unescapeHtml(s: string): string {
  return s.replace(/&(#x[0-9a-fA-F]+|#\d+|[A-Za-z][A-Za-z0-9]*);?/g, (m, e: string) => {
    if (e[0] === '#') { const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); try { return String.fromCodePoint(n); } catch { return m; } }
    return Object.prototype.hasOwnProperty.call(NAMED, e) && m.endsWith(';') ? NAMED[e]! : m;
  });
}
/** HTML fragment → plain text (paragraph and list breaks kept as line breaks). Empty → null. */
export function stripHtml(v: unknown): string | null {
  if (v == null) return null;
  let s = String(v);
  s = s.replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, ' ');
  s = s.replace(/<br\s*\/?>|<\/p>|<\/div>|<\/li>|<\/h[1-6]>|<\/tr>/gi, '\n');
  s = s.replace(/<li[^>]*>/gi, '- ');
  s = s.replace(/<[^>]+>/g, '');
  s = unescapeHtml(s).replace(/ /g, ' ');
  s = s.replace(/[ \t]+/g, ' ');
  s = strip(s.replace(/ *\n[\s\u001c-\u001f\u0085]*/g, '\n'));
  return s || null;
}

// ---------------------------------------------------------------- contacts
const EMAIL = /[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}/g;
// North America: keep only organisational mailboxes (generic local part by rule) and URLs.
const NA_GENERIC = /(^|[._\-])(ai|aia|ia|caio|cdaio|clearinghouse|bimail|techport|cfa|cio|cdo|ocio|oai|info|information|contact|contactus|privacy|help|helpdesk|support|inquir\w*|enquir\w*|question\w*|feedback|public|media|press|foia|atip|aiprp|opengov|open|data|opendata|digital|web|webmaster|admin|office|team|inventory|governance|innovation|it|its|tech|technology|service|services|comm\w*|general|mail|hello|ask|ombuds\w*|clerk|records|responsible|aigovernance|analytics|statcan|notifications|omb|ofcio\w*|cto|ciso|security|cyber|research|science|program|policy|dti|doit|oit|ocdo|usda|hhs|dhs|doj|doi|epa|gsa|nasa|nsf|ssa|sba|va|tbs|sct|\d{3})([._\-]|$)/i;
const URL_RX = /https?:\/\/[^\s,;<>"')]+/gi;
export function cleanContactNA(v: unknown): string | null {
  const s = clean(v);
  if (!s) return null;
  const keep: string[] = [];
  for (const e of s.match(EMAIL) ?? []) if (NA_GENERIC.test(e.split('@')[0]!) && !keep.includes(e)) keep.push(e);
  for (let u of s.match(URL_RX) ?? []) { u = u.replace(/\.+$/, ''); if (!keep.includes(u)) keep.push(u); }
  return keep.length ? keep.join('; ') : null;
}
// Europe: drop personal-looking addresses, keep everything else (first pass by rule, then the addresses reviewed by hand).
const EU_GENERIC = new Set(['info', 'contact', 'privacy', 'algoritme', 'algoritmes', 'algoritmeregister', 'gemeente', 'postbus', 'enquiries', 'enquiry', 'team', 'data', 'support', 'help', 'service', 'office',
  'communications', 'comms', 'press', 'digital', 'ai', 'fg', 'dpo', 'secretariat', 'correspondence', 'public', 'general', 'webmaster', 'feedback', 'analytics', 'transparency', 'foi', 'ondernemen', 'servicedesk',
  'customer', 'customerservices', 'helpdesk', 'mailbox', 'admin', 'algorithm', 'algorithms', 'policy', 'unit', 'hub', 'datascience', 'innovation', 'kirjaamo', 'registratur', 'registrator', 'post', 'mail', 'kontakt']);
const EU_GENERIC_PARTS = ['team', 'info', 'contact', 'enquir', 'service', 'algor', 'privacy', 'support', 'data', 'office', 'digital', 'transparen', 'comms', 'post'];
const REVIEWED_ORG = new Set(['accounts.receivable@cqc.org.uk', 'risk.strat@nhs.net', 'he.modelling@education.gov.uk', 'programme.improvement@education.gov.uk', 'england.epsonboarding@nhs.net',
  'strategic.surveillance@foodgov.onmicrosoft.com', 'smart.cambridge@cambridgeshire.gov.uk', 'nhsbsa.pecs@nhsbsa.nhs.uk', 'kasko.oppimisteknologiat@hel.fi', 'brand.events@hel.fi', 'sotepe.sotebot.hester@hel.fi',
  'talpa.asiakaspalvelu@hel.fi']);
const REVIEWED_PERSONAL = new Set(['greenhamp@ealing.gov.uk', 'squiresm@ealing.gov.uk', 'guy.schnidrig@blv.admin.ch', 'david.mcnabb2@gov.scot']);
export function looksPersonalEmail(addr: string): boolean {
  const a = addr.toLowerCase();
  if (REVIEWED_ORG.has(a)) return false;
  if (REVIEWED_PERSONAL.has(a)) return true;
  const parts = a.split('@')[0]!.split(/[._]/).filter(Boolean);
  if (parts.some((p) => EU_GENERIC.has(p) || EU_GENERIC_PARTS.some((g) => p.includes(g)))) return false;
  if (parts.length >= 2 && parts.every((p) => /^[a-z\-]+\d{0,2}$/.test(p))) {
    if (parts[0]!.length <= 2 && parts[parts.length - 1]!.length >= 3) return true;
    if ((parts.length === 2 || parts.length === 3) && parts.every((p) => p.length >= 4)) return true;
  }
  return false;
}
export function cleanContactEU(s: string | null | undefined, allow: string[] = []): string | null {
  if (!s) return null;
  return strip(s.replace(EMAIL, (a) => (allow.includes(a.toLowerCase()) || !looksPersonalEmail(a) ? a : '[personal e-mail removed]'))) || null;
}

// ---------------------------------------------------------------- dates (North America)
const MONTHS: Record<string, number> = Object.fromEntries(['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'].map((m, i) => [m, i + 1]));
const p2 = (n: number | string) => String(n).padStart(2, '0');
/** ISO form when the pattern is unambiguous (US month-first for slashed dates); otherwise the text as stated. */
export function normDate(v: unknown): string | null {
  const s = clean(v);
  if (!s) return null;
  const t = strip(s.replace(/[ T](0?0:00(:00)?(\.0+)?(Z|\+00:00)?|12:00:00 AM)$/, ''));
  let m = /^(\d{4})-(\d{2})-(\d{2})(T.*)?$/.exec(t);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(t);
  if (m && +m[1]! >= 1 && +m[1]! <= 12 && +m[2]! >= 1 && +m[2]! <= 31) return `${m[3]}-${p2(+m[1]!)}-${p2(+m[2]!)}`;
  m = /^(\d{1,2})\/(\d{4})$/.exec(t);
  if (m && +m[1]! >= 1 && +m[1]! <= 12) return `${m[2]}-${p2(+m[1]!)}`;
  m = /^([A-Za-z]{3})[a-z]*[- ,]+(\d{2})$/.exec(t);
  if (m && MONTHS[m[1]!.toLowerCase()]) return `${+m[2]! < 50 ? '20' : '19'}${m[2]}-${p2(MONTHS[m[1]!.toLowerCase()]!)}`;
  m = /^([A-Za-z]{3})[a-z]*\.?[- ,]+(\d{4})$/.exec(t);
  if (m && MONTHS[m[1]!.toLowerCase()]) return `${m[2]}-${p2(MONTHS[m[1]!.toLowerCase()]!)}`;
  m = /^([A-Za-z]{3})[a-z]*\.? (\d{1,2}), ?(\d{4})$/.exec(t);
  if (m && MONTHS[m[1]!.toLowerCase()]) return `${m[3]}-${p2(MONTHS[m[1]!.toLowerCase()]!)}-${p2(+m[2]!)}`;
  if (/^(19|20)\d{2}$/.test(t)) return t;
  return s;
}

// ---------------------------------------------------------------- derived codes (North America rule)
/**
 * Fill the derived codes of a row the way the North America collectors do. `policyMap` is the adapter's own table from
 * the source's category to a policy area (basis source_field); `tech` is a technology already mapped from an explicit
 * source field. A claim of fully automated decisions is accepted only from an explicit source field, never from a
 * keyword in a description: the keyword rule produced false positives in these sources.
 */
export function codeDerivedNA(e: Row, text: string, o: { srcCategory?: string | null; lang?: string; policyMap?: Record<string, string | null>; tech?: string | null; autoText?: string | null } = {}): Row {
  let pa: derive.Coded | null = null;
  if (o.policyMap && o.srcCategory) {
    for (const lab of o.srcCategory.split(/\s*[;|]\s*/)) {
      const code = o.policyMap[strip(lab).toLowerCase()];
      if (code) { pa = [code, 'source_field']; break; }
    }
  }
  pa ??= derive.policyArea(text, o.srcCategory);
  [e.policy_area, e.policy_area_basis] = pa;
  [e.function, e.function_basis] = derive.functionOf(text);
  if (o.tech) { e.technology = o.tech; e.technology_basis = 'source_field'; } else [e.technology, e.technology_basis] = derive.technology(text, o.lang ?? 'en');
  [e.automation_level, e.automation_basis] = derive.automationLevel(o.autoText != null ? o.autoText : text);
  if (e.automation_level === 'fully_automated_decision' && e.automation_basis === 'rule') { e.automation_level = 'not_stated'; e.automation_basis = 'not_coded'; }
  return e;
}

/** Python's repr() of a string, as the collectors wrote it into some notes. */
export const pyRepr = (s: string) => (s.includes("'") && !s.includes('"') ? `"${s.replace(/\\/g, '\\\\')}"` : `'${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`);

/** A Python list literal of strings ("['a', 'b']") as its items, or null when the text is not one. */
export function pyList(s: string): string[] | null {
  const t = strip(s);
  if (!t.startsWith('[') || !t.endsWith(']')) return null;
  const out: string[] = [];
  let i = 1;
  const end = t.length - 1;
  while (i < end) {
    while (i < end && /[\s,]/.test(t[i]!)) i++;
    if (i >= end) break;
    const q = t[i]!;
    if (q !== "'" && q !== '"') return null;
    let v = ''; i++;
    for (;;) {
      if (i >= end) return null;
      const ch = t[i]!;
      if (ch === '\\') { const n = t[i + 1]; v += n === 'n' ? '\n' : n === 't' ? '\t' : n ?? ''; i += 2; continue; }
      if (ch === q) { i++; break; }
      v += ch; i++;
    }
    out.push(v);
  }
  return out;
}
