// Charts of PUBLISHED VALUES (step 2, docs/OBSERVATORIES.md §30): the AI & Society Observatory (API slug ai-socioeconomic) shows official
// statistics and survey results, not counts. Values are the producer's own (read from the stored strings), never
// estimated, filled, combined or ranked; rows are in name order.
//   lines  — every item is one series of published values over periods (`column` = the periods list field, `value` = the
//            values list field), one panel per value of `group`, the line labelled by `series`; `code` (optional field key)
//            identifies the line for the reader's highlight (e.g. the EU-27 aggregate).
//   points — every item is one published result (`value`, a number field), one panel per value of `group` (a question), one
//            row per value of `column` (a country), coloured by `series` (an answer). Results of different panels are
//            never set against each other.
import type { Db } from '../../../db.js';
import type { ChartSpec, TrackerDef, TrackerField } from './types.js';

type Mode = 'public' | 'preview' | 'review';
type Helpers = { baseSql: (def: TrackerDef, mode: Mode) => string; codebookOf: (f: TrackerField) => Record<string, { label: string; definition?: string }> | null;
  /** At most `cap` items are read; the total is counted without the cap and served (methodology audit C3). */
  cap: number; capNote: (drawn: number, total: number, what: string) => string | null };
const fieldOf = (def: TrackerDef, key: string) => { const f = def.fields.find((x) => x.key === key); if (!f) throw new Error(`unknown field ${key}`); return f; };
/** A published value string → a number for drawing (":" or a flagged blank → null). The text is kept as published. */
export const numOf = (s: unknown): number | null => { const t = String(s ?? '').trim().replace(/[^\d.,-]/g, '').replace(',', '.'); if (!t || t === '.' || t === '-') return null; const n = Number(t); return Number.isFinite(n) ? n : null; };

export async function valueChartData(db: Db, def: TrackerDef, c: ChartSpec & { code?: string }, mode: Mode, head: Record<string, unknown>, h: Helpers) {
  const g = fieldOf(def, c.group!), s = fieldOf(def, c.series!), v = fieldOf(def, c.value!), col = fieldOf(def, c.column!);
  const code = c.code ? fieldOf(def, c.code) : null;
  const unit = def.fields.find((f) => f.key === 'unit');
  const rows = (await db.query<any>(`SELECT o.id, ${def.title} AS title, ${g.sql} AS grp, ${s.sql} AS ser, ${v.sql} AS val, ${col.sql} AS col, ${code ? code.sql : 'NULL::text'} AS code,
      ${unit ? unit.sql : 'NULL::text'} AS unit ${h.baseSql(def, mode)}${c.where ? ` AND (${c.where})` : ''} ORDER BY lower(${s.sql}), o.id LIMIT ${h.cap}`)).rows;
  const total = (await db.query<{ n: number }>(`SELECT count(*)::int AS n ${h.baseSql(def, mode)}${c.where ? ` AND (${c.where})` : ''}`)).rows[0]!.n;
  const cap = h.capNote(rows.length, total, 'Items of the tracker');
  head = { ...head, ...(cap ? { note: [head.note, cap.replace('(the newest first)', '(in name order)')].filter(Boolean).join(' ') } : {}), items_total: total, drawn: rows.length, not_drawn: total - rows.length, draw_cap: h.cap };
  const gcb = h.codebookOf(g) ?? {}, scb = h.codebookOf(s) ?? {}, ccb = h.codebookOf(col) ?? {};
  const groups = [...Object.keys(gcb).filter((k) => rows.some((r) => r.grp === k)), ...[...new Set(rows.map((r) => r.grp ?? 'not_stated'))].filter((k) => !(k in gcb)).sort()];
  if (c.kind === 'lines') {
    return { ...head, groups: groups.map((k) => {
      const rs = rows.filter((r) => (r.grp ?? 'not_stated') === k);
      const periods = [...new Set(rs.flatMap((r) => r.col ?? []))].sort();
      return { key: k, label: gcb[k]?.label ?? k, definition: gcb[k]?.definition ?? null, unit: rs[0]?.unit ?? null, periods,
        lines: rs.map((r) => ({ id: r.id, key: r.code ?? r.id, label: r.ser ?? r.title, points: (r.col ?? []).map((p: string, i: number) => ({ period: p, text: (r.val ?? [])[i] ?? null, value: numOf((r.val ?? [])[i]) })) })) };
    }), outside_window: 0 };
  }
  // points
  const series = [...new Set(rows.map((r) => r.ser ?? 'not_stated'))];
  const sKeys = [...Object.keys(scb).filter((k) => series.includes(k)), ...series.filter((k) => !(k in scb)).sort()];
  return { ...head, series: sKeys.map((k) => ({ key: k, label: scb[k]?.label ?? k })),
    groups: groups.map((k) => {
      const rs = rows.filter((r) => (r.grp ?? 'not_stated') === k);
      const names = [...new Set(rs.map((r) => r.col ?? 'not_stated'))].sort((a, b) => String(ccb[a]?.label ?? a).localeCompare(String(ccb[b]?.label ?? b)));
      return { key: k, label: gcb[k]?.label ?? k, definition: gcb[k]?.definition ?? null,
        rows: names.map((n) => ({ key: n, label: ccb[n]?.label ?? n, points: rs.filter((r) => (r.col ?? 'not_stated') === n).map((r) => ({ id: r.id, series: r.ser ?? 'not_stated', value: numOf(r.val), text: r.val == null ? null : String(r.val) })) })) };
    }), outside_window: 0 };
}
