// The daily top AI stories without AI (owner, 1 Dec 2026: "5 top global ai news per day"; api/src/news/digest.ts,
// docs/NEWS-DIGEST.md). The news page shows the approved day as its main daily feed while no AI-written articles are
// published; /news/digest/ lists the days. Each story is the publisher's own headline and summary, the source, the date,
// the link to the original and the other sources that reported it. Nothing here is written by aipolicy or by AI.
// Review preview (PUBLIC_NEWS_DIGEST_REVIEW_PREVIEW=1, never production): the day's selection is baked in at build time
// and labelled; the public API never serves an unapproved day. Wording: content/news/news-publications.json (DRAFT).
import { useEffect, useState } from 'preact/hooks';
import U from '../../content/news/ui.json';
import X from '../../content/news/news-publications.json';
import { getJson, apiEnabled, longDate } from '../../lib/news.js';
import { brandify } from '../Brand.jsx';
import { Empty, EmptyNext } from './parts.jsx';
// Design pass, part 4 (1 Dec 2026): the day as an annotated front page: a title block with the day's facts (day,
// sources read, rule version, time of publication: all from the API), the rule note and "the publishers' own words" as
// lettered notes, how many sources report each story and who else does, shown, not folded. Wording of the new labels:
// content/design-pass-4.json `news` (DRAFT).
import D4 from '../../content/design-pass-4.json';
import { TitleBlock } from '../ds/TitleBlock.jsx';
import { StatusChip } from '../ds/StatusChip.jsx';
import { Callout, NumberMarker } from '../ds/Callout.jsx';
import { Brand } from '../Brand.jsx';
import '../../styles/news-ds.css';

const N = D4.news;

const D = X.digest;
const fill = (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '');
const fmtTime = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'UTC' });

function Story({ s, first }) {
  const n = 1 + (s.also?.length ?? 0);
  return (
    <li class="nd-item">
      <span class="nd-item__rank" aria-hidden="true">{s.rank}</span>
      <div class="nd-item__body">
        <p class="nd-item__meta"><span class="nd-item__src">{s.source}</span>{s.publishedAt && <> · <time datetime={s.publishedAt}>{longDate(s.publishedAt)}, {fmtTime.format(new Date(s.publishedAt))} UTC</time></>}
          <span class="nd-item__n" data-sources={n}>{first && <NumberMarker n="A" anchor="nd-rule" line />}{n === 1 ? N.sourcesOne : fill(N.sourcesMany, { n })}</span></p>
        <h3 class="nd-item__title" lang={s.language && s.language !== 'en' ? s.language : undefined}>{first && <NumberMarker n="B" anchor="nd-words" line />}<a href={s.url} target="_blank" rel="noopener noreferrer">{s.headline}</a></h3>
        {s.description ? <p class="nd-item__dek" lang={s.language && s.language !== 'en' ? s.language : undefined}>{s.description}</p> : <p class="nd-item__none">{D.noSummary}</p>}
        <p class="nd-item__links">
          <a class="nd-item__read" href={s.url} target="_blank" rel="noopener noreferrer">{fill(D.source, { source: s.source })} <span aria-hidden="true">↗</span></a>
        </p>
        {s.also?.length > 0 && (
          <div class="nd-also2">
            <p class="nd-also2__k">{N.alsoKey}</p>
            <ul>{s.also.map((a) => <li><a href={a.url} target="_blank" rel="noopener noreferrer">{a.name} <span aria-hidden="true">↗</span></a></li>)}</ul>
          </div>
        )}
      </div>
    </li>
  );
}

/** One day's stories. `heading`: the h2 text. */
export function DigestDay({ d, heading, preview = false, archiveLink = true }) {
  const at = d.publishedAt ? `${fmtTime.format(new Date(d.publishedAt))} UTC` : null;
  const cells = [{ k: N.day, v: longDate(`${d.day}T12:00:00Z`) }, ...(d.sources ? [{ k: N.sources, v: d.sources }] : []), ...(at ? [{ k: N.published, v: at }] : []), ...(d.ruleVersion ? [{ k: N.rule, v: d.ruleVersion }] : [])];
  return (
    <section class={`nd nd--ds${preview ? ' nd--preview' : ''}`} aria-labelledby="nd-h" data-digest-day={d.day} data-no-justify>
      {preview && <p class="nd-preview" role="note">{D.previewLabel}</p>}
      <header class="nd-head">
        <div class="nd-head__main">
          <h2 id="nd-h" class="np-h2">{heading}</h2>
          <p class="nd-head__day">{longDate(`${d.day}T12:00:00Z`)}</p>
          <p class="nd-head__note">{brandify(fill(D.note, { n: d.sources }))}</p>
        </div>
        <div class="nd-head__block">
          {!preview && <StatusChip />}
          <TitleBlock title={<Brand />} tag={N.sheet} cells={cells.length % 2 ? [...cells, { k: N.stories, v: d.items.length }] : cells} class="nd-tb" />
        </div>
      </header>
      <div class="nd-notes">
        <Callout n="A" tone="ink" title={N.ruleKey} lead="nd-rule" as="h3"><p>{brandify(D.method)}</p></Callout>
        <Callout n="B" tone="ink" title={N.wordsKey} lead="nd-words" as="h3"><p>{brandify(N.wordsText)}</p></Callout>
      </div>
      <ol class="nd-list">{d.items.map((s, i) => <Story s={s} first={i === 0} />)}</ol>
      <p class="nd-foot">
        <a class="np-more" href={N.methodHref}>{N.methodLink}<span aria-hidden="true"> →</span></a>
        {archiveLink && <a class="np-more" href="/news/digest/">{D.archive}<span aria-hidden="true"> →</span></a>}
      </p>
    </section>
  );
}

/** The news page's main daily feed while no articles are published: the latest approved day, or the empty state. */
export function DigestFeed({ preview = null, initial = null }) {
  // `initial`: the approved day as the API served it at build time, so the page reads without JavaScript; refreshed in the browser.
  const [d, setD] = useState(preview ?? initial ?? undefined);
  useEffect(() => { if (preview || !apiEnabled) return; getJson('/v1/news/digest').then((r) => { if (r.ok && r.data?.items?.length) setD(r.data); else if (r.ok || !initial) setD(null); }); }, []);
  if (d === undefined) return apiEnabled ? <div class="np-skeleton" aria-busy="true"><span class="visually-hidden">{U.loading}</span></div> : <Empty />;
  if (!d) return <Empty />;
  const today = d.day === new Date().toISOString().slice(0, 10);
  return <DigestDay d={d} heading={today ? D.title : D.titleDay} preview={!!preview} />;
}

/** /news/digest/: the list of days, or one day (?day=YYYY-MM-DD). */
export function DigestArchive() {
  const [day, setDay] = useState(null);
  const [days, setDays] = useState(undefined);
  const [one, setOne] = useState(undefined);
  useEffect(() => {
    const q = new URLSearchParams(location.search).get('day');
    const ok = q && /^\d{4}-\d{2}-\d{2}$/.test(q) ? q : null;
    setDay(ok);
    if (!apiEnabled) { setDays(null); return; }
    getJson('/v1/news/digests').then((r) => setDays(r.ok ? r.data.items : null));
    if (ok) getJson(`/v1/news/digest?day=${ok}`).then((r) => setOne(r.ok && r.data?.items?.length ? r.data : null));
  }, []);
  return (
    <div class="nd-archive">
      {day && (one === undefined ? <div class="np-skeleton" aria-busy="true" /> : one ? <DigestDay d={one} heading={D.titleDay} archiveLink={false} /> : <p class="np-empty__title">{D.archiveNone}</p>)}
      {days === undefined ? (!day && <div class="np-skeleton" aria-busy="true" />)
        : !days?.length ? (!day && <div class="np-empty"><p class="np-empty__title">{days === null && apiEnabled ? U.offline : D.archiveNone}</p><EmptyNext only={['hub', 'news']} /></div>)
        : (
          <section class="nd-days" aria-label={D.archiveTitle}>
            <ol>{days.map((x) => (
              <li><a href={`/news/digest/?day=${x.day}`} aria-current={x.day === day ? 'page' : undefined}>
                <time datetime={x.day}>{longDate(`${x.day}T12:00:00Z`)}</time><span class="nd-days__lead">{x.lead}</span><span class="nd-days__n">{x.items}</span>
              </a></li>
            ))}</ol>
          </section>
        )}
    </div>
  );
}
