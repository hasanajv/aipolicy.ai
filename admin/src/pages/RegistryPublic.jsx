// Bias reports: public summary. Shows exactly what GET /v1/registry/stats publishes on the website and in the
// app (or will publish once the threshold is reached), with the rules that keep individuals out of it.
import { useState } from 'preact/hooks';
import { api, useLoad, PageHeader, Loading, Icon, Button, toast, errText, fmtDateTime } from '../ui.jsx';

function Cells({ title, rows, k }) {
  return (
    <div class="card card__pad">
      <h2 class="nr-h">{title}</h2>
      <table class="t t--mini"><tbody>
        {rows.map((r) => <tr><td>{r.label}</td><td class="num">{r.n == null ? <span class="muted" title={`Hidden: fewer than ${k}`}>&lt; {k}</span> : r.n}</td></tr>)}
      </tbody></table>
    </div>
  );
}

const FACT = {
  not_told: 'were not told beforehand that a machine was involved', no_reasons: 'got no real reasons for the decision', no_human: 'had no human look at their case',
  no_route: 'could not find any way to challenge it', ongoing: 'say it is still affecting them',
};
function PulseFigures({ p }) {
  if (!p) return <p class="muted" style="margin:0">Nothing yet.</p>;
  if (!p.live) return <p class="muted" style="margin:0">Not shown: fewer than {p.threshold} reports qualify. The website and the app show a labelled sample instead.</p>;
  return (
    <ul class="pulse-list">
      <li><strong>{p.total}</strong> reports{p.newInPeriod ? <>, <strong>{p.newInPeriod}</strong> new in the last two weeks</> : ''}</li>
      {p.topSectors.length > 0 && <li>Most reported sectors: {p.topSectors.map((s) => `${s.label} ${s.pct}%`).join(' · ')}</li>}
      {p.topGround && <li>Most cited reason: {p.topGround.label}, {p.topGround.pct}% of reports</li>}
      {p.rising && <li>Rising: {p.rising.label}, up {p.rising.changePct}%</li>}
      {p.facts.map((f) => <li><strong>{f.pct}%</strong> {FACT[f.id]} <span class="muted">({f.of} answers)</span></li>)}
    </ul>
  );
}

/** The fortnightly Registry pulse shown on the report page and in the app. */
function Pulse() {
  const { data, reload } = useLoad('/reports/pulse');
  const [busy, setBusy] = useState(false);
  const update = async () => {
    setBusy(true); const r = await api('POST', '/reports/pulse'); setBusy(false);
    if (!r.ok) return toast(errText(r), 'bad');
    toast(r.data.live ? 'Pulse updated on the website and in the app' : 'Pulse saved; it stays hidden until the threshold is reached'); reload();
  };
  if (!data) return null;
  return (
    <section class="card">
      <div class="card__head"><h2>Bias Registry pulse (report page and app)</h2><Button variant="primary" loading={busy} onClick={update}><Icon name="refresh" size={16} />Update now</Button></div>
      <div class="card__pad stack">
        <p class="muted" style="margin:0">A few headline figures above the report form and in the app’s AI Bias tab. Updated automatically every other Monday at 06:00 UTC, with the same rules as the statistics below. {data.published && <>Last update: {fmtDateTime(data.published.publishedAt)}.</>}</p>
        <div class="grid grid--2">
          <div><h3 class="nr-h">Shown now</h3><PulseFigures p={data.published} /></div>
          <div><h3 class="nr-h">The next update would show</h3><PulseFigures p={{ ...data.preview, live: true }} />{!data.published?.live && <p class="muted" style="font-size:12px; margin:8px 0 0">Preview only: published once {data.threshold} reports qualify.</p>}</div>
        </div>
      </div>
    </section>
  );
}

export default function RegistryPublic() {
  const { data: s, loading } = useLoad('/reports/public-preview');
  if (loading && !s) return <div class="card"><Loading rows={8} /></div>;
  if (!s) return null;
  const pct = Math.min(100, Math.round((s.total / s.threshold) * 100));
  return (
    <div class="stack" style="gap:18px">
      <PageHeader title="Public summary" sub="What the website’s Bias Registry page and the app’s AI Bias tab show: totals and trends only, never a single report. This page previews it, including before it goes live." />

      <section class={`card card__pad pub-state ${s.live ? 'is-live' : ''}`}>
        <div>
          <strong>{s.live ? 'Live on the website and in the app' : 'Not published yet'}</strong>
          <p class="muted" style="margin:4px 0 0">{s.live
            ? `${s.total} reports are counted. The figures refresh every hour.`
            : `Statistics appear automatically once ${s.threshold} reports may be published. Now: ${s.total}. Until then the website keeps its labelled sample shapes.`}</p>
        </div>
        {!s.live && <div class="pub-meter" role="img" aria-label={`${s.total} of ${s.threshold}`}><i style={`width:${pct}%`} /></div>}
      </section>

      <div class="card card__pad">
        <h2 class="nr-h">Rules that protect reporters</h2>
        <ul class="rules">
          <li><Icon name="check" size={15} /> Only reports whose author ticked “publish an anonymised, aggregated summary” are counted: <strong>{s.reportsConsented}</strong> of {s.reportsTotal}.</li>
          <li><Icon name="check" size={15} /> A report is counted only after a reviewer has coded it: <strong>{s.inPublicStatistics ?? s.total}</strong> in the public statistics, <strong>{s.receivedNotYetCoded ?? 0}</strong> received and not yet coded.</li>
          <li><Icon name="check" size={15} /> Declined reports, duplicates and reports coded “not credible” are left out. A report a reviewer coded “unverified” is counted.</li>
          <li><Icon name="check" size={15} /> Any count below {s.cellMin} is hidden (“fewer than {s.cellMin}”), so no small group can be singled out.</li>
          <li><Icon name="check" size={15} /> Only coded answers are used. Stories, organisation names and links are never read for the public figures.</li>
        </ul>
        <p class="muted" style="font-size:12.5px; margin:8px 0 0">Thresholds are set on the server (REGISTRY_PUBLIC_MIN = {s.threshold}, REGISTRY_CELL_MIN = {s.cellMin}).</p>
      </div>

      <Pulse />

      <h2 class="section-h">Preview of the published figures</h2>
      <div class="rp-grid">
        <Cells title="By sector" rows={s.breakdowns.sector} k={s.cellMin} />
        <Cells title="Grounds" rows={s.breakdowns.bias_basis} k={s.cellMin} />
        <Cells title="What happened to them" rows={s.breakdowns.decision_outcome} k={s.cellMin} />
        <Cells title="Kind of harm" rows={s.breakdowns.harm_types} k={s.cellMin} />
        <Cells title="Region" rows={s.regions.length ? s.regions : [{ label: 'No reports yet', n: 0 }]} k={s.cellMin} />
        <Cells title="By month" rows={s.monthly.map((m) => ({ label: m.month, n: m.n }))} k={s.cellMin} />
      </div>
    </div>
  );
}
