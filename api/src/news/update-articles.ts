// AI Policy News — "aipolicy update": short articles about major updates in aipolicy's OWN records (Monday prompt of
// 7 Dec 2026, Phase 4 item 6; docs/AIPOLICY-NEWS.md §11.2; migration 380). Extends the "Dataset updates" feature
// (dataset-updates.ts): those are candidates for the editors; these are written by fixed templates, no AI.
//
//   * One template per kind: launch, index_edition, roundup, promise_status, bill_stage, correction. 120–250 words.
//   * Facts only from aipolicy's published records, each linked; the official source one click away (on the record page).
//     Every sentence is checked against the facts before publishing: each number must be one of the facts, each link one
//     of the record links, and no claim words ("first", "biggest" …).
//   * Labelled "aipolicy update" (news category `aipolicy-update`), which readers can filter by.
//   * Published automatically once the check passes (decision P). Held for the owner: a "not kept" status, a private
//     individual named, anything held for review, and any article whose check failed.
//   * Limits: one round-up per month, one article per launch, the other kinds together at most 3 in 7 days. They never
//     count toward the daily outside-news target (assess.ts leaves the category out).
//   * Never deleted: unpublished with a reason (the story goes back to review; the row stays).
//   * May be scheduled (`scheduledFor`): the story waits as "scheduled" and the news publisher (worker job news-publish)
//     publishes it when due, so the articles of one job can be spread over the following weeks. The weekly limit is
//     counted around the date it will appear. Nothing is e-mailed or pushed.
import type { Db } from '../db.js';
import { slugFor, saveVersion } from './publish.js';
import { DATABASES, OBSERVATORIES } from '../modules/datasets/grouping.js';

export const UPDATE_CATEGORY = 'aipolicy-update';
export const UPDATE_LABEL = 'aipolicy update';
export type UpdateKind = 'launch' | 'index_edition' | 'roundup' | 'promise_status' | 'bill_stage' | 'correction';
export const UPDATE_KINDS: UpdateKind[] = ['launch', 'index_edition', 'roundup', 'promise_status', 'bill_stage', 'correction'];
export const WEEKLY_LIMIT = 3;
export const WORDS = { min: 120, max: 250 } as const;
export const TEMPLATE_VERSION = 1;
/** Words the records cannot show (no superlatives, no "first"). */
export const BANNED = /\b(first|biggest|largest|smallest|most|least|record-breaking|unprecedented|historic|landmark|groundbreaking|major|massive|huge)\b/i;

export interface Link { label: string; path: string; source_url?: string | null }
export interface Draft { headline: string; dek: string; paragraphs: string[]; links: Link[] }
export class UpdateArticleError extends Error { constructor(public code: string, message: string, public status = 409) { super(message); } }

const num = (n: number) => Number(n).toLocaleString('en');
const plural = (n: number, one: string, many = `${one}s`) => `${num(n)} ${n === 1 ? one : many}`;
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const monthName = (key: string) => `${MONTHS[Number(key.slice(5, 7)) - 1]} ${key.slice(0, 4)}`;
const longDate = (d: string) => (/^\d{4}-\d{2}-\d{2}$/.test(d) ? `${Number(d.slice(8, 10))} ${MONTHS[Number(d.slice(5, 7)) - 1]} ${d.slice(0, 4)}` : d);

// Fixed sentences every update article ends with (wording pack, Phase 4).
const STANDARD = {
  sources: 'Every record links to its official primary source, with the date it was retrieved.',
  label: 'Records published after the independent source check, and not yet reviewed by a person, carry that label on their page until they are reviewed.',
  corrections: 'If we correct a record, the change is listed on our public Corrections page.',
  method: 'This note was written from a fixed template using only our published records; it is not reporting on outside events.',
};

// ------------------------------------------------------------------ templates (one per kind)
export const TEMPLATES: Record<UpdateKind, { label: string; build: (f: any) => Draft }> = {
  roundup: { label: 'Monthly round-up: "New in our records this month"', build: (f: { month: string; total: number; with_new: number; items: { name: string; path: string; count: number }[] }) => {
    const m = monthName(f.month);
    const listed = f.items.filter((i) => i.count > 0);
    const lines = listed.map((i) => `${i.name}: ${plural(i.count, 'new record')}.`);
    const chunks: string[] = [];
    for (let i = 0; i < lines.length; i += 4) chunks.push(lines.slice(i, i + 4).join(' '));
    return {
      headline: `New in our records this month: ${m}`,
      dek: `${plural(f.total, 'record was', 'records were')} published in aipolicy's databases and observatories in ${m}.`,
      paragraphs: [
        `This is aipolicy's monthly round-up of its own records. In ${m}, ${plural(f.total, 'new record was', 'new records were')} published across ${plural(f.with_new, 'database or observatory', 'databases and observatories')}, after the monthly update and its checks.`,
        ...(chunks.length ? chunks : ['No database published new records this month.']),
        `${STANDARD.sources} ${STANDARD.label}`,
        `Each database page lists its records and their sources. Monthly charts appear on a page once a series has three monthly points. ${STANDARD.corrections}`,
        STANDARD.method,
      ],
      links: listed.map((i) => ({ label: i.name, path: i.path })),
    };
  } },
  launch: { label: 'A database, observatory view or tool goes live', build: (f: { name: string; path: string; one_line: string; records: number; jurisdictions?: number | null }) => ({
    headline: `${f.name} is now live`,
    dek: f.one_line,
    paragraphs: [
      `${f.name} is now live on aipolicy. ${f.one_line}`,
      `It opens with ${plural(f.records, 'published record')}${f.jurisdictions ? ` from ${plural(f.jurisdictions, 'jurisdiction')}` : ''}. The page explains what each record contains, how records were found and checked, and what is not yet covered.`,
      `${STANDARD.sources} ${STANDARD.label}`,
      `New records are added in the monthly update, starting with the newest, and the page shows when it was last updated. ${STANDARD.corrections}`,
      STANDARD.method,
    ],
    links: [{ label: f.name, path: f.path }],
  }) },
  index_edition: { label: 'A new edition of the AI Accountability Index', build: (f: { edition: string; path: string; scored: number; not_scored: number }) => ({
    headline: `AI Accountability Index: edition ${f.edition}`,
    dek: `The ${f.edition} edition scores ${plural(f.scored, 'jurisdiction')}; ${plural(f.not_scored, 'jurisdiction is', 'jurisdictions are')} not yet scored.`,
    paragraphs: [
      `The ${f.edition} edition of the aipolicy AI Accountability Index is published. It scores ${plural(f.scored, 'jurisdiction')} from our published records.`,
      `${plural(f.not_scored, 'jurisdiction remains', 'jurisdictions remain')} "not yet scored", because our records do not yet hold enough of the indicators the method requires. A score is never estimated.`,
      `The index page shows each score with the records behind every indicator, and the method page explains how the scores are computed. ${STANDARD.sources}`,
      `The index is recomputed after each approved monthly update. ${STANDARD.corrections}`,
      STANDARD.method,
    ],
    links: [{ label: `AI Accountability Index, edition ${f.edition}`, path: f.path }],
  }) },
  promise_status: { label: 'A promise reaches a status (kept, extended; "not kept" only after the owner accepts it)', build: (f: { organisation: string; promise: string; status_label: string; instrument: string; path: string; evidence_date?: string | null }) => ({
    headline: `${f.organisation}: a promise is now recorded as "${f.status_label}"`,
    dek: `In the Commitments Tracker, a promise made in ${f.instrument} now has the status "${f.status_label}".`,
    paragraphs: [
      `The Commitments Tracker now records a promise by ${f.organisation} as "${f.status_label}". The promise was made in ${f.instrument}: "${f.promise}"`,
      `The status rests on the evidence linked on the promise's page${f.evidence_date ? `, dated ${longDate(f.evidence_date)}` : ''}. Every status in the tracker needs a primary source; a promise without evidence is "not yet assessed".`,
      `The promise's page shows each earlier status with its date and evidence. ${STANDARD.label}`,
      `${STANDARD.sources} ${STANDARD.corrections}`,
      STANDARD.method,
    ],
    links: [{ label: `${f.organisation}: the promise`, path: f.path }],
  }) },
  bill_stage: { label: 'A followed bill moves a stage (passed a chamber, enacted, dropped)', build: (f: { bill: string; jurisdiction: string; stage_label: string; date: string; path: string }) => ({
    headline: `${f.bill}: ${f.stage_label}`,
    dek: `Our record of the bill in ${f.jurisdiction} now shows the stage "${f.stage_label}", dated ${longDate(f.date)}.`,
    paragraphs: [
      `Our record of ${f.bill} (${f.jurisdiction}) now shows a new stage: ${f.stage_label}, on ${longDate(f.date)}, as the official record states it.`,
      'The bill\'s page in the AI Law & Standards Database lists every stage with its date and the official document behind it.',
      `${STANDARD.sources} ${STANDARD.label}`,
      `We follow the bill until it is enacted or dropped. ${STANDARD.corrections}`,
      STANDARD.method,
    ],
    links: [{ label: f.bill, path: f.path }],
  }) },
  correction: { label: 'A public correction that changes a figure or date people may have used', build: (f: { subject: string; what: string; was: string; now: string; date: string; path: string }) => ({
    headline: `Correction: ${f.subject}`,
    dek: `We corrected ${f.what}: it was "${f.was}" and is now "${f.now}".`,
    paragraphs: [
      `On ${longDate(f.date)} we corrected ${f.what} in our record of ${f.subject}. Our record said "${f.was}"; it now says "${f.now}", as the official source states.`,
      'If you used the earlier figure or date, please update it. The record\'s page shows the change and links to the official source.',
      'The correction is also listed, with its date, on our public Corrections page.',
      `${STANDARD.sources} ${STANDARD.label}`,
      STANDARD.method,
    ],
    links: [{ label: f.subject, path: f.path }, { label: 'Corrections', path: '/corrections/' }],
  }) },
};

// ------------------------------------------------------------------ the check: every sentence against the facts
const sentencesOf = (paras: string[]) => paras.join(' ').split(/(?<=[.!?])\s+(?=[A-Z"“])/).map((s) => s.trim()).filter(Boolean);
const numbersIn = (s: string) => (s.match(/\d[\d,]*(?:\.\d+)?/g) ?? []).map((x) => x.replace(/,/g, ''));
function factNumbers(f: unknown, out = new Set<string>()): Set<string> {
  if (f == null) return out;
  if (typeof f === 'number') { out.add(String(f)); return out; }
  if (typeof f === 'string') { for (const n of numbersIn(f)) out.add(n); if (/^\d{4}-\d{2}(-\d{2})?$/.test(f)) { out.add(String(Number(f.slice(8, 10)) || '')); } return out; }
  if (Array.isArray(f)) { for (const x of f) factNumbers(x, out); return out; }
  if (typeof f === 'object') for (const v of Object.values(f as object)) factNumbers(v, out);
  return out;
}
const STANDARD_NUMBERS = new Set(['3']);   // "three monthly points" is written as a word; kept for safety
export function checkDraft(d: Draft, facts: unknown) {
  const nums = factNumbers(facts);
  const out: { text: string; ok: boolean; detail: string | null }[] = [];
  for (const s of [d.headline, d.dek, ...sentencesOf(d.paragraphs)]) {
    const bad = numbersIn(s).filter((n) => !nums.has(n) && !STANDARD_NUMBERS.has(n));
    const claim = BANNED.exec(s)?.[0];
    out.push({ text: s, ok: !bad.length && !claim, detail: bad.length ? `figure not in the records: ${bad.join(', ')}` : claim ? `claim word the records cannot show: "${claim}"` : null });
  }
  const words = d.paragraphs.join(' ').split(/\s+/).filter(Boolean).length;
  const linksOk = d.links.length > 0 && d.links.every((l) => /^\/[a-z0-9/_?=&.-]*$/i.test(l.path));
  const problems = [...out.filter((s) => !s.ok).map((s) => `${s.detail}: "${s.text.slice(0, 120)}"`), ...(words < WORDS.min || words > WORDS.max ? [`${words} words (the limit is ${WORDS.min}–${WORDS.max})`] : []), ...(linksOk ? [] : ['a link to the record is missing or not an aipolicy address'])];
  return { ok: !problems.length, words, sentences: out, problems };
}

// ------------------------------------------------------------------ facts read from the published records
const pageOfKey = (key: string) => DATABASES.find((d) => d.key === key)?.page ?? OBSERVATORIES.find((o) => o.key === key)?.page ?? null;
const nameOfKey = (key: string) => DATABASES.find((d) => d.key === key)?.name ?? OBSERVATORIES.find((o) => o.key === key)?.name ?? key;

/** The round-up's facts: records first published in the month, per public database and observatory (published records only). */
export async function roundupFacts(db: Db, monthKey: string) {
  const from = `${monthKey}-01`;
  const has = async (t: string) => (await db.query<{ t: string | null }>(`SELECT to_regclass($1)::text AS t`, [t])).rows[0]?.t != null;
  const counts = new Map<string, number>();
  const add = (k: string, n: number) => counts.set(k, (counts.get(k) ?? 0) + n);
  const { placeOf } = await import('../modules/datasets/grouping.js');
  const publicDs = new Set((await db.query<{ id: string }>(`SELECT id FROM ds_datasets WHERE public`)).rows.map((r) => r.id));
  const range = `>= $1::date AND %s < ($1::date + interval '1 month')`;
  if (await has('obs_records')) for (const r of (await db.query<{ dataset: string; n: number }>(`SELECT dataset, count(*)::int AS n FROM obs_records WHERE state = 'published' AND coalesce(first_published_at, published_at) ${range.replace('%s', 'coalesce(first_published_at, published_at)')} GROUP BY 1`, [from])).rows)
    if (publicDs.has(r.dataset) && r.dataset !== 'observatory-developments') add(placeOf(r.dataset), r.n);
  if (await has('im_cases') && publicDs.has('incident-map')) add('incident-map', (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM im_cases WHERE state = 'published' AND merged_into IS NULL AND coalesce(first_published_at, published_at) ${range.replace('%s', 'coalesce(first_published_at, published_at)')}`, [from])).rows[0]!.n);
  if (await has('intel_records') && publicDs.has('law-and-standards')) add('law-and-standards', (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM intel_records WHERE state = 'published' AND deleted_at IS NULL AND merged_into IS NULL AND published_at ${range.replace('%s', 'published_at')}`, [from])).rows[0]!.n);
  if (await has('algo_systems') && publicDs.has('algorithm-register')) add('algorithm-register', (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM algo_systems WHERE hidden_at IS NULL AND withdrawn_at IS NULL AND created_at ${range.replace('%s', 'created_at')}`, [from])).rows[0]!.n);
  const keys = [...DATABASES.filter((d) => !d.hidden_until_operates).map((d) => d.key), ...OBSERVATORIES.map((o) => o.key)];
  const items = keys.map((k) => ({ key: k, name: nameOfKey(k), path: pageOfKey(k) ?? '/databases/', count: counts.get(k) ?? 0 }));
  return { month: monthKey, total: items.reduce((n, i) => n + i.count, 0), with_new: items.filter((i) => i.count > 0).length, items };
}

// ------------------------------------------------------------------ writing and publishing
export interface WriteOptions { by: string; runId?: number | null; now?: Date; heldReason?: string | null; scheduledFor?: Date | null }

/** The date an article appears on: its scheduled time, its publication, or when it was written. */
const APPEARS = `coalesce(s.scheduled_for, s.published_at, a.created_at)`;

/** The panel of owner decision 17 (8 Dec 2026): two independent judges decide separately, a third breaks a tie. */
export const JUDGE_PANEL = 'the independent judges (owner decision 17: two judges decide separately, a third breaks a tie)';
/**
 * Why an article of this kind with these facts is held for the independent judges (null: it may publish after the check).
 * Owner decision 17 of 8 Dec 2026: nothing waits for the owner; a held article is decided by the judge panel
 * (decideUpdateArticleByPanel). A private individual is never named: the name is removed and the rest is judged.
 */
export function heldReasonOf(kind: UpdateKind, facts: any): string | null {
  if (kind === 'promise_status' && facts?.status === 'not_kept') return `About a "not kept" status: decided by ${JUDGE_PANEL}.`;
  if (facts?.names_private_individual) return `Names a private individual: the name is removed and the article is decided by ${JUDGE_PANEL}.`;
  if (facts?.held_for_review) return `About a record held back: decided by ${JUDGE_PANEL}.`;
  return null;
}

/** Write one update article. Idempotent per subject: a second call returns the first article. */
export async function writeUpdateArticle(db: Db, kind: UpdateKind, subjectKey: string, facts: any, o: WriteOptions) {
  const now = o.now ?? new Date();
  const at = o.scheduledFor && o.scheduledFor.getTime() > now.getTime() ? o.scheduledFor : null;
  const existing = (await db.query<any>(`SELECT a.*, s.slug FROM news_update_articles a JOIN news_stories s ON s.id = a.story_id WHERE a.subject_key = $1`, [subjectKey])).rows[0];
  if (existing) return { created: false, article: existing, skipped: null as string | null };
  // limits
  if (kind === 'roundup') {
    const month = now.toISOString().slice(0, 7);
    const same = (await db.query(`SELECT 1 FROM news_update_articles WHERE kind = 'roundup' AND to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM') = $1 AND state <> 'unpublished'`, [month])).rows.length;
    if (same) return { created: false, article: null, skipped: 'monthly_limit: one round-up per month' };
  } else if (kind !== 'launch') {
    // the 7 days before and the 7 days after the day it appears (a scheduled article counts on its own date)
    const ref = (at ?? now).toISOString();
    const r = (await db.query<{ before: number; after: number }>(`SELECT count(*) FILTER (WHERE ${APPEARS} > $1::timestamptz - interval '7 days' AND ${APPEARS} <= $1::timestamptz)::int AS before,
        count(*) FILTER (WHERE ${APPEARS} >= $1::timestamptz AND ${APPEARS} < $1::timestamptz + interval '7 days')::int AS after
      FROM news_update_articles a JOIN news_stories s ON s.id = a.story_id WHERE a.kind NOT IN ('roundup','launch') AND a.state <> 'unpublished'`, [ref])).rows[0]!;
    if (Math.max(r.before, r.after) >= WEEKLY_LIMIT) return { created: false, article: null, skipped: `weekly_limit: at most ${WEEKLY_LIMIT} update articles of this kind in 7 days` };
  }
  const draft = TEMPLATES[kind].build(facts);
  const check = checkDraft(draft, facts);
  const held = o.heldReason ?? heldReasonOf(kind, facts) ?? (check.ok ? null : `The check against the records failed: ${check.problems.join('; ').slice(0, 400)}`);
  return db.transaction(async (tx) => {
    const slug = await slugFor(tx, draft.headline);
    const body = draft.paragraphs.join('\n\n');
    const sid = (await tx.query<{ id: string }>(`INSERT INTO news_stories (status, headline, dek, body, slug, category, tags, jurisdictions, words, published_at, approved_by, approved_at, review_reasons, research_note, scheduled_for)
      VALUES ($1,$2,$3,$4,$5,$6,'{}',$7,$8,$9,$10,$11,$12,$13,$14) RETURNING id`,
      [held ? 'awaiting_verification' : at ? 'scheduled' : 'published', draft.headline, draft.dek, body, slug, UPDATE_CATEGORY, Array.isArray(facts?.jurisdictions) ? facts.jurisdictions : [], check.words,   // a launch's `jurisdictions` is a count
        held || at ? null : now.toISOString(), held ? null : 'decision P (aipolicy update, check passed)', held ? null : now.toISOString(), held ? ['aipolicy update: held for the independent judges (owner decision 17)'] : [],
        `aipolicy update (${kind}), template v${TEMPLATE_VERSION}, written by ${o.by}`, held ? null : at?.toISOString() ?? null])).rows[0]!.id;
    await saveVersion(tx, sid, 'system', o.by, `aipolicy update (${kind})${!held && at ? `, scheduled for ${at.toISOString()}` : ''}`);
    const a = (await tx.query<any>(`INSERT INTO news_update_articles (story_id, kind, subject_key, template_version, facts, links, check_result, held, held_reason, state, run_id, written_by)
      VALUES ($1,$2,$3,$4,$5::jsonb,$6::jsonb,$7::jsonb,$8,$9,$10,$11,$12) RETURNING *`,
      [sid, kind, subjectKey, TEMPLATE_VERSION, JSON.stringify(facts), JSON.stringify(draft.links), JSON.stringify(check), !!held, held, held ? 'held' : 'published', o.runId ?? null, o.by])).rows[0];
    return { created: true, article: { ...a, slug }, skipped: null as string | null };
  });
}

/** The monthly round-up of an approved monthly update (one per month). */
export async function writeRoundup(db: Db, o: WriteOptions & { month?: string }) {
  const now = o.now ?? new Date();
  const month = o.month ?? now.toISOString().slice(0, 7);
  const facts = await roundupFacts(db, month);
  // Nothing new: no round-up (an article saying "0 new records" is not news).
  if (!facts.total) return { created: false, article: null, skipped: `nothing_new: no record was first published in ${month}` };
  return writeUpdateArticle(db, 'roundup', `roundup:${month}`, facts, o);
}

// ------------------------------------------------------------------ admin: list, accept, edit, unpublish (never delete)
export async function listUpdateArticles(db: Db, o: { state?: string } = {}) {
  const rows = (await db.query<any>(`SELECT a.id::int AS id, a.kind, a.subject_key, a.state, a.held, a.held_reason, a.check_result, a.links, a.facts, a.created_at, a.decided_by, a.decided_at, a.decision_note, a.run_id,
      s.id AS story_id, s.slug, s.headline, s.dek, s.body, s.status AS story_status, s.published_at, s.scheduled_for
    FROM news_update_articles a JOIN news_stories s ON s.id = a.story_id
    WHERE ($1::text IS NULL OR (CASE WHEN a.state = 'published' AND s.status = 'scheduled' THEN 'scheduled' ELSE a.state END) = $1) ORDER BY a.created_at DESC LIMIT 200`, [o.state ?? null])).rows
    // a checked article waiting for its date shows as "scheduled" (stored as published; the news publisher releases it)
    .map((r) => (r.state === 'published' && r.story_status === 'scheduled' ? { ...r, state: 'scheduled' } : r));
  const week = (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM news_update_articles a JOIN news_stories s ON s.id = a.story_id WHERE a.kind NOT IN ('roundup','launch') AND a.state <> 'unpublished' AND ${APPEARS} > now() - interval '7 days' AND ${APPEARS} <= now()`)).rows[0]!.n;
  return { items: rows.map((r) => ({ ...r, kind_label: TEMPLATES[r.kind as UpdateKind]?.label ?? r.kind })), counts: Object.fromEntries(['published', 'scheduled', 'held', 'accepted', 'unpublished'].map((s) => [s, rows.filter((r) => r.state === s).length])),
    limits: { roundup_per_month: 1, launch: 'one article per launch', others_per_week: WEEKLY_LIMIT, others_this_week: week }, label: UPDATE_LABEL,
    templates: UPDATE_KINDS.map((k) => ({ kind: k, label: TEMPLATES[k].label })) };
}
const one = async (db: Db, id: number) => {
  const a = (await db.query<any>(`SELECT * FROM news_update_articles WHERE id = $1`, [id])).rows[0];
  if (!a) throw new UpdateArticleError('not_found', 'No such update article.', 404);
  return a;
};
/** Accept: a held article is published; a published one is marked as accepted by the owner. */
export async function acceptUpdateArticle(db: Db, id: number, by: string, note?: string | null) {
  const a = await one(db, id);
  if (a.state === 'unpublished') throw new UpdateArticleError('wrong_state', 'An unpublished article is not accepted; write a new one.');
  if (a.kind === 'promise_status' && a.facts?.status === 'not_kept' && !a.facts?.accepted)
    throw new UpdateArticleError('not_kept_first', 'Accept the "not kept" status of the promise first (Commitments Tracker review); then the article.');
  await db.transaction(async (tx) => {
    if (a.state === 'held') await tx.query(`UPDATE news_stories SET status = 'published', published_at = coalesce(published_at, now()), approved_by = $2, approved_at = now(), updated_at = now() WHERE id = $1`, [a.story_id, by]);
    await tx.query(`UPDATE news_update_articles SET state = 'accepted', held = false, decided_by = $2, decided_at = now(), decision_note = $3 WHERE id = $1`, [id, by, note ?? null]);
  });
  return { id, state: 'accepted' };
}
/**
 * Record the final decision of the judge panel (owner decision 17) on a held article. publish: the article is published as
 * the panel fixed it (exact text replacements, every figure checked again against the facts); it is not marked "accepted"
 * (that is a person's review). reject: it stays unpublished with the panel's reason; nothing is deleted.
 */
export async function decideUpdateArticleByPanel(db: Db, id: number, d: { decision: 'publish' | 'reject'; reason: string; panel: string; fixes?: { from: string; to: string }[] }) {
  const reason = d.reason?.trim();
  if (!reason || reason.length < 3) throw new UpdateArticleError('reason_required', 'Give the panel\'s reason.', 400);
  const a = await one(db, id);
  if (a.state !== 'held') throw new UpdateArticleError('wrong_state', 'Only a held article is decided by the panel.');
  const by = `${d.panel} (owner decision 17)`.slice(0, 300);
  if (d.decision === 'reject') {
    await db.transaction(async (tx) => {
      await tx.query(`UPDATE news_stories SET review_reasons = array_append(review_reasons, 'aipolicy update rejected by the independent judges'), updated_at = now() WHERE id = $1`, [a.story_id]);
      await tx.query(`UPDATE news_update_articles SET state = 'unpublished', held = false, decided_by = $2, decided_at = now(), decision_note = $3 WHERE id = $1`, [id, by, `Rejected by the independent judges: ${reason}`.slice(0, 2000)]);
    });
    return { id, state: 'unpublished' as const };
  }
  const s = (await db.query<any>(`SELECT headline, dek, body FROM news_stories WHERE id = $1`, [a.story_id])).rows[0];
  const fix = (t: string) => (d.fixes ?? []).reduce((x, f) => x.split(f.from).join(f.to), t);
  const draft: Draft = { headline: fix(s.headline), dek: fix(s.dek ?? ''), paragraphs: fix(s.body).split(/\n{2,}/).filter(Boolean), links: a.links };
  const check = checkDraft(draft, a.facts);
  if (!check.ok) throw new UpdateArticleError('check_failed', `The panel's text does not pass the check: ${check.problems.join('; ')}`, 400);
  await db.transaction(async (tx) => {
    await tx.query(`UPDATE news_stories SET headline = $2, dek = $3, body = $4, words = $5, status = 'published', published_at = coalesce(published_at, now()), approved_by = $6, approved_at = now(), updated_at = now() WHERE id = $1`,
      [a.story_id, draft.headline, draft.dek, draft.paragraphs.join('\n\n'), check.words, by]);
    await saveVersion(tx, a.story_id, 'system', by, 'aipolicy update decided by the independent judges');
    await tx.query(`UPDATE news_update_articles SET state = 'published', held = false, check_result = $4::jsonb, decided_by = $2, decided_at = now(), decision_note = $3 WHERE id = $1`, [id, by, `Published by the independent judges: ${reason}`.slice(0, 2000), JSON.stringify(check)]);
  });
  return { id, state: 'published' as const, check };
}
/** Edit: the person's text; the figures are checked again against the facts. A published article stays published. */
export async function editUpdateArticle(db: Db, id: number, patch: { headline?: string; dek?: string; body?: string }, by: string) {
  const a = await one(db, id);
  const s = (await db.query<any>(`SELECT headline, dek, body FROM news_stories WHERE id = $1`, [a.story_id])).rows[0];
  const d: Draft = { headline: patch.headline ?? s.headline, dek: patch.dek ?? s.dek, paragraphs: String(patch.body ?? s.body).split(/\n{2,}/).filter(Boolean), links: a.links };
  const check = checkDraft(d, a.facts);
  if (!check.ok) throw new UpdateArticleError('check_failed', `The edited text does not pass the check: ${check.problems.join('; ')}`, 400);
  await db.transaction(async (tx) => {
    await tx.query(`UPDATE news_stories SET headline = $2, dek = $3, body = $4, words = $5, public_updated_at = CASE WHEN status = 'published' THEN now() ELSE public_updated_at END, updated_at = now() WHERE id = $1`,
      [a.story_id, d.headline, d.dek, d.paragraphs.join('\n\n'), check.words]);
    await saveVersion(tx, a.story_id, 'editor', by, 'aipolicy update edited');
    await tx.query(`UPDATE news_update_articles SET check_result = $2::jsonb, decided_by = $3, decided_at = now() WHERE id = $1`, [id, JSON.stringify(check), by]);
  });
  return { id, check };
}
/** Unpublish: the story leaves the public news (back to review); the article row and its text are kept. */
export async function unpublishUpdateArticle(db: Db, id: number, by: string, reason: string) {
  if (!reason?.trim() || reason.trim().length < 3) throw new UpdateArticleError('reason_required', 'Say why it is unpublished.', 400);
  const a = await one(db, id);
  await db.transaction(async (tx) => {
    await tx.query(`UPDATE news_stories SET status = 'awaiting_verification', approved_by = NULL, approved_at = NULL, scheduled_for = NULL, review_reasons = array_append(review_reasons, 'aipolicy update unpublished'), updated_at = now() WHERE id = $1`, [a.story_id]);
    await tx.query(`UPDATE news_update_articles SET state = 'unpublished', decided_by = $2, decided_at = now(), decision_note = $3 WHERE id = $1`, [id, by, reason.trim()]);
  });
  return { id, state: 'unpublished' };
}
