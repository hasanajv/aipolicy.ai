// Collection for the AI System Evaluation & Audit Observatory (M3.15), on the shared connector interface and HTTP client
// (M4.3): each linked source with `collect` on (obs_dataset_sources) is read by its GENERIC connector (configuration only:
// the UK AI Security Institute's sitemap, the evaluations page of NIST's CAISSI), its documents are stored by the runner
// by their licence (M4.4), and every item that matches the source's written rules becomes a CANDIDATE in review — one
// candidate per address, never two (an address already cited by a record of the observatory is not added again).
// Nothing is published; no AI is used. One failing source never stops another (each source is its own queue job).
//
// A candidate holds only what the listing states: the address (the report), its title as listed — or, where the listing
// gives none, a title read from the address and marked as such — and the publisher (the site's institution). It never
// fills who evaluated (a publisher is not assumed to be the evaluator, and a joint evaluation names two), the
// independence, the system, its version, the configuration, the test period, a result or an outcome: a person reads them
// in the report. The kind and the category may be read by written keyword rules ("keyword rule" until confirmed).
import { z } from 'zod';
import type { Db } from '../../../db.js';
import type { Fetcher } from '../../../core/http.js';
import { collectSource, NotCollectableError } from '../../connectors/registry.js';
import { defineJob } from '../../jobs/registry.js';
import { PermanentJobError } from '../../jobs/queue.js';
import { collectable } from '../../sources/vocab.js';
import { createRecord, type Actor } from '../../observatory/store.js';
import { EVALUATIONS } from './definition.js';
import { EVALUATION_SOURCES } from './sources.js';

export const COLLECTOR = (sourceId: string): Actor => ({ name: `evaluation collection (${sourceId})`, kind: 'system' });

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '');
/** Whole-word, accent- and case-insensitive matching of written keywords (short capitals such as AI must match in capitals). */
export function keywordMatcher(keywords: string[]) {
  const rules = keywords.filter((k) => k.trim()).map((k) => ({ k, re: new RegExp(`(^|[^\\p{L}\\p{N}])${esc(fold(k.trim()))}(?=$|[^\\p{L}\\p{N}])`, /^[A-Z.]{2,4}$/.test(k.trim()) ? 'u' : 'iu') }));
  return (text: string) => { const t = fold(text); return rules.filter((r) => r.re.test(t)).map((r) => r.k); };
}
/** The last path segment of an address as words ("pre-deployment-evaluation-of-x" → "pre-deployment evaluation of x"). */
export function slugWords(url: string) {
  try { const seg = new URL(url).pathname.split('/').filter(Boolean).pop() ?? ''; return decodeURIComponent(seg).replace(/\.[a-z0-9]{2,5}$/i, '').replace(/-/g, ' ').replace(/\bpre deployment\b/i, 'pre-deployment').trim(); }
  catch { return ''; }
}
/** Kind and category by written keyword rules on the title and the address (first match wins; null when none). */
export const COLLECT_TYPE_RULES: [RegExp, string][] = [[/pre-?deployment/i, 'pre_deployment_test'], [/red[- ]?team/i, 'red_teaming'], [/\baudit/i, 'audit'], [/benchmark/i, 'benchmark_study']];
export const COLLECT_CATEGORY_RULES: [RegExp, string][] = [[/cyber|security|misuse|jailbreak|safeguard/i, 'security'], [/\bbias|fairness/i, 'bias_fairness'], [/safety|sabotage|misalign/i, 'safety']];
const byRule = (rules: [RegExp, string][], t: string) => rules.find(([re]) => re.test(t))?.[1] ?? null;

/** An address already cited by a record of the observatory (the same report never makes two candidates). */
export async function alreadyCited(db: Db, url: string, exceptKey?: string) {
  return (await db.query(`SELECT 1 FROM obs_sources s JOIN obs_records o ON o.id = s.record_id WHERE o.dataset = 'evaluations' AND aip_url_key(s.url) = aip_url_key($1)
    AND ($2::text IS NULL OR o.key <> $2) LIMIT 1`, [url, exceptKey ?? null])).rows.length > 0;
}
const urlKey = (u: string) => { try { const x = new URL(u); x.hash = ''; return `${x.protocol}//${x.host.toLowerCase()}${x.pathname.replace(/\/+$/, '')}${x.search}`; } catch { return u; } };

export async function collectForEvaluations(db: Db, sourceId: string, o: { fetcher?: Fetcher; jobId?: number | null; now?: Date } = {}) {
  const link = (await db.query<any>(`SELECT l.collect, l.keywords, s.name, s.country, s.institution, s.enabled, s.access, s.connector FROM obs_dataset_sources l JOIN src_sources s ON s.id = l.source_id
    WHERE l.dataset = 'evaluations' AND l.source_id = $1`, [sourceId])).rows[0];
  if (!link) throw new NotCollectableError(`${sourceId} is not a source of the AI System Evaluation & Audit Observatory`);
  if (!link.collect) throw new NotCollectableError(`${sourceId} is read by a person or through the Algorithm Register for the evaluation observatory (collection is off)`);
  if (!collectable(link.access)) throw new NotCollectableError(`${sourceId}: only free public sources are collected`);
  const r = await collectSource(db, sourceId, { fetcher: o.fetcher, jobId: o.jobId ?? null, actor: 'evaluation collection', keepItems: true, now: o.now });
  const stats = { source_id: sourceId, ok: r.ok, error: r.error ?? null, error_class: r.error_class ?? null, items: r.items, matched: 0, created: 0, existing: 0, already_cited: 0,
    failed: [] as string[], documents: r.documents };
  if (!r.ok) return stats;
  const match = keywordMatcher(link.keywords?.length ? link.keywords : EVALUATIONS.keywords);
  const today = (o.now ?? new Date()).toISOString().slice(0, 10);
  const publisher: string = EVALUATION_SOURCES.find((s) => s.id === sourceId)?.publisher ?? link.institution ?? link.name;
  for (const it of r.all ?? []) {
    if (!it.url) continue;
    const words = slugWords(it.url);
    const kws = match(`${it.title ?? ''} ${it.summary ?? ''} ${words}`);
    if (!kws.length) continue;
    stats.matched++;
    const key = `collected:${sourceId}:${urlKey(it.url)}`;
    const exists = (await db.query(`SELECT 1 FROM obs_records WHERE key = $1`, [key])).rows.length > 0;
    if (!exists && await alreadyCited(db, it.url)) { stats.already_cited++; continue; }
    const listed = it.title?.trim() || null;
    const shown = listed ?? (words ? words.charAt(0).toUpperCase() + words.slice(1) : it.url);
    const both = `${listed ?? ''} ${words}`;
    const type = byRule(COLLECT_TYPE_RULES, both), category = byRule(COLLECT_CATEGORY_RULES, both);
    const note = [`Collected from ${link.name}${it.published ? ` (listed ${String(it.published).slice(0, 10)}${link.connector === 'sitemap' ? ', the sitemap’s last-modified date, not a publication date' : ''})` : ''}; matched: ${kws.join(', ')}.`,
      listed ? null : 'The listing gives no title: the title was read from the address — replace it with the report’s own title.',
      'Read the report. Record who performed the evaluation and whether they are independent only as the report states it (the publisher is not assumed to be the evaluator; joint evaluations name each evaluator). If the developer evaluated its own system, the record is labelled "self-reported by the developer".',
      'Record the system or model and its version, the configuration and the test period as the report states them, or mark each "not stated": a result applies only to the version, configuration and date tested.',
      'Quote the methodology, results, findings, limitations and uncertainty (or mark each not stated); record a pass/fail, score or rating only if the report states one. Reject the candidate if it is not an evaluation of a system or model.'].filter(Boolean).join(' ');
    try {
      const res = await createRecord(db, EVALUATIONS, {
        key, origin: `collector:${sourceId}`, origin_ref: it.url,
        methodNote: `collected by connector from ${sourceId}; only the listing's address and title copied; not yet reviewed`,
        fields: {
          title: `${publisher} — ${shown}`.slice(0, 300), country: /^[A-Z]{2}$/.test(link.country ?? '') || ['EU', 'INT'].includes(link.country) ? link.country : null,
          evaluation_type: type, type_basis: type ? 'keyword_rule' : null, category, category_basis: category ? 'keyword_rule' : null,
          publisher_name: String(publisher).slice(0, 300), report_title: listed?.slice(0, 600) ?? null, report_url: it.url, report_availability: 'published',
          status_as_of: today, review_note: note,
          selection_basis: `Collection: ${link.name}; written rules (address pattern of the connector configuration and keywords: ${kws.join(', ')})`,
        },
        sources: [{ url: it.url, title: shown.slice(0, 600), publisher, source_type: 'evaluation_report', role: 'establishes_status', date: link.connector === 'sitemap' ? null : it.published?.slice(0, 10) ?? null,
          source_id: sourceId, origin: `collector:${sourceId}` }],
      }, COLLECTOR(sourceId));
      if (res.created) stats.created++; else stats.existing++;
    } catch (e) { const x = e as Error & { extra?: { field?: string; message?: string } }; stats.failed.push(`${it.url}: ${x.message}${x.extra?.field ? ` (${x.extra.field}: ${x.extra.message ?? ''})` : ''}`.slice(0, 240)); }
  }
  return stats;
}

export const EVALUATION_COLLECT = defineJob<z.ZodObject<{ source_id: z.ZodString }>, { fetcher?: Fetcher }>({
  type: 'evaluation_collect_source', label: 'AI System Evaluation & Audit Observatory: collect one source into the review queue (candidates only)', queue: 'collect', dataset: 'evaluations', area: 'observatories', class: 'A',
  payload: z.object({ source_id: z.string().min(1).max(200) }), leaseMinutes: 20, maxAttempts: 3, priority: 6,
  idempotencyKey: (p) => `evaluation-collect:${p.source_id}:${new Date().toISOString().slice(0, 10)}`,
  concurrencyKey: (p) => `source:${p.source_id}`,
  run: async (ctx, p) => {
    let r;
    try { r = await collectForEvaluations(ctx.db, p.source_id, { fetcher: ctx.deps?.fetcher, jobId: ctx.job.id }); }
    catch (e) { if (e instanceof NotCollectableError) throw new PermanentJobError(e.message, 'validation'); throw e; }
    await ctx.log(r.ok ? 'info' : 'warn', r.ok ? `${r.items} items, ${r.matched} matched, ${r.created} new candidates, ${r.already_cited} already cited` : `${r.error_class}: ${r.error}`);
    if (!r.ok && ['network', 'http_5xx'].includes(r.error_class ?? '')) throw Object.assign(new Error(r.error ?? 'collection failed'), { errorClass: r.error_class });
    return r;
  },
});

/**
 * Queue the observatory's collected sources that are due (worker job evaluations-collect, daily): a source is due when
 * its last collection attempt is older than its frequency (the frequency set for the source, monthly by default). `all` queues every collected source now (the
 * admin's "Queue collection"). Sources that need a key are left out.
 */
export async function scheduleEvaluationCollection(db: Db, o: { all?: boolean } = {}) {
  const rows = (await db.query<{ id: string }>(`SELECT s.id FROM obs_dataset_sources l JOIN src_sources s ON s.id = l.source_id
    WHERE l.dataset = 'evaluations' AND l.collect AND s.enabled AND s.access IN ('public','free_registration') AND s.auth_secret_name IS NULL
      AND ($1::boolean OR coalesce((SELECT max(a.started_at) FROM src_attempts a WHERE a.source_id = s.id AND a.kind = 'collection'), '-infinity'::timestamptz)
        < now() - make_interval(hours => coalesce(s.frequency_hours, 168)) + interval '1 hour')
    ORDER BY s.id`, [!!o.all])).rows;
  let queued = 0;
  for (const s of rows) if ((await EVALUATION_COLLECT.enqueue(db, { source_id: s.id }, { sourceRegistryId: s.id })).created) queued++;
  return { sources: rows.length, queued };
}
