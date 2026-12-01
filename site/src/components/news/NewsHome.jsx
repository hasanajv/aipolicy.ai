// AIPolicy News home. Rendered at build from GET /v1/news/front when the API is reachable, then refreshed in the
// browser. The lead and top stories are ordered by the API (importance, then recency); this view never re-ranks them.
// News & Publications (owner, 1 Dec 2026): a narrow "From our publications" rail (latest monthly issue, latest report)
// sits at the top of the right column; on phones it follows the top stories. While no article is published (AI is off),
// the approved daily top AI stories (NewsDigest.jsx, no AI) are the page's main daily feed; otherwise the empty state.
import { useEffect, useState } from 'preact/hooks';
import U from '../../content/news/ui.json';
import { getJson, apiEnabled, articleHref, sectionHref, regionHref, categoryName, longDate, articlesShown, noArticles } from '../../lib/news.js';
import { Card, Empty, EmptyNext, Failed, SampleBanner } from './parts.jsx';
import NewsSignup from './NewsSignup.jsx';
import { DigestFeed } from './NewsDigest.jsx';
import { PubRail } from '../arms/Publications.jsx';

export default function NewsHome({ initial = null, digestPreview = null, digest = null }) {
  const [front, setFront] = useState(initial);
  const [failed, setFailed] = useState(false);
  const [more, setMore] = useState([]);
  const [next, setNext] = useState(null);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(initial ? new Date(initial.generatedAt).getTime() : Date.now());

  const load = async () => {
    setFailed(false);
    const r = await getJson('/v1/news/front');
    // A design-preview page keeps its labelled samples until the live front page has an article of its own.
    if (r.ok && initial?.designPreview && noArticles(r.data)) return;
    if (r.ok) { setFront(r.data); setNow(Date.now()); setMore([]); setNext(null); } else if (!front) setFailed(true);
  };
  useEffect(() => { if (apiEnabled) load(); }, []);

  const latest = [...(front?.latest ?? []), ...more];
  const shown = new Set([front?.lead?.id, ...(front?.top ?? []).map((t) => t.id), ...latest.map((l) => l.id)]);
  const loadMore = async () => {
    const last = latest[latest.length - 1];
    if (!last) return;
    setBusy(true);
    const r = await getJson(`/v1/news?limit=12&before=${encodeURIComponent(next ?? `${last.publishedAt}|${last.id}`)}`);
    setBusy(false);
    if (r.ok) { setMore((m) => [...m, ...r.data.items.filter((i) => !shown.has(i.id))]); setNext(r.data.next ?? 'end'); }
  };

  if (digestPreview && !front?.lead) return <div class="np-columns np-columns--digest"><DigestFeed preview={digestPreview} /><PubRail /><Rail front={front} /></div>;
  if (!front && digest) return <div class="np-columns np-columns--digest"><DigestFeed initial={digest} /><PubRail /><Rail front={front} /></div>;
  if (!front) return apiEnabled ? (failed ? <Failed onRetry={load} /> : <div class="np-skeleton" aria-busy="true"><span class="visually-hidden">{U.loading}</span></div>) : <Empty />;
  if (!front.lead) return <div class="np-columns np-columns--digest"><DigestFeed initial={digest} /><PubRail /><Rail front={front} /></div>;
  const top = front.top ?? [];

  return (
    <div class="np-home">
      {front.designPreview && <SampleBanner text={front.banner} />}
      {front.breaking?.filter((b) => b.id !== front.lead?.id).length > 0 && (
        <section class="np-breaking" aria-label={U.breaking}>
          <span class="np-breaking__label">{U.breaking}</span>
          <ul>{front.breaking.filter((b) => b.id !== front.lead?.id).map((b) => <li><a href={articleHref(b.slug)}>{b.headline}</a></li>)}</ul>
        </section>
      )}

      <section class="np-top" aria-labelledby="np-top-h">
        <h2 id="np-top-h" class="visually-hidden">{U.topStories}</h2>
        <div class="np-top__grid">
          <div class="np-top__lead"><Card item={front.lead} variant="lead" now={now} /></div>
          <div class="np-top__rail">
            {top[0] && <Card item={top[0]} variant="feature" now={now} />}
            {top.slice(1, 3).map((t) => <Card item={t} variant="standard" now={now} />)}
          </div>
        </div>
        {top.length > 3 && <div class="np-top__row">{top.slice(3, 6).map((t) => <Card item={t} variant="compact" now={now} />)}</div>}
      </section>

      <div class="np-columns">
        <section class="np-latest" aria-labelledby="np-latest-h">
          <h2 id="np-latest-h" class="np-h2">{U.latest}</h2>
          {/* When every recent article is already shown above, the latest list is still the newest first, in time order. */}
          {(() => { const list = latest.length ? latest : [front.lead, ...(front.top ?? [])].filter(Boolean).sort((a, b) => (b.publishedAt ?? '').localeCompare(a.publishedAt ?? ''));
            return list.length ? list.map((l) => <Card item={l} variant="row" now={now} />) : <p class="np-muted">{U.empty}</p>; })()}
          {latest.length >= 12 && next !== 'end' && <button type="button" class="np-btn np-btn--wide" onClick={loadMore} disabled={busy}>{busy ? U.loading : U.loadMore}</button>}
        </section>
        <PubRail />
        <Rail front={front} />
      </div>

      <section class="np-sections" aria-label={U.sectionsLabel}>
        {(front.categories ?? U.categories).filter((c) => front.sections?.[c.slug]?.length).map((c) => {
          const list = front.sections[c.slug];
          return (
            <section class="np-section" aria-labelledby={`np-s-${c.slug}`}>
              <header class="np-section__head">
                <h2 id={`np-s-${c.slug}`} class="np-h2"><a href={sectionHref(c.slug)}>{categoryName(c.slug, c.name)}</a></h2>
                <a class="np-section__all" href={sectionHref(c.slug)}>{U.sectionMore}<span aria-hidden="true"> →</span></a>
              </header>
              <div class="np-section__body">
                <Card item={list[0]} variant="feature" now={now} />
                <div class="np-section__list">{list.slice(1, 4).map((s) => <Card item={s} variant="compact" now={now} />)}</div>
              </div>
            </section>
          );
        })}
      </section>

      <section class="np-regions" aria-labelledby="np-regions-h">
        <h2 id="np-regions-h" class="np-h2">{U.regionsTitle}</h2>
        <p class="np-muted">{U.regionsIntro}</p>
        <ul class="np-regions__list">
          {(front.regions ?? Object.entries(U.regions).map(([slug, name]) => ({ slug, name, count: 0 }))).map((r) => (
            <li><a href={regionHref(r.slug)}><span class="np-regions__name">{U.regions[r.slug] ?? r.name}</span><span class="np-regions__n">{r.count} <span class="np-muted">{U.articlesCount}</span></span></a></li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function Rail({ front }) {
  const b = front?.briefing;
  return (
    <aside class="np-rail" aria-label={`${U.briefing}, ${U.mostRead}, ${U.newsletterTitle}`}>
      {articlesShown && <section class="np-brief">
        <h2 class="np-brief__title"><a href="/news/briefing/">{U.briefing}</a></h2>
        {b ? <>
          <p class="np-brief__date">{longDate(b.day)}</p>
          <p class="np-brief__head">{b.headline}</p>
          <ol class="np-brief__items">{b.items.slice(0, 5).map((i) => <li><a href={articleHref(i.slug)}>{i.text}</a></li>)}</ol>
          <a class="np-more" href="/news/briefing/">{U.briefingRead}<span aria-hidden="true"> →</span></a>
        </> : <><p class="np-muted">{U.briefingNone}</p><EmptyNext /></>}
      </section>}
      {front?.mostRead && (
        <section class="np-mostread">
          <h2 class="np-h3">{U.mostRead}</h2>
          <ol>{front.mostRead.map((m) => <li><a href={articleHref(m.slug)}>{m.headline}</a></li>)}</ol>
          <p class="np-note">{U.mostReadNote}</p>
        </section>
      )}
      <NewsSignup />
    </aside>
  );
}
