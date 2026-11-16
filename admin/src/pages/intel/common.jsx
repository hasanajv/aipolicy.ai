// Shared pieces for the Intelligence Hub admin pages: labels, pills, small charts, quote highlighting, reason dialogs.
import { useState } from 'preact/hooks';
import { useLoad, Dialog, Button, Field, Icon } from '../../ui.jsx';

export const STATE = {
  discovered: ['off', 'Discovered'], retrieved: ['info', 'Retrieved'], processing: ['work', 'Processing'], classified: ['info', 'Classified'],
  awaiting_verification: ['new', 'Awaiting verification'], verified: ['ok', 'Verified'], published: ['ok', 'Published'], rejected: ['off', 'Rejected'],
  archived: ['off', 'Archived'], irrelevant: ['off', 'Not relevant'], duplicate: ['off', 'Duplicate'], failed: ['bad', 'Failed'],
};
export const JOB = { queued: ['info', 'Queued'], running: ['work', 'Running'], succeeded: ['ok', 'Done'], failed: ['bad', 'Failed'], paused: ['off', 'Paused'], cancelled: ['off', 'Cancelled'] };
export const PROPOSAL = { pending: ['new', 'Waiting'], approved: ['ok', 'Approved'], rejected: ['off', 'Rejected'], needs_research: ['work', 'Needs research'], superseded: ['off', 'Superseded'] };
export const JOB_TYPE = { crawl_source: 'Crawl a source', process_document: 'Process a document', discover: 'Bring in news', recheck: 'Re-check official pages', embed: 'Search index', coverage: 'Coverage snapshot', briefing: 'AI briefing', discover_sources: 'Discover a country\'s sources', import_external: 'Import the OECD list' };
export const KIND = { legal: 'Law or regulation', policy: 'Policy or strategy', discussion: 'Debate or statement', consultation: 'Consultation', enforcement: 'Enforcement', court: 'Court decision', agreement: 'International agreement', research: 'Research and innovation', institution: 'Institution' };
export const GRADE = { A: 'A · official primary', B: 'B · official institutional', C: 'C · academic', D: 'D · reputable media', E: 'E · other' };
export const CONF = { high: ['ok', 'High confidence'], medium: ['work', 'Medium confidence'], low: ['new', 'Low confidence'] };
export const STAGE = { no_verified_information: 'No verified information', strategy_or_guidance: 'Strategy or guidance', legislation_in_preparation: 'Legislation in preparation', ai_law_adopted: 'AI law adopted', ai_law_applicable: 'AI law applicable' };

export const Pill = ({ map, v }) => { const m = map[v] ?? ['off', v ?? '—']; return <span class={`pill pill--${m[0]}`}>{m[1]}</span>; };
export const fieldLabel = (k) => ({ f_risk_based: 'Risk-based (flag)', f_transparency: 'Transparency (flag)', f_human_oversight: 'Human oversight (flag)', f_data_governance: 'Data governance (flag)', f_accountability: 'Accountability (flag)',
  f_rights: 'Fundamental rights (flag)', f_penalties: 'Penalties (flag)', f_public_sector: 'Public sector (flag)', f_sandbox: 'Sandbox (flag)', ai_relation: 'Relation to AI', official_url: 'Official address' }[k] ?? k.replace(/_on$/, ' date').replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase()));
export const show = (v) => (v == null || v === '' ? '—' : Array.isArray(v) ? (v.length ? v.join(', ') : '—') : typeof v === 'boolean' ? (v ? 'yes' : 'no') : typeof v === 'object' ? JSON.stringify(v) : String(v));
export const num = (n) => (n == null ? '—' : Number(n).toLocaleString('en-GB'));
export const pctOf = (a, b) => (b ? Math.round((a / b) * 100) : 0);

/** The taxonomy for forms (kinds, subtypes, statuses …), loaded once per page. */
export const useMeta = () => useLoad('/intel/meta').data;

/** Bars per day for small operational charts: a table for screen readers, bars for the eye. */
export function DayBars({ rows, series, label }) {
  if (!rows?.length) return <p class="muted" style="margin:0; font-size:13px">Nothing in the last 30 days.</p>;
  const max = Math.max(1, ...rows.map((r) => series.reduce((a, s) => a + (r[s.key] || 0), 0)));
  return (
    <figure class="ih-bars" style="margin:0">
      <div class="ih-bars__plot" aria-hidden="true">{rows.map((r) => <div class="ih-bars__col" title={`${r.day}: ${series.map((s) => `${s.label} ${r[s.key] || 0}`).join(', ')}`}>
        {series.map((s) => <i class={`ih-bars__seg ih-bars__seg--${s.tone}`} style={`height:${((r[s.key] || 0) / max) * 100}%`} />)}</div>)}</div>
      <figcaption class="muted" style="font-size:12px; margin-top:6px">{series.map((s) => <span style="margin-right:12px"><i class={`ih-sw ih-bars__seg--${s.tone}`} />{s.label}</span>)}</figcaption>
      <table class="sr"><caption>{label}</caption><thead><tr><th>Day</th>{series.map((s) => <th>{s.label}</th>)}</tr></thead><tbody>{rows.map((r) => <tr><td>{r.day}</td>{series.map((s) => <td>{r[s.key] || 0}</td>)}</tr>)}</tbody></table>
    </figure>
  );
}

/** A meter with its value as text (never colour alone). */
export const Meter = ({ value, max = 100, label }) => (
  <span class="ih-meter" role="img" aria-label={`${label ?? 'Score'} ${value} of ${max}`}><span class="ih-meter__t"><i style={`width:${Math.min(100, (value / max) * 100)}%`} class={value < max / 4 ? 'is-low' : value < max / 2 ? 'is-mid' : ''} /></span><b>{value}</b></span>
);

/** The document text with the evidence quotes marked, so a reviewer can check them in place. */
export function QuotedText({ text, quotes = [], max = 60000 }) {
  const t = (text || '').slice(0, max);
  if (!t) return <p class="muted">No text was extracted from this document.</p>;
  const norm = (s) => s.replace(/\s+/g, ' ').trim();
  const marks = [];
  for (const q of quotes) {
    const nq = norm(q || '');
    if (nq.length < 8) continue;
    // Find the quote allowing for any whitespace differences.
    const re = new RegExp(nq.split(' ').map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s+'), 'i');
    const m = re.exec(t);
    if (m) marks.push([m.index, m.index + m[0].length]);
  }
  marks.sort((a, b) => a[0] - b[0]);
  const parts = [];
  let at = 0;
  for (const [s, e] of marks) { if (s < at) continue; parts.push(t.slice(at, s)); parts.push(<mark>{t.slice(s, e)}</mark>); at = e; }
  parts.push(t.slice(at));
  return <div class="ih-doc" tabIndex={0} role="region" aria-label="Document text (quotes used as evidence are highlighted)">{parts}{(text || '').length > max && <p class="muted">… text shortened for display ({num(text.length)} characters in total).</p>}</div>;
}

/** Asks for a reason before an action that changes the record of truth. */
export function ReasonDialog({ open, title, text, label = 'Reason', min = 5, confirm = 'Confirm', danger, onClose, onConfirm, children }) {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const go = async () => { setBusy(true); const ok = await onConfirm(reason.trim()); setBusy(false); if (ok !== false) { setReason(''); onClose(); } };
  return (
    <Dialog open={open} onClose={() => { setReason(''); onClose(); }} title={title}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant={danger ? 'red' : 'primary'} loading={busy} disabled={reason.trim().length < min} onClick={go}>{confirm}</Button></>}>
      {text && <p style="margin:0">{text}</p>}
      {children}
      <Field label={label} hint="Kept in the history and the audit log."><textarea class="textarea" value={reason} onInput={(e) => setReason(e.currentTarget.value)} maxLength={2000} /></Field>
    </Dialog>
  );
}

export const Ext = ({ href, children }) => href ? <a href={href} target="_blank" rel="noopener noreferrer" class="ih-ext">{children ?? href}<Icon name="ext" size={13} /><span class="sr"> (opens a new tab)</span></a> : <span>—</span>;

/** A small list filter that keeps state in the component. */
export const Select = ({ label, value, onChange, options, all = 'All' }) => (
  <label class="row" style="gap:6px; font-size:13px"><span>{label}</span>
    <select class="select" style="width:auto" value={value} onChange={(e) => onChange(e.currentTarget.value)}>{all != null && <option value="">{all}</option>}{Object.entries(options).map(([k, v]) => <option value={k}>{Array.isArray(v) ? v[1] : v}</option>)}</select>
  </label>
);

/** Query parameters after the hash route, e.g. #/hub/sources?attention=1. */
export const hashQuery = () => new URLSearchParams(location.hash.split('?')[1] ?? '');
