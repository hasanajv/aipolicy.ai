// One AIPolicy News article. On a built article page it receives the article from the build (static HTML for
// readers and search engines) and only adds Save and Share. On /news/article/?slug= it loads the article itself,
// and falls back to the copy saved on this device when there is no connection.
import { useEffect, useState } from 'preact/hooks';
import U from '../../content/news/ui.json';
import { publicOrigin } from '../../lib/app-mode.js';
import { getJson, apiEnabled, articleHref, sectionHref, regionHref, categoryName, dateTime, longDate, countryName, isSaved, toggleSaved, savedArticle, share } from '../../lib/news.js';
import { Picture, Cover, Card, Failed, SampleBanner } from './parts.jsx';
import SaveButton from '../account/SaveButton.jsx';
import { brandify } from '../Brand.jsx';

const A = U.article;
const human = (s) => (s ? s.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase()) : '');

export default function NewsArticle({ initial = null, app = false }) {
  const [a, setA] = useState(initial);
  const [state, setState] = useState(initial ? 'ok' : 'loading');
  const [offline, setOffline] = useState(false);
  const [saved, setSaved] = useState(false);
  const [shared, setShared] = useState('');

  const load = async () => {
    const slug = new URLSearchParams(location.search).get('slug');
    if (!slug || !/^[a-z0-9-]{1,120}$/.test(slug)) return setState('missing');
    setState('loading');
    const r = await getJson(`/v1/news/article/${slug}`);
    if (r.ok) { setA(r.data); setState('ok'); document.title = `${r.data.headline} — ${U.name}`; return; }
    const copy = savedArticle(slug);
    if (copy) { setA(copy); setOffline(true); setState('ok'); return; }
    setState(r.status === 404 ? 'missing' : 'failed');
  };
  useEffect(() => { if (!initial) { if (apiEnabled || savedArticle(new URLSearchParams(location.search).get('slug') ?? '')) load(); else setState('missing'); } }, []);
  // A page built ahead of time checks the live article: an edit or correction made in the admin panel shows at once,
  // and an article taken off the site stops showing, without waiting for the next site build.
  useEffect(() => {
    if (!initial || !apiEnabled || initial.designPreview) return;   // a design-preview sample is not in the API
    getJson(`/v1/news/article/${initial.slug}`).then((r) => {
      if (r.ok && r.data) { setA(r.data); if (r.data.headline !== initial.headline) document.title = `${r.data.headline} — ${U.name}`; }
      else if (r.status === 404) setState('missing');
    });
  }, []);
  useEffect(() => {
    if (!a) return;
    setSaved(isSaved(a.slug));
    const f = () => setSaved(isSaved(a.slug));
    window.addEventListener('aipolicy-saved', f);
    return () => window.removeEventListener('aipolicy-saved', f);
  }, [a?.slug]);

  if (state === 'loading') return <div class="np-skeleton np-skeleton--article" aria-busy="true"><span class="visually-hidden">{U.loading}</span></div>;
  if (state === 'failed') return <Failed onRetry={load} />;
  if (state === 'missing' || !a) return <div class="np-empty"><p class="np-empty__title">{U.notFound}</p><a class="np-btn" href={app ? '/app/news/' : '/news/'}>{brandify(U.backToNews)}</a></div>;

  const url = typeof location !== 'undefined' ? `${publicOrigin()}${a.path}` : a.path;
  const onShare = async () => { const r = await share(a.headline, url); setShared(r === 'copied' ? A.copied : ''); if (r === 'copied') setTimeout(() => setShared(''), 2500); };
  const onSave = () => setSaved(toggleSaved({ slug: a.slug, headline: a.headline, subtitle: a.subtitle, category: a.category, publishedAt: a.publishedAt }, a));
  const ri = a.relatedIntelligence ?? { countries: [], records: [], developments: [] };
  const hasIntel = ri.countries.length || ri.records.length || ri.developments.length;

  return (
    <article class="np-article" aria-labelledby="np-headline">
      {offline && <p class="np-notice" role="status">{U.app.offlineSaved}</p>}
      {a.designPreview && <SampleBanner text={a.banner} article />}
      <header class="np-article__head">
        <p class="np-article__kickers">
          {a.breaking && <span class="np-flag">{U.breaking}</span>}
          {a.category && <a class="np-kicker" href={sectionHref(a.category.slug)}>{categoryName(a.category.slug, a.category.name)}</a>}
          {a.regions?.slice(0, 2).map((r) => <a class="np-kicker np-kicker--quiet" href={regionHref(r.slug)}>{U.regions[r.slug] ?? r.name}</a>)}
        </p>
        <h1 id="np-headline" class="np-article__title">{a.headline}</h1>
        {a.subtitle && <p class="np-article__dek">{a.subtitle}</p>}
        <div class="np-byline">
          {a.designPreview ? <p class="np-byline__who"><a href="#np-how" class="np-byline__ai">{a.byline}</a></p>
            : <p class="np-byline__who"><strong>{brandify(A.byline)}</strong> <a href="#np-how" class="np-byline__ai">{a.disclosure?.update ? brandify(A.updateShort) : A.disclosureShort}</a></p>}
          <p class="np-byline__when">
            <span>{U.published} <time datetime={a.publishedAt}>{dateTime(a.publishedAt)}</time></span>
            {a.updatedAt && <span> · {U.updated} <time datetime={a.updatedAt}>{dateTime(a.updatedAt)}</time></span>}
            <span> · {a.readingMinutes} {U.minRead}</span>
          </p>
          <div class="np-tools">
            <button type="button" class="np-tool" aria-pressed={saved} onClick={onSave} title={A.saveNote}>{saved ? A.saved : A.save}</button>
            {/* Signed-in readers can also keep the article in their account; signed out, only the on-device Save shows. */}
            <SaveButton kind="news" ref_={a.slug} title={a.headline} path={`/news/${a.slug}/`} signedOut="hide" class="np-tool" />
            <button type="button" class="np-tool" onClick={onShare}>{A.share}</button>
            <span class="np-tool__msg" role="status">{shared}</span>
          </div>
        </div>
        {a.corrections?.length > 0 && (
          <div class="np-corrections" role="note">
            {a.corrections.map((c) => <p><strong>{c.kind === 'correction' ? A.correction : A.update}, {longDate(c.at)}:</strong> {c.text}</p>)}
          </div>
        )}
      </header>

      {/* Without a licensed photo the headline is the top of the page: a slim section band, no large block. */}
      <figure class={`np-article__figure${a.image ? '' : ' np-article__figure--band'}`}>
        {a.image ? <Picture img={a.image} sizes="(min-width: 1100px) 1040px, 100vw" eager ratio={`${a.image.width} / ${a.image.height}`} />
          : <Cover category={a.category} ratio="24 / 2" compact />}
        {a.image && (
          <figcaption>
            {a.image.alt && <span>{a.image.alt}. </span>}
            <span class="np-credit">{a.image.credit}</span>
            {a.image.licence && <> · {A.imageLicence}: {a.image.licenceUrl ? <a href={a.image.licenceUrl} rel="noopener noreferrer license" target="_blank">{a.image.licence}</a> : a.image.licence}</>}
            {a.image.sourceUrl && <> · <a href={a.image.sourceUrl} rel="noopener noreferrer" target="_blank">{A.imageSource}</a></>}
          </figcaption>
        )}
      </figure>

      <div class="np-article__body">
        {a.body.map((p) => <p>{p}</p>)}
      </div>

      <aside class="np-article__aside">
        <section id="np-how" class="np-how" aria-labelledby="np-how-h">
          <h2 id="np-how-h" class="np-h3">{A.disclosureTitle}</h2>
          <p data-news-design-preview={a.designPreview ? '' : undefined}>{a.designPreview ? a.banner : brandify(a.disclosure?.update ? A.disclosureUpdate : a.disclosure?.reviewedBy === 'automatic' ? A.disclosureAutomatic : A.disclosureEditor)}</p>
        </section>

        {/* Phase 4 (7 Dec 2026): an aipolicy update links to the records it is about (aipolicy pages only). */}
        {a.updateLinks?.length > 0 && (
          <section class="np-sources" aria-labelledby="np-upd-h">
            <h2 id="np-upd-h" class="np-h2">{A.updateLinksTitle}</h2>
            <p class="np-muted">{A.updateLinksIntro}</p>
            <ul>{a.updateLinks.filter((l) => /^\/[^/]/.test(l.path)).map((l) => <li><a href={l.path}>{l.label}</a></li>)}</ul>
          </section>
        )}

        {(!a.disclosure?.update || a.sources?.length > 0) && <section class="np-sources" aria-labelledby="np-src-h">
          <h2 id="np-src-h" class="np-h2">{A.sourcesTitle}</h2>
          <p class="np-muted">{A.sourcesIntro}</p>
          <ol>
            {a.sources.map((s) => (
              <li>
                <p class="np-sources__pub">{s.publisher}{s.official && <span class="np-badge">{A.official}</span>}</p>
                <a class="np-sources__title" href={s.url} target="_blank" rel="noopener noreferrer">{s.titleEn ?? s.title}<span aria-hidden="true"> ↗</span></a>
                {s.titleEn && <p class="np-sources__orig"><span>{A.originalTitle}{s.language ? ` (${s.language.toUpperCase()})` : ''}:</span> <span lang={s.language ?? undefined}>{s.title}</span></p>}
                {s.publishedAt && <p class="np-meta">{longDate(s.publishedAt)}</p>}
              </li>
            ))}
          </ol>
        </section>}

        {hasIntel ? (
          <section class="np-intel" aria-labelledby="np-intel-h">
            <h2 id="np-intel-h" class="np-h2">{A.relatedIntel}</h2>
            <p class="np-muted">{brandify(A.relatedIntelIntro)}</p>
            <div class="np-intel__grid">
              {ri.countries.length > 0 && <div><h3 class="np-h4">{A.countryProfile}</h3><ul>{ri.countries.map((c) => <li>{c.hubPath ? <a href={c.hubPath}>{c.name}</a> : c.name}</li>)}</ul></div>}
              {ri.records.length > 0 && <div><h3 class="np-h4">{A.instruments}</h3><ul>{ri.records.map((r) => <li><a href={r.path}>{r.title}</a><span class="np-meta"> {r.countryName ?? countryName(r.country)}{r.status ? ` · ${human(r.status)}` : ''}</span></li>)}</ul></div>}
              {ri.developments.length > 0 && <div><h3 class="np-h4">{A.developments}</h3><ul>{ri.developments.map((d) => <li>{d.sourceUrl ? <a href={d.sourceUrl} target="_blank" rel="noopener noreferrer">{d.headline}</a> : d.headline}<span class="np-meta"> {countryName(d.country)}{d.date ? ` · ${longDate(d.date)}` : ''}</span></li>)}</ul></div>}
            </div>
          </section>
        ) : null}
      </aside>

      {a.related?.length > 0 && (
        <section class="np-related" aria-labelledby="np-rel-h">
          <h2 id="np-rel-h" class="np-h2">{A.related}</h2>
          <div class="np-related__grid">{a.related.map((r) => <Card item={r} variant="standard" />)}</div>
        </section>
      )}
      {(a.prev || a.next) && (
        <nav class="np-prevnext" aria-label={`${A.previous} / ${A.next}`}>
          {a.prev ? <a href={articleHref(a.prev.slug)} rel="prev"><span>{A.previous}</span>{a.prev.headline}</a> : <span />}
          {a.next ? <a href={articleHref(a.next.slug)} rel="next"><span>{A.next}</span>{a.next.headline}</a> : <span />}
        </nav>
      )}
    </article>
  );
}
