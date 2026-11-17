// Home: three small live blocks. Each one fills itself from the public API when the site is built with
// PUBLIC_API_BASE, and otherwise shows the same honest "nothing yet / not connected" wording its own section uses
// (content/news/ui.json, content/hub/ui.json, content/weekly/ui.json). No sample items are invented here.
// They reuse the existing libraries: lib/news.js (news + newsletter API, links, dates) and components/hub/lib.js.
import { useEffect, useState } from 'preact/hooks';
import U from '../../content/news/ui.json';
import W from '../../content/weekly/ui.json';
import H from '../../content/home-web.json';
import { getJson, apiEnabled, articleHref, categoryName, when, placeLine } from '../../lib/news.js';
import { T, get as hubGet, fmtDate, recordHref, countryHref, flagOf } from '../hub/lib.js';

const L = H.live;
// A request that never answers must not leave a skeleton on the page: after this long the block says it could not load.
const GIVE_UP_MS = 10000;
const useGiveUp = (setState) => useEffect(() => {
  const t = setTimeout(() => setState((s) => (s === 'loading' ? 'failed' : s)), GIVE_UP_MS);
  return () => clearTimeout(t);
}, []);
const Empty = ({ title, note }) => (
  <div class="hl-empty"><p class="hl-empty__title">{title}</p>{note && <p class="hl-empty__note">{note}</p>}</div>
);
const Skeleton = ({ rows = 3 }) => (
  <div class="hl-skeleton" aria-busy="true"><span class="visually-hidden">{U.loading}</span>{Array.from({ length: rows }, () => <i></i>)}</div>
);

/** Latest articles from AIPolicy News. `initial` is the build-time snapshot of GET /v1/news/front, when there is one. */
export function HomeNews({ initial = null }) {
  const [front, setFront] = useState(initial);
  const [state, setState] = useState(initial ? 'ok' : apiEnabled ? 'loading' : 'offline');
  const [now, setNow] = useState(initial ? new Date(initial.generatedAt).getTime() : Date.now());
  useGiveUp(setState);
  useEffect(() => {
    if (!apiEnabled) return;
    getJson('/v1/news/front').then((r) => {
      if (r.ok) { setFront(r.data); setNow(Date.now()); setState('ok'); } else setState((s) => (s === 'ok' ? s : 'failed'));
    });
  }, []);
  if (state === 'loading') return <Skeleton rows={4} />;
  if (state === 'failed') return <Empty title={U.offline} />;
  // Newest first, whatever the front page's own ranking is: this block is a "latest" list.
  const seen = new Set();
  const items = [front?.lead, ...(front?.top ?? []), ...(front?.latest ?? [])].filter((x) => x && !seen.has(x.id) && seen.add(x.id))
    .sort((a, b) => (b.publishedAt ?? '').localeCompare(a.publishedAt ?? '')).slice(0, 4);
  if (!items.length) return <Empty title={U.empty} note={U.emptyNote} />;
  return (
    <ol class="hl-list">
      {items.map((a) => {
        const place = placeLine(a.countries);
        return (
          <li class="hl-item">
            <p class="hl-item__meta">
              {a.category && <span class="hl-item__kicker">{categoryName(a.category.slug, a.category.name)}</span>}
              <time datetime={a.publishedAt}>{when(a.publishedAt, now)}</time>
              {place && <span>{place}</span>}
            </p>
            <h4 class="hl-item__title"><a href={articleHref(a.slug)}>{a.headline}</a></h4>
            {a.source && <p class="hl-item__src">{U.via} {a.source}{a.sourcesCount > 1 ? ` +${a.sourcesCount - 1}` : ''}</p>}
          </li>
        );
      })}
    </ol>
  );
}

/** Latest verified developments from the Intelligence Hub (GET /v1/intel/overview → latest). */
export function HomeHub() {
  const [items, setItems] = useState(null);
  const [state, setState] = useState(apiEnabled ? 'loading' : 'offline');
  useGiveUp(setState);
  useEffect(() => {
    if (!apiEnabled) return;
    hubGet('/overview').then((o) => { setItems((o.latest ?? []).slice(0, 4)); setState('ok'); }).catch(() => setState('failed'));
  }, []);
  if (state === 'loading') return <Skeleton rows={4} />;
  if (state === 'offline') return <Empty title={T.common.offline} note={T.common.devNote} />;
  if (state === 'failed') return <Empty title={T.common.error} />;
  if (!items?.length) return <Empty title={T.overview.latestEmpty} note={T.common.devNote} />;
  return (
    <ol class="hl-list">
      {items.map((d) => {
        const slug = d.slug || d.country_slug;
        return (
          <li class={`hl-item${d.significance === 3 ? ' hl-item--major' : ''}`}>
            <p class="hl-item__meta">
              <time datetime={d.event_on ?? d.published_on}>{fmtDate(d.event_on ?? d.published_on) || T.common.dateUnknown}</time>
              {d.country && (slug ? <a href={countryHref(slug)}>{flagOf(d.country)} {d.country_name ?? d.country}</a> : <span>{flagOf(d.country)} {d.country_name ?? d.country}</span>)}
              {d.category_label && <span>{d.category_label}</span>}
            </p>
            <h4 class="hl-item__title">{d.record_id ? <a href={recordHref(d.record_id)}>{d.headline}</a> : d.headline}</h4>
            {(d.institution ?? d.institution_name) && <p class="hl-item__src">{d.institution ?? d.institution_name}</p>}
          </li>
        );
      })}
    </ol>
  );
}

const day = (d) => (d ? new Date(`${String(d).slice(0, 10)}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }) : '');
/** The newest edition of AIPolicy Weekly that has been sent to subscribers (GET /v1/newsletter/editions → first item). */
export function HomeWeekly() {
  const [e, setE] = useState(null);
  const [state, setState] = useState(apiEnabled ? 'loading' : 'offline');
  useGiveUp(setState);
  useEffect(() => {
    if (!apiEnabled) return;
    getJson('/v1/newsletter/editions').then((r) => { if (r.ok) { setE(r.data.items?.[0] ?? null); setState('ok'); } else setState('failed'); });
  }, []);
  if (state === 'loading') return <Skeleton rows={2} />;
  if (state === 'offline') return <Empty title={W.archiveOffline} note={W.archiveEmptyNote} />;
  if (state === 'failed') return <Empty title={W.archiveFailed} />;
  if (!e) return <Empty title={W.archiveEmpty} note={W.archiveEmptyNote} />;
  return (
    <article class="hl-edition">
      <p class="hl-item__meta"><span class="hl-item__kicker">{W.edition} {e.number}</span><time datetime={e.publishedOn}>{day(e.publishedOn)}</time></p>
      <h4 class="hl-edition__title"><a href={`/newsletter/edition/?n=${e.number}`}>{e.headline}</a></h4>
      {e.summary && <p class="hl-edition__sum">{e.summary}</p>}
      <p class="hl-edition__links"><a href={`/newsletter/edition/?n=${e.number}`}>{W.readOnline}<span aria-hidden="true"> →</span></a></p>
    </article>
  );
}
