// AI Policy News feed — website newsroom (/newsroom/) and the app's AI News tab.
// Reads GET /v1/news (api/src/routes/news.ts). Without a connected API it shows a labelled specimen
// layout with placeholder bars only — never invented headlines.
import { Component } from 'preact';
import N from '../content/newsroom.json';
import U from '../content/intel-ui.json';
import { imageUrl } from './NewsStory.jsx';
import { apiEnabled, API_BASE } from '../lib/api.js';
import '../styles/news.css';

const fmt = (iso) => {
  const d = new Date(iso), now = Date.now(), h = (now - d.getTime()) / 36e5;
  if (h < 1) return `${Math.max(1, Math.round(h * 60))} min`;
  if (h < 24) return `${Math.round(h)} h`;
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: d.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' });
};

export default class NewsFeed extends Component {
  state = { items: [], next: null, loading: apiEnabled, error: false, jurisdiction: '', topic: '', q: '' };

  componentDidMount() { if (apiEnabled) this.load(true); }

  async load(reset) {
    const s = this.state;
    const qs = new URLSearchParams({ limit: String(this.props.limit || 20) });
    if (s.jurisdiction) qs.set('jurisdiction', s.jurisdiction);
    if (s.topic) qs.set('topic', s.topic);
    if (s.q.trim().length >= 2) qs.set('q', s.q.trim());
    if (!reset && s.next) qs.set('before', s.next);
    this.setState({ loading: true, error: false });
    try {
      const res = await fetch(`${API_BASE}/v1/news?${qs}`, { credentials: 'omit', referrerPolicy: 'no-referrer' });
      if (!res.ok) throw new Error(String(res.status));
      const data = await res.json();
      this.setState((st) => ({ items: reset ? data.items : [...st.items, ...data.items], next: data.next, loading: false }));
    } catch (e) { this.setState({ loading: false, error: true }); }
  }

  set(key, value) { this.setState({ [key]: value, next: null }, () => apiEnabled && this.load(true)); }
  onSearch(e) { const v = e.target.value; this.setState({ q: v }); clearTimeout(this.t); this.t = setTimeout(() => apiEnabled && this.load(true), 350); }

  renderFilters() {
    const s = this.state;
    const chip = (key, value, label) => (
      <button type="button" class={`nf-chip${s[key] === value ? ' is-on' : ''}`} aria-pressed={s[key] === value} onClick={() => this.set(key, value)}>{label}</button>
    );
    return (
      <div class="nf-filters">
        <label class="nf-search">
          <svg aria-hidden="true" width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="9" cy="9" r="5.5"/><path d="M13.2 13.2 17 17"/></svg>
          <span class="visually-hidden">{N.search}</span>
          <input data-bare type="search" placeholder={N.search} value={s.q} onInput={(e) => this.onSearch(e)} disabled={!apiEnabled} />
        </label>
        <div class="nf-chiprow" role="group" aria-label={N.jurisdictionsLabel}>
          {chip('jurisdiction', '', N.all)}
          {N.featuredJurisdictions.map((j) => chip('jurisdiction', j, N.jurisdictions[j]))}
        </div>
        <div class="nf-chiprow" role="group" aria-label={N.topicsLabel}>
          {chip('topic', '', N.all)}
          {Object.entries(N.topics).map(([k, v]) => chip('topic', k, v))}
        </div>
      </div>
    );
  }

  renderSpecimen() {
    return (
      <div class="nf-list" aria-describedby="nf-specimen">
        <p id="nf-specimen" class="nf-specimen"><span class="nf-specimen__tag">{N.specimenTag}</span>{N.specimen}</p>
        {[0, 1, 2, 3].map((i) => (
          <article class={`nf-item nf-item--ghost${i === 0 ? ' nf-item--lead' : ''}`} aria-hidden="true">
            <div class="nf-meta"><span class="nf-bar" style="width:90px"></span><span class="nf-bar" style="width:40px"></span></div>
            <span class="nf-bar nf-bar--title" style={`width:${[92, 78, 85, 70][i]}%`}></span>
            <span class="nf-bar nf-bar--title" style={`width:${[64, 50, 40, 58][i]}%`}></span>
            {i === 0 && <span class="nf-bar" style="width:96%; margin-top:10px"></span>}
            <div class="nf-tags"><span class="nf-bar" style="width:34px"></span><span class="nf-bar" style="width:72px"></span></div>
          </article>
        ))}
      </div>
    );
  }

  render() {
    const s = this.state, compact = this.props.variant === 'app';
    return (
      <div class={`nf${compact ? ' nf--app' : ''}`}>
        {this.renderFilters()}
        {!apiEnabled ? this.renderSpecimen() : (
          <div class="nf-list" aria-busy={s.loading ? 'true' : undefined}>
            {s.error && <p class="nf-state" role="alert">{N.error}</p>}
            {!s.error && !s.loading && s.items.length === 0 && <p class="nf-state">{N.empty}</p>}
            {s.items.map((it, i) => (
              <article class={`nf-item${i === 0 && !compact ? ' nf-item--lead' : ''}`}>
                {it.image && <a class="nf-img" href={it.hasArticle ? `/newsroom/story/?id=${it.id}` : it.url} tabIndex={-1} aria-hidden="true"><img src={imageUrl(it.image)} alt="" loading="lazy" referrerpolicy="no-referrer" /></a>}
                <div class="nf-meta">
                  <span class="nf-source">{it.source}</span>
                  <time datetime={it.publishedAt}>{fmt(it.publishedAt)}</time>
                </div>
                <h3 class="nf-title">{it.hasArticle ? <a class="nf-internal" href={`/newsroom/story/?id=${it.id}`}>{it.title}</a> : <a href={it.url} target="_blank" rel="noopener noreferrer">{it.title}<span class="visually-hidden"> ({N.readAt} {it.source})</span></a>}</h3>
                {it.summary && (!compact || i === 0) && <p class="nf-summary">{it.summary}</p>}
                {it.why && (!compact || i === 0) && <p class="nf-why"><strong>{U.news.why}:</strong> {it.why}</p>}
                {it.hasArticle && <a class="nf-read" href={`/newsroom/story/?id=${it.id}`}>{U.news.readArticle} →</a>}
                {it.sources?.length > 1 && <details class="nf-sources"><summary>{it.sources.length} {U.news.sources}</summary>
                  <ul>{it.sources.map((x) => <li><a href={x.url} target="_blank" rel="noopener noreferrer">{x.name}</a></li>)}</ul></details>}
                <div class="nf-tags">
                  {it.jurisdictions.map((j) => <span class="nf-tag nf-tag--j">{N.jurisdictions[j] ?? j}</span>)}
                  {it.topics.map((t) => <span class="nf-tag">{N.topics[t] ?? t.replace(/_/g, ' ')}</span>)}
                </div>
              </article>
            ))}
            {s.loading && <p class="nf-state" role="status">{N.loading}</p>}
            {s.next && !s.loading && <button type="button" class="nf-more" onClick={() => this.load(false)}>{N.loadMore}</button>}
          </div>
        )}
        <p class="nf-method">{N.method}</p>
      </div>
    );
  }
}
