// The News & Publications arm (/publications/; WP3.4): the latest AI Policy News articles (GET /v1/news, published
// articles only) and the latest aipolicy Monthly edition (GET /v1/newsletter/editions: only editions already sent).
// Empty and error states reuse the approved wording of AI Policy News and of the newsletter archive.
import { useEffect, useState } from 'preact/hooks';
import NU from '../../content/news/ui.json';
import W from '../../content/weekly/ui.json';
import P from '../../content/arms/publications.json';
import { getJson, apiEnabled, articleHref, longDate } from '../../lib/news.js';
import { brandify } from '../Brand.jsx';

function useGet(path) {
  const [r, set] = useState({ state: apiEnabled ? 'loading' : 'offline', data: null });
  useEffect(() => {
    if (!apiEnabled) return;
    getJson(path).then((x) => set(x.ok ? { state: 'ok', data: x.data } : { state: 'failed', data: null }));
  }, [path]);
  return r;
}

export function LatestNews() {
  const s = useGet('/v1/news?limit=3');
  const items = s.data?.items ?? [];
  if (s.state === 'loading') return <p class="pub-muted" aria-busy="true">{NU.loading}</p>;
  if (s.state !== 'ok' || !items.length) return <p class="pub-muted">{NU.empty}</p>;
  return (
    <ul class="obs-list" aria-label={P.news.latest}>
      {items.slice(0, 3).map((a) => (
        <li><a href={articleHref(a.slug)}>{a.headline}</a><span class="obs-list__meta">{longDate(a.publishedAt ?? a.published_at)}</span></li>
      ))}
    </ul>
  );
}

export function LatestMonthly() {
  const s = useGet('/v1/newsletter/editions');
  const e = s.data?.items?.[0];
  return (
    <div class="pub-latest" data-latest-edition={e ? e.number : ''}>
      <p class="pub-latest__k">{P.monthly.latest}</p>
      {s.state === 'loading' ? <p class="pub-muted" aria-busy="true">{W.loading}</p>
        : s.state === 'failed' ? <p class="pub-muted" role="alert">{W.archiveFailed}</p>
        : s.state === 'offline' ? <p class="pub-muted">{W.archiveOffline}</p>
        : e ? (<>
            <h3 class="pub-latest__t"><a href={`/newsletter/edition/?n=${e.number}`}>{e.headline}</a></h3>
            <p class="pub-muted">{W.edition} {e.number} · {W.period} {longDate(e.periodStart)} – {longDate(e.periodEnd)}</p>
          </>)
        : (<>
            <p class="pub-latest__t">{W.archiveEmpty}</p>
            <p class="pub-muted">{brandify(W.archiveEmptyNote)}</p>
          </>)}
    </div>
  );
}
