// Collection of Safety Commitments (docs/OBSERVATORIES.md §25). One registered source, int-obs-safety-commitment-pages: the
// official pages of the curated instruments (instruments.ts), read again every month through the platform's HTTP client
// (robots.txt honoured). A promise becomes a CANDIDATE for a developer only when (1) the promise's words are on the page,
// (2) the developer's name is inside the page's list of signatories — between the list's own opening and closing words — or
// its own naming sentence is on the page, and (3) the dates' words are on their pages.
//
// Delivery (written rule, Seoul only — the one instrument with a dated public deliverable): the developer's framework
// version in force at the due date in the Safety Frameworks tracker (the latest dated on or before it; any state but
// archived/rejected; its date and words checked by that collector) → "done"; none, but one dated after it → "done after the
// stated date"; a version dated only to the due month → left "not yet assessed" with a note; none → "not yet assessed". The evidence is that version's
// document and its own words. "No public evidence found", "partial" and "not yet due" are a person's decisions only.
// An existing candidate is never overwritten (the scaffold's rule): a newer evidence is noted for a person.
// Nothing is published; no AI. SCHEDULE: only inside the monthly cycle.
import { z } from 'zod';
import type { Db } from '../../../db.js';
import type { Fetcher } from '../../../core/http.js';
import { collectSource, NotCollectableError, registerConnector } from '../../connectors/registry.js';
import type { CollectedItem, Connector, ConnectorSource, FetchedDocument } from '../../connectors/types.js';
import { defineJob } from '../../jobs/registry.js';
import { PermanentJobError } from '../../jobs/queue.js';
import { collectable } from '../../sources/vocab.js';
import { createRecord } from '../../observatory/store.js';
import { fetchText, missingQuotes, quoteForm, type FetchedText } from '../../observatories/quoted.js';
import { linkSources } from '../../observatories/link-sources.js';
import { SAFETY_COMMITMENTS, INSTRUMENT_VOCAB } from './definition.js';
import { INSTRUMENTS, canonicalDeveloper, type Instrument } from './instruments.js';

export const COMMITMENT_SOURCE = 'int-obs-safety-commitment-pages';
const BY = { name: `safety-commitments collection (${COMMITMENT_SOURCE})`, kind: 'system' as const };
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Is the name inside the page's list (between its opening and closing words)? Whole words, by the quote rule. */
export function namedInList(page: FetchedText, i: Pick<Instrument, 'list_start' | 'list_end'>, name: string) {
  const a = page.form.indexOf(quoteForm(i.list_start));
  const b = a < 0 ? -1 : page.form.indexOf(quoteForm(i.list_end), a);
  if (a < 0 || b < 0) return false;
  return new RegExp(`(^|[^a-z0-9])${esc(quoteForm(name))}([^a-z0-9]|$)`).test(page.form.slice(a, b));
}

export const commitmentConnector: Connector = {
  id: 'obs-safety-commitment-pages', label: 'Official pages of the curated safety-commitment instruments (promise and signatories checked word for word)', family: 'html', methods: ['html_listing'], rowGuard: false,
  appliesTo: (s: ConnectorSource) => s.id === COMMITMENT_SOURCE,
  async collect(_src, ctx) {
    const items: CollectedItem[] = [], documents: FetchedDocument[] = [], notes: string[] = [];
    const pages = new Map<string, FetchedText>();
    const get = async (u: string) => {
      if (!pages.has(u)) { const p = await fetchText(ctx.http, u); pages.set(u, p); if (p.ok && p.retrieval) documents.push({ url: u, retrieval: p.retrieval, role: 'page', title: null }); }
      return pages.get(u)!;
    };
    for (const i of INSTRUMENTS) {
      const page = await get(i.url);
      if (!page.ok) { notes.push(`${i.key}: page not read (${page.error})`); continue; }
      const miss = missingQuotes(page, [i.promise_quote, i.list_start, i.list_end]);
      const made = await get(i.made_url), due = i.due_url ? await get(i.due_url) : null;
      const dmiss = [...(made.ok ? missingQuotes(made, [i.made_quote]) : [i.made_quote]), ...(due ? (due.ok ? missingQuotes(due, [i.due_quote]) : [i.due_quote ?? '']) : [])];
      if (miss.length || dmiss.length) { notes.push(`${i.key}: ${miss.length + dmiss.length} quote(s) no longer found — the page changed: a person checks`); continue; }
      let n = 0;
      for (const s of i.signatories) {
        const ok = s.named_quote ? !missingQuotes(page, [s.named_quote]).length && quoteForm(page.text).includes(quoteForm(s.name)) : namedInList(page, i, s.name);
        const smade = s.made_quote ? !missingQuotes(await get(s.made_url ?? i.made_url), [s.made_quote]).length : true;
        if (!ok || !smade) { notes.push(`${i.key}: ${s.name} no longer named as listed (or its date line changed): a person checks`); continue; }
        items.push({ url: i.url, title: `${s.name} — ${INSTRUMENT_VOCAB[i.code]?.label}`, published: s.made_on ?? i.made_on, key: `commitment:${i.key}:${s.name}`, fields: { instrument: i.key, signatory: s.name } });
        n++;
      }
      notes.push(`${i.key}: promise found; ${n} of ${i.signatories.length} listed developers named on the page`);
    }
    return { items, documents, notes };
  },
};
registerConnector(commitmentConnector);

export type CommitmentStats = { source_id: string; ok: boolean; error: string | null; error_class: string | null; items: number; created: number; existing: number; refused: number; documents: number; notes: string[] };

/** The delivery proposal for a dated promise, by the written rule over the Safety Frameworks tracker. */
export async function deliveryProposal(db: Db, developer: string, dueOn: string | undefined) {
  if (!dueOn) return null;
  const rows = (await db.query<{ id: string; developer_name: string; framework_name: string; version_label: string; published_on: string; date_quote: string; document_url: string; landing_url: string | null; not_read_note: string | null; date_basis: string | null; date_evidence: string | null }>(
    `SELECT o.id, f.developer_name, f.framework_name, f.version_label, f.published_on, f.date_quote, f.document_url, f.landing_url, f.not_read_note, f.date_basis, f.date_evidence FROM obs_records o JOIN osf_frameworks f ON f.id = o.id
      WHERE o.dataset = 'safety-frameworks' AND o.state IN ('candidate','in_review','published') AND f.published_on IS NOT NULL ORDER BY f.published_on, o.id`)).rows
    .filter((r) => canonicalDeveloper(r.developer_name) === canonicalDeveloper(developer));
  // the version in force at the due date (the latest dated on or before it); none → the first one after it
  const comparable = (r: typeof rows[number]) => r.published_on.length === 10 || !dueOn.startsWith(r.published_on);
  const before = rows.filter((r) => comparable(r) && r.published_on.slice(0, 10) <= dueOn);
  const first = before.at(-1) ?? rows.find((r) => r.published_on.slice(0, 10) > dueOn || !comparable(r));
  if (!first) return null;
  const url = first.not_read_note && first.landing_url ? first.landing_url : first.document_url;
  const weak = first.date_basis === 'document_metadata' || first.date_basis === 'file_name';
  const base = { delivery_url: url, delivery_quote: first.date_quote, delivery_on: first.published_on, framework_id: first.id, label: `${first.framework_name}, ${first.version_label}`,
    delivery_on_basis: first.date_basis === 'document_metadata' ? (first.date_evidence ?? 'PDF metadata') : first.date_basis === 'file_name' ? (first.date_evidence ?? 'file name') : first.date_basis === 'developer_page' ? 'stated on the developer\'s page' : 'stated in the document',
    needs_person: weak ? `the evidence's date comes from the ${first.date_basis === 'file_name' ? 'file name' : 'PDF metadata'}, not from the document's words: check when it was made public` : null };
  if (first.published_on.length < 10 && dueOn.startsWith(first.published_on)) return { ...base, needs_person: base.needs_person ?? 'the evidence is dated only to the due month', delivery_status: 'not_assessed', basis: `the first framework version (${first.id}) is dated only to the month of the due date (${first.published_on}): a person decides` };
  return first.published_on.slice(0, 10) <= dueOn
    ? { ...base, delivery_status: 'done', basis: `rule: framework version ${first.id} dated ${first.published_on}, the latest in the tracker on or before the due date ${dueOn}` }
    : { ...base, delivery_status: 'done_after_due', basis: `rule: no version in the tracker on or before the due date ${dueOn}; the first after it is ${first.id}, dated ${first.published_on}` };
}

export async function commitmentCandidates(db: Db, items: CollectedItem[], stats: CommitmentStats, now = new Date()) {
  const day = now.toISOString().slice(0, 10);
  for (const it of items) {
    const i = INSTRUMENTS.find((x) => x.key === (it.fields as any)?.instrument);
    const s = i?.signatories.find((x) => x.name === (it.fields as any)?.signatory);
    if (!i || !s) continue;
    const dev = canonicalDeveloper(s.name);
    const d = await deliveryProposal(db, s.name, i.due_on);
    const status = d?.delivery_status ?? (i.due_on && i.due_on > day ? 'not_yet_due' : 'not_assessed');
    const evidenced = d && status !== 'not_assessed';
    const input = { key: `commitment:${i.key}:${s.name}`, origin: `collector:${COMMITMENT_SOURCE}`, origin_ref: i.url,
      fields: { title: `${dev} — ${INSTRUMENT_VOCAB[i.code]?.label}: ${i.promise_label}`, developer_name: s.name, instrument: i.code, instrument_title: i.title,
        promise_quote: i.promise_quote, promise_url: i.url, named_quote: s.named_quote ?? i.named_quote, made_on: s.made_on ?? i.made_on,
        made_on_basis: s.made_on ? 'the date the organisation was added to the list' : i.made_on_basis, signed_on: null, signed_on_note: i.signed_note ?? null,
        due_on: i.due_on ?? null, due_quote: i.due_quote ?? null, due_url: i.due_url ?? null,
        delivery_status: status, delivery_url: evidenced ? d!.delivery_url : null, delivery_quote: evidenced ? d!.delivery_quote : null, delivery_on: evidenced ? d!.delivery_on : null,
        delivery_checked_on: d ? day : null, delivery_on_basis: evidenced ? d!.delivery_on_basis : null, needs_person: d?.needs_person ?? null, delivery_basis: d?.basis ?? (i.due_on ? 'rule: no framework version of this developer in the Safety Frameworks tracker' : 'no dated public deliverable: a person assesses'),
        selection_basis: `curated instrument list (instruments.ts, checked ${i.checked_on}); promise and name found again on ${day}`,
        review_note: `Open ${i.url}: check the promise ("${i.promise_quote.slice(0, 120)}…") and that ${s.name} is listed.${d ? ` Delivery proposed by the written rule: ${d.basis} — evidence: ${d.label}, ${d.delivery_url}.` : ''} Decide the delivery status; "no public evidence found" only after looking in the places named in Sources & method.${d?.needs_person ? ` NEEDS A PERSON: ${d.needs_person}.` : ''}` },
      sources: [
        { url: i.url, title: i.title, publisher: i.publisher, source_type: 'official_page', role: 'establishes_status', date: s.made_on ?? i.made_on, source_id: COMMITMENT_SOURCE, origin: `collector:${COMMITMENT_SOURCE}`, quote: i.promise_quote, supports: 'the promise and the developer\'s name' },
        ...(i.due_url ? [{ url: i.due_url, title: 'Date of the AI Action Summit (Paris)', publisher: 'Élysée', source_type: 'official_page', role: 'supports', date: null, source_id: COMMITMENT_SOURCE, origin: `collector:${COMMITMENT_SOURCE}`, quote: i.due_quote ?? null, supports: 'the due date' }] : []),
        ...(evidenced ? [{ url: d!.delivery_url, title: d!.label, publisher: dev, source_type: 'developer_document', role: 'supports', date: d!.delivery_on, source_id: null, origin: `collector:${COMMITMENT_SOURCE}`, quote: d!.delivery_quote, supports: 'the evidence of delivery' }] : []),
      ] };
    try {
      const r = await createRecord(db, SAFETY_COMMITMENTS, input as any, BY);
      if (r.created) stats.created++;
      else {
        stats.existing++;
        const cur = (await db.query<{ delivery_status: string; state: string }>(`SELECT c.delivery_status, o.state FROM osc_commitments c JOIN obs_records o ON o.id = c.id WHERE c.id = $1`, [r.id])).rows[0];
        if (d && cur && cur.delivery_status !== d.delivery_status) stats.notes.push(`${r.id} (${s.name}, ${i.key}): the written rule now proposes "${d.delivery_status}" (${d.basis}); the item says "${cur.delivery_status}" — a person updates it`);
      }
    } catch (e) { stats.refused++; stats.notes.push(`refused ${i.key}/${s.name}: ${(e as Error).message.slice(0, 160)}`); }
  }
}

export async function collectCommitments(db: Db, o: { fetcher?: Fetcher; jobId?: number | null; now?: Date } = {}): Promise<CommitmentStats> {
  const link = (await db.query<any>(`SELECT l.collect, s.access FROM obs_dataset_sources l JOIN src_sources s ON s.id = l.source_id WHERE l.dataset = 'safety-commitments' AND l.source_id = $1`, [COMMITMENT_SOURCE])).rows[0];
  if (!link) throw new NotCollectableError(`${COMMITMENT_SOURCE} is not a source of Safety Commitments`);
  if (!link.collect || !collectable(link.access)) throw new NotCollectableError(`${COMMITMENT_SOURCE}: not collected`);
  const r = await collectSource(db, COMMITMENT_SOURCE, { fetcher: o.fetcher, jobId: o.jobId ?? null, actor: 'safety-commitments collection', keepItems: true });
  const stats: CommitmentStats = { source_id: COMMITMENT_SOURCE, ok: r.ok, error: r.error ?? null, error_class: r.error_class ?? null, items: r.items, created: 0, existing: 0, refused: 0, documents: r.documents, notes: r.notes };
  if (r.ok) await commitmentCandidates(db, r.all ?? [], stats, o.now);
  return stats;
}

export const COMMITMENTS_COLLECT = defineJob<z.ZodObject<{ source_id: z.ZodString }>, { fetcher?: Fetcher }>({
  type: 'safety_commitments_collect_source', label: 'Safety Commitments: check the curated instruments into the review queue (candidates only; monthly cycle)', queue: 'collect', dataset: 'safety-commitments', area: 'observatories', class: 'A',
  payload: z.object({ source_id: z.string().min(1).max(200) }), leaseMinutes: 20, maxAttempts: 3, priority: 8,
  idempotencyKey: (p) => `safety-commitments-collect:${p.source_id}:${new Date().toISOString().slice(0, 7)}`,
  concurrencyKey: (p) => `source:${p.source_id}`,
  run: async (ctx, p) => {
    if (p.source_id !== COMMITMENT_SOURCE) throw new PermanentJobError(`${p.source_id} is not a source of Safety Commitments`, 'validation');
    let r;
    try { r = await collectCommitments(ctx.db, { fetcher: ctx.deps?.fetcher, jobId: ctx.job.id }); }
    catch (e) { if (e instanceof NotCollectableError) throw new PermanentJobError(e.message, 'validation'); throw e; }
    await ctx.log(r.ok ? 'info' : 'warn', r.ok ? `${r.items} promises found, ${r.created} new candidates` : `${r.error_class}: ${r.error}`);
    if (!r.ok && ['network', 'http_5xx'].includes(r.error_class ?? '')) throw Object.assign(new Error(r.error ?? 'collection failed'), { errorClass: r.error_class });
    return r;
  },
});

export async function commitmentSourcesToCollect(db: Db) {
  return (await db.query<{ id: string }>(`SELECT s.id FROM obs_dataset_sources l JOIN src_sources s ON s.id = l.source_id
    WHERE l.dataset = 'safety-commitments' AND l.collect AND s.enabled AND s.access IN ('public','free_registration') ORDER BY s.id`)).rows.map((r) => r.id);
}
export const linkCommitmentSources = (db: Db) => linkSources(db, 'safety-commitments', [{ id: COMMITMENT_SOURCE, collect: true, note: 'official pages of the curated safety-commitment instruments (instruments.ts)' }], 'safety-commitments sources');
