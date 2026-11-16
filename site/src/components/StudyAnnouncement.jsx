// A one-time pop-up about a newly launched study, for every visitor of the website and the app after the launch.
// Shown once per study per browser (the "seen" list stays in this browser only; nothing is sent anywhere).
// Not shown while someone is reporting AI bias or already taking part in a study.
import { Component } from 'preact';
import T0 from '../content/experiment-runner.json';
import { API_BASE, apiEnabled } from '../lib/api.js';
import '../styles/study-promos.css';

const T = T0.promo;
const KEY = 'aipolicy_seen_studies';
const seen = () => { try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { return []; } };
const remember = (...slugs) => { try { localStorage.setItem(KEY, JSON.stringify([...new Set([...seen(), ...slugs])].slice(-50))); } catch { /* storage off: may show again */ } };

export default class StudyAnnouncement extends Component {
  state = { s: null };
  async componentDidMount() {
    if (!apiEnabled || /^\/(experiments|app\/experiments|report-bias|registry\/delete|newsletter)\b/.test(location.pathname)) return;
    try {
      const r = await fetch(`${API_BASE}/v1/experiments/announcements`, { credentials: 'omit', referrerPolicy: 'no-referrer' });
      const items = r.ok ? (await r.json()).items || [] : [];
      const next = items.find((x) => x.banner && !seen().includes(x.slug));
      this.others = items.filter((x) => x.banner).map((x) => x.slug);
      if (next) setTimeout(() => this.setState({ s: next }), 1200);   // after the page has settled, not over the first paint
    } catch { /* offline */ }
  }
  // Closing it counts for every study announced right now, so a visitor who says “not now” is not shown the next one
  // on the following page. Only studies launched later bring the pop-up back.
  close() { remember(this.state.s.slug, ...(this.others || [])); this.setState({ s: null }); }
  render() {
    const s = this.state.s;
    if (!s) return null;
    const app = this.props.app;
    return (
      <aside class={`sa${app ? ' sa--app' : ''}`} role="complementary" aria-labelledby="sa-h">
        <button type="button" class="sa-x" aria-label={T.popupClose} onClick={() => this.close()}>×</button>
        <p class="sa-eyebrow"><span class="sa-dot" aria-hidden="true"></span>{T.popupEyebrow}{s.format !== 'mixed' && ` · ${T0.formats[s.format] ?? T0.formats.survey}`}</p>
        <h2 id="sa-h" class="sa-title">{s.title}</h2>
        <p class="sa-body">{s.summary}</p>
        <p class="sa-meta">{T.popupBody.replace('{n}', s.minutes)}</p>
        <div class="sa-row">
          <a class="sa-go" href={`/experiments/?s=${s.slug}&src=${app ? 'app' : 'popup'}`} onClick={() => remember(s.slug)}>{T.popupGo} →</a>
          <button type="button" class="sa-later" onClick={() => this.close()}>{T.popupLater}</button>
        </div>
      </aside>
    );
  }
}
