// Published results of a closed study (/experiments/results/?s=<slug>): aggregates only, with 95% confidence
// intervals; groups below the minimum size are not shown. Text answers are never published.
import { Component } from 'preact';
import T0 from '../content/experiment-runner.json';
import { API_BASE, apiEnabled } from '../lib/api.js';
import '../styles/experiment-runner.css';

const T = T0.results;
const fill = (s, v) => String(s).replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '');

/** A horizontal bar (0–100) with a 95% interval whisker. */
const Bar = ({ label, pct, lo, hi, mid, value }) => (
  <li class="xs-bar">
    <span class="xs-bar__l">{label}</span>
    <span class="xs-bar__track" aria-hidden="true">{mid && <b class="xs-mid" />}<i style={`width:${pct ?? 0}%`} />{lo != null && <em style={`left:${lo}%; width:${Math.max(0.5, hi - lo)}%`} />}</span>
    <span class="xs-bar__n">{value ?? (pct == null ? '—' : `${Math.round(pct)}%`)}</span>
  </li>
);

export default class ExperimentResults extends Component {
  state = { r: null, missing: false };
  async componentDidMount() {
    const slug = new URLSearchParams(location.search).get('s') || '';
    if (!apiEnabled || !/^[a-z0-9-]{1,60}$/.test(slug)) return this.setState({ missing: true });
    try { const r = await fetch(`${API_BASE}/v1/experiments/${slug}/results`, { credentials: 'omit' }); if (r.ok) this.setState({ r: await r.json() }); else this.setState({ missing: true }); } catch { this.setState({ missing: true }); }
  }

  question(q, k, multi) {
    const head = (pv) => multi && <h3 class="xs-v">{pv.name} · {fill(T.answered, { n: pv.answered })}</h3>;
    const sup = (pv) => pv.suppressed && <p class="xr-muted xr-small">{fill(T.suppressed, { k })}</p>;
    let body = null;
    if (q.type === 'single' || q.type === 'multi') body = q.perVersion.map((pv) => <div>{head(pv)}{sup(pv)}<ul class="xs-bars">{pv.options.map((o) => <Bar label={o.label} pct={o.pct} lo={o.lo} hi={o.hi} />)}</ul></div>);
    else if (q.type === 'scale' || q.type === 'slider') body = <ul class="xs-bars">{q.perVersion.map((pv) => pv.suppressed ? <li class="xr-muted xr-small">{pv.name}: {fill(T.suppressed, { k })}</li>
      : <Bar label={multi ? pv.name : T.average} value={pv.mean} pct={((pv.mean - q.scale.min) / (q.scale.max - q.scale.min)) * 100} lo={((pv.lo - q.scale.min) / (q.scale.max - q.scale.min)) * 100} hi={((pv.hi - q.scale.min) / (q.scale.max - q.scale.min)) * 100} />)}
      <li class="xr-muted xr-small">{fill(T.meanOf, { min: q.scale.min, max: q.scale.max })}</li></ul>;
    else if (q.type === 'matrix') body = q.perVersion.map((pv) => <div>{head(pv)}{sup(pv)}<ul class="xs-bars">{pv.statements.map((s) => <Bar label={s.label} value={s.mean} pct={((s.mean - q.scale.min) / (q.scale.max - q.scale.min)) * 100} lo={((s.lo - q.scale.min) / (q.scale.max - q.scale.min)) * 100} hi={((s.hi - q.scale.min) / (q.scale.max - q.scale.min)) * 100} />)}</ul></div>);
    else if (q.type === 'ranking') body = q.perVersion.map((pv) => <div>{head(pv)}{sup(pv)}<ol class="xs-rank">{pv.options.map((o) => <li><strong>{o.label}</strong> <span class="xr-muted">· {o.meanRank} · {fill(T.rankedFirst, { pct: o.first })}</span></li>)}</ol><p class="xr-muted xr-small">{T.rank}</p></div>);
    else if (q.type === 'conjoint') body = q.perVersion.map((pv) => <div>{head(pv)}{sup(pv)}{pv.attributes.map((a) => <div class="xs-attr"><h3>{a.label}</h3><ul class="xs-bars">{a.levels.map((l) => <Bar label={l.label} pct={l.pct} lo={l.lo} hi={l.hi} mid />)}</ul></div>)}<p class="xr-muted xr-small">{T.conjointNote}</p></div>);
    else if (q.type === 'cards') body = q.perVersion.map((pv) => {
      const first = pv.overall[0];
      return <div>{head(pv)}{sup(pv)}{first && <ul class="xs-bars">{pv.overall.map((o) => <Bar label={o.label} pct={o.pct} lo={o.lo} hi={o.hi} />)}</ul>}
        {pv.attributes.map((a) => <div class="xs-attr"><h3>{a.label}</h3><ul class="xs-bars">{a.levels.map((l) => <Bar label={l.label} pct={l.options[0]?.pct} lo={l.options[0]?.lo} hi={l.options[0]?.hi} />)}</ul></div>)}
        {first && <p class="xr-muted xr-small">{fill(T.cardsNote, { label: first.label })}</p>}</div>;
    });
    return (
      <section class="xs-q">
        <h2>{q.prompt}</h2>
        {body}
        {q.test && <p class={`xs-test${q.test.p < 0.05 ? ' is-sig' : ''}`}>{fill(q.test.p < 0.05 ? T.sig : T.notSig, { p: q.test.p < 0.001 ? '< 0.001' : `= ${q.test.p}` })}</p>}
      </section>
    );
  }

  render() {
    const { r, missing } = this.state;
    if (missing) return <p class="xr-muted" style="margin-top:24px">{T.notFound}</p>;
    if (!r) return null;
    const multi = r.versions.length > 1;
    return (
      <article class="xp">
        <p class="xr-eyebrow">{T.eyebrow} · {T0.formats[r.format] ?? T0.formats.survey}</p>
        <h1 class="xp-title">{r.title}</h1>
        <p class="xp-lede">{r.summary}</p>
        <p class="xr-muted">{fill(T.respondents, { n: r.total.toLocaleString('en') })}{multi && ` · ${r.versions.map((v) => `${v.name}: ${v.n}`).join(' · ')}`}</p>
        {r.excluded > 0 && <p class="xr-muted xr-small">{fill(T.excluded, { n: r.excluded })}</p>}
        <p class="xr-muted xr-small">{T.ci} {T.sample}</p>
        {r.questions.filter((q) => !q.id.startsWith('p_')).map((q) => this.question(q, r.cellMin, multi))}
        <a class="xr-link" href={`/experiments/protocol/?s=${r.slug}`}>{T.protocol} →</a>
      </article>
    );
  }
}
