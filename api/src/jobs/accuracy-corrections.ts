// The `accuracy-corrections` step of a data release (api/src/jobs/data-release.ts): applies the corrections file of a
// pre-publication accuracy recheck to PUBLISHED observatory-scaffold records, reproducibly.
//
// Rules (docs/architecture/DECISIONS.md, 1 Dec 2026: truthful wording, date precision and basis, no data loss):
//   * every change goes through applyCheckCorrections(…, { allowPublished: true }): the record's history, a new record
//     version and a line in the public change log name the recheck; nothing is deleted;
//   * a row is applied only while the record still holds the value the check read (`old`); a value changed since then is
//     reported as a conflict and left alone; a row already applied is skipped, so a replay changes nothing;
//   * a date is stored with the precision the source gives (YYYY, YYYY-MM or YYYY-MM-DD; never padded);
//   * the BASIS of a date (stated in the document, an announcement, the portal's metadata, the upload folder of the
//     address) is written where a reader sees it: in the "supports" text of the source the date was read from, with the
//     source's own words in that source's quotation (the four databases have no date-basis column yet,
//     docs/architecture/RECORD-CONTRACT-STATUS.md rule 2);
//   * rows listed under `hold` in the manifest step are NOT applied: they wait for a person, with the reason given there;
//   * a correction that would make a published record fail a blocking item of its publication checklist is not applied;
//   * a summary written by the fixed sentence template follows the corrected fields.
// SQL and the platform's own functions only; no AI, no network.
import crypto from 'node:crypto';
import fs from 'node:fs';
import type { Db } from '../db.js';
import { observatory } from '../modules/observatory/registry.js';
import { applyCheckCorrections, checklist, loadRecord } from '../modules/observatory/store.js';
import { templateSummary } from '../modules/observatory/template-summary.js';
import type { FullRecord, ObsSource, ObservatoryDef } from '../modules/observatory/types.js';

export interface Correction {
  item?: string; record_id: string; dataset: string; field: string; old: unknown; new: unknown; quote?: string | null; source_url?: string | null;
  date_basis?: string | null; date_precision?: string | null; value_basis?: string | null; confidence: string; note?: string | null;
  companion_fields?: Record<string, unknown> | null;
  /** A sentence added to the "supports" text of the source the value was read from: what on that page states it (e.g. a
   *  notice the authority added to its own press release). Never replaces the source's text. */
  source_supports?: string | null;
}
export interface CorrectionsStep {
  file: string; sha256?: string;
  /** Who the trail names (obs_history actor, obs_changes created_by, rec_versions by). */
  by?: string;
  /** The audit basis, named in every note: "pre-publication accuracy recheck, 1 Dec 2026, source quoted". */
  basis: string;
  /** Rows not applied: they wait for a person. */
  hold?: { record_id: string; field: string; reason: string }[];
  /** Further fields a correction needs so that the record stays consistent with its definition (each with its reason). */
  extra_fields?: Record<string, { fields: Record<string, unknown>; reason: string }>;
  /** The description of a source the check read that the record does not cite yet (by address). */
  new_sources?: Record<string, { source_type?: string; title?: string; publisher?: string; role?: string }>;
}

/** What a reader is told about where a date comes from (aip_date_basis, migration 362). */
export const DATE_BASIS_TEXT: Record<string, string> = {
  stated_in_document: 'stated in this source',
  official_announcement: 'taken from this announcement by the authority or a party, not from the decision or filing itself',
  publication_metadata: 'the publication date in the portal’s own record of the file or dataset, not a date printed in the document',
  file_name: 'the month of the upload folder in the document’s address; the document itself carries no date',
  page_modified: 'the page’s own "last modified" date',
  repository_created: 'the date the repository was created',
  registry_entry: 'the date of the register entry, not of the item it describes',
  person_entered: 'entered by a person',
};
const PRECISION_TEXT: Record<string, string> = { year: ' Year only: the source gives no month or day.', month: ' Month only: the source gives no single day.' };
/** The precision a stored date has, read from its form. */
export const precisionOf = (v: unknown): 'year' | 'month' | 'day' | null => (typeof v !== 'string' ? null : /^\d{4}$/.test(v) ? 'year' : /^\d{4}-\d{2}$/.test(v) ? 'month' : /^\d{4}-\d{2}-\d{2}$/.test(v) ? 'day' : null);

const canon = (v: unknown) => JSON.stringify(v ?? null);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const norm = (s: unknown) => String(s ?? '').replace(/\s+/g, ' ').trim();

export interface CorrectionsResult {
  file: string; basis: string; rows: number; by_confidence: Record<string, number>;
  applied: number; already_applied: number; held: number; conflicts: number; refused: number;
  records_changed: number; summaries_regenerated: number;
  applied_by_confidence: Record<string, number>;
  details: { record_id: string; field: string; confidence: string; outcome: 'applied' | 'already_applied' | 'held' | 'conflict' | 'refused'; reason?: string }[];
}

export async function applyAccuracyCorrections(db: Db, step: CorrectionsStep, o: { file: string }): Promise<CorrectionsResult> {
  if (step.sha256) {
    const sha = crypto.createHash('sha256').update(fs.readFileSync(o.file)).digest('hex');
    if (sha !== step.sha256) throw new Error(`${step.file} differs from the manifest (sha256)`);
  }
  if (!step.basis?.trim()) throw new Error('accuracy-corrections: the step must name its basis (the recheck) for the audit trail');
  const all = (JSON.parse(fs.readFileSync(o.file, 'utf8')) as { corrections: Correction[] }).corrections;
  const by = step.by ?? 'accuracy-recheck';
  const held = new Map((step.hold ?? []).map((h) => [`${h.record_id}|${h.field}`, h.reason]));
  const res: CorrectionsResult = { file: step.file, basis: step.basis, rows: all.length, by_confidence: {}, applied: 0, already_applied: 0, held: 0, conflicts: 0, refused: 0, records_changed: 0, summaries_regenerated: 0, applied_by_confidence: {}, details: [] };
  for (const c of all) res.by_confidence[c.confidence] = (res.by_confidence[c.confidence] ?? 0) + 1;
  const say = (c: Correction, outcome: CorrectionsResult['details'][number]['outcome'], reason?: string) => {
    res.details.push({ record_id: c.record_id, field: c.field, confidence: c.confidence, outcome, ...(reason ? { reason } : {}) });
    const k = ({ applied: 'applied', already_applied: 'already_applied', held: 'held', conflict: 'conflicts', refused: 'refused' } as const)[outcome];
    res[k]++;
    if (outcome === 'applied') res.applied_by_confidence[c.confidence] = (res.applied_by_confidence[c.confidence] ?? 0) + 1;
  };

  const groups = new Map<string, Correction[]>();
  for (const c of all) groups.set(c.record_id, [...(groups.get(c.record_id) ?? []), c]);

  for (const [id, rows] of groups) {
    const d = observatory(rows[0]!.dataset) as ObservatoryDef | undefined;
    const cur = d ? await loadRecord(db, d, id) : null;
    if (!d || !cur || cur.state === 'archived') { for (const c of rows) say(c, 'refused', !d ? `unknown database ${rows[0]!.dataset}` : !cur ? 'record not found' : 'record is archived'); continue; }
    const fields: Record<string, unknown> = {};
    let sources: ObsSource[] = cur.sources.map((s) => ({ ...s }));
    const doing: Correction[] = [], lines: string[] = [];
    const label = (f: string) => d.fields.find((x) => x.name === f)?.label ?? f;
    const shown = (f: string, v: unknown) => (v == null ? 'empty' : d.fields.find((x) => x.name === f)?.vocab?.[String(v)]?.label ?? String(v));
    /** The source the value was read from: the record's own, or added (never replacing one). */
    const sourceFor = (c: Correction): ObsSource | null => {
      if (!c.source_url) return null;
      let s = sources.find((x) => x.url === c.source_url);
      if (!s) {
        const n = step.new_sources?.[c.source_url] ?? {};
        s = { url: c.source_url, title: n.title ?? null, publisher: n.publisher ?? null, source_type: n.source_type ?? 'other', role: n.role ?? 'supporting', quote: null, supports: null };
        sources.push(s);
      }
      return s;
    };
    const addSupport = (s: ObsSource, sentence: string) => { if (!norm(s.supports).includes(norm(sentence))) s.supports = [s.supports?.trim().replace(/([^.!?…”"])$/, '$1.'), sentence].filter(Boolean).join(' '); };

    for (const c of rows) {
      const why = held.get(`${c.record_id}|${c.field}`);
      if (why) { say(c, 'held', why); continue; }
      // "quote": the record's quoted passage (the stored words of the source), wherever the record holds it
      if (c.field === 'quote') {
        const oldQ = norm(c.old), newQ = norm(c.new);
        const inField = d.fields.filter((f) => f.kind === 'longtext' && norm((cur as any)[f.name]) === oldQ).map((f) => f.name);
        const inSources = sources.filter((s) => norm(s.quote) === oldQ);
        if (!inField.length && !inSources.length) {
          const done = d.fields.some((f) => f.kind === 'longtext' && norm((cur as any)[f.name]) === newQ) || sources.some((s) => norm(s.quote) === newQ);
          say(c, done ? 'already_applied' : 'conflict', done ? undefined : 'the stored quotation is neither the one the check read nor the corrected one');
          continue;
        }
        for (const f of inField) fields[f] = c.new;
        for (const s of inSources) s.quote = String(c.new);
        doing.push(c);
        lines.push('quotation reduced to the source’s own words (a label added at entry is removed)');
        continue;
      }
      const f = d.fields.find((x) => x.name === c.field);
      if (!f) { say(c, 'refused', `the database has no field ${c.field}`); continue; }
      const now = (cur as any)[c.field] ?? null;
      if (canon(now) === canon(c.new)) { say(c, 'already_applied'); continue; }
      if (canon(now) !== canon(c.old ?? null)) { say(c, 'conflict', `the record now holds ${canon(now).slice(0, 120)}, not the value the check read (${canon(c.old).slice(0, 120)})`); continue; }
      if (f.kind === 'date' && c.date_precision && precisionOf(c.new) !== c.date_precision) { say(c, 'refused', `the date ${String(c.new)} does not have the precision the check states (${c.date_precision})`); continue; }
      fields[c.field] = c.new;
      for (const [k, v] of Object.entries(c.companion_fields ?? {})) fields[k] = v;
      for (const [k, v] of Object.entries(step.extra_fields?.[`${c.record_id}|${c.field}`]?.fields ?? {})) fields[k] = v;
      const s = sourceFor(c);
      const basis = c.date_basis ? DATE_BASIS_TEXT[c.date_basis] ?? c.date_basis.replace(/_/g, ' ') : null;
      if (s) {
        const q = norm(c.quote);
        if (q && !norm(s.quote)) s.quote = q;
        const quoted = q && !norm(s.quote).includes(q) ? ` The source’s words: “${q.replace(/[“”]/g, '"')}”${/[.!?。]$/.test(q) ? '' : '.'}` : '';
        if (f.kind === 'date' && basis) addSupport(s, `Date basis: ${label(c.field)} ${String(c.new)}, ${basis}.${PRECISION_TEXT[precisionOf(c.new) ?? ''] ?? ''}${quoted}`);
        else if (quoted) addSupport(s, `${label(c.field)}: ${shown(c.field, c.new)}.${quoted}`);
        if (norm(c.source_supports)) addSupport(s, norm(c.source_supports));
      }
      doing.push(c);
      lines.push(`${label(c.field)}: ${shown(c.field, c.old)} → ${shown(c.field, c.new)}${f.kind === 'date' && basis ? ` (${basis})` : ''}`);
    }
    if (!doing.length) continue;

    const srcKey = (l: ObsSource[]) => canon(l.map((x) => [x.url, x.title ?? null, x.publisher ?? null, x.source_type ?? null, x.role ?? null, x.quote ?? null, x.supports ?? null]));
    const srcChanged = srcKey(sources) !== srcKey(cur.sources);
    // never make a published record fail a blocking item of its own publication checklist
    const next = { ...cur, ...fields, sources } as FullRecord;
    Object.assign(next, d.normalise?.(next) ?? {});
    const open = (r: FullRecord) => new Set(checklist(d, r).filter((x) => !x.ok && !x.warn).map((x) => x.id));
    const before = open(cur), broken = [...open(next)].filter((x) => !before.has(x));
    if (broken.length) { for (const c of doing) say(c, 'refused', `not applied: the record would fail its publication checklist (${broken.join(', ')})`); continue; }

    const note = `${cap(step.basis)}: ${lines.join('; ')}.`;
    try {
      const done = await applyCheckCorrections(db, d, id, { fields, ...(srcChanged ? { sources } : {}) }, by, note, { allowPublished: true });
      let now = (await loadRecord(db, d, id))!;
      if ((done.changed.length || done.sources) && /fixed sentence template/.test(String((now as any).method_note ?? '')) && !('summary' in fields)) {
        const t = templateSummary(d, now);
        if (t && t !== now.summary) { await applyCheckCorrections(db, d, id, { fields: { summary: t } }, by, `${cap(step.basis)}: the template summary follows the corrected fields.`, { allowPublished: true }); res.summaries_regenerated++; now = (await loadRecord(db, d, id))!; }
      }
      if (done.changed.length || done.sources) res.records_changed++;
      for (const c of doing) say(c, 'applied');
    } catch (e) {
      for (const c of doing) say(c, 'refused', `not applied: ${(e as Error).message.slice(0, 300)}`);
    }
  }
  return res;
}
