// App "AI News" tab: AIPolicy News built for the phone. Top (lead, top stories, Daily Briefing), Latest (with a
// country filter), Sections, Saved (on this device, readable offline) and Search, plus notification opt-in.
// Same API and the same article page as the website. At the top, the shared News & Publications switch (owner request
// of 1 Dec 2026: the same two tabs as the website's masthead); while no article is published, Top shows the approved
// daily top AI stories (no AI; NewsDigest.jsx) instead of the empty state.
import { useEffect, useState } from 'preact/hooks';
import N from '../content/newsroom.json';
import U from '../content/news/ui.json';
import { getJson, apiEnabled, articleHref, categoryName, countryName, noArticles } from '../lib/news.js';
import { Card, Fold, AppLead, AppRow, Empty, Failed, SampleBanner } from './news/parts.jsx';
import NewsBookmarks from './news/NewsBookmarks.jsx';
import NewsPush from './news/NewsPush.jsx';
import NewsSignup from './news/NewsSignup.jsx';
import NpSwitch from './news/NpSwitch.jsx';
import { DigestFeed } from './news/NewsDigest.jsx';
// Parity with the website's /news/ front page (UX review, 2 Dec 2026): the "New study" item and "On the record this
// month" (moved from the home page to /news/ by the owner on 2 Dec 2026) are on the Top tab too.
import StudyNews from './StudyNews.jsx';
import HomeLive from './home/HomeLive.jsx';
import '../styles/app-home.css';
import '../styles/news.css';

const TABS = ['top', 'latest', 'sections', 'saved', 'search'];

export default function AppNews({ title, initial }) {
  const X = N.experiment;
  const [tab, setTab] = useState('top');
  const [front, setFront] = useState(initial || null);
  const [failed, setFailed] = useState(false);
  const [list, setList] = useState(null);
  const [country, setCountry] = useState('');
  const [cat, setCat] = useState(U.categories[0].slug);
  const [meta, setMeta] = useState(null);
  const [q, setQ] = useState('');
  const [results, setResults] = useState(null);

  const loadFront = async () => { setFailed(false); const r = await getJson('/v1/news/front'); if (r.ok && initial?.designPreview && noArticles(r.data)) return; if (r.ok) setFront(r.data); else if (!initial) setFailed(true); };
  const loadList = async (params) => { setList(null); const r = await getJson(`/v1/news?limit=30&${params}`); setList(r.ok ? r.data.items : []); };
  useEffect(() => {
    const t = new URLSearchParams(location.search).get('tab');
    if (TABS.includes(t)) setTab(t);
    if (apiEnabled) { loadFront(); getJson('/v1/news/meta').then((r) => r.ok && setMeta(r.data)); }
  }, []);
  useEffect(() => {
    if (!apiEnabled) return;
    if (tab === 'latest') loadList(country ? `country=${country}` : '');
    if (tab === 'sections') loadList(`category=${cat}`);
  }, [tab, country, cat]);
  const go = (t) => { setTab(t); history.replaceState(null, '', t === 'top' ? location.pathname : `?tab=${t}`); window.scrollTo({ top: 0 }); };
  const search = async (e) => { e.preventDefault(); if (q.trim().length < 2) return; setResults(null); const r = await getJson(`/v1/news?q=${encodeURIComponent(q.trim())}&sort=relevance&limit=30`); setResults(r.ok ? r.data.items : []); };

  return (
    <div class="ah an">
      <section class="ah-hero an-hero">
        <NpSwitch current="news" app />
        <p class="an-masthead">{U.name}</p>
        <h1 class="visually-hidden">{title}</h1>
        {X.launched && tab === 'top' && <a class="ax-card" href={X.href}>
          <span class="ax-card__orbs" aria-hidden="true"><i></i><i></i><i></i></span>
          <span class="ax-card__eyebrow">{X.eyebrow}</span>
          <span class="ax-card__title">{X.title}</span>
          <span class="ax-card__body">{X.body}</span>
          <span class="ax-card__cta">{X.cta}<span aria-hidden="true"> →</span></span>
        </a>}
      </section>
      <nav class="an-tabs" aria-label={U.sectionsLabel}>
        {TABS.map((t) => <button type="button" class="an-tab" aria-current={tab === t ? 'page' : undefined} onClick={() => go(t)}>{U.app.tabs[t]}</button>)}
      </nav>

      <div class="an-body">
        {tab === 'top' && <StudyNews app />}
        {tab === 'top' && (!apiEnabled && !front ? <Empty /> : failed ? <Failed onRetry={loadFront} /> : !front ? <div class="np-skeleton" aria-busy="true" /> : !front.lead ? <DigestFeed /> : <>
          {front.breaking?.filter((b) => b.id !== front.lead?.id).length > 0 && <section class="np-breaking an-breaking" aria-label={U.breaking}><span class="np-breaking__label">{U.breaking}</span><ul>{front.breaking.filter((b) => b.id !== front.lead?.id).map((b) => <li><a href={articleHref(b.slug)}>{b.headline}</a></li>)}</ul></section>}
          {front.designPreview && <SampleBanner text={front.banner} />}
          {/* the front page as on the website, compact: every story one row; tap to open (owner, 2 Dec 2026) */}
          {front.lead && <AppLead item={front.lead} />}
          <div class="nx-list">{front.top.map((t) => <AppRow item={t} />)}</div>
          {front.briefing && (
            <section class="np-brief an-brief">
              <h2 class="np-brief__title"><a href="/news/briefing/">{U.briefing}</a></h2>
              <p class="np-brief__head">{front.briefing.headline}</p>
              <ol class="np-brief__items">{front.briefing.items.slice(0, 4).map((i) => <li><a href={articleHref(i.slug)}>{i.text}</a></li>)}</ol>
            </section>
          )}
          <h2 class="np-h2">{U.latest}</h2>
          <div class="nx-list">{front.latest.map((l) => <AppRow item={l} />)}</div>
          <NewsPush />
        </>)}
        {/* aipolicy monthly in the News tab (owner, 30 Nov 2026): the e-mail sign-up (same double opt-in as the website).
            The way to the Publications page is the switch at the top (owner request of 1 Dec 2026). */}
        {tab === 'top' && apiEnabled && <div class="an-live"><HomeLive /></div>}
        {tab === 'top' && <NewsSignup compact />}

        {tab === 'latest' && <>
          <label class="an-filter">{U.app.countryFilter}
            <select value={country} onChange={(e) => setCountry(e.currentTarget.value)}>
              <option value="">{U.app.allCountries}</option>
              {(meta?.countries ?? []).map((c) => <option value={c.code}>{c.name ?? countryName(c.code)}</option>)}
            </select>
          </label>
          {list === null ? <div class="np-skeleton" aria-busy="true" /> : list.length ? <div class="nx-list">{list.map((l) => <AppRow item={l} />)}</div> : <Empty />}
        </>}

        {tab === 'sections' && <>
          <div class="an-chips" role="group" aria-label={U.sectionsLabel}>
            {(meta?.categories ?? U.categories).map((c) => <button type="button" class="an-chip" aria-pressed={cat === c.slug} onClick={() => setCat(c.slug)}>{categoryName(c.slug, c.name)}</button>)}
          </div>
          {list === null ? <div class="np-skeleton" aria-busy="true" /> : list.length ? <div class="nx-list">{list.map((l) => <AppRow item={l} />)}</div> : <Empty title={U.sectionEmpty} note={null} />}
        </>}

        {tab === 'saved' && <NewsBookmarks />}

        {tab === 'search' && <>
          <form class="an-search" role="search" onSubmit={search}>
            <label for="an-q" class="visually-hidden">{U.searchLabel}</label>
            <input id="an-q" type="search" value={q} onInput={(e) => setQ(e.currentTarget.value)} placeholder={U.searchPlaceholder} enterkeyhint="search" />
            <button type="submit" class="np-btn np-btn--ink">{U.searchButton}</button>
          </form>
          {results && (results.length ? <div class="nx-list">{results.map((l) => <AppRow item={l} />)}</div> : <p class="np-empty__title">{U.search.none}</p>)}
        </>}
      </div>
    </div>
  );
}
