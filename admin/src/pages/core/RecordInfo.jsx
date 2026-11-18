// The shared record panels shown on each dataset's own record screen (Law & Standards records and institutions,
// Incident Map cases, Algorithm Register entries):
//   * Verification (M1.9): the eight separate dimensions of a published record, each with the rule that gave it — never
//     one score, never colour alone (every value is written out). Derived nightly from the dataset's own labels and the
//     claims; nothing here changes the record or its public label. Internal wording; the public display is M1.10.
//   * History (M1.11): every stored version with the field diff, who changed it, why, and the publication state.
import { useState } from 'preact/hooks';
import { useLoad, Loading, Button, fmtDateTime } from '../../ui.jsx';

const BASE = { intel_records: '/intel/record-info', intel_institutions: '/intel/record-info', algo_systems: '/intel/record-info', im_cases: '/incidents/record-info' };
const short = (v) => {
  if (v == null || v === '' || (Array.isArray(v) && !v.length)) return '—';
  const s = typeof v === 'string' ? v : JSON.stringify(v);
  return s.length > 160 ? `${s.slice(0, 160)}…` : s;
};
// A tone helps scanning; the value is always written out next to it.
const tone = (v) => (/^(retrieved|retrieved_and_read|supported|complete|individually_reviewed|human_confirmed|stated_by_source|tier1|confirmed_current_at)/.test(v) ? 'ok'
  : /^(blocked|broken|contradicted|missing_required|possibly_outdated|superseded)/.test(v) ? 'work' : 'off');

export function VerificationPanel({ data }) {
  const v = data?.verification;
  if (!v) return null;
  return (
    <section class="card card__pad" aria-labelledby="verif-h">
      <h2 class="nr-h" id="verif-h">Verification</h2>
      {!v.dimensions.length ? <p class="muted" style="margin:0; font-size:13px">{v.note}</p> : <>
        <dl class="kv">{v.dimensions.map((d) => <div><dt>{d.label}</dt><dd>
          <span class={`pill pill--${tone(d.value)}`}>{d.value_label}</span>
          <div class="muted" style="font-size:12.5px; margin-top:3px">{d.basis}{d.detail?.missing_required?.length ? ` — missing: ${d.detail.missing_required.join(', ')}` : ''}
            {!d.detail?.missing_required?.length && d.detail?.missing_optional?.length ? ` — not filled: ${d.detail.missing_optional.join(', ')}` : ''}</div></dd></div>)}</dl>
        <p class="muted" style="margin:10px 0 0; font-size:12.5px">Each check is kept separate; there is no overall score. Derived by a fixed rule from the record's own labels and its evidence{v.dimensions[0]?.assessed_at ? `, ${fmtDateTime(v.dimensions[0].assessed_at)}` : ''}. Internal: the website does not show these lines yet.{v.superseded_values ? ` ${v.superseded_values} earlier value(s) kept.` : ''}</p>
      </>}
    </section>
  );
}

export function HistoryPanel({ data }) {
  const [open, setOpen] = useState(null);
  const h = data?.history;
  if (!h) return null;
  const states = h.states ?? {};
  return (
    <section class="card" aria-labelledby="hist-h">
      <div class="card__head"><h2 id="hist-h">Record history</h2>
        {h.current && <span class="muted" style="font-size:12.5px">Now: {states[h.current.pub_state] ?? h.current.pub_state} ({h.current.native_state})</span>}</div>
      {!h.versions.length ? <p class="card__pad muted" style="margin:0">No version recorded yet. Version 1 is written by the nightly versions job.</p> :
        <ol class="ih-versions">{h.versions.map((x) => <li>
          <div class="row" style="justify-content:space-between; flex-wrap:wrap"><strong>Version {x.version}{x.deleted ? ' · deleted' : ''}</strong>
            <span class="muted" style="font-size:12px">{fmtDateTime(x.at)} · {x.changed_by} · {x.pub_state ? states[x.pub_state] ?? x.pub_state : 'no longer exists'}</span></div>
          {x.reason && <div class="muted" style="font-size:13px">{x.reason}</div>}
          {x.changes.length > 0 && <>
            <ul style="margin:4px 0 0; padding-left:18px; font-size:13px">{x.changes.slice(0, open === x.version ? 200 : 6).map((c) => <li><strong>{c.field.replace(/_/g, ' ')}</strong>: <del>{short(c.from)}</del> → <ins>{short(c.to)}</ins></li>)}</ul>
            {x.changes.length > 6 && <Button size="sm" variant="ghost" onClick={() => setOpen(open === x.version ? null : x.version)}>{open === x.version ? 'Show fewer' : `Show all ${x.changes.length} changes`}</Button>}
          </>}
          {x.version === 1 && !x.changes.length && <p class="muted" style="margin:4px 0 0; font-size:12.5px">The record as stored when versioning began.</p>}
        </li>)}</ol>}
    </section>
  );
}

/** Both panels for one record; `compact` puts them in a dialog-friendly order. */
export default function RecordInfo({ type, id }) {
  const { data, loading } = useLoad(id ? `${BASE[type]}/${type}/${encodeURIComponent(id)}` : null);
  if (!id) return null;
  if (loading && !data) return <div class="card"><Loading rows={3} /></div>;
  if (!data) return null;
  return <div class="stack"><VerificationPanel data={data} /><HistoryPanel data={data} /></div>;
}
