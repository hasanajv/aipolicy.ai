// Removes the names of private individuals from the public fields of published records (standing owner rule: private
// individuals are never named; final review of 8 Dec 2026). Public officials acting in office, companies, courts,
// regulators and authors of published research stay named.
//
//   npx tsx scripts/private-names-apply-2026-12-08.mts --db <DATABASE_URL> --plan <local plan.json> [--dry] [--report <file.json>]
//
// The plan is a LOCAL file, never committed: it holds the names. One entry per record:
//   { ds, edits: [{ path, from, to }] } where path is a public field ("title", "case_name", "legal_frameworks[0]"),
//   a source ("sources[2].title" | ".url" | ".quote"), a timeline/event text ("timeline[1].event", "events[0].description"),
//   a public change-log line ("obs_changes#<id>.note" | "im_changes#<id>.note") or a field-provenance row
//   ("provenance#<id>.<field>.quote" | ".source_url" | ".value"); plus `names` (per record, checked after the write) and
//   `archive` (the web-archive copy of each replacement address).
// Every `from` must still be the current value (otherwise the run stops: nothing is written from a stale plan).
//
// How it writes (the datasets' own functions, so trails, record versions, the public change log and the activity log are kept):
//   - observatory records (Enforcement and the other observatory databases): observatory/store.ts applyCheckCorrections
//     with allowPublished (the corrected fields and the full corrected source list; one record version whose note carries
//     the reason and the provenance; a public change-log line for a published record).
//   - Incident Map cases: incidents/store.ts setFields / replaceSources / replaceTimeline + addHistory (a new record
//     version, reason in its note) + addChange (public change-log line, "corrected").
//   - the record's earlier change-log lines and field-provenance rows that carried a name: rewritten in place (no store
//     function edits them); each row is listed in the record version's note and in the activity log.
//   - a source address that carried a name: replaced by the official alternative where one exists (the archive copy of
//     the alternative goes with a provenance row); the earlier address is kept in the record's internal notes
//     (editor_notes, never public). An address with no alternative is kept as it is, with a link text (title) that names
//     no one; the report lists it under urls_kept.
//   - every record: an activity-log line (admin_audit), action "private_names.removed".
// Afterwards the search index and the knowledge graph are brought in step. Idempotent: an edit already applied is skipped.
// The report masks every removed name as "[name]".
import fs from 'node:fs';
import type { Db } from '../src/db.js';
import { openDb } from '../src/open-db.js';
import { audit } from '../src/admin/auth.js';
import '../src/modules/datasets/index.js';
import { observatory } from '../src/modules/observatory/registry.js';
import { applyCheckCorrections, loadRecord } from '../src/modules/observatory/store.js';
import type { ObsSource } from '../src/modules/observatory/types.js';
import { addChange, addHistory, diffFields, loadCase, replaceSources, replaceTimeline, setFields, sourceContent, eventContent } from '../src/incidents/store.js';

const TODAY = '2026-12-08';
export const ACTOR = 'system: private-names correction 2026-12-08 (owner rule: private individuals are never named)';
const STAFF = { id: null as unknown as string, name: ACTOR };
const REASON = "private individual's name removed, owner rule";
const PUBLIC_NOTE = "Correction: a private individual's name was removed (standing rule: private individuals are never named).";

interface Edit { path: string; from: string; to: string }
interface PlanRecord { ds: string; edits: Edit[] }
interface Plan { records: Record<string, PlanRecord>; names: Record<string, string[]>; archive: Record<string, string> }

const arg = (k: string) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : undefined; };
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const isUrlPath = (p: string) => /(\.url|_url|source_url)$/.test(p);
const nameRe = (n: string) => new RegExp(`(?<![\\p{L}])${esc(n)}(?![\\p{L}])`, 'u');
/** Masks the names of a record as "[name]" (the plan lists full names before surnames; longest first). */
function mask(s: string, names: string[]): string {
  let out = s;
  for (const n of [...names].sort((a, b) => b.length - a.length)) {
    out = out.replace(new RegExp(`(?<![\\p{L}])${esc(n)}(?![\\p{L}])`, 'gu'), '[name]');
    out = out.replace(new RegExp(n.split(/[\s.]+/).filter(Boolean).map(esc).join('[-_ .]*(?:%20)?'), 'gi'), '[name]');   // inside a web address
  }
  return out;
}
const idx = (p: string, re: RegExp) => { const m = p.match(re); return m ? Number(m[1]) : null; };

async function applyRecord(db: Db, id: string, r: PlanRecord, plan: Plan, dry: boolean) {
  const names = plan.names[id] ?? [];
  const isCase = r.ds === 'incident-map';
  const d = isCase ? null : observatory(r.ds);
  if (!isCase && !d) throw new Error(`${id}: unknown dataset ${r.ds}`);
  const cur: any = isCase ? await loadCase(db, id) : await loadRecord(db, d!, id);
  if (!cur) throw new Error(`${id}: not found`);
  if (cur.state !== 'published') throw new Error(`${id}: not published (${cur.state})`);
  const fields: Record<string, unknown> = {};
  const sources = cur.sources.map((s: any) => ({ ...s }));
  const timeline = isCase ? cur.timeline.map((t: any) => ({ ...t })) : null;
  const events = isCase ? null : cur.events.map((e: any) => ({ ...e }));
  const rows: { table: string; id: number; column: string; from: string; to: string; archive?: string }[] = [];
  const done: Edit[] = [], already: Edit[] = [];
  let srcChanged = false, tlChanged = false, evChanged = false;
  const swaps: { from: string; to: string }[] = [];
  const check = (e: Edit, now: unknown) => {
    if (now === e.to) { already.push(e); return false; }
    if (now !== e.from) throw new Error(`${id} ${e.path}: the current value is not the planned one (stale plan)`);
    done.push(e); return true;
  };
  for (const e of r.edits) {
    let m: RegExpMatchArray | null;
    if ((m = e.path.match(/^sources\[(\d+)\]\.(title|url|quote|publisher|supports)$/))) {
      const s = sources[Number(m[1])]; if (!s) throw new Error(`${id} ${e.path}: no such source`);
      if (check(e, s[m[2]!])) { s[m[2]!] = e.to; srcChanged = true; if (m[2] === 'url') swaps.push({ from: e.from, to: e.to }); }
    } else if ((m = e.path.match(/^timeline\[(\d+)\]\.event$/)) && timeline) {
      const t = timeline[Number(m[1])]; if (check(e, t?.event)) { t.event = e.to; tlChanged = true; }
    } else if ((m = e.path.match(/^events\[(\d+)\]\.description$/)) && events) {
      const t = events[Number(m[1])]; if (check(e, t?.description)) { t.description = e.to; evChanged = true; }
    } else if ((m = e.path.match(/^(obs_changes|im_changes)#(\d+)\.note$/))) {
      const table = m[1]!, rowId = Number(m[2]);
      const now = (await db.query<any>(`SELECT note FROM ${table} WHERE id = $1 AND ${table === 'obs_changes' ? 'record_id' : 'case_id'} = $2`, [rowId, id])).rows[0]?.note;
      if (check(e, now)) rows.push({ table, id: rowId, column: 'note', from: e.from, to: e.to });
    } else if ((m = e.path.match(/^provenance#(\d+)\.[^.]+\.(quote|source_url|value)$/))) {
      const rowId = Number(m[1]), column = m[2]!;
      const now = (await db.query<any>(`SELECT ${column} AS v FROM rec_field_provenance WHERE id = $1 AND subject_id = $2`, [rowId, id])).rows[0]?.v;
      if (check(e, now)) rows.push({ table: 'rec_field_provenance', id: rowId, column, from: e.from, to: e.to, archive: column === 'source_url' ? plan.archive[e.to] : undefined });
    } else if ((m = e.path.match(/^([a-z_]+)\[(\d+)\]$/))) {
      const arr = [...((fields[m[1]!] as unknown[]) ?? cur[m[1]!] ?? [])];
      if (check(e, arr[Number(m[2])])) { arr[Number(m[2])] = e.to; fields[m[1]!] = arr; }
    } else if (/^[a-z_]+$/.test(e.path)) {
      if (check(e, cur[e.path])) { fields[e.path] = e.to; if (isUrlPath(e.path)) swaps.push({ from: e.from, to: e.to }); }
    } else throw new Error(`${id} ${e.path}: unknown path`);
  }
  if (!done.length) return { id, dataset: r.ds, changed: [] as Edit[], already, rows: [] as typeof rows, swaps };
  // the earlier addresses stay in the record's internal notes (never public)
  const uniq = [...new Map(swaps.map((s) => [s.from, s])).values()];
  if (uniq.length) {
    const line = `Internal evidence (${TODAY}, ${REASON}): ${uniq.map((s) => `${s.from} replaced in the public record by the official alternative ${s.to}`).join('; ')}.`;
    if (!String(cur.editor_notes ?? '').includes(line.slice(0, 120))) fields.editor_notes = [cur.editor_notes, line].filter(Boolean).join('\n\n');
  }
  const provenance = `${REASON}; plan entry ${id} (${done.length} values); ${TODAY}`;
  const rowList = rows.map((x) => `${x.table}#${x.id}.${x.column}`).join(', ');
  const note = `${REASON}. Fields: ${[...new Set(done.map((e) => e.path.replace(/\[\d+\]/g, '[]').replace(/#\d+/, '')))].join(', ')}${rowList ? `; rows rewritten in place: ${rowList}` : ''}. ${provenance}.`;
  if (dry) return { id, dataset: r.ds, changed: done, already, rows, swaps };
  const writeRows = async (tx: Db) => {
    for (const x of rows) {
      await tx.query(`UPDATE ${x.table} SET ${x.column} = $1 WHERE id = $2`, [x.to, x.id]);
      if (x.archive) await tx.query(`UPDATE rec_field_provenance SET archive_url = $1, archive_note = $2 WHERE id = $3`,
        [x.archive, `Web-archive copy of the official alternative address (${TODAY}); the earlier address named a private individual and is kept in the record's internal notes.`, x.id]);
    }
  };
  if (isCase) {
    await db.transaction(async (tx) => {
      await writeRows(tx);
      const diff = diffFields(cur, fields);
      if (Object.keys(fields).length) await setFields(tx, id, fields);
      if (srcChanged) await replaceSources(tx, id, sources.map(sourceContent));
      if (tlChanged) await replaceTimeline(tx, id, timeline!.map(eventContent));
      await addHistory(tx, id, ACTOR, 'corrected', [...diff, ...(srcChanged ? [{ field: 'sources', from: cur.sources.length, to: sources.length }] : []), ...(tlChanged ? [{ field: 'timeline', from: cur.timeline.length, to: timeline!.length }] : [])], note);
      await addChange(tx, id, 'corrected', PUBLIC_NOTE, ACTOR);
      await audit({ db: tx }, STAFF, 'private_names.removed', `im_cases:${id}`, { reason: REASON, fields: done.map((e) => e.path), rows: rows.map((x) => `${x.table}#${x.id}`), date: TODAY });
    });
  } else {
    await db.transaction(async (tx) => { await writeRows(tx); });
    const patch: { fields?: Record<string, unknown>; sources?: ObsSource[]; events?: any[] } = {};
    if (Object.keys(fields).length) patch.fields = fields;
    if (srcChanged) patch.sources = sources;
    if (evChanged) patch.events = events!;
    await applyCheckCorrections(db, d!, id, patch, ACTOR, note, { allowPublished: true });
    await db.query(`UPDATE obs_changes SET note = $1 WHERE id = (SELECT max(id) FROM obs_changes WHERE record_id = $2 AND created_by = $3)`, [PUBLIC_NOTE, id, ACTOR]);
    await audit({ db }, STAFF, 'private_names.removed', `obs_records:${id}`, { reason: REASON, dataset: r.ds, fields: done.map((e) => e.path), rows: rows.map((x) => `${x.table}#${x.id}`), date: TODAY });
  }
  return { id, dataset: r.ds, changed: done, already, rows, swaps };
}

/** Every place a name of the record still stands in its public text (fields, sources, timeline, change log, provenance). */
async function namesLeft(db: Db, id: string, ds: string, names: string[]) {
  const isCase = ds === 'incident-map';
  const r: any = isCase ? await loadCase(db, id) : await loadRecord(db, observatory(ds)!, id);
  const changes = (await db.query<any>(isCase ? `SELECT note FROM im_changes WHERE case_id = $1` : `SELECT note FROM obs_changes WHERE record_id = $1`, [id])).rows;
  const prov = (await db.query<any>(`SELECT quote, value, source_url, archive_url FROM rec_field_provenance WHERE subject_id = $1`, [id])).rows;
  const hits: string[] = [];
  const walk = (v: unknown, p: string) => {
    if (typeof v === 'string') { for (const n of names) if (/^https?:/.test(v) ? decodeURIComponent(v).toLowerCase().replace(/[^\p{L}]/gu, '').includes(n.toLowerCase().replace(/[^\p{L}]/gu, '')) : nameRe(n).test(v)) hits.push(p); }
    else if (Array.isArray(v)) v.forEach((x, i) => walk(x, `${p}[${i}]`));
    else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) walk(x, p ? `${p}.${k}` : k);
  };
  const { editor_notes: _e, review_note: _r, hold_reason: _h, import_snapshot: _i, search: _s, search_fold: _f, search_text: _t, card: _c, claims: _cl, links: _l, edited_fields: _ef, ...pub } = r;
  walk(pub, ''); walk(changes, 'changes'); walk(prov, 'provenance');
  return [...new Set(hits)];
}

const db = await openDb(arg('--db') ?? process.env.DATABASE_URL!);
const dry = process.argv.includes('--dry');
try {
  const plan: Plan = JSON.parse(fs.readFileSync(arg('--plan')!, 'utf8'));
  const out: any[] = [];
  for (const [id, r] of Object.entries(plan.records)) {
    if (!r.edits.length) continue;
    out.push(await applyRecord(db, id, r, plan, dry));
  }
  if (!dry) {
    const { runSearchSync } = await import('../src/jobs/search-sync.js'); await runSearchSync(db, 'private-names-apply');
    const { syncGraph } = await import('../src/modules/knowledge/graph.js'); await syncGraph(db, { by: 'private-names-apply' }).catch((e) => console.log('graph sync:', String(e?.message ?? e).slice(0, 200)));
  }
  const left: Record<string, string[]> = {};
  for (const o of out) { const l = await namesLeft(db, o.id, o.dataset, plan.names[o.id] ?? []); if (l.length) left[o.id] = l; }
  const m = (id: string, s: string) => mask(s, plan.names[id] ?? []);
  const urlsKept = Object.fromEntries(Object.entries(left).map(([id, ps]) => [id, ps.filter((p) => /url$/.test(p))]).filter(([, ps]) => ps.length));
  const textLeft = Object.fromEntries(Object.entries(left).map(([id, ps]) => [id, ps.filter((p) => !/url$/.test(p))]).filter(([, ps]) => ps.length));
  const report = {
    date: TODAY, dry, actor: ACTOR, reason: REASON,
    rule: 'Private individuals are never named in a public field (title, case name, summary, parties, quotes shown publicly, source link text). Public officials acting in office, companies, courts, regulators and authors of published research stay named.',
    totals: { records: out.filter((o) => o.changed.length).length, fields: out.reduce((n, o) => n + o.changed.length, 0),
      by_dataset: out.reduce((a: Record<string, { records: number; fields: number }>, o) => { if (o.changed.length) { const x = (a[o.dataset] ??= { records: 0, fields: 0 }); x.records++; x.fields += o.changed.length; } return a; }, {}),
      addresses_replaced: out.reduce((n, o) => n + new Set(o.swaps.map((s: any) => s.from)).size, 0) },
    changes: out.flatMap((o) => o.changed.map((e: Edit) => ({ record_id: o.id, dataset: o.dataset, field: e.path, before: m(o.id, e.from), after: m(o.id, e.to) }))),
    already_applied: out.flatMap((o) => o.already.map((e: Edit) => ({ record_id: o.id, field: e.path }))),
    urls_kept: Object.fromEntries(Object.entries(urlsKept).map(([id, ps]) => [id, { fields: ps, why: 'no official alternative address found; the address stays as the source link, its link text (title) names no one' }])),
    names_left_in_text: textLeft,
  };
  console.log(JSON.stringify({ totals: report.totals, urls_kept: Object.keys(urlsKept).length, names_left_in_text: textLeft }, null, 1));
  if (arg('--report')) fs.writeFileSync(arg('--report')!, JSON.stringify(report, null, 1) + '\n');
  if (Object.keys(textLeft).length) process.exitCode = 2;
} finally { await db.close?.(); }
