// Public pre-registration of a study (/experiments/protocol/?s=<slug>): the plan fixed before fieldwork.
import { Component } from 'preact';
import T0 from '../content/experiment-runner.json';
import { API_BASE, apiEnabled } from '../lib/api.js';
import '../styles/experiment-runner.css';

const T = T0.protocol;
const day = (d) => (d ? new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : '—');

export default class ExperimentProtocol extends Component {
  state = { p: null, missing: false };
  async componentDidMount() {
    const slug = new URLSearchParams(location.search).get('s') || '';
    if (!apiEnabled || !/^[a-z0-9-]{1,60}$/.test(slug)) return this.setState({ missing: true });
    try { const r = await fetch(`${API_BASE}/v1/experiments/${slug}/protocol`, { credentials: 'omit' }); if (r.ok) this.setState({ p: await r.json() }); else this.setState({ missing: true }); } catch { this.setState({ missing: true }); }
  }
  render() {
    const { p, missing } = this.state;
    if (missing) return <p class="xr-muted" style="margin-top:24px">{T.notFound}</p>;
    if (!p) return null;
    const block = (h, text) => <section class="xp-block"><h2>{h}</h2><p>{text}</p></section>;
    return (
      <article class="xp">
        <p class="xr-eyebrow">{T.eyebrow} · {T.status[p.status] ?? p.status}</p>
        <h1 class="xp-title">{p.title}</h1>
        <p class="xp-lede">{T.intro}</p>
        {p.embargoed ? <section class="xp-block"><p>{T.embargoed}</p></section> : <>
          {block(T.question, p.question)}
          {block(T.hypotheses, p.hypotheses)}
          {block(T.plan, p.analysis_plan)}
        </>}
        <dl class="xp-facts">
          <div><dt>{T.target}</dt><dd>{p.target_n.toLocaleString('en')}</dd></div>
          <div><dt>{T.approved}</dt><dd>{day(p.approved_at)}</dd></div>
          <div><dt>{T.launched}</dt><dd>{day(p.launched_at)}</dd></div>
          {p.closed_at && <div><dt>{T.closed}</dt><dd>{day(p.closed_at)}</dd></div>}
        </dl>
        {!p.embargoed && <section class="xp-block"><h2>{T.versions}</h2>
          <ul class="xp-versions">{p.versions.map((v) => <li><strong>{v.name}</strong>{v.intro && <span>{v.intro}</span>}</li>)}</ul>
          {p.status !== 'closed' && <p class="xr-muted xr-small">{T.versionsLater}</p>}
        </section>}
        <section class="xp-block"><h2>{T.amendments}</h2>
          {p.amendments?.length ? <ul class="xp-versions">{p.amendments.map((a) => <li>{T.amendmentLine.replace('{v}', a.version).replace('{date}', day(a.at)).replace('{reason}', a.reason)}</li>)}</ul> : <p class="xr-muted">{T.amendmentsNone}</p>}
        </section>
        <section class="xp-block"><h2>{T.fingerprint}</h2><code class="xp-hash">{p.fingerprint}</code></section>
        <div class="xr-row" style="justify-content:flex-start">
          {p.status === 'live' && <a class="xr-btn" href={`/experiments/?s=${p.slug}`}>{T.takePart} →</a>}
          {p.resultsPublished && <a class="xr-btn" href={`/experiments/results/?s=${p.slug}`}>{T.results} →</a>}
        </div>
      </article>
    );
  }
}
