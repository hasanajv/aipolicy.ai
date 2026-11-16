// Studies open now and published results, on the Research arm page. Renders nothing until a study is in full
// launch; then it replaces the "upcoming experiments" card (selector in `replace`).
import { Component } from 'preact';
import T0 from '../content/experiment-runner.json';
import { API_BASE, apiEnabled } from '../lib/api.js';
import '../styles/study-promos.css';

const T = T0.promo;
export default class OpenStudies extends Component {
  state = { live: [], results: [] };
  async componentDidMount() {
    if (!apiEnabled) return;
    try {
      const r = await fetch(`${API_BASE}/v1/experiments`, { credentials: 'omit' });
      if (!r.ok) return;
      const d = await r.json();
      this.setState({ live: d.items || [], results: d.results || [] });
      if ((d.items || []).length && this.props.replace) document.querySelectorAll(this.props.replace).forEach((el) => { el.hidden = true; });
    } catch { /* offline */ }
  }
  render() {
    const { live, results } = this.state;
    if (!live.length && !results.length) return null;
    return (
      <div class="os">
        {live.length > 0 && <>
          <p class="os-eyebrow"><span class="sa-dot" aria-hidden="true"></span>{T.openEyebrow}</p>
          <h2 class="os-title">{T.openTitle}</h2>
          <p class="os-lede">{T.openLede}</p>
          <div class="os-grid">{live.map((x) => (
            <a class="os-card" href={`/experiments/?s=${x.slug}&src=research`}>
              <span class={`xr-format xr-format--${x.format}`}>{T0.formats[x.format] ?? T0.formats.survey}</span>
              <strong>{x.title}</strong>
              <span class="os-sum">{x.summary}</span>
              <span class="os-go">{T0.takePart} · {T0.minutes.replace('{n}', x.minutes)} →</span>
            </a>
          ))}</div>
        </>}
        {results.length > 0 && <>
          <p class="os-eyebrow" style="margin-top:28px">{T.resultsEyebrow}</p>
          <ul class="os-results">{results.map((x) => <li><a href={`/experiments/results/?s=${x.slug}`}>{x.title}</a></li>)}</ul>
        </>}
        <a class="os-all" href="/experiments/">{T.seeAll} →</a>
      </div>
    );
  }
}
