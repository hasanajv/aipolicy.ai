// Shared pieces of the Commerce pages (aipolicy 2.0 Phase 6; docs/COMMERCE.md): money, small stat cards, a plain table,
// an action helper that shows the API's answer, and the "sample data" note of the demo build.
import { useState } from 'preact/hooks';
import { api, toast, errText, Confirm, Pill } from '../../ui.jsx';

export const usd = (n, d = 2) => (n == null ? '—' : `US$${Number(n).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d })}`);
export const day = (v) => (v ? String(v).slice(0, 10) : '—');

export function Stat({ label, value, note, tone }) {
  return <div class="card" style={`padding:14px 16px; display:flex; flex-direction:column; gap:4px${tone === 'warn' ? '; border-color:var(--amber, #c80)' : ''}`}>
    <span class="muted" style="font-size:12.5px">{label}</span><strong style="font-size:20px">{value}</strong>{note && <span class="muted" style="font-size:12px">{note}</span>}</div>;
}
export const Grid = ({ children }) => <div style="display:grid; grid-template-columns:repeat(auto-fit,minmax(190px,1fr)); gap:10px">{children}</div>;
export const H2 = ({ children }) => <h2 class="h2" style="margin:18px 0 8px">{children}</h2>;

export function Table({ cols, rows, empty, onRow }) {
  if (!rows?.length) return <p class="muted" style="margin:0">{empty}</p>;
  return <div class="table-wrap"><table class="t"><thead><tr>{cols.map((c) => <th scope="col" style={c.num ? 'text-align:right' : ''}>{c.label}</th>)}</tr></thead>
    <tbody>{rows.map((r) => <tr style={onRow ? 'cursor:pointer' : ''} onClick={onRow ? () => onRow(r) : undefined}>{cols.map((c) => <td style={c.num ? 'text-align:right' : ''}>{c.render ? c.render(r) : r[c.key] ?? '—'}</td>)}</tr>)}</tbody></table></div>;
}

const TONE = { active: 'ok', published: 'ok', paid: 'ok', won: 'ok', trialing: 'info', issued: 'info', draft: 'off', incomplete: 'off', past_due: 'work', suspended: 'work', lead: 'off', qualified: 'info', proposal: 'info', negotiation: 'info',
  cancelled: 'off', expired: 'off', retired: 'off', void: 'off', written_off: 'bad', refunded: 'bad', lost: 'off', revoked: 'off' };
export const StatusPill = ({ s }) => <Pill tone={TONE[s] ?? 'off'}>{String(s ?? '—').replace(/_/g, ' ')}</Pill>;

/** Run a change; toast the result; reload on success. Returns the response. */
export async function act(method, path, body, done, reload) {
  const r = await api(method, path, body);
  if (r.ok) { toast(done); reload?.(); } else toast(r.data?.message || errText(r), 'bad');
  return r;
}

/** A button that asks for a reason first (every owner decision and every status change keeps one). */
export function ReasonButton({ label, title, children, onConfirm, danger, size = 'sm', variant = 'secondary', disabled }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  return <>
    <button type="button" class={`btn btn--${variant}${size === 'sm' ? ' btn--sm' : ''}`} disabled={disabled} onClick={() => setOpen(true)}>{label}</button>
    <Confirm open={open} title={title ?? label} danger={danger} busy={busy} reason reasonMin={3} confirmLabel={label} onClose={() => setOpen(false)}
      onConfirm={async (reason) => { setBusy(true); const r = await onConfirm(reason); setBusy(false); if (r?.ok !== false) setOpen(false); }}>{children}</Confirm>
  </>;
}

export const DemoNote = ({ d }) => (d?.demo ? <p class="muted" role="note" style="margin:0 0 12px"><strong>Sample data</strong> (demo build): invented customers and figures, nothing is live, no payment is made.</p> : null);
