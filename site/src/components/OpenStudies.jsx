// The "Experiments" block on the Research page, directly under the hero: studies open now (each with a
// "Participate" button to that study's page), studies announced as upcoming (with their planned opening date and no
// button), and published results. Everything comes from the admin panel through the public API; when nothing is
// open or upcoming it says so in one line. Never shows placeholder or sample studies.
import { Component } from 'preact';
import T0 from '../content/experiment-runner.json';
import { API_BASE, apiEnabled } from '../lib/api.js';
import { isApp } from '../lib/app-mode.js';
import '../styles/study-promos.css';

const T = T0.promo;
const fill = (s, v) => String(s).replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '');
const fmtDay = (d) => { try { return new Date(`${d}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }); } catch { return d; } };
const page = isApp ? '/app/experiments/' : '/experiments/';
const dur = (x) => x.duration_text || fill(T0.minutes, { n: x.minutes });

export default class OpenStudies extends Component {
  state = { live: [], upcoming: [], paused: [], results: [], loaded: !apiEnabled };
  async componentDidMount() {
    if (!apiEnabled) return;
    try {
      const r = await fetch(`${API_BASE}/v1/experiments`, { credentials: 'omit' });
      if (r.ok) { const d = await r.json(); this.setState({ live: d.items || [], upcoming: d.upcoming || [], paused: d.paused || [], results: d.results || [] }); }
    } catch { /* offline: the calm line below */ }
    this.setState({ loaded: true });
  }
  render() {
    const { live, upcoming, paused, results, loaded } = this.state;
    const none = loaded && !live.length && !upcoming.length && !paused.length;
    const NAMES = { en: 'English', de: 'Deutsch', fr: 'Français', it: 'Italiano', sv: 'Svenska', et: 'Eesti' };
    const facts = (x) => <><span class="os-facts">{x.eligibility && <span>{x.eligibility}</span>}<span>{dur(x)}</span></span>
      {x.languages?.length > 1 && <span class="os-langs">{fill(T0.availableIn, { langs: x.languages.map((c) => NAMES[c] ?? c).join(', ') })}</span>}</>;
    // Owner, 2 Dec 2026: the block is its own section that appears only while a study is open, paused, announced or has
    // published results; with nothing to show (or still loading) it is not drawn at all. A newly launched study is also
    // announced to every visitor by the site-wide pop-up (components/StudyAnnouncement.jsx).
    if (!loaded || (none && !results.length)) return null;
    return (
      <div class="os">
        {this.props.eyebrow && <p class="arm-hero__kicker" style="margin-bottom:10px">{this.props.eyebrow}</p>}
        <div class="os-head">
          <h2 class="os-title">{T.blockTitle}</h2>
          {(live.length > 0 || results.length > 0) && <a class="os-all" href={page}>{T.seeAll} →</a>}
        </div>
        {(live.length > 0 || paused.length > 0) && <>
          <p class="os-eyebrow"><span class="sa-dot" aria-hidden="true"></span>{T.openEyebrow}</p>
          <div class="os-grid">
            {live.map((x) => (
              <article class="os-card">
                <strong>{x.title}</strong>
                <span class="os-sum">{x.summary}</span>
                {facts(x)}
                <a class="os-btn" href={`${page}?s=${x.slug}&src=research`} aria-label={`${T0.participate}: ${x.title}`}>{T0.participate} <span aria-hidden="true">→</span></a>
              </article>
            ))}
            {paused.map((x) => (
              <article class="os-card os-card--quiet">
                <strong>{x.title}</strong>
                <span class="os-sum">{T.pausedNote}</span>
              </article>
            ))}
          </div>
        </>}
        {upcoming.length > 0 && <>
          <p class="os-eyebrow os-eyebrow--quiet">{T0.upcomingEyebrow}</p>
          <div class="os-grid">
            {upcoming.map((x) => (
              <article class="os-card os-card--quiet">
                <strong>{x.title}</strong>
                <span class="os-sum">{x.summary}</span>
                {facts(x)}
                <span class="os-when">{x.opens_on ? fill(T0.opens, { date: fmtDay(x.opens_on) }) : T0.openingTba}</span>
              </article>
            ))}
          </div>
        </>}
        {results.length > 0 && <>
          <p class="os-eyebrow os-eyebrow--quiet">{T.resultsEyebrow}</p>
          <ul class="os-results">{results.map((x) => <li><a href={`/experiments/results/?s=${x.slug}`}>{x.title}</a></li>)}</ul>
        </>}
      </div>
    );
  }
}
