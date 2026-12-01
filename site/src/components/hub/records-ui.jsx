// Building blocks shared by the record page and the record explorer (RecordPage.jsx, RecordList.jsx): the compact
// status chip, the one-line evidence badge and the date helpers. Text comes from content/hub/ui-records.json.
import { fmtDate, statusLabel, outcomeGroup, outcomeLabel } from './lib.js';
import L from '../../content/hub/ui-records.json';
import '../../styles/hub-records.css';

export { L };

/** Legal statuses by stage. A "pre" status is a proposal: never law, never shown with in-force wording. */
const STATUS_GROUP = { announced: 'pre', under_consultation: 'pre', drafted: 'pre', introduced: 'pre', under_review: 'pre', in_preparation: 'pre', adopted: 'adopted', published: 'adopted',
  in_force: 'applies', partially_applicable: 'applies', fully_applicable: 'applies', amended: 'applies', being_implemented: 'adopted', completed: 'adopted',
  repealed: 'ended', withdrawn: 'ended', superseded: 'ended', expired: 'ended', vetoed: 'ended', rejected: 'ended', lapsed: 'ended' };
export const IN_FORCE_STATUSES = ['in_force', 'partially_applicable', 'fully_applicable', 'amended'];
export const DRAFT_STATUSES = ['announced', 'under_consultation', 'drafted', 'introduced', 'under_review'];
export const statusGroup = (status) => (status ? STATUS_GROUP[status] ?? 'other' : 'none');

/** Compact status chip: the label from the API; a proposal is outlined in red, a law in force is solid ink. */
export function StatusChip({ meta, r }) {
  if (!r.status) return <span class="rx-st rx-st--none">{L.explorer.statusUnknown}</span>;
  return <span class={`rx-st rx-st--${statusGroup(r.status)}`}>{r.status_label ?? statusLabel(meta, r.kind, r.status)}</span>;
}

/** One-line evidence badge: a shape that repeats the meaning, a short label, and the API's full label as the tooltip. */
export function EvBadge({ meta, outcome, label, at }) {
  const full = label ?? outcomeLabel(meta, outcome);
  const short = L.explorer.evidenceShort[outcome ?? 'not_verified'] ?? full;
  const when = at ? ` — ${L.explorer.checkedOn.replace('{date}', fmtDate(at))}` : '';
  return (
    <span class={`rx-ev rx-ev--${outcomeGroup(outcome)}`} data-outcome={outcome ?? 'not_verified'} title={`${full}${when}`}>
      <i aria-hidden="true" /><span aria-hidden="true">{short}</span><span class="visually-hidden">{full}{when}</span>
    </span>
  );
}

/** "2026-07-27" → "27 July 2026"; "2026-07" → "July 2026"; "2026" → "2026". Only the precision that is recorded. */
export function fmtLong(d) {
  if (!d) return '';
  const [y, m, day] = String(d).slice(0, 10).split('-');
  if (!m) return y;
  return new Date(Date.UTC(+y, +m - 1, +(day || 1))).toLocaleDateString('en-GB', { day: day ? 'numeric' : undefined, month: 'long', year: 'numeric', timeZone: 'UTC' });
}
/** The first day of a recorded date or period, for comparing with today. */
export const firstDay = (d) => { const s = String(d).slice(0, 10); return s.length === 4 ? `${s}-01-01` : s.length === 7 ? `${s}-01` : s; };
export const hostOf = (url) => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return String(url ?? ''); } };

export const Tick = () => <svg class="rp-tick" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M3 8.5l3.2 3.2L13 4.8" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="square" /></svg>;
export const ExtIcon = () => <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><path d="M6 3H3v10h10v-3M9 3h4v4M13 3L7.5 8.5" fill="none" stroke="currentColor" stroke-width="1.8" /></svg>;
