// "In numbers" of every database and observatory, and the risk profiles with their link review queue (Monday prompt of
// 7 Dec 2026, Phase 8 A and A2; docs/IN-NUMBERS.md). The same figures as the public pages (computed by the API from the
// published records), also for databases not public yet (only the Public AI Procurement Database since 8 Dec 2026). A risk profile goes public by itself once two
// steps of its chain have records, at least 20% of its links are checked and fewer than 10% of the checked links are
// wrong; then `npm run risk-profiles -- live` lists it for the website and app.
import { useState } from 'preact/hooks';
import { api, useLoad, Loading, Empty, Button, PageHeader, Tabs, toast, errText } from '../../ui.jsx';
import { num } from './common.jsx';

const fig = (f) => (f.kind === 'share' ? (f.pct != null ? `${f.pct}% (${num(f.n)} of ${num(f.base)})` : `${num(f.n)} of ${num(f.base)}`) : `${num(f.value)}${f.currency ? ` ${f.currency}` : ''}`);

export function InNumbersAdmin() {
  const { data: d, loading } = useLoad('/numbers');
  const [key, setKey] = useState(null);
  const items = d?.items ?? [];
  const b = items.find((x) => x.key === key) ?? items[0];
  return (
    <div>
      <PageHeader eyebrow="Sources & data quality" title="In numbers" sub="The figures and charts each database and observatory page shows, computed from the published records when the page opens. Percentages only from a base of 20; money per currency; records published under decision P and not yet reviewed are counted and named above 10%." />
      {loading && !d ? <Loading rows={6} /> : !items.length ? <Empty icon="chart" title="Nothing to show" /> : <>
        <Tabs tabs={items.map((x) => ({ id: x.key, label: x.name }))} value={b.key} onChange={setKey} label="Database or observatory" />
        <section class="card" style="margin-top:12px">
          <div class="card__head"><h2>{b.name}</h2>{b.hidden_until_live && <span class="pill pill--off">Not public yet</span>}</div>
          <div class="card__pad">
            <p class="muted" style="margin:0 0 10px; font-size:13px">Records in the database, as of {b.as_of}: {num(b.base.records)} ({b.base.label}).{b.base.awaiting_review != null ? ` Published, awaiting your review: ${num(b.base.awaiting_review)}${b.base.awaiting_note ? ' (more than 10%: the page says so)' : ''}.` : ''}
              {b.complete_back_to ? ` Complete back to: ${b.complete_back_to.date ?? 'not recorded yet'}.` : ''}</p>
            <div class="table-wrap" tabIndex={0} role="region" aria-label="Figures"><table class="t"><thead><tr><th>Figure</th><th>Value</th><th>Over time</th></tr></thead>
              <tbody>{b.figures.map((f) => <tr><td>{f.label}{f.note ? <div class="muted" style="font-size:12px">{f.note}</div> : null}</td><td>{fig(f)}</td><td>{f.headline ? 'written monthly' : '—'}</td></tr>)}</tbody></table></div>
          </div>
        </section>
        {b.charts.map((c) => (
          <section class="card" style="margin-top:12px">
            <div class="card__head"><h2>{c.title}</h2><span class="muted">n = {num(c.base)}{c.undated ? ` · ${num(c.undated)} without a year` : ''}</span></div>
            {!c.rows.length ? <div class="card__pad"><p class="muted">No records.</p></div> :
              <div class="table-wrap" tabIndex={0} role="region" aria-label={c.title}><table class="t"><thead><tr><th>{c.form === 'years' ? 'Year' : 'Category'}</th><th>{c.unit}</th>{(c.columns ?? []).map((x) => <th>{x.label}</th>)}{c.percent ? <th>Share</th> : null}</tr></thead>
                <tbody>{c.rows.map((r) => <tr><td>{r.label ?? r.code}</td><td>{num(r.n)}</td>{(c.columns ?? []).map((x) => <td>{num(r.extra?.[x.key])}</td>)}{c.percent ? <td>{Math.round((r.n / c.base) * 100)}%</td> : null}</tr>)}</tbody></table></div>}
            {c.note && <div class="card__pad"><p class="muted" style="margin:0; font-size:12.5px">{c.note}</p></div>}
          </section>
        ))}
        {b.not_counted?.length > 0 && <section class="card" style="margin-top:12px"><div class="card__head"><h2>Not counted, and why</h2></div><div class="card__pad"><ul>{b.not_counted.map((t) => <li>{t}</li>)}</ul></div></section>}
      </>}
    </div>
  );
}

const STEP = { harm: 'Harm: documented cases', thresholds: 'Harm: risks developers state', rules: 'Rules: laws and standards', applied: 'Rules in practice', testing: 'Testing', enforcement: 'Enforcement', remedy: 'Remedy' };
const VERDICT = { ok: ['ok', 'Right'], wrong: ['bad', 'Wrong'], unclear: ['off', 'Unclear'] };

export function RiskProfilesAdmin() {
  const { data: d, loading, reload } = useLoad('/risk-profiles');
  const [risk, setRisk] = useState(null);
  return (
    <div>
      <PageHeader eyebrow="AI Safety & Risk Observatory" title="Risk profiles" sub="Each risk followed through the accountability chain with records already in the databases. Links come from written rules (a person's decision, the observatory's draws, the taxonomy's keyword rules). A profile goes public only when two chain steps have records, at least 20% of its links are checked, and fewer than 10% of the checked links are wrong. Wrong and unclear links are left out." />
      {loading && !d ? <Loading rows={6} /> : (
        <section class="card">
          <div class="table-wrap" tabIndex={0} role="region" aria-label="Risk profiles"><table class="t"><thead><tr><th>Risk</th><th>Evidence</th><th>Links</th><th>Checked</th><th>Wrong</th><th>Chain steps</th><th>Status</th><th></th></tr></thead>
            <tbody>{(d?.items ?? []).map((s) => <tr>
              <td>{s.label}</td><td>{s.evidence_level.replace(/_/g, ' ')}</td><td>{num(s.links)}</td><td>{num(s.checked)} / {num(s.sample_needed)} needed</td><td>{num(s.wrong)}{s.error_rate != null ? ` (${Math.round(s.error_rate * 1000) / 10}%)` : ''}</td>
              <td>{s.steps_with_records} of 5</td>
              <td>{s.live ? <span class="pill pill--ok">Live</span> : <span class="pill pill--warn" title={s.reasons.join(' ')}>Not public</span>}{!s.live && <div class="muted" style="font-size:12px">{s.reasons.join(' ')}</div>}</td>
              <td><Button size="sm" onClick={() => setRisk(s.risk)}>Review links</Button></td></tr>)}</tbody></table></div>
        </section>
      )}
      {risk && <Links risk={risk} onChange={reload} />}
    </div>
  );
}

function Links({ risk, onChange }) {
  const [filter, setFilter] = useState('unchecked');
  const { data: d, loading, reload } = useLoad(`/risk-profiles/${risk}/links?verdict=${filter}`);
  const decide = async (record_key, verdict) => {
    const r = await api('POST', `/risk-profiles/${risk}/checks`, { record_key, verdict });
    if (!r.ok) return toast(errText(r), 'bad');
    toast('Recorded'); reload(); onChange?.();
  };
  return (
    <section class="card" style="margin-top:12px">
      <div class="card__head"><h2>Links: {d?.status?.label ?? risk}</h2><span class="muted">{num(d?.count ?? 0)} shown</span></div>
      <div class="card__pad" style="padding-bottom:0">
        <Tabs tabs={[{ id: 'unchecked', label: 'Not checked' }, { id: 'ok', label: 'Right' }, { id: 'wrong', label: 'Wrong' }, { id: 'unclear', label: 'Unclear' }]} value={filter} onChange={setFilter} label="Verdict" />
        <p class="muted" style="font-size:13px">Does the record address this risk, as the risk is defined? Each verdict is kept; the latest counts. The independent check (Fable 5.2) works on a sample exported with npm run risk-profiles -- sample.</p>
      </div>
      {loading && !d ? <Loading rows={4} /> : !d?.items?.length ? <Empty icon="check" title="Nothing here" /> :
        <div class="table-wrap" tabIndex={0} role="region" aria-label="Links"><table class="t"><thead><tr><th>Step</th><th>Record</th><th>Why linked</th><th>Verdict</th><th></th></tr></thead>
          <tbody>{d.items.map((l) => <tr><td>{STEP[l.step]}</td><td>{l.title}<div class="muted" style="font-size:12px"><span class="ref">{l.public_id}</span> · {l.dataset}{l.country ? ` · ${l.country}` : ''}</div></td><td style="font-size:12.5px">{l.basis}</td>
            <td>{l.verdict ? <span class={`pill pill--${VERDICT[l.verdict][0]}`}>{VERDICT[l.verdict][1]}</span> : '—'}</td>
            <td style="white-space:nowrap"><Button size="sm" onClick={() => decide(l.record_key, 'ok')}>Right</Button> <Button size="sm" onClick={() => decide(l.record_key, 'wrong')}>Wrong</Button> <Button size="sm" onClick={() => decide(l.record_key, 'unclear')}>Unclear</Button></td></tr>)}</tbody></table></div>}
    </section>
  );
}
