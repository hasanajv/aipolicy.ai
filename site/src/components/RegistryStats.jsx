// Live Registry statistics from GET /v1/registry/stats: totals and trends only, never a single report.
// Renders nothing until the API says the statistics are live (enough reports may be published). The page no longer
// carries sample shapes; `replace` (optional) still hides any element a page wants replaced by the real figures.
// `stats` (optional): the answer of /v1/registry/stats already read by the page (the AI Bias arm page's "What reports
// show" block, BiasDatabases.jsx), so it is not read twice; `embedded`: drawn inside that block (no eyebrow of its own).
import { Component } from 'preact';
import t from '../content/registry-stats.json';
import { apiEnabled, API_BASE } from '../lib/api.js';
import '../styles/registry-stats.css';

const fmt = (n) => n.toLocaleString('en');
const monthName = (m) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString('en-GB', { month: 'short', timeZone: 'UTC' });

function Bars({ title, rows, k, limit = 8 }) {
  // Hidden (small) groups are folded into one line, so the chart shows what can be shown.
  const visible = rows.filter((r) => r.n != null && r.n > 0);
  const shown = visible.slice(0, limit);
  const folded = rows.length - shown.length;
  const max = Math.max(1, ...shown.map((r) => r.n ?? 0));
  return (
    <figure class="rgs-card">
      <figcaption class="rgs-h">{title}</figcaption>
      <ul class="rgs-bars">
        {shown.map((r) => (
          <li>
            <span class="rgs-bars__label">{r.label}</span>
            <span class="rgs-bars__track" aria-hidden="true"><span style={`width:${r.n == null ? 0 : Math.max(2, (r.n / max) * 100)}%`}></span></span>
            <span class={`rgs-bars__n${r.n == null ? ' is-muted' : ''}`}>{r.n == null ? t.suppressed.replace('{k}', k) : fmt(r.n)}</span>
          </li>
        ))}
      </ul>
      {folded > 0 && <p class="rgs-folded">{t.folded.replace('{n}', folded).replace('{k}', k)}</p>}
    </figure>
  );
}

export default class RegistryStats extends Component {
  state = { s: null };

  async componentDidMount() {
    if (this.props.stats !== undefined) return;
    if (!apiEnabled) return;
    try {
      const res = await fetch(`${API_BASE}/v1/registry/stats`, { credentials: 'omit', referrerPolicy: 'no-referrer' });
      const s = res.ok ? await res.json() : null;
      if (s?.live) {
        this.setState({ s });
        if (this.props.replace) document.querySelectorAll(this.props.replace).forEach((el) => { el.hidden = true; });
      }
    } catch { /* offline: keep the page as it is */ }
  }

  render() {
    const s = this.props.stats !== undefined ? (this.props.stats?.live ? this.props.stats : null) : this.state.s;
    if (!s) return null;
    const k = s.cellMin;
    const b = s.breakdowns;
    const monthMax = Math.max(1, ...s.monthly.map((m) => m.n ?? 0));
    const rights = Object.entries(t.rights).map(([id, def]) => {
      const r = s.rights[id];
      if (!r || !r.answered) return { id, label: def.label, pct: null };
      const parts = r.options.filter((o) => def.codes.includes(o.code));
      const pct = parts.some((o) => o.pct == null) ? null : parts.reduce((a, o) => a + o.pct, 0);
      return { id, label: def.label, pct, answered: r.answered };
    });
    const app = this.props.variant === 'app', embedded = Boolean(this.props.embedded);
    return (
      <section class={embedded ? 'rgs rgs--embedded' : app ? 'ah-section rgs rgs--app' : 'rgs rgs--web'} aria-labelledby="rgs-title">
        {!app && !embedded && <div class="rgs-eyebrow">{t.eyebrow}</div>}
        <h2 id="rgs-title" class="rgs-title">{t.title}</h2>
        <p class="rgs-lede">{t.lede}</p>
        <div class="rgs-kpi"><strong>{fmt(s.total)}</strong> <span>{t.total} · {t.asOf} {new Date(s.asOf).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}</span></div>

        <figure class="rgs-card rgs-card--wide">
          <figcaption class="rgs-h">{t.charts.monthly}</figcaption>
          <div class="rgs-months" role="img" aria-label={s.monthly.map((m) => `${monthName(m.month)}: ${m.n == null ? t.suppressed.replace('{k}', k) : m.n}`).join(', ')}>
            {s.monthly.map((m) => (
              <div class="rgs-month">
                <span class="rgs-month__bar" style={`height:${m.n == null ? 0 : Math.max(3, (m.n / monthMax) * 100)}%`}></span>
                <span class="rgs-month__l">{monthName(m.month)}</span>
              </div>
            ))}
          </div>
        </figure>

        <div class="rgs-grid">
          <Bars title={t.charts.sector} rows={b.sector} k={k} />
          <Bars title={t.charts.bias_basis} rows={b.bias_basis} k={k} />
          <Bars title={t.charts.decision_outcome} rows={b.decision_outcome} k={k} />
          <Bars title={t.charts.harm_types} rows={b.harm_types} k={k} />
          <Bars title={t.charts.regions} rows={s.regions} k={k} />
          <Bars title={t.charts.severity} rows={[...b.severity].sort((x, y) => Number(x.code) - Number(y.code)).map((r) => ({ ...r, label: `${r.code} · ${r.label}` }))} k={k} />
        </div>

        <h3 class="rgs-sub">{t.rightsTitle}</h3>
        <p class="rgs-note">{t.rightsNote}</p>
        <div class="rgs-rights">
          {rights.map((r) => (
            <div class="rgs-right">
              <strong>{r.pct == null ? '—' : `${r.pct}%`}</strong>
              <span>{r.label}</span>
              {r.answered && <small>{fmt(r.answered)} answers{r.pct == null ? ` · ${t.tooFew.replace('{k}', k)}` : ''}</small>}
            </div>
          ))}
        </div>

        <details class="rgs-table">
          <summary>{t.table}</summary>
          {['sector', 'bias_basis', 'decision_outcome', 'harm_types', 'system_type'].map((id) => (
            <table>
              <caption>{t.charts[id] ?? id}</caption>
              <thead><tr><th scope="col">Answer</th><th scope="col">Reports</th></tr></thead>
              <tbody>{b[id].map((r) => <tr><th scope="row">{r.label}</th><td>{r.n == null ? t.suppressed.replace('{k}', k) : fmt(r.n)}</td></tr>)}</tbody>
            </table>
          ))}
        </details>
        <p class="rgs-method">{t.method.replace('{k}', k)}</p>
      </section>
    );
  }
}
