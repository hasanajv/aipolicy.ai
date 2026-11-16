// Automatic triage for incoming reports: a 0–10 priority and plain flags, computed from the coded answers.
// It orders the analysts' queue; it never decides anything about a report.
import { hmac } from '../crypto.js';

type Answers = Record<string, string | string[] | undefined>;

export const FLAGS = {
  safety: 'Health or safety harm',
  legal: 'Legal trouble',
  ongoing: 'Still affecting the person',
  wide_impact: 'Hundreds or more affected',
  evidence: 'Has evidence',
  ai_disclosed: 'Told a system decided',
  comparator: 'Knows someone treated differently',
  minor: 'Reporter under 18',
  wants_help: 'Wants help',
  insider: 'Insider or whistleblower',
  no_redress: 'Could not find how to challenge',
  transparency_gap: 'Not told, or reasons refused',
  identifiers_in_text: 'Text may contain identifiers',
} as const;
export type Flag = keyof typeof FLAGS;

const has = (a: Answers, id: string, code: string) => { const v = a[id]; return Array.isArray(v) ? v.includes(code) : v === code; };

/** E-mail addresses, phone numbers, IBAN-like account numbers. Deliberately loose: a hint for the analyst. */
export function mayContainIdentifiers(text: string) {
  return /[^\s@]+@[^\s@]+\.[a-z]{2,}/i.test(text)
    || /(?:\+|\b)\d[\d\s().-]{7,}\d\b/.test(text)
    || /\b[A-Z]{2}\d{2}(?:\s?[A-Z0-9]{4}){3,7}\b/.test(text);
}

export function triage(a: Answers, opts: { wantHelp?: boolean; texts?: (string | undefined)[] } = {}) {
  const flags = new Set<Flag>();
  let p = Math.max(0, Number(a.severity ?? 1) - 1);                         // severity 1–5 → 0–4
  if (has(a, 'harm_types', 'health_safety')) { flags.add('safety'); p += 2; }
  if (has(a, 'harm_types', 'legal') || has(a, 'decision_outcome', 'authorities')) { flags.add('legal'); p += 1; }
  if (has(a, 'ongoing', 'yes')) { flags.add('ongoing'); p += 1; }
  if (has(a, 'people_affected', 'hundreds') || has(a, 'people_affected', 'thousands_plus')) { flags.add('wide_impact'); p += 1; }
  const ev = (a.evidence as string[] | undefined) ?? [];
  if (ev.some((c) => c !== 'none_yet')) { flags.add('evidence'); p += 1; }
  if (has(a, 'ai_involvement', 'told')) { flags.add('ai_disclosed'); p += 1; }
  if (has(a, 'comparator', 'yes')) { flags.add('comparator'); p += 1; }
  if (has(a, 'age', 'u18')) { flags.add('minor'); p += 1; }
  if (opts.wantHelp) flags.add('wants_help');
  if (has(a, 'role', 'insider')) flags.add('insider');
  if (has(a, 'challenge', 'no_route')) flags.add('no_redress');
  if (has(a, 'disclosure', 'no') || has(a, 'explanation', 'refused')) flags.add('transparency_gap');
  if ((opts.texts ?? []).some((t) => t && mayContainIdentifiers(t))) flags.add('identifiers_in_text');
  return { priority: Math.min(10, p), flags: [...flags] };
}

const SUFFIX = /\b(inc|incorporated|ltd|limited|llc|plc|gmbh|ag|sa|sas|srl|bv|nv|ab|oy|as|corp|corporation|company|co|group|holding|holdings)\b/g;
export const normaliseOrg = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '')
  .replace(/[^\p{L}\p{N}]+/gu, ' ').replace(SUFFIX, ' ').replace(/\s+/g, ' ').trim();

/** Keyed hash of the organisation name, for grouping without decrypting. Null when there is no usable name. */
export function orgKey(secret: Buffer, org?: string | null) {
  const n = org ? normaliseOrg(org) : '';
  return n.length >= 2 ? hmac(secret, `org|${n}`) : null;
}
