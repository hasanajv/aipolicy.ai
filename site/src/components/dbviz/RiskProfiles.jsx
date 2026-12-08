// Risk profiles of the AI Safety & Risk Observatory (Monday prompt of 7 Dec 2026, Phase 8 A2; docs/IN-NUMBERS.md §4).
// <RiskProfiles />: the live profiles. <RiskProfiles risk="algorithmic_discrimination" />: one profile — the definition and
// evidence level, the chain step by step (records already in our databases, each with the rule that linked it), its
// numbers, the gap summary (our record, not the world; "not covered" is never "no law") and the "Over time" lines.
// Everything comes from /v1/risk-profiles (live profiles only: a profile that has not passed its link check answers 404,
// and this component then renders nothing). No ranking or severity between risks.
import { W, num, fill, fmtDate, useJson } from './lib.js';
import { Panel, Bars } from './Charts.jsx';
import { MonthColumns } from './OverTime.jsx';
import N from '../../content/in-numbers.json';

const R = N.risk;
const monthName = (p) => { const [y, m] = String(p).split('-').map(Number); return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' }); };

function List() {
  const { data } = useJson('/v1/risk-profiles');
  if (!data) return null;
  if (!data.items.length) return <p class="dv-sub">{R.none}</p>;
  return (
    <ul class="rp-list">
      {data.items.map((x) => (
        <li><h3><a href={`/observatories/safety-risk/risks/${x.risk}/`}>{x.label}</a></h3>
          <p class="dv-sub dv-sub--small">{Object.entries(x.per_step).filter(([, n]) => n).map(([s, n]) => `${R.steps[s].title.split(':')[0]}: ${num(n)}`).filter((v, i, a) => a.indexOf(v) === i).join(' · ')}</p>
          <a href={`/observatories/safety-risk/risks/${x.risk}/`}>{R.open} →</a></li>
      ))}
    </ul>
  );
}

function One({ risk }) {
  const { data: p } = useJson(`/v1/risk-profiles/${risk}`);
  if (!p) return null;
  const date = fmtDate(p.as_of);
  const figures = p.steps.map((s) => ({ code: s.step, label: R.steps[s.step].title, n: s.n }));
  return (
    <div class="rp">
      <section aria-labelledby="rp-what">
        <h2 class="dv-h" id="rp-what">{R.whatItIs}</h2>
        <p class="dv-sub">{p.definition}</p>
        <p class="dv-sub"><strong>{R.evidence}:</strong> {p.evidence_label}{p.evidence_definition ? ` — ${p.evidence_definition}` : ''}</p>
        {p.potential && <p class="dv-sub dv-in__note">{R.potentialNote}</p>}
      </section>
      <section class="dv-in" aria-labelledby="rp-n">
        <h2 class="dv-h" id="rp-n">{N.title}</h2>
        <p class="dv-sub">{fill(N.asOf, { date })}</p>
        <Panel id="rp-steps" title={p.label} sub={date} table={{ head: [N.category, N.units.records], rows: figures.map((f) => [f.label, f.n]) }} method={fill(N.method, { extra: R.noRanking })}
>
          <Bars items={figures} unit={N.units.records} />
        </Panel>
      </section>
      <ol class="rp-chain">
        {p.steps.map((s) => (
          <li class={`rp-step${s.n ? '' : ' is-empty'}`} data-step={s.step}>
            <span class="rp-step__src">{R.steps[s.step].source}</span>
            <h3>{R.steps[s.step].title}</h3>
            {s.n ? <>
              <p class="dv-sub dv-sub--small">{fill(R.records, { n: num(s.n), j: num(s.jurisdictions) })}{s.records.length < s.n ? ` ${fill(R.showing, { shown: s.records.length, n: num(s.n) })}` : ''}</p>
              <ul>{s.records.map((r) => <li>{r.title}{r.country ? ` (${r.country})` : ''}{r.date ? `, ${fmtDate(r.date)}` : ''} <small>· {R.basis}: {r.basis}</small></li>)}</ul>
            </> : <p class="dv-sub dv-sub--small">{R.stepEmpty}</p>}
          </li>
        ))}
      </ol>
      {!p.potential && (
        <section class="rp-gap" aria-labelledby="rp-gap" style="margin-top:20px">
          <h2 class="dv-h" id="rp-gap">{R.gapTitle}</h2>
          {p.gap ? <>
            <p>{fill(R.gap, { harm: num(p.gap.harm_jurisdictions), covered: num(p.gap.covered), law: num(p.gap.law), enf: num(p.gap.enforcement), rem: num(p.gap.remedy) })}</p>
            {p.gap.not_covered.length > 0 && <p>{fill(R.notCovered, { n: p.gap.not_covered.length, list: p.gap.not_covered.join(', ') })}</p>}
            <p class="dv-sub dv-sub--small">{R.gapNote} <a href="/coverage/">{R.coverage} →</a></p>
          </> : <p class="dv-sub">{R.gapWaiting}</p>}
        </section>
      )}
      {p.series?.length > 0 && (
        <section class="dv-overtime" aria-labelledby="rp-ot">
          <h2 class="dv-h" id="rp-ot">{R.overTime}</h2>
          <div class="dv-grid2">
            {p.series.map((s, i) => (
              <Panel id={`rp-ot-${i}`} title={s.label} table={{ head: [W.overTime?.month ?? 'Month', N.units.records], rows: s.points.map((x) => [monthName(x.period), x.value]) }}
                embed={{ id: `ot.risk-profiles.${s.measure}.b`, title: s.label, dataset: 'AI Safety & Risk Observatory', dataDate: s.points[s.points.length - 1].period, fixedAvailable: true }}>
                <MonthColumns points={s.points} unit={N.units.records} />
              </Panel>
            ))}
          </div>
        </section>
      )}
      <p class="dv-sub dv-sub--small">{fill(R.check, { checked: num(p.check.checked), links: num(p.check.links), rate: p.check.error_rate == null ? '–' : `${Math.round(p.check.error_rate * 1000) / 10}%` })} {R.noRanking}</p>
    </div>
  );
}

export default function RiskProfiles({ risk }) {
  return risk ? <One risk={risk} /> : <List />;
}
