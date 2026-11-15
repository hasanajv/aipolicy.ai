// One AI Policy News story in full (website /newsroom/story/?id=… and the app): picture, article, why it matters, sources.
// Reads GET /v1/news/:id. Shows only stories an editor published.
import { useEffect, useState } from 'preact/hooks';
import T from '../content/intel-ui.json';
import N from '../content/newsroom.json';
import { apiEnabled, API_BASE } from '../lib/api.js';
import '../styles/news.css';

const U = T.news;
export const imageUrl = (img) => (!img ? null : img.url.startsWith('/') ? `${API_BASE}${img.url}` : img.url);
const fmt = (d) => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

export default function NewsStory({ back = '/newsroom/' }) {
  const [s, set] = useState(null);
  const [state, setState] = useState(apiEnabled ? 'loading' : 'missing');
  useEffect(() => {
    const id = new URLSearchParams(location.search).get('id');
    if (!apiEnabled || !id || !/^[0-9a-f-]{36}$/i.test(id)) { setState('missing'); return; }
    fetch(`${API_BASE}/v1/news/${id}`, { credentials: 'omit', referrerPolicy: 'no-referrer' }).then((r) => (r.ok ? r.json() : Promise.reject())).then((d) => {
      set(d); setState('ok'); document.title = `${d.title} — aipolicy`;
    }).catch(() => setState('missing'));
  }, []);
  if (state === 'loading') return <p class="ns-state" role="status">{U.loading}</p>;
  if (state === 'missing') return <div class="ns-state"><p>{U.notFound}</p><a href={back}>← {U.allNews}</a></div>;
  return (
    <article class="ns">
      <a class="ns-back" href={back}>← {U.allNews}</a>
      <p class="ns-eyebrow">{N.title}{s.jurisdictions?.length ? ` · ${s.jurisdictions.map((j) => N.jurisdictions[j] ?? j).join(', ')}` : ''}</p>
      <h1 class="ns-title">{s.title}</h1>
      {s.summary && <p class="ns-dek">{s.summary}</p>}
      <p class="ns-meta">{U.published} <time datetime={s.publishedAt}>{fmt(s.publishedAt)}</time> · {s.sources.length} {s.sources.length === 1 ? U.source : U.sources}</p>
      {s.image && <figure class="ns-fig"><img src={imageUrl(s.image)} alt={s.image.alt || ''} referrerpolicy="no-referrer" />{s.image.credit && <figcaption>{s.image.credit}</figcaption>}</figure>}
      <div class="ns-body">{(s.body || '').split(/\n{2,}/).filter(Boolean).map((p) => <p>{p}</p>)}</div>
      {s.why && <aside class="ns-why"><strong>{U.why}</strong><p>{s.why}</p></aside>}
      <h2 class="ns-h">{U.sourcesTitle}</h2>
      <ol class="ns-src">{s.sources.map((x) => <li><a href={x.url} target="_blank" rel="noopener noreferrer">{x.title || x.name}</a> <span>{x.name}{x.official ? ` · ${U.official}` : ''}</span></li>)}</ol>
      <p class="ns-note">{U.note}</p>
    </article>
  );
}
