// Shared pieces for the AIPolicy News control centre (#/aipolicy-news/…): labels, pills, small accessible charts.
// Every number on these pages comes from the API (the database at request time); nothing is estimated in the browser.
import { useEffect, useRef } from 'preact/hooks';
import { ERRORS, Icon } from '../../ui.jsx';

export const base = '/news';
export const href = (sub, q) => `#/aipolicy-news${sub ? `/${sub}` : ''}${q ? `?${new URLSearchParams(q)}` : ''}`;

export const STATUS = {
  discovered: ['off', 'Discovered'], duplicate: ['off', 'Duplicate'], assessed: ['info', 'Assessed'], selected: ['work', 'Selected'],
  awaiting_generation: ['work', 'Awaiting writing'], generated: ['info', 'Written'], awaiting_verification: ['new', 'Awaiting review'],
  approved: ['ok', 'Approved'], scheduled: ['ok', 'Scheduled'], published: ['ok', 'Published'], rejected: ['off', 'Rejected'], archived: ['off', 'Archived'],
};
export const JOB = { queued: ['info', 'Queued'], running: ['work', 'Running'], succeeded: ['ok', 'Done'], failed: ['bad', 'Failed'], cancelled: ['off', 'Cancelled'], paused: ['off', 'Paused'] };
export const JOB_TYPE = { news_crawl: 'Crawl a source', news_cycle: 'Assess and select', news_write: 'Write an article', news_research: 'Find more coverage', news_discover: 'Suggest sources' };
export const CONF = { high: ['ok', 'High'], medium: ['work', 'Medium'], low: ['new', 'Low'] };
export const SEVERITY = { block: ['bad', 'Blocks approval'], review: ['work', 'Needs a look'], info: ['off', 'Note'] };
export const HEALTH = { ok: ['ok', 'Working'], failing: ['bad', 'Failing'], unverified: ['info', 'Not read yet'], off: ['off', 'Off'] };
export const KIND = { rss: 'RSS or Atom feed', page: 'Listing page', gdelt: 'Press search (GDELT)', federal_register: 'Federal Register API' };
export const CATEGORY = { wire: 'News agency', media: 'Newsroom', specialist: 'Specialist outlet', government: 'Government', regulator: 'Regulator', parliament: 'Parliament', court: 'Court',
  multilateral: 'International organisation', standards: 'Standards body', research: 'Research institution', civil_society: 'Civil society', company: 'Company', hub: 'Intelligence Hub', search: 'Search' };
export const TIER = { 1: '1 · official or wire', 2: '2 · established newsroom', 3: '3 · specialist or discovery' };
export const SENS = { legal: 'Legal', political: 'Political', allegation: 'Allegation', conflicting: 'Sources disagree', health: 'Health', security: 'Security' };
export const REASON = {
  sensitive_legal: 'Legal subject', sensitive_political: 'Politically sensitive', sensitive_allegation: 'Allegations', sensitive_conflicting: 'Sources disagree', sensitive_health: 'Health', sensitive_security: 'Security',
  legal_development: 'Legal or regulatory development', conflicting_sources: 'Sources disagree', confidence_not_high: 'Confidence not high', quality_checks: 'A check needs a look',
  single_unofficial_source: 'One unofficial source', allegations: 'Contains allegations', breaking: 'Breaking', held_by_writer: 'Writer asked for review', max_attempts: 'Writing attempts used up', unpublished: 'Taken off the site',
};
export const CLAIM = { fact: 'Fact', official_statement: 'Official statement', allegation: 'Allegation', expert_opinion: 'Expert opinion', prediction: 'Prediction', interpretation: 'Interpretation' };

export const Pill = ({ map, v, title }) => { const m = map[v] ?? ['off', v ?? '—']; return <span class={`pill pill--${m[0]}`} title={title}>{m[1]}</span>; };
export const num = (n) => (n == null ? '—' : Number(n).toLocaleString('en-GB'));
export const usd = (n, digits) => (n == null ? null : `$${Number(n).toLocaleString('en-US', { minimumFractionDigits: digits ?? (n < 1 ? 4 : 2), maximumFractionDigits: digits ?? (n < 1 ? 4 : 2) })}`);
/** A cost, or a plain statement that it is unknown (never a guess). */
export const Cost = ({ v, unpriced }) => v == null ? <span class="muted" title="No price is set for the model used">price not set</span> : <span>{usd(v)}{unpriced ? <span class="muted"> + {unpriced} unpriced</span> : null}</span>;
export const words = (s) => (s || '').split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;

const MSG = {
  checks_failed: 'Approval is blocked by a failed check. Fix the article or, for review-level checks, accept the check with a reason.', note_required: 'A published article changes only with a public correction or update note.',
  licence_required: 'An image needs a licence and a credit line before it can be used.', image_not_approved: 'Only approved images can be used.', forbidden: 'Only admins can change this.',
  past: 'Choose a time in the future.', ai_unavailable: 'No AI provider is configured.', purpose_required: 'Say what the illustration is for.', sources_required: 'Choose at least one source.', country_required: 'Choose a country.',
  no_source: 'An article needs at least one traceable source.', incomplete: 'The article has no text yet.', wrong_status: 'That step isn’t possible at this stage. Reload the page.', failed: 'It did not work.',
};
/** The message the API sent, or a plain one for its error code. */
export const msg = (r) => r?.data?.message || MSG[r?.data?.error] || ERRORS[r?.data?.error] || ERRORS.error;

/** Poll a loader every `ms` while the tab is visible. */
export function usePoll(fn, ms) {
  const f = useRef(fn); f.current = fn;
  useEffect(() => { const t = setInterval(() => { if (!document.hidden) f.current(); }, ms); return () => clearInterval(t); }, [ms]);
}

export const Stat = ({ label, value, sub, href: h, warn }) => {
  const inner = <><span>{label}</span><strong class={warn ? 'is-red' : ''}>{typeof value === 'number' ? num(value) : value ?? '—'}</strong>{sub && <small class="muted">{sub}</small>}</>;
  return h ? <a class="card card__pad stat stat--link" href={h}>{inner}</a> : <div class="card card__pad stat">{inner}</div>;
};

/** Horizontal bars with the value written next to each bar, and a table for screen readers. */
export function HBars({ rows, label, fmt = num, empty = 'Nothing yet.' }) {
  if (!rows?.length) return <p class="muted" style="margin:0; font-size:13px">{empty}</p>;
  const max = Math.max(1, ...rows.map((r) => r.n));
  return (
    <figure style="margin:0">
      <ul class="nw-hbars" aria-hidden="true">{rows.map((r) => <li><span title={r.label}>{r.label}</span><i style={`--w:${(r.n / max) * 100}%`} /><b>{fmt(r.n)}</b></li>)}</ul>
      <table class="sr"><caption>{label}</caption><tbody>{rows.map((r) => <tr><th>{r.label}</th><td>{fmt(r.n)}</td></tr>)}</tbody></table>
    </figure>
  );
}

/** Columns per day (one or two stacked series), single y-axis from zero, with the peak labelled and a table fallback. */
export function DayCols({ rows, series, label, fmt = num, height = 120 }) {
  if (!rows?.length) return <p class="muted" style="margin:0; font-size:13px">No data yet.</p>;
  const total = (r) => series.reduce((a, s) => a + (Number(r[s.key]) || 0), 0);
  const max = Math.max(...rows.map(total));
  if (!max) return <p class="muted" style="margin:0; font-size:13px">Nothing recorded in this period.</p>;
  const W = 600, H = height, n = rows.length, bw = W / n;
  return (
    <figure style="margin:0">
      <svg viewBox={`0 0 ${W} ${H + 18}`} class="nw-cols" role="img" aria-label={`${label}. Peak ${fmt(max)}.`}>
        <line x1="0" x2={W} y1={H} y2={H} class="nw-axis" />
        <text x="2" y="10" class="nw-tick">{fmt(max)}</text>
        {rows.map((r, i) => {
          let y = H;
          return <g><title>{`${r.day}: ${series.map((s) => `${s.label} ${fmt(Number(r[s.key]) || 0)}`).join(', ')}`}</title>
            {series.map((s) => { const h = ((Number(r[s.key]) || 0) / max) * (H - 14); y -= h; return <rect x={i * bw + 1.5} y={y} width={Math.max(1, bw - 3)} height={h} class={`nw-fill nw-fill--${s.tone}`} />; })}
            <rect x={i * bw} y="0" width={bw} height={H} fill="transparent" /></g>;
        })}
        <text x="0" y={H + 14} class="nw-tick">{rows[0].day.slice(5)}</text>
        <text x={W} y={H + 14} class="nw-tick" text-anchor="end">{rows[n - 1].day.slice(5)}</text>
      </svg>
      {series.length > 1 && <figcaption class="muted" style="font-size:12px; margin-top:4px">{series.map((s) => <span style="margin-right:12px"><i class={`ih-sw nw-fill--${s.tone}`} />{s.label}</span>)}</figcaption>}
      <table class="sr"><caption>{label}</caption><thead><tr><th>Day</th>{series.map((s) => <th>{s.label}</th>)}</tr></thead><tbody>{rows.map((r) => <tr><td>{r.day}</td>{series.map((s) => <td>{fmt(Number(r[s.key]) || 0)}</td>)}</tr>)}</tbody></table>
    </figure>
  );
}

/** The seven assessment dimensions as small bars with their values (0–10). */
export function Dims({ dims, labels }) {
  if (!dims) return <span class="muted">not assessed</span>;
  return <ul class="nw-dims">{Object.entries(dims).map(([k, v]) => <li title={labels?.[k] ?? k}><span>{(labels?.[k] ?? k).replace(/ (and|of|to the) .*/, '')}</span><i style={`--w:${v * 10}%`} /><b>{v}</b></li>)}</ul>;
}

export const Ext = ({ href: h, children }) => h ? <a href={h} target="_blank" rel="noopener noreferrer" class="ih-ext">{children ?? h}<Icon name="ext" size={13} /><span class="sr"> (opens a new tab)</span></a> : <span>—</span>;
export const Select = ({ label, value, onChange, options, all = 'All' }) => (
  <label class="row" style="gap:6px; font-size:13px"><span>{label}</span>
    <select class="select" style="width:auto" value={value} onChange={(e) => onChange(e.currentTarget.value)}>{all != null && <option value="">{all}</option>}{Object.entries(options).map(([k, v]) => <option value={k}>{Array.isArray(v) ? v[1] : v}</option>)}</select>
  </label>
);
export const hashQuery = () => new URLSearchParams(location.hash.split('?')[1] ?? '');
export const dur = (ms) => (ms == null ? '—' : ms < 1000 ? `${ms} ms` : ms < 120_000 ? `${Math.round(ms / 1000)} s` : `${Math.round(ms / 60_000)} min`);
export const statLine = (s) => Object.entries(s || {}).filter(([, v]) => typeof v === 'number' && v > 0).map(([k, v]) => `${k.replace(/_/g, ' ')} ${v}`).join(' · ');
