// App "AI Bias" tab: report action, the documented cases and the priority sectors.
// Wording comes from content/home.json (shared with the website home). Each case shows its public
// source and the standing note stays above the cases (content rule 6).
import { Component } from 'preact';
import home from '../content/home.json';
import '../styles/app-home.css';

const P = home.page;
const yearOf = (c) => c.year || (c.place.split('·').pop() || '').trim();
const placeOf = (c) => c.place.split('·').slice(0, -1).join('·').trim() || c.place;

export default class AppBias extends Component {
  state = { sheet: null }; // { kind: 'case' | 'sector', i }

  componentDidMount() {
    this.onKey = (e) => { if (e.key === 'Escape' && this.state.sheet) this.close(); };
    document.addEventListener('keydown', this.onKey);
  }
  componentWillUnmount() { document.removeEventListener('keydown', this.onKey); document.documentElement.style.overflow = ''; }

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
        </section>

        <section class="ah-section">
          <p class="ah-eyebrow"><span class="ah-dot" aria-hidden="true"></span>{P.problem.eyebrow}</p>
          <h2 class="ah-h2">{P.problem.intro}</h2>
          <p class="ah-note">{P.problem.note} <a href={`mailto:${P.problem.noteEmail}`}>{P.problem.noteEmail}</a>.</p>
          <ul class="ah-cases">
            {home.cases.map((c, i) => (
              <li>
                <button type="button" class="ah-caserow" aria-haspopup="dialog" onClick={(e) => this.open('case', i, e.currentTarget)}>
                  <span class="ah-caserow__year">{yearOf(c)}</span>
                  <span class="ah-caserow__body">
                    <span class="ah-caserow__title">{c.title}</span>
                    <span class="ah-caserow__place">{placeOf(c)}</span>
                  </span>
                  <span class="ah-armrow__go" aria-hidden="true">›</span>
                </button>
              </li>
            ))}
          </ul>
        </section>

        <section class="ah-section">
          <p class="ah-eyebrow"><span class="ah-dot" aria-hidden="true"></span>{P.sectors.eyebrow}</p>
          <h2 class="ah-h2">{P.sectors.title}</h2>
          <div class="ah-grid">
            {home.sectors.map((sec, i) => (
              <button type="button" class="ah-tile" aria-haspopup="dialog" onClick={(e) => this.open('sector', i, e.currentTarget)}>
                <span class="ah-tile__num">{String(i + 1).padStart(2, '0')}</span>
                <span class="ah-tile__name">{sec.name}</span>
              </button>
            ))}
          </div>
        </section>
        {this.renderSheet()}
      </div>
    );
  }
}
