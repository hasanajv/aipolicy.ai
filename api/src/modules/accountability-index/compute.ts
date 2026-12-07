// The arithmetic of the aipolicy AI Accountability Index (docs/INDEX-METHOD.md §4–§6), following the OECD/JRC
// Handbook on Constructing Composite Indicators: indicators already on a common 0–1 scale (yes/no or a level, so the
// normalisation is the theoretical min–max of each indicator), pillar = mean of the RECORDED indicators of the pillar,
// index = equal-weight mean of the six pillars (0–100). Robustness: ranks under alternative weightings and two
// aggregation methods, published as rank ranges; internal consistency per pillar (Cronbach's alpha).
// Pure functions: no database, no randomness.
import { PILLARS, indicatorsOf, needed, type PillarId } from './indicators.js';

export type Values = Record<string, number | null>;   // indicator id → 0..1, or null (not recorded)
export interface PillarScore { score: number | null; recorded: number; of: number; needed: number; complete: boolean }
export interface UnitScore { pillars: Record<PillarId, PillarScore>; scored: boolean; score: number | null; gap: number | null; missing: { pillar: PillarId; indicators: string[] }[] }

const round = (x: number, d = 1) => Math.round(x * 10 ** d) / 10 ** d;
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

export function scoreUnit(v: Values): UnitScore {
  const pillars = {} as Record<PillarId, PillarScore>;
  const missing: UnitScore['missing'] = [];
  for (const p of PILLARS) {
    const inds = indicatorsOf(p.id);
    const rec = inds.filter((i) => v[i.id] != null);
    const need = needed(p.id);
    pillars[p.id] = { score: rec.length ? round(100 * mean(rec.map((i) => v[i.id]!))) : null, recorded: rec.length, of: inds.length, needed: need, complete: rec.length >= need };
    const miss = inds.filter((i) => v[i.id] == null).map((i) => i.id);
    if (miss.length) missing.push({ pillar: p.id, indicators: miss });
  }
  const scored = PILLARS.every((p) => pillars[p.id].complete);
  const score = scored ? round(mean(PILLARS.map((p) => pillars[p.id].score!))) : null;
  const gap = scored ? round(pillars.rules.score! - mean(PILLARS.filter((p) => p.id !== 'rules').map((p) => pillars[p.id].score!))) : null;
  return { pillars, scored, score, gap, missing };
}

// ---------------------------------------------------------------- robustness
export interface Weighting { id: string; label: string; w: Record<PillarId, number> }
const W = (o: Partial<Record<PillarId, number>>): Record<PillarId, number> => ({ rules: 1, practice: 1, visible: 1, tested: 1, enforcement: 1, redress: 1, ...o });
export const WEIGHTINGS: readonly Weighting[] = [
  { id: 'equal', label: 'Equal weights (the published index)', w: W({}) },
  { id: 'practice', label: 'Practice first: Rules at half weight', w: W({ rules: 0.5 }) },
  { id: 'visibility', label: 'Visible and tested systems at double weight', w: W({ visible: 2, tested: 2 }) },
  { id: 'consequences', label: 'Enforcement and redress at double weight', w: W({ enforcement: 2, redress: 2 }) },
  ...PILLARS.map((p) => ({ id: `without-${p.id}`, label: `Without pillar ${p.n} (${p.name})`, w: W({ [p.id]: 0 }) })),
];
export const AGGREGATIONS = [
  { id: 'arithmetic', label: 'Arithmetic mean (full compensation between pillars)' },
  { id: 'geometric', label: 'Geometric mean (a weak pillar is not fully offset by a strong one)' },
] as const;
export type Aggregation = typeof AGGREGATIONS[number]['id'];

export function aggregate(p: Record<PillarId, number>, w: Record<PillarId, number>, how: Aggregation): number {
  const ids = PILLARS.map((x) => x.id).filter((id) => w[id] > 0);
  const tw = ids.reduce((a, id) => a + w[id], 0);
  if (how === 'arithmetic') return ids.reduce((a, id) => a + w[id] * p[id], 0) / tw;
  // geometric on (score + 1) so a pillar at 0 does not zero the whole index; shifted back
  return Math.exp(ids.reduce((a, id) => a + w[id] * Math.log(p[id] + 1), 0) / tw) - 1;
}

/** Competition ranking (1 + the number of strictly higher scores), rounded to 0.1 first so equal scores tie. */
export function ranks(scores: Map<string, number>): Map<string, number> {
  const out = new Map<string, number>();
  const vals = [...scores.values()].map((s) => round(s));
  for (const [k, s] of scores) out.set(k, 1 + vals.filter((x) => x > round(s)).length);
  return out;
}

export interface Robustness {
  scenarios: { id: string; weighting: string; aggregation: Aggregation; label: string }[];
  ranks: Record<string, { central: number; low: number; high: number; by_scenario: Record<string, number> }>;
  consistency: Record<PillarId, { alpha: number | null; units: number; items: number; note: string }>;
}

/** Ranks of the scored units under every weighting × aggregation; the published rank is equal/arithmetic. */
export function robustness(units: Map<string, { pillars: Record<PillarId, PillarScore>; values: Values }>): Robustness {
  const scenarios: Robustness['scenarios'] = [];
  const per: Record<string, Map<string, number>> = {};
  for (const w of WEIGHTINGS) for (const a of AGGREGATIONS) {
    const id = `${w.id}/${a.id}`;
    scenarios.push({ id, weighting: w.id, aggregation: a.id, label: `${w.label}; ${a.label}` });
    const s = new Map<string, number>();
    for (const [k, u] of units) s.set(k, aggregate(Object.fromEntries(PILLARS.map((p) => [p.id, u.pillars[p.id].score ?? 0])) as Record<PillarId, number>, w.w, a.id));
    per[id] = ranks(s);
  }
  const out: Robustness['ranks'] = {};
  for (const k of units.keys()) {
    const by = Object.fromEntries(scenarios.map((s) => [s.id, per[s.id]!.get(k)!]));
    const all = Object.values(by);
    out[k] = { central: by['equal/arithmetic']!, low: Math.min(...all), high: Math.max(...all), by_scenario: by };
  }
  const consistency = {} as Robustness['consistency'];
  for (const p of PILLARS) consistency[p.id] = cronbach(indicatorsOf(p.id).map((i) => i.id), [...units.values()].map((u) => u.values));
  return { scenarios, ranks: out, consistency };
}

const variance = (xs: number[]) => { const m = mean(xs); return xs.reduce((a, x) => a + (x - m) ** 2, 0) / (xs.length - 1); };

/** Cronbach's alpha over the units with every item of the pillar recorded (listwise). Needs 3+ units and 2+ items. */
export function cronbach(items: string[], rows: Values[]): { alpha: number | null; units: number; items: number; note: string } {
  const full = rows.filter((r) => items.every((i) => r[i] != null));
  const k = items.length;
  if (k < 2 || full.length < 3) return { alpha: null, units: full.length, items: k, note: `Not computable: needs at least 3 jurisdictions with every indicator of the pillar recorded (${full.length} now).` };
  const itemVar = items.map((i) => variance(full.map((r) => r[i]!)));
  const totVar = variance(full.map((r) => items.reduce((a, i) => a + r[i]!, 0)));
  if (!(totVar > 0)) return { alpha: null, units: full.length, items: k, note: 'Not computable: the pillar totals do not vary between these jurisdictions.' };
  const alpha = (k / (k - 1)) * (1 - itemVar.reduce((a, b) => a + b, 0) / totVar);
  return { alpha: Math.round(alpha * 100) / 100, units: full.length, items: k, note: alpha >= 0.7 ? 'The indicators hang together well (0.7 or more).' : alpha >= 0.5 ? 'The indicators hang together moderately (0.5 to 0.7).' : 'The indicators hang together weakly (below 0.5): read the pillar indicator by indicator.' };
}

/** "between 4th and 7th" */
export const ordinal = (n: number) => { const s = ['th', 'st', 'nd', 'rd'], v = n % 100; return `${n}${s[(v - 20) % 10] || s[v] || s[0]}`; };
export const rankRange = (low: number, high: number) => (low === high ? ordinal(low) : `between ${ordinal(low)} and ${ordinal(high)}`);
