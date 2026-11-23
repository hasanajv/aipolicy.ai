// Short quotations at entry (decision of 23 Nov 2026, docs/architecture/DECISIONS.md; docs/ACCOUNTABILITY-REMEDY.md §7).
//
// A field marked `quoteLimit` holds a text quoted from a source. When the licence of that source, as the source registry
// records it (src_sources.licence), is not an open reuse licence, the text is limited to a short quotation of at most
// `max` characters — at entry (save and checklist) and in the database where the observatory adds a trigger (migration 142
// for the Accountability & Remedy Observatory). The record pages and the exports then follow the same rule.
//
// "Open" is decided by written rules on the registry's free-text licence and is deliberately narrow; anything not
// recognised — no licence, "not stated", "not checked", ©, all rights reserved, own use only, no-derivatives,
// non-commercial or share-alike terms, a source the registry does not know — counts as RESTRICTED. The SQL function
// `aip_open_reuse_licence` (migration 142) applies the same three rules in the same order; test/accountability.test.ts
// checks both against the same list of licences.
import type { CheckItem, FieldDef, FullRecord, ObsSource } from './types.js';

/** 1. Terms that never allow reuse beyond a quotation, whatever else the text says. */
const NEVER = [/\b(ND|NC|SA)\b/, /no[\s-]?deriv|non[\s-]?commercial|share[\s-]?alike|all rights reserved|own[\s-]use|\bODbL\b|open database licen[cs]e/i];
/** 2. Public domain and its equivalents (also when the registry adds that no licence file exists). */
const PUBLIC_DOMAIN = /public domain|17 U\.?S\.?C\.?\s*(§\s*)?105|\bCC0\b|\bCC[\s-]?zero\b|\bPDDL\b/i;
/** A public-domain or CC0 mention negated or unconfirmed ("CC0 is NOT stated on the site") does not count. */
const UNCONFIRMED = /not stated|not verified|not checked|not determined/i;
/** 3. Anything that says the terms are unknown or reserved. */
const UNKNOWN = /not stated|no (explicit |formal |reuse )?licen[cs]e|no (reuse )?licen[cs]e or terms|not verified|not checked|not determined|not established|unknown|©|\(c\)|\bcopyright\b|own terms/i;
/** 4. Open reuse licences: Creative Commons Attribution, open government licences, the EU reuse decision, Etalab. */
const OPEN = /\bCC[\s-]?BY\b|creative commons attribution|\bOGL\b|open government licen[cs]e|\bEU[\s-]reuse\b|2011\/833|licence ouverte|etalab|\bODC[\s-]?BY\b|public information freely reusable|FR-public-information|US-Gov-public-information/i;

/** Whether a licence, as the source registry records it, is an open reuse licence. Unknown (null, empty) is not. */
export function isOpenReuseLicence(licence: string | null | undefined): boolean {
  const l = (licence ?? '').trim();
  if (!l) return false;
  if (NEVER.some((re) => re.test(l))) return false;
  if (PUBLIC_DOMAIN.test(l) && !UNCONFIRMED.test(l)) return true;
  if (UNKNOWN.test(l)) return false;
  return OPEN.test(l);
}

export const SHORTEN_MESSAGE = (max: number) => `Shorten this quotation to ${max} characters: the source's licence does not allow longer reuse.`;

/** The source a quoted field cites (its source field's address among the record's sources), if any. */
export function citedSource(r: Pick<FullRecord, 'sources'> & Record<string, any>, f: FieldDef): ObsSource | undefined {
  const url = f.quoteLimit ? r[f.quoteLimit.source] : null;
  return typeof url === 'string' && url ? r.sources.find((s) => s.url === url) : undefined;
}

/** The limit that applies to a quoted field of this record: `max` unless its cited source is openly licensed. */
export function quoteLimitOf(r: Pick<FullRecord, 'sources'> & Record<string, any>, f: FieldDef): number | null {
  if (!f.quoteLimit) return null;
  const s = citedSource(r, f);
  return s && (s.licence_open ?? isOpenReuseLicence(s.licence)) ? null : f.quoteLimit.max;
}

/** Fields whose text is longer than the short quotation allowed for its source. */
export function quoteViolations(fields: FieldDef[], r: Pick<FullRecord, 'sources'> & Record<string, any>, only?: Set<string>) {
  return fields.filter((f) => f.quoteLimit && (!only || only.has(f.name)) && typeof r[f.name] === 'string')
    .map((f) => ({ f, max: quoteLimitOf(r, f), n: [...String(r[f.name])].length }))
    .filter((x): x is { f: FieldDef; max: number; n: number } => x.max != null && x.n > x.max);
}

/** Checklist items (blocking): one per quoted field that has a text. */
export function quoteItems(fields: FieldDef[], r: FullRecord): CheckItem[] {
  return fields.filter((f) => f.quoteLimit && typeof r[f.name] === 'string' && r[f.name]).map((f) => {
    const max = quoteLimitOf(r, f), n = [...String(r[f.name])].length;
    const ok = max == null || n <= max;
    return { id: `quote_${f.name}`, ok, blocking: true,
      text: ok ? `${f.label}: ${max == null ? 'quoted from an openly licensed source' : `a short quotation (${n} of at most ${max} characters)`}` : `${f.label} (${n} characters): ${SHORTEN_MESSAGE(max!)}`,
      hint: ok ? undefined : `Licence of the cited source: ${citedSource(r, f)?.licence ?? 'not recorded in the source registry (treated as not open)'}. Keep the passage needed and leave the rest to the source address.` };
  });
}
