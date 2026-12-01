// The Publications front page (/publications/) and the "From our publications" rail of the news page (owner request of
// 1 Dec 2026: one arm, two front pages, one switch). Everything comes from the public API, published material only:
//   GET /v1/newsletter/editions        issues of aipolicy monthly already sent (and the aipolicy Weekly editions before it)
//   GET /v1/newsletter/editions/:n     one issue, for the contents of the latest cover
//   GET /v1/research/outputs           the Research library (reports and briefs released for publication)
//   GET /v1/news, /v1/news/digest      the latest news headlines (articles; else the approved daily top stories)
// Issue "covers" are typographic: the mark, the month, the number and the issue's own headlines. No invented images.
// Empty and offline states say so (approved archive wording, content/weekly/ui.json); nothing is faked.
// Wording: content/arms/publications.json and content/news/news-publications.json (DRAFT).
import { on } from '../../lib/features.js';
import { useEffect, useState } from 'preact/hooks';
import NU from '../../content/news/ui.json';
import W from '../../content/weekly/ui.json';
import P from '../../content/arms/publications.json';
import X from '../../content/news/news-publications.json';
import LIB from '../../content/research/library-ui.json';
import { getJson, apiEnabled, articleHref, longDate } from '../../lib/news.js';
import { API_BASE } from '../../lib/api.js';
import { brandify } from '../Brand.jsx';
import NewsSignup from '../news/NewsSignup.jsx';
import { EmptyNext } from '../news/parts.jsx';

function useGet(path) {
  const [r, set] = useState({ state: apiEnabled && path ? 'loading' : 'offline', data: null });
  useEffect(() => {
    if (!apiEnabled || !path) return;
    getJson(path).then((x) => set(x.ok ? { state: 'ok', data: x.data } : { state: 'failed', data: null }));
  }, [path]);
  return r;
}
async function research(path) {
  try { const r = await fetch(`${API_BASE}/v1/research${path}`, { credentials: 'omit', referrerPolicy: 'no-referrer' }); return r.ok ? await r.json() : null; } catch { return null; }
}

const fmtMonth = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const fmtShort = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
/** The month an issue reports on (its period), or for an aipolicy Weekly edition the first day of its week. */
export const issueWhen = (e) => {
  if (!e?.periodStart) return '';
  const d = new Date(`${e.periodStart}T00:00:00Z`);
  return e.cadence === 'weekly' ? fmtShort.format(d) : fmtMonth.format(d);
};
const issueHref = (e) => `/newsletter/edition/?n=${e.number}`;
const isWeekly = (e) => e?.cadence === 'weekly';

/** The aipolicy mark of the app icon (ink square, the letter a, the red diamond), drawn, not an image. */
export const Mark = ({ size = 28 }) => (
  <svg class="pc-mark" viewBox="0 0 64 64" width={size} height={size} aria-hidden="true" focusable="false">
    <rect width="64" height="64" rx="14" fill="#161A22" />
    <text x="31" y="44" font-family="Sora, sans-serif" font-weight="800" font-size="32" fill="#F6F3EC" text-anchor="middle" letter-spacing="-1">a</text>
    <rect x="38.5" y="15.5" width="8" height="8" fill="#B23B2E" transform="rotate(45 42.5 19.5)" />
  </svg>
);

/** A typographic issue cover. size: lg (the latest issue), md (the archive), sm (the news page's rail). */
export function Cover({ e, lines = [], size = 'md', link = true }) {
  // The large cover prints the issue's own other headlines (the issue title stands next to it, so it is not printed twice);
  // the small and archive covers print the issue title.
  const head = (size === 'lg' && lines.length ? lines : [e.headline]).filter(Boolean).slice(0, size === 'lg' ? 3 : 1);
  const body = (
    <>
      <span class="pc-cover__top"><Mark size={size === 'sm' ? 20 : 26} /><span class="pc-cover__name">{brandify('aipolicy')} <b>{isWeekly(e) ? 'weekly' : P.issue.mark}</b></span></span>
      <span class="pc-cover__rule" aria-hidden="true" />
      <span class="pc-cover__when">{issueWhen(e)}</span>
      <span class="pc-cover__no">{W.edition}&nbsp;{e.number}</span>
      <span class="pc-cover__lines">{head.map((t, i) => <span class={`pc-cover__line${i ? ' pc-cover__line--sub' : ''}`}>{t}</span>)}</span>
    </>
  );
  return link
    ? <a class={`pc-cover pc-cover--${size}`} href={issueHref(e)} aria-label={`${isWeekly(e) ? W.weeklyTitle : X.rail.issue}, ${W.edition} ${e.number}, ${issueWhen(e)}: ${e.headline}`}>{body}</a>
    : <div class={`pc-cover pc-cover--${size}`}>{body}</div>;
}

/** The cover space when no issue has been sent yet: a blank cover (the text beside it says so); nothing is invented. */
function EmptyCover() {
  return (
    <div class="pc-cover pc-cover--lg pc-cover--empty" aria-hidden="true">
      <span class="pc-cover__top"><Mark size={26} /><span class="pc-cover__name">{brandify('aipolicy')} <b>{P.issue.mark}</b></span></span>
      <span class="pc-cover__rule" aria-hidden="true" />
    </div>
  );
}

/** The latest issue's own section titles and lead lines, from the issue itself. */
function useIssue(n) {
  const [c, set] = useState(null);
  useEffect(() => { if (n && apiEnabled) getJson(`/v1/newsletter/editions/${n}`).then((r) => r.ok && set(r.data?.content ?? null)); }, [n]);
  return c;
}
const contentsOf = (c) => [...(c?.sections ?? []).map((s) => s.title), ...(c?.datasets ?? []).filter((d) => d.items?.length).map((d) => d.title)].filter(Boolean).slice(0, 7);
const linesOf = (c) => [...(c?.news ?? []).map((n) => n.headline), ...(c?.sections ?? []).flatMap((s) => (s.items ?? []).map((i) => i.heading))].filter(Boolean).slice(0, 3);

/** (a) the latest issue as a large cover with its contents, and (b) the earlier issues as a grid of covers. */
export function Issues() {
  // aipolicy monthly is sent by e-mail: its issues appear once the sign-up operates (content/features.json monthlySignup).
  if (!on('monthlySignup')) return null;
  return <IssuesLive />;
}
function IssuesLive() {
  const s = useGet('/v1/newsletter/editions');
  const items = s.data?.items ?? [];
  const latest = items[0];
  const content = useIssue(latest?.number);
  const contents = contentsOf(content);
  return (<>
    <section class="pc-issue" aria-labelledby="pc-issue-h" data-latest-edition={latest ? latest.number : ''}>
      <h2 class="pc-h2" id="pc-issue-h">{P.issue.kicker}</h2>
      <div class="pc-issue__grid">
        <div class="pc-issue__cover">
          {latest ? <Cover e={latest} lines={linesOf(content)} size="lg" /> : <EmptyCover />}
        </div>
        <div class="pc-issue__body">
          {s.state === 'loading' ? <p class="pc-muted" aria-busy="true">{W.loading}</p>
            : s.state === 'offline' ? <p class="pc-muted">{W.archiveOffline}</p>
            : s.state === 'failed' ? <p class="pc-muted" role="alert">{W.archiveFailed}</p>
            : latest ? (<>
                <p class="pc-issue__meta">{isWeekly(latest) ? brandify(W.weeklyTitle) : brandify(W.archiveTitle)} · {W.edition} {latest.number} · {issueWhen(latest)}</p>
                <h3 class="pc-issue__title"><a href={issueHref(latest)}>{latest.headline}</a></h3>
                {latest.summary && <p class="pc-issue__summary">{latest.summary}</p>}
                {contents.length > 0 && <>
                  <h4 class="pc-h4">{P.issue.contents}</h4>
                  <ol class="pc-contents">{contents.map((t) => <li>{t}</li>)}</ol>
                </>}
                <p class="pc-actions">
                  <a class="pc-btn pc-btn--ink" href={issueHref(latest)}>{P.issue.read}</a>
                  {latest.pdf && <a class="pc-btn" href={latest.pdf} target="_blank" rel="noopener">{P.issue.pdf}</a>}
                </p>
              </>)
            : (<>
                <p class="pc-issue__title">{W.archiveEmpty}</p>
                <p class="pc-muted">{brandify(W.archiveEmptyNote)}</p>
                <EmptyNext only={['digest', 'hub']} />
              </>)}
          <div class="pc-subscribe" id="subscribe">
            <p class="pc-subscribe__k">{brandify(P.issue.subscribe)}</p>
            <NewsSignup compact />
            <p class="pc-muted pc-subscribe__free">{P.issue.free}</p>
          </div>
        </div>
      </div>
    </section>
    {items.length > 1 && (
      <section class="pc-archive" aria-labelledby="pc-archive-h">
        <div class="pc-head"><h2 class="pc-h2" id="pc-archive-h">{P.archive.title}</h2><a class="pc-more" href="/newsletter/">{W.allEditions} <span aria-hidden="true">→</span></a></div>
        <ol class="pc-archive__grid" aria-label={P.archive.label}>
          {items.slice(1, 13).map((e) => <li><Cover e={e} /></li>)}
        </ol>
      </section>
    )}
  </>);
}

/** (e) A slim strip of the three latest headlines, each leading to the news page. Articles first; while none is
 *  published, the approved daily top stories (their publishers' headlines); otherwise the news page's own empty state. */
export function LatestStrip() {
  const a = useGet('/v1/news?limit=3');
  const articles = a.data?.items ?? [];
  const d = useGet(a.state === 'ok' && !articles.length ? '/v1/news/digest' : null);
  const digest = d.data?.items ?? [];
  const list = articles.length ? articles.slice(0, 3).map((x) => ({ text: x.headline, href: articleHref(x.slug), when: x.publishedAt ?? x.published_at }))
    : digest.slice(0, 3).map((x) => ({ text: x.headline, href: '/news/', when: x.publishedAt, by: x.source }));
  return (
    <section class="pc-strip" aria-labelledby="pc-strip-h">
      <h2 class="pc-strip__k" id="pc-strip-h"><a href="/news/">{P.latestNews.title}</a></h2>
      {a.state === 'loading' || (a.state === 'ok' && !articles.length && d.state === 'loading') ? <p class="pc-strip__empty" aria-busy="true">{NU.loading}</p>
        : list.length ? <ul class="pc-strip__list">{list.map((x) => <li><a href={x.href}>{x.text}</a><span class="pc-strip__when">{x.by ? `${x.by} · ` : ''}{longDate(x.when)}</span></li>)}</ul>
        : <p class="pc-strip__empty">{a.state === 'ok' ? NU.empty : NU.offline}</p>}
      <a class="pc-strip__all" href="/news/">{P.latestNews.all} <span aria-hidden="true">→</span></a>
    </section>
  );
}

const REPORT_KINDS = ['report', 'publication', 'working_paper', 'methodology', 'finding'];
/** "From our publications", the narrow rail of the news page: the latest issue as a small cover and the latest report or brief. */
export function PubRail() {
  const monthly = on('monthlySignup');
  const s = useGet(monthly ? '/v1/newsletter/editions' : null);
  const e = s.data?.items?.[0];
  const [rep, setRep] = useState(apiEnabled ? undefined : null);
  useEffect(() => { if (apiEnabled) research('/outputs?limit=10').then((d) => setRep((d?.items ?? []).find((o) => REPORT_KINDS.includes(o.kind)) ?? null)); }, []);
  const R = X.rail;
  return (
    <aside class="pc-rail" aria-labelledby="pc-rail-h">
      <h2 class="pc-rail__h" id="pc-rail-h"><a href="/publications/">{R.title}</a></h2>
      {monthly && <div class="pc-rail__issue">
        {e ? (<>
          <Cover e={e} size="sm" />
          <div class="pc-rail__text">
            <p class="pc-rail__k">{brandify(isWeekly(e) ? W.weeklyTitle : R.issue)} · {issueWhen(e)}</p>
            <p class="pc-rail__t"><a href={issueHref(e)}>{e.headline}</a></p>
            <a class="pc-rail__read" href={issueHref(e)}>{R.read} <span aria-hidden="true">→</span></a>
          </div>
        </>) : (
          <div class="pc-rail__text">
            <p class="pc-rail__k">{brandify(R.issue)}</p>
            <p class="pc-muted">{s.state === 'loading' ? W.loading : s.state === 'ok' ? R.issueNone : s.state === 'failed' ? W.archiveFailed : W.archiveOffline}</p>
            {s.state === 'ok' && <EmptyNext only={['hub']} />}
          </div>
        )}
      </div>}
      {/* Only what exists is shown (design pass, part 4): without a published report or brief the block is left out. */}
      {rep !== null && <div class="pc-rail__report">
        <p class="pc-rail__k">{R.report}</p>
        {rep === undefined ? <p class="pc-muted" aria-busy="true">{NU.loading}</p>
          : rep ? (<>
              <p class="pc-rail__t"><a href={`/research/output/?slug=${encodeURIComponent(rep.slug)}`}>{rep.title}</a></p>
              <p class="pc-muted">{[LIB.common?.kinds?.[rep.kind] ?? rep.kind, rep.institution ?? rep.publisher, rep.publishedOn ? longDate(rep.publishedOn) : null].filter(Boolean).join(' · ')}</p>
            </>)
          : null}
      </div>}
      <a class="pc-rail__all" href="/publications/">{R.all} <span aria-hidden="true">→</span></a>
    </aside>
  );
}
