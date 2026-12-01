// Deadlines for governments (/ai-law-provisions/state-duties/; design §3.7): the cross-law view of the duties on the state.
// Three tabs — "Due in the next 90 days", "Deadline passed", "Done" — read from GET /v1/state-duties/deadlines; counts per
// status (units, not duties) from GET /v1/state-duties/meta. Sorted by date or alphabetically only: no league table, no
// score, no percentage per government (method §7). Every status sentence comes from StatusLine.jsx. Wording DRAFT:
// content/state-duties.json.
import { useEffect, useMemo, useState } from 'preact/hooks';
import { API_BASE } from '../../lib/api.js';
import { apiEnabled, readState, writeState, useJson } from '../dbviz/lib.js';
import T from '../../content/state-duties.json';
import StatusLine, { fill, fmtPartial, statusChip } from './StatusLine.jsx';

const B = T.board;
const KEYS = ['tab', 'j', 'law', 'type', 'sort'];
const ORDER = ['done', 'done_after_deadline', 'partly', 'as_reported_by_commission', 'no_official_notice_found', 'not_yet_due', 'not_assessed'];
const lawPage = (law) => `/ai-law-provisions/state-duties/law/?law=${encodeURIComponent(law)}`;

/** Which tab a row belongs to (method §7). Not assessed units belong to none; they are counted apart. */
export function tabOf(r, today, soonEnd) {
  if (r.status === 'not_assessed') return null;
  if (r.status === 'done' || r.status === 'done_after_deadline') return 'done';
  if (r.deadline_passed) return 'passed';
  if (r.status === 'not_yet_due' && r.due_on && r.due_on.slice(0, soonEnd.length) <= soonEnd.slice(0, r.due_on.length) && r.due_on.slice(0, today.length) >= today.slice(0, r.due_on.length)) return 'due';
  return null;
}

export default function DeadlinesBoard() {
  const [st, setSt] = useState(() => ({ tab: 'due', sort: 'date', ...readState(KEYS) }));
  const set = (o) => setSt((s) => { const n = { ...s, ...o }; writeState(n, KEYS); return n; });
  const meta = useJson('/v1/state-duties/meta');
  const dl = useJson('/v1/state-duties/deadlines');
  const today = meta.data?.today ?? dl.data?.today ?? new Date().toISOString().slice(0, 10);
  const soonEnd = new Date(Date.parse(today) + 90 * 86_400_000).toISOString().slice(0, 10);
  const rows = dl.data?.rows ?? [];
  const tabs = useMemo(() => {
    const t = { due: [], passed: [], done: [] };
    for (const r of rows) { const k = tabOf(r, today, soonEnd); if (k) t[k].push(r); }
    return t;
  }, [rows, today]);
  const laws = meta.data?.laws ?? [];
  const jurisdictions = [...new Set(laws.map((l) => l.jurisdiction))].sort();
  const types = Object.keys(T.types).filter((k) => rows.some((r) => r.duty_type === k));
  const tab = ['due', 'passed', 'done'].includes(st.tab) ? st.tab : 'due';
  let list = tabs[tab].filter((r) => (!st.j || r.jurisdiction === st.j) && (!st.law || r.law === st.law) && (!st.type || r.duty_type === st.type));
  if (st.sort === 'name') list = [...list].sort((a, b) => a.law_name.localeCompare(b.law_name) || a.unit_name.localeCompare(b.unit_name) || a.duty_id.localeCompare(b.duty_id));
  else if (tab === 'done' || tab === 'passed') list = [...list].sort((a, b) => (a.due_on ?? '').localeCompare(b.due_on ?? '') || a.law_name.localeCompare(b.law_name) || a.unit_name.localeCompare(b.unit_name));
  const [shown, setShown] = useState(60);
  useEffect(() => setShown(60), [tab, st.j, st.law, st.type, st.sort]);

  if (!apiEnabled) return <p class="sd-state">{B.notConnected}</p>;
  if ((meta.loading && !meta.data) || (dl.loading && !dl.data)) return <p class="sd-state" role="status">{B.loading}</p>;
  if (!meta.data || !dl.data) return <p class="sd-state" role="status">{B.offline}</p>;
  const by = meta.data.units_by_status ?? {};
  const csv = (f) => `${API_BASE}/v1/state-duties/${f}`;
  return (
    <div class="sd-board" data-no-justify>
      <section class="sd-counts" aria-labelledby="sd-counts-h">
        <h2 id="sd-counts-h" class="ds-key ds-key--ink">{B.countsTitle}</h2>
        <ul class="sd-counts__list">
          {ORDER.map((k) => <li class={`sd-count sd-count--${k}`}><b class="ds-mono">{(by[k] ?? 0).toLocaleString('en')}</b><span>{statusChip(k)}</span></li>)}
        </ul>
        <p class="ds-note">{B.countsNote}</p>
      </section>

      <div class="sd-tabs" role="tablist" aria-label={B.title}>
        {['due', 'passed', 'done'].map((k) => (
          <button type="button" role="tab" id={`sd-tab-${k}`} aria-controls="sd-panel" aria-selected={tab === k} class="ds-tb" onClick={() => set({ tab: k })}>
            {B.tabs[k]} <span class="ds-mono sd-tabs__n">{tabs[k].length}</span>
          </button>
        ))}
      </div>

      <div class="sd-filters" role="group" aria-label={B.filters.label}>
        <label>{B.filters.jurisdiction}<select value={st.j ?? ''} onChange={(e) => set({ j: e.currentTarget.value })}><option value="">{B.filters.all}</option>{jurisdictions.map((j) => <option value={j}>{j}</option>)}</select></label>
        <label>{B.filters.law}<select value={st.law ?? ''} onChange={(e) => set({ law: e.currentTarget.value })}><option value="">{B.filters.all}</option>{laws.map((l) => <option value={l.id}>{l.short_name}</option>)}</select></label>
        <label>{B.filters.type}<select value={st.type ?? ''} onChange={(e) => set({ type: e.currentTarget.value })}><option value="">{B.filters.all}</option>{types.map((k) => <option value={k}>{T.types[k]}</option>)}</select></label>
        <label>{B.filters.sort}<select value={st.sort ?? 'date'} onChange={(e) => set({ sort: e.currentTarget.value })}><option value="date">{B.filters.byDate}</option><option value="name">{B.filters.byName}</option></select></label>
        {(st.j || st.law || st.type) && <button type="button" class="ds-tb" onClick={() => set({ j: '', law: '', type: '' })}>{B.filters.clear}</button>}
      </div>

      <section id="sd-panel" role="tabpanel" aria-labelledby={`sd-tab-${tab}`}>
        <p class="sd-tabnote">{fill(B.tabNotes[tab], { today: fmtPartial(today) })} <span class="ds-mono">{fill(B.rows, { n: list.length })}</span></p>
        {!list.length ? <p class="sd-state">{B.empty}</p> : (
          <ol class="sd-rows">
            {list.slice(0, shown).map((r) => (
              <li class={`sd-row sd-row--${r.status}`}>
                <p class="sd-row__due"><span class="ds-key ds-key--ink">{B.columns.due}</span><b>{fmtPartial(r.due_on)}</b>{r.computed_by_aipolicy && <span class="sd-row__comp">{T.deadline.computed}</span>}</p>
                <div class="sd-row__duty">
                  <p class="sd-row__law"><a href={lawPage(r.law)}>{r.law_name}</a> · {r.articles} · <span>{T.types[r.duty_type]}</span></p>
                  <p class="sd-row__what">{r.what}</p>
                </div>
                <p class="sd-row__who"><span class="ds-key ds-key--ink">{B.columns.who}</span>{r.unit_name}</p>
                <p class="sd-row__st"><span class="ds-key ds-key--ink">{B.columns.status}</span><StatusLine u={r} deadline={null} /></p>
              </li>
            ))}
          </ol>
        )}
        {list.length > shown && <button type="button" class="ds-tb sd-more" onClick={() => setShown((n) => n + 120)}>{fill(B.rows, { n: list.length - shown })} +</button>}
        {(by.not_assessed ?? 0) > 0 && <p class="ds-note">{fill(B.notChecked, { n: by.not_assessed })}</p>}
      </section>

      <section class="sd-laws" aria-labelledby="sd-laws-h">
        <h2 id="sd-laws-h">{B.lawsTitle}</h2>
        <ul>{laws.map((l) => <li><a href={lawPage(l.id)}><b>{l.short_name}</b></a><span>{l.jurisdiction} · {fill(B.lawLine, { n: l.duties })}</span></li>)}</ul>
      </section>

      <section class="sd-dl" aria-labelledby="sd-dl-h">
        <h2 id="sd-dl-h">{B.downloadsTitle}</h2>
        <p>
          <a href={csv('duties.csv')}>{B.downloads.duties}</a> · <a href={csv('delivery.csv')}>{B.downloads.delivery}</a> · <a href={csv('delivery-history.csv')}>{B.downloads.history}</a> ·{' '}
          <a href={csv('searches.csv')}>{B.downloads.searches}</a> · <a href={csv('deadlines.ics')}>{B.downloads.ics}</a> · <a href={csv('deadlines')}>{B.downloads.json}</a>
        </p>
        <p class="ds-note">{B.downloadsNote}</p>
      </section>
    </div>
  );
}
