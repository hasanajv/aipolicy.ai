// Registry pulse: a few headline figures from the Registry, refreshed every two weeks (GET /v1/registry/pulse).
// Until a live pulse exists nothing is shown (usability review 1 Dec 2026, fix 7): the labelled sample percentages read as
// real findings to visitors, so they were removed (listed in docs/WORDING-PACK-USABILITY.md). The block appears only once
// GET /v1/registry/pulse answers with live: true.
import { Component } from 'preact';
import t from '../content/registry-pulse.json';
import { apiEnabled, API_BASE } from '../lib/api.js';
import '../styles/registry-pulse.css';

const fill = (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '');
const fmt = (n) => Number(n).toLocaleString('en');
const date = (d) => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

export default class RegistryPulse extends Component {
  state = { p: null };

  async componentDidMount() {
    if (!apiEnabled) return;
    try {
      const res = await fetch(`${API_BASE}/v1/registry/pulse`, { credentials: 'omit', referrerPolicy: 'no-referrer' });
      const p = res.ok ? await res.json() : null;
      if (p?.live) this.setState({ p });
    } catch { /* offline: nothing is shown */ }
  }

  render() {
    const p = this.state.p;
    if (!p) return null;
    const sample = false;
    const facts = (p.facts ?? []).filter((f) => t.facts[f.id]).slice(0, 3);
    const app = this.props.variant === 'app';
    return (
      <section class={`rp${app ? ' rp--app' : ''}${sample ? ' rp--sample' : ''}`} aria-labelledby="rp-h">
        <div class="rp-head">
          <h2 id="rp-h" class="rp-eyebrow"><span class="rp-dot" aria-hidden="true"></span>{t.eyebrow}</h2>
          <span class="rp-meta">{sample ? <strong class="rp-tag">Sample</strong> : fill(t.updated, { date: date(p.publishedAt ?? p.periodEnd) })}</span>
        </div>
        {sample && <p class="rp-sample">{t.sampleNote}</p>}

        <div class="rp-grid">
          {p.topSectors?.length > 0 && (
            <div class="rp-tile rp-tile--sectors">
              <h3 class="rp-label">{t.topSectors}</h3>
              <ol class="rp-sectors">
                {p.topSectors.map((s, i) => (
                  <li><span class="rp-rank">{i + 1}</span><span class="rp-sname">{s.label}</span><span class="rp-bar" aria-hidden="true"><i style={`width:${s.pct}%`}></i></span><b>{s.pct}%</b></li>
                ))}
              </ol>
              <p class="rp-foot">{t.ofReports} · {fill(t.total, { n: fmt(p.total) })}{p.newInPeriod ? ` · ${fill(t.newInPeriod, { n: fmt(p.newInPeriod) })}` : ''}</p>
            </div>
          )}
          {(p.topGround || p.rising) && (
            <div class="rp-tile rp-tile--more">
              {p.topGround && <p><span class="rp-label">{t.topGround}</span>{fill(t.topGroundText, { label: p.topGround.label, pct: p.topGround.pct })}</p>}
              {p.rising && <p><span class="rp-label">{t.rising}</span><span class="rp-up" aria-hidden="true">↑</span> {fill(t.risingText, { label: p.rising.label, pct: p.rising.changePct })}</p>}
            </div>
          )}
          {facts.map((f, i) => (
            <div class={`rp-tile rp-tile--fact rp-n${facts.length}${facts.length % 2 && i === facts.length - 1 ? ' rp-tile--odd' : ''}`}>
              <strong class="rp-big">{f.pct}%</strong>
              <span class="rp-text">{t.facts[f.id]}</span>
            </div>
          ))}
        </div>

        <div class="rp-bottom">
          <span class="rp-cta">{t.cta}</span>
          {!app && <a class="rp-more" href="/registry/">{t.more} →</a>}
        </div>
        <p class="rp-method">{fill(t.method, { k: p.cellMin ?? 10 })}</p>
      </section>
    );
  }
}
