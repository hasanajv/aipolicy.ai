// Analysis for experiments: what each question shows, per version, with uncertainty and tests.
//
//   single / multi   share choosing each option (Wilson 95% CI); versions compared with a chi-square test
//   scale / slider   mean with 95% CI; two versions compared with Welch's t-test and Cohen's d
//   matrix           mean per statement and version
//   ranking          mean rank and share ranked first
//   conjoint         marginal means: how often a profile with each attribute level was chosen (95% CI)
//   cards            share of cards judged with each option, by attribute level
//   allocation       average points per option (95% CI)
//   maxdiff          best–worst score per item: (times best − times worst) ÷ times shown, from −100 to +100
//   sort             share of people putting each item in each pile
//   cards (timed)    also the median answer time per answer and per feature level
//   text             count (and the answers, for the team only)
// Optional: `by` breaks single/scale/slider results down by a core-profile question; `clean` leaves out
// responses with quality flags; `k` hides any figure based on fewer than k answers (public results).
import { normalise, PROFILE } from './profile.js';
import type { Design, Question } from './design.js';

export interface ResponseRow { condition: string; answers: Record<string, any>; quality?: string[] | null }

// ---------------------------------------------------------------- numerics
function lgamma(x: number): number {
  const c = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5];
  let y = x; const t = x + 5.5 - (x + 0.5) * Math.log(x + 5.5); let s = 1.000000000190015;
  for (const k of c) s += k / ++y;
  return -t + Math.log((2.5066282746310005 * s) / x);
}
function betacf(a: number, b: number, x: number) {
  let m2, aa, del; const qab = a + b, qap = a + 1, qam = a - 1; let c = 1, d = 1 - (qab * x) / qap;
  if (Math.abs(d) < 1e-30) d = 1e-30; d = 1 / d; let h = d;
  for (let m = 1; m <= 200; m++) {
    m2 = 2 * m; aa = (m * (b - m) * x) / ((qam + m2) * (a + m2));
    d = 1 + aa * d; if (Math.abs(d) < 1e-30) d = 1e-30; c = 1 + aa / c; if (Math.abs(c) < 1e-30) c = 1e-30; d = 1 / d; h *= d * c;
    aa = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2));
    d = 1 + aa * d; if (Math.abs(d) < 1e-30) d = 1e-30; c = 1 + aa / c; if (Math.abs(c) < 1e-30) c = 1e-30; d = 1 / d; del = d * c; h *= del;
    if (Math.abs(del - 1) < 3e-12) break;
  }
  return h;
}
const ibeta = (a: number, b: number, x: number) => {
  if (x <= 0) return 0; if (x >= 1) return 1;
  const bt = Math.exp(lgamma(a + b) - lgamma(a) - lgamma(b) + a * Math.log(x) + b * Math.log(1 - x));
  return x < (a + 1) / (a + b + 2) ? (bt * betacf(a, b, x)) / a : 1 - (bt * betacf(b, a, 1 - x)) / b;
};
/** Two-sided p-value of Student's t with df degrees of freedom. */
export const tPValue = (t: number, df: number) => ibeta(df / 2, 0.5, df / (df + t * t));
function gammq(a: number, x: number) {               // upper regularised gamma Q(a, x)
  if (x <= 0) return 1;
  if (x < a + 1) { let sum = 1 / a, del = sum, ap = a; for (let n = 0; n < 300; n++) { del *= x / ++ap; sum += del; if (Math.abs(del) < Math.abs(sum) * 3e-12) break; } return 1 - sum * Math.exp(-x + a * Math.log(x) - lgamma(a)); }
  let b = x + 1 - a, c = 1e30, d = 1 / b, h = d;
  for (let i = 1; i < 300; i++) { const an = -i * (i - a); b += 2; d = an * d + b; if (Math.abs(d) < 1e-30) d = 1e-30; c = b + an / c; if (Math.abs(c) < 1e-30) c = 1e-30; d = 1 / d; const del = d * c; h *= del; if (Math.abs(del - 1) < 3e-12) break; }
  return Math.exp(-x + a * Math.log(x) - lgamma(a)) * h;
}
export const chiSquareP = (x2: number, df: number) => gammq(df / 2, x2 / 2);

const round = (x: number, d = 1) => Math.round(x * 10 ** d) / 10 ** d;
export const median = (xs: number[]) => { if (!xs.length) return null; const a = xs.slice().sort((x, y) => x - y), m = a.length >> 1; return a.length % 2 ? a[m]! : Math.round((a[m - 1]! + a[m]!) / 2); };
/** Wilson score interval for a proportion, in percent. */
export function wilson(k: number, n: number) {
  if (!n) return { pct: null, lo: null, hi: null };
  const z = 1.96, p = k / n, den = 1 + (z * z) / n, mid = (p + (z * z) / (2 * n)) / den, half = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / den;
  return { pct: round(p * 100), lo: round(Math.max(0, mid - half) * 100), hi: round(Math.min(1, mid + half) * 100) };
}
export function describe(vals: number[]) {
  const n = vals.length;
  if (!n) return { n, mean: null, sd: null, lo: null, hi: null };
  const mean = vals.reduce((a, b) => a + b, 0) / n;
  const sd = n > 1 ? Math.sqrt(vals.reduce((a, b) => a + (b - mean) ** 2, 0) / (n - 1)) : 0;
  const half = n > 1 ? 1.96 * (sd / Math.sqrt(n)) : 0;
  return { n, mean: round(mean, 2), sd: round(sd, 2), lo: round(mean - half, 2), hi: round(mean + half, 2) };
}
export function welch(a: number[], b: number[]) {
  if (a.length < 2 || b.length < 2) return null;
  const da = describe(a), db = describe(b);
  const va = da.sd! ** 2 / a.length, vb = db.sd! ** 2 / b.length;
  if (va + vb === 0) return da.mean === db.mean ? null : { diff: round(da.mean! - db.mean!, 2), t: null, df: null, p: 0, d: null };   // no spread at all: the groups simply differ
  const t = (da.mean! - db.mean!) / Math.sqrt(va + vb);
  const df = (va + vb) ** 2 / (va ** 2 / (a.length - 1) + vb ** 2 / (b.length - 1));
  const pooled = Math.sqrt(((a.length - 1) * da.sd! ** 2 + (b.length - 1) * db.sd! ** 2) / (a.length + b.length - 2));
  return { diff: round(da.mean! - db.mean!, 2), t: round(t, 2), df: round(df, 1), p: round(tPValue(t, df), 4), d: pooled ? round((da.mean! - db.mean!) / pooled, 2) : null };
}
/** Chi-square test of independence on a versions × options table of counts. */
export function chiSquare(table: number[][]) {
  const rows = table.filter((r) => r.reduce((a, b) => a + b, 0) > 0);
  if (rows.length < 2) return null;
  const cols = rows[0]!.map((_, j) => rows.reduce((a, r) => a + r[j]!, 0));
  const keep = cols.map((c) => c > 0);
  const t = rows.map((r) => r.filter((_, j) => keep[j]));
  const colT = cols.filter((_, j) => keep[j]);
  if (colT.length < 2) return null;
  const N = colT.reduce((a, b) => a + b, 0);
  let x2 = 0;
  t.forEach((r) => { const rt = r.reduce((a, b) => a + b, 0); r.forEach((o, j) => { const e = (rt * colT[j]!) / N; x2 += (o - e) ** 2 / e; }); });
  const df = (t.length - 1) * (colT.length - 1);
  return { x2: round(x2, 2), df, p: round(chiSquareP(x2, df), 4) };
}

// ---------------------------------------------------------------- per question
const hide = (n: number, k: number) => n < k;

function analyseQuestion(q: Question, versions: { id: string; name: string }[], rows: ResponseRow[], k: number) {
  const shown = versions.filter((v) => !q.conditions?.length || q.conditions.includes(v.id) || q.id.startsWith('p_'));
  const per = shown.map((v) => ({ v, rs: rows.filter((r) => r.condition === v.id && r.answers[q.id] !== undefined) }));
  const base = { id: q.id, type: q.type, prompt: q.prompt, attentionCheck: !!q.check };
  switch (q.type) {
    case 'single': case 'multi': {
      const opts = q.options ?? [];
      const perVersion = per.map(({ v, rs }) => ({ version: v.id, name: v.name, answered: rs.length, suppressed: hide(rs.length, k),
        options: hide(rs.length, k) ? [] : opts.map((o) => { const c = rs.filter((r) => [r.answers[q.id]].flat().includes(o.code)).length; return { code: o.code, label: o.label, n: c, ...wilson(c, rs.length) }; }) }));
      const test = q.type === 'single' && per.length > 1 && per.every((p) => !hide(p.rs.length, k)) ? chiSquare(per.map(({ rs }) => opts.map((o) => rs.filter((r) => r.answers[q.id] === o.code).length))) : null;
      return { ...base, options: opts, perVersion, test, testName: test ? 'Chi-square test: do the versions differ?' : null };
    }
    case 'scale': case 'slider': {
      const vals = (rs: ResponseRow[]) => rs.map((r) => Number(r.answers[q.id]));
      const perVersion = per.map(({ v, rs }) => ({ version: v.id, name: v.name, answered: rs.length, suppressed: hide(rs.length, k), ...(hide(rs.length, k) ? {} : describe(vals(rs))),
        histogram: hide(rs.length, k) || q.type === 'slider' ? undefined : Object.fromEntries(Array.from({ length: q.scale!.max - q.scale!.min + 1 }, (_, i) => [q.scale!.min + i, vals(rs).filter((x) => x === q.scale!.min + i).length])) }));
      const test = per.length === 2 && per.every((p) => !hide(p.rs.length, k)) ? welch(vals(per[0]!.rs), vals(per[1]!.rs)) : null;
      return { ...base, scale: q.scale, perVersion, test, testName: test ? `Welch t-test: ${per[0]!.v.name} minus ${per[1]!.v.name}` : null };
    }
    case 'matrix': {
      const perVersion = per.map(({ v, rs }) => ({ version: v.id, name: v.name, answered: rs.length, suppressed: hide(rs.length, k),
        statements: hide(rs.length, k) ? [] : q.statements!.map((s) => ({ code: s.code, label: s.label, ...describe(rs.map((r) => r.answers[q.id]?.[s.code]).filter((x) => typeof x === 'number')) })) }));
      return { ...base, scale: q.scale, perVersion };
    }
    case 'ranking': {
      const opts = q.options ?? [];
      const perVersion = per.map(({ v, rs }) => ({ version: v.id, name: v.name, answered: rs.length, suppressed: hide(rs.length, k),
        options: hide(rs.length, k) ? [] : opts.map((o) => {
          const ranks = rs.map((r) => (r.answers[q.id] as string[]).indexOf(o.code) + 1);
          return { code: o.code, label: o.label, meanRank: describe(ranks).mean, first: wilson(ranks.filter((x) => x === 1).length, rs.length).pct };
        }).sort((a, b) => (a.meanRank ?? 99) - (b.meanRank ?? 99)) }));
      return { ...base, perVersion };
    }
    case 'conjoint': {
      // Marginal means: of all profiles shown with a level, the share that was chosen (0.5 = no effect).
      const perVersion = per.map(({ v, rs }) => {
        const tasks = rs.flatMap((r) => r.answers[q.id] as { a: Record<string, string>; b: Record<string, string>; choice: string }[]);
        const profiles = tasks.flatMap((t) => [{ p: t.a, chosen: t.choice === 'a' }, { p: t.b, chosen: t.choice === 'b' }]);
        return { version: v.id, name: v.name, answered: rs.length, choices: tasks.length, suppressed: hide(rs.length, k),
          attributes: hide(rs.length, k) ? [] : q.attributes!.map((a) => ({ code: a.code, label: a.label, levels: a.levels.map((l) => {
            const with_ = profiles.filter((x) => x.p[a.code] === l.code);
            return { code: l.code, label: l.label, shown: with_.length, ...wilson(with_.filter((x) => x.chosen).length, with_.length) };
          }) })) };
      });
      return { ...base, perVersion, note: 'Share of profiles with each level that people chose. 50% means the level made no difference.' };
    }
    case 'cards': {
      const opts = q.options ?? [];
      const perVersion = per.map(({ v, rs }) => {
        const cards = rs.flatMap((r) => r.answers[q.id] as { levels: Record<string, string>; answer: string }[]);
        return { version: v.id, name: v.name, answered: rs.length, cards: cards.length, suppressed: hide(rs.length, k),
          overall: hide(rs.length, k) ? [] : opts.map((o) => ({ code: o.code, label: o.label, ...wilson(cards.filter((c) => c.answer === o.code).length, cards.length),
            ...((q as any).timed ? { medianMs: median(cards.filter((c: any) => c.answer === o.code && typeof c.ms === 'number').map((c: any) => c.ms)) } : {}) })),
          attributes: hide(rs.length, k) ? [] : q.attributes!.map((a) => ({ code: a.code, label: a.label, levels: a.levels.map((l) => {
            const sub = cards.filter((c) => c.levels[a.code] === l.code);
            return { code: l.code, label: l.label, cards: sub.length, options: opts.map((o) => ({ code: o.code, label: o.label, ...wilson(sub.filter((c) => c.answer === o.code).length, sub.length) })) };
          }) })) };
      });
      return { ...base, options: opts, perVersion };
    }
    case 'allocation': {
      const opts = q.options ?? [];
      const perVersion = per.map(({ v, rs }) => ({ version: v.id, name: v.name, answered: rs.length, suppressed: hide(rs.length, k), total: q.total,
        options: hide(rs.length, k) ? [] : opts.map((o) => ({ code: o.code, label: o.label, ...describe(rs.map((r) => Number(r.answers[q.id]?.[o.code] ?? 0))) })).sort((a, b) => (b.mean ?? 0) - (a.mean ?? 0)) }));
      return { ...base, total: q.total, perVersion };
    }
    case 'maxdiff': {
      const opts = q.options ?? [];
      const perVersion = per.map(({ v, rs }) => {
        const sets = rs.flatMap((r) => r.answers[q.id] as { set: string[]; best: string; worst: string }[]);
        return { version: v.id, name: v.name, answered: rs.length, suppressed: hide(rs.length, k),
          items: hide(rs.length, k) ? [] : opts.map((o) => {
            const shown = sets.filter((x) => x.set.includes(o.code)).length, best = sets.filter((x) => x.best === o.code).length, worst = sets.filter((x) => x.worst === o.code).length;
            return { code: o.code, label: o.label, shown, best, worst, score: shown ? round(((best - worst) / shown) * 100) : null, bestPct: wilson(best, shown).pct };
          }).sort((a, b) => (b.score ?? -999) - (a.score ?? -999)) };
      });
      return { ...base, perVersion, note: 'Score from −100 (always least important) to +100 (always most important).' };
    }
    case 'sort': {
      const opts = q.options ?? [], piles = (q as any).buckets as { code: string; label: string }[];
      const perVersion = per.map(({ v, rs }) => ({ version: v.id, name: v.name, answered: rs.length, suppressed: hide(rs.length, k), buckets: piles,
        items: hide(rs.length, k) ? [] : opts.map((o) => {
          const placed = rs.filter((r) => r.answers[q.id]?.[o.code] !== undefined);
          return { code: o.code, label: o.label, placed: placed.length, piles: piles.map((b) => ({ code: b.code, label: b.label, ...wilson(placed.filter((r) => r.answers[q.id][o.code] === b.code).length, placed.length) })) };
        }) }));
      return { ...base, buckets: piles, perVersion };
    }
    case 'info': case 'story': return null;
    default:
      return { ...base, perVersion: per.map(({ v, rs }) => ({ version: v.id, name: v.name, answered: rs.length })), texts: per.flatMap(({ v, rs }) => rs.slice(0, 200).map((r) => ({ version: v.name, text: String(r.answers[q.id]) }))) };
  }
}

/** Full analysis of a study. `by` = a core-profile question id; then single/scale/slider results are broken down by it. */
export function analyse(raw: Design, rows0: ResponseRow[], { clean = false, k = 1, by, includeText = true }: { clean?: boolean; k?: number; by?: string; includeText?: boolean } = {}) {
  const d = normalise(raw);
  const rows = clean ? rows0.filter((r) => !(r.quality ?? []).length) : rows0;
  const versions = d.conditions.map((v) => ({ id: v.id, name: v.name, n: rows.filter((r) => r.condition === v.id).length }));
  const all = [...d.questions, ...(d.settings.profile ? PROFILE : [])];
  const questions = all.map((q) => analyseQuestion(q, versions, rows, k)).filter(Boolean).map((r: any) => (includeText ? r : { ...r, texts: undefined }));
  let breakdown = null;
  const byQ = by ? PROFILE.find((p) => p.id === by) : null;
  if (byQ && d.settings.profile) {
    breakdown = { by: byQ.id, prompt: byQ.prompt, groups: byQ.options!.filter((o) => o.code !== 'pnts').map((o) => {
      const sub = rows.filter((r) => r.answers[byQ.id] === o.code);
      const pooled = versions.map((v) => ({ ...v, id: v.id }));
      return { code: o.code, label: o.label, n: sub.length, suppressed: hide(sub.length, k),
        questions: hide(sub.length, k) ? [] : d.questions.filter((q) => ['single', 'scale', 'slider'].includes(q.type) && !q.check).map((q) => analyseQuestion(q, pooled, sub, k)) };
    }) };
  }
  return { total: rows.length, excluded: rows0.length - rows.length, versions, questions, breakdown };
}

/** "How others answered": pooled shares for single questions and means for scale/slider, only with enough answers. */
export function othersAnswered(raw: Design, rows: ResponseRow[], k: number) {
  const d = normalise(raw);
  return d.questions.filter((q) => ['single', 'scale', 'slider'].includes(q.type) && !q.check).map((q) => {
    const rs = rows.filter((r) => r.answers[q.id] !== undefined);
    if (rs.length < k) return null;
    if (q.type === 'single') return { id: q.id, prompt: q.prompt, type: q.type, n: rs.length, options: q.options!.map((o) => ({ code: o.code, label: o.label, pct: Math.round((rs.filter((r) => r.answers[q.id] === o.code).length / rs.length) * 100) })) };
    return { id: q.id, prompt: q.prompt, type: q.type, n: rs.length, scale: q.scale, mean: describe(rs.map((r) => Number(r.answers[q.id]))).mean };
  }).filter(Boolean);
}

/** Plain-language key findings from an analysis (for the Results tab and the AI summary draft). Only what the numbers show. */
export function keyFindings(a: ReturnType<typeof analyse>) {
  const out: { question: string; text: string; strong: boolean }[] = [];
  const multi = a.versions.length > 1;
  const pv1 = (q: any) => q.perVersion?.find((p: any) => !p.suppressed && p.answered);
  for (const q of a.questions as any[]) {
    if (q.id.startsWith('p_') || q.attentionCheck) continue;
    const p = pv1(q);
    if (!p) continue;
    if (q.test && q.perVersion.length >= 2) {
      const [x, y] = q.perVersion;
      if (q.test.p < 0.05) {
        if (q.type === 'scale' || q.type === 'slider') out.push({ question: q.prompt, strong: true, text: `${q.prompt} — ${x.name}: ${x.mean}, ${y.name}: ${y.mean} (difference ${q.test.diff}, p ${q.test.p < 0.001 ? '< 0.001' : '= ' + q.test.p}).` });
        else out.push({ question: q.prompt, strong: true, text: `${q.prompt} — answers differ clearly between versions (p ${q.test.p < 0.001 ? '< 0.001' : '= ' + q.test.p}).` });
        continue;
      }
      out.push({ question: q.prompt, strong: false, text: `${q.prompt} — no clear difference between versions (p = ${q.test.p}).` });
      continue;
    }
    if (q.type === 'single' || q.type === 'multi') {
      const top = p.options.slice().sort((m: any, n: any) => (n.pct ?? 0) - (m.pct ?? 0))[0];
      if (top) out.push({ question: q.prompt, strong: top.pct >= 50, text: `${q.prompt} — most common answer: “${top.label}” (${top.pct}%${multi ? `, ${p.name}` : ''}).` });
    } else if (q.type === 'scale' || q.type === 'slider') {
      out.push({ question: q.prompt, strong: false, text: `${q.prompt} — average ${p.mean} on a scale from ${q.scale.min} to ${q.scale.max} (95% CI ${p.lo}–${p.hi}).` });
    } else if (q.type === 'conjoint') {
      const best = p.attributes.map((at: any) => { const ls = at.levels.filter((l: any) => l.pct != null); const hi = ls.reduce((m: any, l: any) => (l.pct > m.pct ? l : m), ls[0]); const lo = ls.reduce((m: any, l: any) => (l.pct < m.pct ? l : m), ls[0]); return { at, hi, lo, spread: hi && lo ? hi.pct - lo.pct : 0 }; })
        .sort((m: any, n: any) => n.spread - m.spread)[0];
      if (best?.hi) out.push({ question: q.prompt, strong: best.spread >= 15, text: `${best.at.label} mattered most: profiles with “${best.hi.label}” were chosen ${best.hi.pct}% of the time, with “${best.lo.label}” ${best.lo.pct}%.` });
    } else if (q.type === 'cards') {
      const first = q.options[0];
      const best = p.attributes.flatMap((at: any) => at.levels.map((l: any) => ({ at, l, pct: l.options[0]?.pct ?? 0 }))).sort((m: any, n: any) => n.pct - m.pct)[0];
      if (best) out.push({ question: q.prompt, strong: true, text: `Cards with “${best.l.label}” (${best.at.label.toLowerCase()}) were judged “${first.label}” most often: ${best.pct}%.` });
    } else if (q.type === 'maxdiff') {
      const top = p.items[0], bottom = p.items[p.items.length - 1];
      if (top) out.push({ question: q.prompt, strong: true, text: `Most important: “${top.label}” (score ${top.score}); least important: “${bottom.label}” (score ${bottom.score}).` });
    } else if (q.type === 'allocation') {
      const top = p.options[0];
      if (top) out.push({ question: q.prompt, strong: true, text: `“${top.label}” received the most points: ${top.mean} of ${q.total} on average.` });
    } else if (q.type === 'sort') {
      const last = q.buckets[q.buckets.length - 1];
      const most = p.items.map((it: any) => ({ it, pct: it.piles.find((b: any) => b.code === last.code)?.pct ?? 0 })).sort((m: any, n: any) => n.pct - m.pct)[0];
      if (most) out.push({ question: q.prompt, strong: true, text: `“${most.it.label}” was put in “${last.label}” most often (${most.pct}%).` });
    } else if (q.type === 'ranking') {
      const top = p.options[0];
      if (top) out.push({ question: q.prompt, strong: false, text: `Ranked first most often: “${top.label}” (${top.first}% put it first).` });
    }
  }
  return out.sort((m, n) => Number(n.strong) - Number(m.strong));
}
