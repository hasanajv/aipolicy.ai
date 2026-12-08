// Phase 10 B-E helpers (Monday prompt of 7 Dec 2026): dates as the source states them (day, month or year only), the
// class of a comparison answer, and the pages a record links to. Data: content/debates-live.json (published records only).
import LIVE from '../content/debates-live.json';

export { LIVE };
export const BILLS_BASE = '/intelligence-hub/law-and-standards/bills/';
export const COMPARE_BASE = '/intelligence-hub/law-and-standards/compare-proposals/';
export const DEBATES_BASE = '/observatories/policy-pipeline/debates/';

/** "2026-07-22" → "22 July 2026"; "2026-11" → "November 2026"; "2026" → "2026"; anything else as it is. Never adds a day. */
export function fmtDate(d) {
  const s = String(d ?? '');
  const m = /^(\d{4})(?:-(\d{2}))?(?:-(\d{2}))?$/.exec(s);
  if (!m) return s;
  if (!m[2]) return m[1];
  const date = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3] ?? 1)));
  return date.toLocaleDateString('en-GB', { ...(m[3] ? { day: 'numeric' } : {}), month: 'long', year: 'numeric', timeZone: 'UTC' });
}

export const cellClass = (v) => ({ Yes: 'yes', Partly: 'partly', No: 'no', 'Not addressed': 'not-addressed', not_researched: 'nr' }[v] ?? 'nr');
export const billHref = (slug) => `${BILLS_BASE}${slug}/`;
export const billBySlug = (slug) => LIVE.bills.find((b) => b.slug === slug) ?? null;
export const stageLabel = (k) => LIVE.stages.find((s) => s.key === k)?.label ?? k;
/** The key-text cards that name a bill, and the comparison rows that do. */
export const keyTextsFor = (slug) => LIVE.keyTexts.filter((k) => (k.bills ?? []).includes(slug));
export const compareRowsFor = (slug) => LIVE.compare.filter((r) => (r.bills ?? []).includes(slug));
