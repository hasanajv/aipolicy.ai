// Sources & method, the monthly briefing's status and the "Related in our databases" box of an observatory
// (docs/OBSERVATORIES.md §5–§8). Read in SQL only (R4); no AI.
import type { Db } from '../../../db.js';
import type { IntelObservatory } from '../definitions.js';
import { TAXONOMY_VERSION } from '../taxonomy.js';
import { product } from './registry.js';

/** The briefing: a monthly AI task registered switched off (migration 292). While AI is off nothing is written. */
export async function briefingStatus(db: Db, o: IntelObservatory) {
  const t = (await db.query<{ enabled: boolean; mode: string }>(`SELECT enabled, mode FROM ai_tasks WHERE task = $1`, [o.aiTask])).rows[0];
  return { status: 'not_generated' as const, ai: 'off' as const, task: o.aiTask, task_enabled: t?.enabled ?? false, month: new Date().toISOString().slice(0, 7), text: null,
    wording: 'draft' as const,
    note: 'DRAFT — The monthly briefing will be written with AI from the month\'s published items only, with a citation for every statement, and read by a person before publication. AI is switched off: no briefing has been written.' };
}

/** Sources (collected by the observatory's trackers, or registered and read by a person), the rules and the review.
 *  Rule 3 states the actual approval bases (methodology audit A2; DECISIONS 1 Dec 2026, "Truthful verification wording"). */
export async function observatoryMethod(db: Db, o: IntelObservatory, ds: any) {
  const p = product(o.slug)!;
  const datasets = [...new Set(p.trackers.map((t) => t.dataset))];
  const rows = (await db.query<any>(`SELECT s.id, s.name, s.website, s.access, s.licence, s.enabled, s.last_success_at, bool_or(x.collect) AS collected, min(x.note) AS note,
        array_agg(DISTINCT x.dataset) AS feeds
      FROM (SELECT l.source_id, l.collect, l.note, l.dataset FROM obs_dataset_sources l JOIN src_sources s2 ON s2.id = l.source_id
              WHERE (l.dataset = ANY($1::text[]) AND (l.dataset NOT IN ('observatory-developments', 'law-and-standards') OR $2 = ANY(s2.datasets)))
            UNION ALL SELECT l.source_id, false, l.note, l.dataset FROM obs_dataset_sources l WHERE l.dataset = $2) x
      JOIN src_sources s ON s.id = x.source_id GROUP BY s.id ORDER BY bool_or(x.collect) DESC, lower(s.name)`, [datasets, o.id])).rows;
  const how = (r: any) => (r.collected && r.enabled && ['public', 'free_registration'].includes(r.access) ? 'collected_monthly' : String(r.access).startsWith('not_collected') ? r.access : 'read_by_person');
  const classes = (await db.query<any>(`SELECT code, label, definition FROM ke_evidence_classes ORDER BY position`).catch(() => ({ rows: [] }))).rows;
  return { observatory: o.slug, wording: 'draft' as const,
    sources: rows.map((r) => ({ id: r.id, name: r.name, website: r.website, licence: r.licence, how: how(r), last_collected: r.last_success_at ? new Date(r.last_success_at).toISOString() : null, note: r.note })),
    trackers: p.trackers.map((t) => ({ key: t.key, label: t.label, scope: t.scopeText, notes: t.notes, inclusion: t.inclusion ?? [], upkeep: t.upkeep ?? null })),
    questions: (p.questions ?? []).map((q) => ({ id: q.id, question: q.question, charts: q.charts, headlines: q.headlines ?? [], method: q.method })),
    charts: p.charts.map((c) => ({ id: c.id, label: c.label, rule: c.rule })),
    rules: [
      'DRAFT — An observatory follows what is changing in its field. Its items are its own (models, papers, developments) found in registered free sources by written rules — never by AI, and never a copy of a database record.',
      'DRAFT — Every item carries its source, and the source\'s own words where it states something; what a developer states is shown as stated, not as verified.',
      'DRAFT — Collectors only propose candidates. Each one is checked against its source before it is published. Items of the first release may be approved after an independent AI check of each item against its official source (recorded under the account "aipolicy first release — AI-checked"; no person read those items one by one); an item that check did not confirm waits for a person. Items of a monthly update are approved by a person and wait for the owner\'s approval of the update. Nothing is published without a recorded approval.',
      'DRAFT — Orders are by date, name or title. Nothing is ranked, scored or combined into an index.',
      `DRAFT — Topics follow the written keyword rules of the observatories' taxonomy (version ${TAXONOMY_VERSION}) or a person's decision.`,
    ],
    evidence_classes: classes, update_policy: ds.update_policy, limitations: ds.limitations, licence: ds.licence ? { id: ds.licence, name: ds.licence_name, url: ds.licence_url } : null, citation: ds.citation };
}

/** "Related in our databases": links to the database pages and how many published records each holds. Never a list of records. */
export async function observatoryRelated(db: Db, key: string) {
  const p = product(key)!;
  const ids = p.related.map((r) => r.dataset);
  const counts = new Map((await db.query<{ dataset: string; n: number }>(`SELECT dataset, count(*)::int AS n FROM ke_public_records WHERE dataset = ANY($1::text[]) GROUP BY 1`, [ids]).catch(() => ({ rows: [] as { dataset: string; n: number }[] }))).rows.map((r) => [r.dataset, r.n]));
  const names = new Map((await db.query<{ id: string; name: string; public: boolean }>(`SELECT id, name, public FROM ds_datasets WHERE id = ANY($1::text[])`, [ids])).rows.map((r) => [r.id, r]));
  return { observatory: key, wording: 'draft' as const, note: 'DRAFT — The databases are separate archives of published records, each with its sources. These links lead to them; the observatory does not repeat their records.',
    items: await Promise.all(p.related.map(async (r) => ({ dataset: r.dataset, label: r.where ? r.label : names.get(r.dataset)?.name ?? r.label, href: r.href,
      // step 2: a Law & Standards link narrowed to a kind of record (e.g. national strategies) counts only those published records
      published_records: r.where ? ((await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM ke_public_records k JOIN intel_records x ON x.id::text = k.record_id
        WHERE k.dataset = $1 AND k.subject_type = 'intel_records' AND (${r.where})`, [r.dataset]).catch(() => ({ rows: [{ n: 0 }] }))).rows[0]?.n ?? 0) : counts.get(r.dataset) ?? 0 }))) };
}
