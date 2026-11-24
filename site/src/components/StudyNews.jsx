// A small "New study" item at the top of AI Policy News (website) and AI News (app), for studies launched with
// the news option. Renders nothing when there is none.
import { Component } from 'preact';
import T0 from '../content/experiment-runner.json';
import { API_BASE, apiEnabled } from '../lib/api.js';
import '../styles/study-promos.css';
import { brandify } from './Brand.jsx';

const T = T0.promo;
export default class StudyNews extends Component {
  state = { items: [] };
  async componentDidMount() {
    if (!apiEnabled) return;
    try { const r = await fetch(`${API_BASE}/v1/experiments/announcements`, { credentials: 'omit' }); if (r.ok) this.setState({ items: ((await r.json()).items || []).filter((x) => x.news).slice(0, 2) }); } catch { /* offline */ }
  }
  render() {
    if (!this.state.items.length) return null;
    return (
      <div class={`sn${this.props.app ? ' sn--app' : ''}`}>
        {this.state.items.map((s) => (
          <a class="sn-item" href={`/experiments/?s=${s.slug}&src=news`}>
            <span class="sn-eyebrow">{brandify(T.newsEyebrow)}{s.format !== 'mixed' && ` · ${T0.formats[s.format] ?? T0.formats.survey}`}</span>
            <strong class="sn-title">{s.title}</strong>
            <span class="sn-body">{s.summary}</span>
            <span class="sn-go">{T.newsGo} · {T.popupBody.replace('{n}', s.minutes)} →</span>
          </a>
        ))}
      </div>
    );
  }
}
