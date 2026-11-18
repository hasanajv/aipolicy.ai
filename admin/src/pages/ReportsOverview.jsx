// Bias reports: overview. Where the work stands (backlog, ages, priorities) and what the reports are about
// (sectors, grounds, harm, and whether people got their rights). Every bar opens the filtered case queue.
import { useLoad, PageHeader, Loading, Icon } from '../ui.jsx';
import { VERIFICATION } from './Reports.jsx';

const STATUS_LABEL = { received: 'New', screening: 'Screening', triage: 'Triage', in_review: 'In review', verifying: 'Verifying', published: 'Published', held: 'On hold', merged: 'Duplicates', rejected: 'Declined' };

function Bars({ title, rows, label = (r) => r.k, href, note }) {
  const max = Math.max(1, ...rows.map((r) => r.n));
  return (
    <div class="card card__pad">
      <h2 class="nr-h">{title}</h2>
      {!rows.length ? <p class="muted" style="margin:0">No reports yet.</p> : (
        <ul class="nr-bars rp-bars">{rows.map((r) => <li><span title={label(r)}>{href ? <a href={href(r)}>{label(r)}</a> : label(r)}</span><i style={`--w:${(r.n / max) * 100}%`} /><b>{r.n}</b></li>)}</ul>
      )}
      {note && <p class="muted" style="font-size:12px; margin:10px 0 0">{note}</p>}
    </div>
  );
}

const share = (rows, codes) => {
  const answered = rows.filter((r) => r.code !== 'dk').reduce((a, r) => a + r.n, 0);
  const hit = rows.filter((r) => codes.includes(r.code)).reduce((a, r) => a + r.n, 0);
  return answered ? { pct: Math.round((hit / answered) * 100), answered } : null;
};

export default function ReportsOverview() {
  const { data, loading } = useLoad('/reports/stats');
  if (loading && !data) return <div class="card"><Loading rows={8} /></div>;
  if (!data) return null;
  const wk = data.weekly, wmax = Math.max(1, ...wk.map((w) => w.n));
  const triage = data.byStatus.find((s) => s.k === 'received')?.n ?? 0;
  const rights = [
    ['Told a system was used', share(data.disclosure, ['before', 'after']), '#/reports?view=all'],
    ['Given specific reasons', share(data.explanation, ['specific']), '#/reports?view=all'],
    ['Could not find how to challenge', share(data.challenge, ['no_route']), '#/reports?view=all&flag=no_redress'],
    ['Challenged and won', share(data.challenge, ['overturned']), '#/reports?view=all'],
  ];
  return (
    <div class="stack" style="gap:18px">
      <PageHeader title="Overview" sub="Where the Bias Registry’s work stands and what the reports are about. Click any bar to open those reports in the case queue." />
      <div class="grid grid--4">
        <a class="card card__pad stat stat--link" href="#/reports?view=open"><span>Open cases</span><strong>{data.open}</strong></a>
        <a class="card card__pad stat stat--link" href="#/reports?view=high"><span>High priority (7+)</span><strong class={data.high ? 'is-red' : ''}>{data.high}</strong></a>
        <a class="card card__pad stat stat--link" href="#/reports?view=triage"><span>Need a first look</span><strong>{triage}</strong></a>
        <div class="card card__pad stat"><span>Days to first action (average)</span><strong>{data.timing?.first_action_days ?? '—'}</strong></div>
      </div>

      <div class="rp-grid">
        <div class="card card__pad"><h2 class="nr-h">Received per week (12 weeks)</h2>
          <div class="rp-weeks" role="img" aria-label={wk.map((w) => `${w.k}: ${w.n}`).join(', ')}>{wk.map((w) => <i style={`--h:${(w.n / wmax) * 100}%`} title={`Week of ${w.k}: ${w.n}`} />)}</div>
          <p class="muted" style="font-size:12px; margin:6px 0 0">All reports: {data.total}</p></div>
        <Bars title="How long open cases have waited" rows={data.backlog} note="Aim: every report gets a first look within 2 days." />
        <Bars title="Warning flags on open cases" rows={data.flags} label={(r) => r.label} href={(r) => `#/reports?view=open&flag=${r.k}`} />
        <Bars title="Verification" rows={data.verification} label={(r) => VERIFICATION[r.k]?.label ?? r.k} href={(r) => `#/reports?view=all&verification=${r.k}`} />
      </div>

      <h2 class="section-h">What the reports are about</h2>
      <div class="rp-grid">
        <Bars title="Sector" rows={data.bySector} href={(r) => `#/reports?view=all&sector=${encodeURIComponent(r.k)}`} />
        <Bars title="Grounds people think it was about" rows={data.byBasis} href={(r) => `#/reports?view=all&basis=${encodeURIComponent(r.k)}`} />
        <Bars title="Kind of harm" rows={data.harm} />
        <Bars title="Country" rows={data.byCountry} href={(r) => `#/reports?view=all&country=${encodeURIComponent(r.k)}`} />
        <Bars title="Severity (1 = minor, 5 = life-altering)" rows={data.bySeverity} label={(r) => `Severity ${r.k}`} href={(r) => `#/reports?view=all&severity=${r.k}`} />
        <Bars title="Status" rows={data.byStatus} label={(r) => STATUS_LABEL[r.k] ?? r.k} href={(r) => `#/reports?view=all&status=${r.k}`} />
      </div>

      <h2 class="section-h">Did people get their rights?</h2>
      <div class="grid grid--4">
        {rights.map(([label, s, href]) => (
          <a class="card card__pad stat stat--link" href={href}><span>{label}</span><strong>{s ? `${s.pct}%` : '—'}</strong><small class="muted">{s ? `of ${s.answered} who answered` : 'No answers yet'}</small></a>
        ))}
      </div>
      <p class="muted" style="font-size:12.5px; margin:0"><Icon name="shield" size={13} /> Internal figures from all reports, including small groups. What the public can see is on the Public summary tab.</p>
    </div>
  );
}
