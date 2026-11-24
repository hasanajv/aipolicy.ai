// aipolicy Monthly (formerly the Weekly) — editorial selection (the AI path). Only eligible candidates are scored (one call to an economical model, minimal
// fields only); duplicates across modules are grouped first, so a development that appears as a Hub record, a news
// article and a research note is covered once, with links to all three. Weights are applied in code.
import { z } from 'zod';
import type { Db } from '../db.js';
import type { Ai } from '../ai/llm.js';
import { getPrompt } from '../ai/prompts.js';
import { tokens, similarity } from '../news/stages.js';
import { minimal } from './confidential.js';
import { weeklySettings, weeklyGate } from './settings.js';

const MODULE_ORDER = ['hub', 'datasets', 'research', 'registry', 'news'];   // on a tie, the primary record before the article about it
const WDIMS = ['global', 'policy', 'research', 'society', 'novelty', 'international', 'evidence'] as const;
const dim = z.number().min(0).max(10);
const scoreSchema = z.object({ scores: z.array(z.object({ id: z.string(), section: z.enum(['policy', 'research', 'society', 'watch', 'platform']), dims: z.object(Object.fromEntries(WDIMS.map((d) => [d, dim])) as Record<(typeof WDIMS)[number], typeof dim>),
  confidence: z.enum(['high', 'medium', 'low']), why: z.string().max(240) })) });

/** Group candidates that describe the same development: explicit links between modules first, then close titles. */
export function clusters(rows: { ref: string; title: string; links: string[] }[]) {
  const parent = new Map(rows.map((r) => [r.ref, r.ref]));
  const find = (x: string): string => (parent.get(x) === x ? x : find(parent.get(x)!));
  const join = (a: string, b: string) => { if (parent.has(a) && parent.has(b)) parent.set(find(a), find(b)); };
  for (const r of rows) for (const l of r.links) join(r.ref, l);
  for (let i = 0; i < rows.length; i++) for (let j = i + 1; j < rows.length; j++) if (similarity(tokens(rows[i]!.title), tokens(rows[j]!.title)) >= 0.7) join(rows[i]!.ref, rows[j]!.ref);
  return new Map(rows.map((r) => [r.ref, find(r.ref)]));
}

export async function selectForEdition(db: Db, ai: Ai | null, editionId: string) {
  const s = await weeklySettings(db);
  const ed = (await db.query<any>(`SELECT * FROM newsletter_editions WHERE id = $1`, [editionId])).rows[0];
  const all = (await db.query<any>(`SELECT * FROM newsletter_candidates WHERE edition_id = $1`, [editionId])).rows;
  const cl = clusters(all.map((r) => ({ ref: r.ref, title: r.title, links: r.cluster ? JSON.parse(r.cluster) : [] })));
  for (const r of all) await db.query(`UPDATE newsletter_candidates SET cluster = $3 WHERE edition_id = $1 AND ref = $2`, [editionId, r.ref, cl.get(r.ref)]);
  const excluded = new Set<string>(ed.excluded_refs ?? []), forced = new Set<string>(ed.forced_refs ?? []);
  const pool = all.filter((r) => r.eligible && !excluded.has(r.ref));
  // Score: an economical model, minimal fields. Without AI, fall back to the modules' own scores (never invented).
  let scored = new Map<string, { dims: Record<string, number>; section: string; confidence: string; why: string }>();
  let gen: any = null;
  if (ai && pool.length) {
    await weeklyGate(db, s, editionId, s.models.select);
    const r = await ai.json({ task: 'weekly.select', prompt: await getPrompt(db, 'weekly-selector'), schema: scoreSchema, model: s.models.select ?? undefined, effort: 'low', maxTokens: 800 + pool.length * 140,
      providers: s.models.fallback ? undefined : ['openai'], ref: editionId, input: { period: { start: ed.period_start, end: ed.period_end }, candidates: pool.map((p) => minimal(p)) } });
    scored = new Map(r.data.scores.filter((x) => pool.some((p) => p.cite === x.id)).map((x) => [x.id, { dims: x.dims, section: x.section, confidence: x.confidence, why: x.why }]));
    gen = { model: r.model, usage: r.usage };
  }
  const W = s.weights, total = WDIMS.reduce((a, d) => a + (W[d] ?? 0), 0) || 1;
  const fallbackSection = (p: any) => (p.dev_type === 'upcoming_milestone' ? 'watch' : p.module === 'datasets' && ['correction', 'register_entries', 'governance_indicator', 'dataset_figures'].includes(p.dev_type) ? 'platform' : p.module === 'research' ? 'research' : p.module === 'registry' ? 'platform' : ['society', 'safety'].includes(p.topic) ? 'society' : ['technology', 'research', 'business'].includes(p.topic) ? 'research' : 'policy');
  const rows = pool.map((p) => {
    const sc = scored.get(p.cite);
    const score = sc ? Math.round(WDIMS.reduce((a, d) => a + (sc.dims[d] ?? 0) * (W[d] ?? 0), 0) / total * 100) / 10 : null;
    return { ...p, cluster: cl.get(p.ref)!, score, dims: sc?.dims ?? null, section: sc?.section ?? fallbackSection(p), confidence: sc?.confidence ?? null, why: sc?.why ?? null };
  }).sort((a, b) => (b.score ?? 0) - (a.score ?? 0) || MODULE_ORDER.indexOf(a.module) - MODULE_ORDER.indexOf(b.module));
  // Choose: one item per cluster (the best-scored, preferring a Hub or Research record over the news article about it
  // only when scores tie), per-section limits from the target length, low-confidence items left for the editor.
  const perSection: Record<string, number> = { policy: ed.target_pages >= 4 ? 6 : 4, research: ed.target_pages >= 4 ? 4 : 3, society: ed.target_pages >= 4 ? 4 : 2, watch: 5, platform: 3 };
  const seen = new Set<string>(), count: Record<string, number> = {}, decisions = new Map<string, { included: boolean; reason: string }>();
  const minScore = 45;
  for (const r of rows) {
    if (!ed.categories.includes(r.section) && !(r.section === 'platform' && ed.categories.includes('watch')) && !forced.has(r.ref)) { decisions.set(r.ref, { included: false, reason: `Section ${r.section} not chosen for this edition` }); continue; }
    if (seen.has(r.cluster)) { decisions.set(r.ref, { included: false, reason: 'Same development as an included item (duplicate cluster); linked from it' }); continue; }
    if (!forced.has(r.ref)) {
      if (r.score != null && r.score < minScore && r.section !== 'watch') { decisions.set(r.ref, { included: false, reason: `Score ${r.score} below ${minScore}` }); continue; }
      if (r.confidence === 'low') { decisions.set(r.ref, { included: false, reason: 'Low confidence in the facts: left for the editor' }); continue; }
      if ((count[r.section] ?? 0) >= (perSection[r.section] ?? 3)) { decisions.set(r.ref, { included: false, reason: `Section ${r.section} is full; ranked lower than the items included` }); continue; }
    }
    seen.add(r.cluster);
    count[r.section] = (count[r.section] ?? 0) + 1;
    decisions.set(r.ref, { included: true, reason: forced.has(r.ref) ? 'Included by an editor' : r.score != null ? `Score ${r.score}: ${r.why ?? ''}`.trim() : 'Included (no AI score available)' });
  }
  for (const r of rows) {
    const d = decisions.get(r.ref)!;
    await db.query(`UPDATE newsletter_candidates SET score = $3, dims = $4::jsonb, section = $5, included = $6, reason = $7 WHERE edition_id = $1 AND ref = $2`,
      [editionId, r.ref, r.score, r.dims ? JSON.stringify(r.dims) : null, r.section, d.included, d.reason]);
  }
  for (const r of all.filter((x) => !x.eligible || excluded.has(x.ref))) await db.query(`UPDATE newsletter_candidates SET included = false, reason = $3 WHERE edition_id = $1 AND ref = $2`,
    [editionId, r.ref, excluded.has(r.ref) ? 'Excluded by an editor' : r.eligibility_reason]);
  const report = {
    at: new Date().toISOString(), candidates: all.length, eligible: pool.length, included: [...decisions.values()].filter((d) => d.included).length,
    confidentialityExclusions: all.filter((x) => !x.eligible).map((x) => ({ ref: x.ref, title: x.classification === 'public' ? x.title : `(${x.classification} record)`, reason: x.eligibility_reason })),
    needsApproval: all.filter((x) => x.classification === 'public_with_approval' && !x.approved_by).map((x) => ({ ref: x.ref, title: x.title })),
    duplicateClusters: [...new Set(all.map((x) => cl.get(x.ref)))].map((k) => all.filter((x) => cl.get(x.ref) === k)).filter((g) => g.length > 1).map((g) => g.map((x) => ({ ref: x.ref, title: x.title }))),
    missingInformation: rows.filter((r) => decisions.get(r.ref)?.included && (!r.url || !r.summary)).map((r) => ({ ref: r.ref, title: r.title, missing: [!r.url ? 'source link' : null, !r.summary ? 'summary' : null].filter(Boolean) })),
    sensitive: rows.filter((r) => decisions.get(r.ref)?.included && (r.classification === 'public_with_approval' || /court|enforcement|allegation/i.test(`${r.dev_type} ${r.topic}`))).map((r) => ({ ref: r.ref, title: r.title })),
    sections: count, scoring: gen ? { model: gen.model, costUsd: gen.usage?.costUsd ?? null } : { model: null, note: 'No AI provider: module scores and order used' },
  };
  await db.query(`UPDATE newsletter_editions SET selection = $2::jsonb, updated_at = now() WHERE id = $1`, [editionId, JSON.stringify(report)]);
  return report;
}
