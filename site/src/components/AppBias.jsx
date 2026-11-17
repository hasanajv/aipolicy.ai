// App "AI Bias" tab: report action, the documented cases (swipeable case files) and the priority sectors.
// Wording comes from content/home.json (shared with the website home). Each case shows its public
// source and the standing note stays above the cases (content rule 6).
import { Component } from 'preact';
import RegistryStats from './RegistryStats.jsx';
import RegistryPulse from './RegistryPulse.jsx';
import stats from '../content/registry-stats.json';
import home from '../content/home.json';
import '../styles/app-home.css';

const P = home.page;
const yearOf = (c) => c.year || (c.place.split('·').pop() || '').trim();
const pad = (n) => String(n).padStart(2, '0');
// One line-icon per priority sector, in content/home.json order.
const ICONS = [
  'M4 8h16v11H4zM9 8V6a1.5 1.5 0 0 1 1.5-1.5h3A1.5 1.5 0 0 1 15 6v2M4 13h16',
  'M3 6.5h18v11H3zM3 10.5h18M7 14.5h4',
  'M3 12h4l2-4.5 4 9 2-4.5h6',
  'M12 4v16M8 20h8M5 7h14M5 7l-2.5 6a2.5 2.5 0 0 0 5 0zM19 7l-2.5 6a2.5 2.5 0 0 0 5 0z',
  'M2 9.5 12 5l10 4.5L12 14zM6.5 11.5V16c3 2 8 2 11 0v-4.5',
  'M3 20h18M5 20v-9M9.5 20v-9M14.5 20v-9M19 20v-9M2.5 9.5 12 4l9.5 5.5z',
  'M3.5 11 12 4.5l8.5 6.5M5.5 9.5V20h13V9.5M10 20v-5h4v5',
  'M2 12s3.5-6.5 10-6.5S22 12 22 12s-3.5 6.5-10 6.5S2 12 2 12zM12 9.2a2.8 2.8 0 1 0 0 5.6 2.8 2.8 0 0 0 0-5.6z',
  'M12 3l1.9 5.6L19.5 10.5l-5.6 1.9L12 18l-1.9-5.6L4.5 10.5l5.6-1.9zM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z',
  'M3.5 16.5V13l2-5h13l2 5v3.5zM3.5 13h17M7.5 16.5v2M16.5 16.5v2',
  'M13 2.5 4.5 13.5h6.5l-1 8 8.5-11h-6.5z',
  'M12 3l7.5 3v5.5c0 4.6-3.2 7.9-7.5 9-4.3-1.1-7.5-4.4-7.5-9V6z',
];
const placeOf = (c) => c.place.split('·').slice(0, -1).join('·').trim() || c.place;

export default class AppBias extends Component {
  state = { sheet: null, at: 0 }; // sheet: { kind: 'case' | 'sector', i }; at: case card in view

  componentDidMount() {
    this.onKey = (e) => { if (e.key === 'Escape' && this.state.sheet) this.close(); };
    document.addEventListener('keydown', this.onKey);
  }
  componentWillUnmount() { document.removeEventListener('keydown', this.onKey); document.documentElement.style.overflow = ''; }

  onTrack() {
    const t = this.track;
    if (!t || !t.firstElementChild) return;
    const step = t.firstElementChild.getBoundingClientRect().width + 12;
    const at = Math.min(home.cases.length - 1, Math.max(0, Math.round(t.scrollLeft / step)));
    if (at !== this.state.at) this.setState({ at });
  }

  open(kind, i, btn) { this.lastBtn = btn; this.setState({ sheet: { kind, i } }, () => this.closeBtn?.focus()); document.documentElement.style.overflow = 'hidden'; }
  close() { this.setState({ sheet: null }); document.documentElement.style.overflow = ''; this.lastBtn?.focus(); }

  renderSheet() {
    const sh = this.state.sheet;
    if (!sh) return null;
    const isCase = sh.kind === 'case';
    const c = isCase ? home.cases[sh.i] : null, sec = isCase ? null : home.sectors[sh.i];
    return (
      <div class="ah-sheet-bg" onClick={() => this.close()}>
        <div class="ah-sheet" role="dialog" aria-modal="true" aria-labelledby="ah-sheet-title" onClick={(e) => e.stopPropagation()}>
          <span class="ah-sheet__grip" aria-hidden="true"></span>
          <button type="button" class="ah-sheet__close" aria-label="Close" ref={(el) => (this.closeBtn = el)} onClick={() => this.close()}>✕</button>
          {isCase ? (
            <div>
              <p class="ah-eyebrow">{P.problem.caseFile} · {yearOf(c)}</p>
              <p class="ah-case__place">{placeOf(c)}</p>
              <h3 id="ah-sheet-title" class="ah-h2">{c.title}</h3>
              <p class="ah-p">{c.teaser}</p>
              <p class="ah-case__src">{P.problem.source} {c.source}</p>
            </div>
          ) : (
            <div>
              <p class="ah-eyebrow">{P.sectors.brief}</p>
              <h3 id="ah-sheet-title" class="ah-h2">{sec.name}</h3>
              <p class="ah-p" style="font-weight:600; color:#161A22;">{sec.desc}</p>
              <p class="ah-p">{sec.detail}</p>
              <a class="ah-btn ah-btn--red" href={P.sectors.report.href}>{P.sectors.report.label.replace(/\s*→$/, '')}<span aria-hidden="true">→</span></a>
            </div>
          )}
        </div>
      </div>
    );
  }

  render() {
    const report = P.start.paths[0];
    return (
      <div class="ah">
        <section class="ah-hero">
          <h1 class="ah-title ah-title--page">{this.props.title}</h1>
          <a class="ah-path ah-path--red" href={report.href}>
            <span class="ah-path__title">{report.title}</span>
            <span class="ah-path__desc">{report.desc}</span>
            <span class="ah-path__cta">{report.cta}<span aria-hidden="true"> →</span></span>
          </a>
          <a class="ah-row" href="/report-bias/status/">{stats.checkReport}<span aria-hidden="true">›</span></a>
        </section>
        <section class="ah-section ah-section--tight"><RegistryPulse variant="app" /></section>
        <RegistryStats variant="app" />

        <section class="ah-section">
          <p class="ah-eyebrow"><span class="ah-dot" aria-hidden="true"></span>{P.problem.eyebrow}</p>
          <h2 class="ah-h2">{P.problem.intro}</h2>
          <p class="ah-note">{P.problem.note} <a href={`mailto:${P.problem.noteEmail}`}>{P.problem.noteEmail}</a>.</p>
          <div class="ah-cf" ref={(el) => (this.track = el)} onScroll={() => this.onTrack()}>
            {home.cases.map((c, i) => (
              <button type="button" class="ah-cf__card" aria-haspopup="dialog" onClick={(e) => this.open('case', i, e.currentTarget)}>
                <span class="ah-cf__wm" aria-hidden="true">{yearOf(c).slice(0, 4)}</span>
                <span class="ah-cf__top">
                  <span class="ah-cf__file">{P.problem.caseFile} {pad(i + 1)}</span>
                  <span class="ah-cf__year">{yearOf(c)}</span>
                </span>
                <span class="ah-cf__place">{placeOf(c)}</span>
                <span class="ah-cf__title">{c.title}</span>
                <span class="ah-cf__teaser">{c.teaser}</span>
                <span class="ah-cf__foot">
                  <span class="ah-cf__src">{P.problem.source} {c.source}</span>
                  <span class="ah-cf__go" aria-hidden="true">›</span>
                </span>
              </button>
            ))}
          </div>
          <div class="ah-cf__pager" aria-hidden="true">
            <span class="ah-cf__count">{pad(this.state.at + 1)} / {pad(home.cases.length)}</span>
            <span class="ah-cf__bar"><span style={`width:${((this.state.at + 1) / home.cases.length) * 100}%`}></span></span>
          </div>
          <a class="ah-imcard" href={P.problem.incidentMap.href} data-incident-map-card>
            <span class="ah-imcard__marks" aria-hidden="true"><svg viewBox="0 0 54 16" width="54" height="16"><circle cx="8" cy="8" r="6" fill="#161A22" /><path d="M27 1.5 33.5 8 27 14.5 20.5 8Z" fill="#D9A441" stroke="#161A22" stroke-width="1.3" /><path d="M46 2.2 52.4 13.4H39.6Z" fill="#fff" stroke="#161A22" stroke-width="1.5" /></svg></span>
            <span class="ah-imcard__title">{P.problem.incidentMap.appTitle}</span>
            <span class="ah-imcard__desc">{P.problem.incidentMap.appDesc}</span>
            <span class="ah-imcard__cta">{P.problem.incidentMap.appCta}<span aria-hidden="true"> →</span></span>
          </a>
        </section>

        <section class="ah-section">
          <p class="ah-eyebrow"><span class="ah-dot" aria-hidden="true"></span>{P.sectors.eyebrow}</p>
          <h2 class="ah-h2">{P.sectors.title}</h2>
          <div class="ah-sx">
            {home.sectors.map((sec, i) => (
              <button type="button" class="ah-sx__tile" aria-haspopup="dialog" onClick={(e) => this.open('sector', i, e.currentTarget)}>
                <span class="ah-sx__head">
                  <span class="ah-sx__icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d={ICONS[i % ICONS.length]} /></svg></span>
                  <span class="ah-sx__num" aria-hidden="true">{pad(i + 1)}</span>
                </span>
                <span class="ah-sx__name">{sec.name}</span>
                <span class="ah-sx__desc">{sec.desc}</span>
              </button>
            ))}
          </div>
        </section>
        {this.renderSheet()}
      </div>
    );
  }
}
