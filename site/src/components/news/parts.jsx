// Building blocks shared by every AIPolicy News view: responsive picture, typographic cover, meta line, story cards.
import U from '../../content/news/ui.json';
import X from '../../content/news/news-publications.json';
import { brandify } from '../Brand.jsx';
import { pictureSources, articleHref, sectionHref, categoryName, when, placeLine } from '../../lib/news.js';

/** An approved image: AVIF/WebP/JPEG in every stored width; space reserved by aspect ratio (no layout shift). */
export function Picture({ img, sizes = '100vw', eager = false, ratio, className = '' }) {
  const p = pictureSources(img, sizes);
  const ar = ratio ?? (img.width && img.height ? `${img.width} / ${img.height}` : '3 / 2');
  return (
    <picture class={`np-pic ${className}`} style={{ aspectRatio: ar }}>
      {p.sources.map((s) => <source type={s.type} srcset={s.srcset} sizes={s.sizes} />)}
      <img src={p.src} srcset={p.srcset} sizes={sizes} alt={img.alt || ''} width={img.width} height={img.height}
        loading={eager ? 'eager' : 'lazy'} decoding="async" fetchpriority={eager ? 'high' : undefined} referrerpolicy="no-referrer" />
    </picture>
  );
}

// One quiet motif per section, drawn in ink on paper: the cover reads as a design, never as a missing photo.
const MOTIF = {
  policy: (<g>{[0, 1, 2, 3, 4, 5, 6, 7].map((i) => <line x1={40 + i * 40} y1="30" x2={40 + i * 40} y2="170" />)}<line x1="20" y1="100" x2="380" y2="100" /></g>),
  politics: (<g><circle cx="300" cy="100" r="78" /><ellipse cx="300" cy="100" rx="34" ry="78" /><ellipse cx="300" cy="100" rx="64" ry="78" /><line x1="222" y1="100" x2="378" y2="100" /><line x1="230" y1="62" x2="370" y2="62" /><line x1="230" y1="138" x2="370" y2="138" /></g>),
  technology: (<g>{Array.from({ length: 9 }, (_, r) => Array.from({ length: 18 }, (_, c) => <circle cx={30 + c * 20} cy={20 + r * 20} r={(r + c) % 5 === 0 ? 3 : 1.3} />))}</g>),
  research: (<g>{[30, 55, 80, 105, 130, 155].map((r) => <circle cx="330" cy="170" r={r} />)}</g>),
  business: (<g>{[40, 70, 60, 95, 85, 120, 140].map((h, i) => <rect x={60 + i * 42} y={170 - h} width="22" height={h} />)}</g>),
  society: (<g>{Array.from({ length: 6 }, (_, r) => Array.from({ length: 14 }, (_, c) => <circle cx={40 + c * 24 + (r % 2) * 12} cy={30 + r * 26} r="6" />))}</g>),
  safety: (<g>{Array.from({ length: 22 }, (_, i) => <line x1={i * 22 - 160} y1="190" x2={i * 22 + 20} y2="10" />)}</g>),
};
/** Shown when an article has no image we may use. */
export function Cover({ category, label, ratio = '3 / 2', compact = false }) {
  const slug = category?.slug ?? 'policy';
  return (
    <div class={`np-cover np-cover--${slug}${compact ? ' np-cover--compact' : ''}`} style={{ aspectRatio: ratio }} role="img" aria-label={`${U.article.coverLabel}: ${categoryName(slug, category?.name)}`}>
      <svg class="np-cover__motif" viewBox="0 0 400 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.2">{MOTIF[slug] ?? MOTIF.policy}</svg>
      <span class="np-cover__kicker">{brandify(U.name)}</span>
      <span class="np-cover__name">{label ?? categoryName(slug, category?.name)}</span>
    </div>
  );
}
const Visual = ({ item, sizes, eager, ratio, compact }) =>
  item.image ? <Picture img={item.image} sizes={sizes} eager={eager} ratio={ratio} /> : <Cover category={item.category} ratio={ratio} compact={compact} />;

/** Design preview only (lib/news-design-preview.js, never production): the label of a sample article or of a page of samples. */
export const SampleBanner = ({ text, article = false }) => text ? <p class={`np-sample${article ? ' np-sample--article' : ''}`} role="note" data-news-design-preview>{text}</p> : null;
const SampleTag = ({ item }) => item.designPreview ? <span class="np-sample-tag" data-news-design-preview>{item.bannerShort}</span> : null;

const Kicker = ({ item, link = true }) => item.category ? (
  link ? <a class="np-kicker" href={sectionHref(item.category.slug)}>{categoryName(item.category.slug, item.category.name)}</a>
    : <span class="np-kicker">{categoryName(item.category.slug, item.category.name)}</span>) : null;

export function Meta({ item, now, showSource = true }) {
  const place = placeLine(item.countries);
  return (
    <p class="np-meta">
      <SampleTag item={item} />
      <time datetime={item.publishedAt}>{when(item.publishedAt, now)}</time>
      {place && <><span aria-hidden="true"> · </span><span>{place}</span></>}
      {showSource && item.source && <><span aria-hidden="true"> · </span><span>{U.via} {item.source}{item.sourcesCount > 1 ? ` +${item.sourcesCount - 1}` : ''}</span></>}
    </p>
  );
}

/** Story cards. Variants give the page its hierarchy: lead, feature, standard, compact, row (latest feed). */
export function Card({ item, variant = 'standard', now, eager = false }) {
  const href = articleHref(item.slug);
  if (variant === 'lead') return (
    <article class={`np-lead${item.image ? '' : ' np-lead--text'}`}>
      {/* Without a licensed photo the lead is text-led: a slim section band, the headline above the fold. */}
      <a class="np-lead__visual" href={href} tabIndex={-1} aria-hidden="true"><Visual item={item} sizes="(min-width: 980px) 58vw, 100vw" eager ratio={item.image ? '16 / 10' : '24 / 5'} compact={!item.image} /></a>
      <div class="np-lead__text">
        {item.breaking && <span class="np-flag">{U.breaking}</span>}
        <Kicker item={item} />
        <h2 class="np-lead__title"><a href={href}>{item.headline}</a></h2>
        {item.subtitle && <p class="np-lead__dek">{item.subtitle}</p>}
        {item.excerpt && <p class="np-lead__excerpt">{item.excerpt}</p>}
        <Meta item={item} now={now} />
        <a class="np-more" href={href}>{U.readMore}<span aria-hidden="true"> →</span></a>
      </div>
    </article>
  );
  if (variant === 'feature') return (
    <article class={`np-card np-card--feature${item.image ? '' : ' np-card--noimage'}`}>
      {item.image && <a href={href} tabIndex={-1} aria-hidden="true"><Visual item={item} sizes="(min-width: 980px) 33vw, 100vw" ratio="3 / 2" /></a>}
      <Kicker item={item} />
      <h3 class="np-card__title np-card__title--lg"><a href={href}>{item.headline}</a></h3>
      {item.subtitle && <p class="np-card__dek">{item.subtitle}</p>}
      <Meta item={item} now={now} />
    </article>
  );
  if (variant === 'compact') return (
    <article class="np-card np-card--compact">
      <Kicker item={item} />
      <h3 class="np-card__title"><a href={href}>{item.headline}</a></h3>
      <Meta item={item} now={now} showSource={false} />
    </article>
  );
  if (variant === 'row') return (
    <article class="np-row">
      <time class="np-row__time" datetime={item.publishedAt}>{when(item.publishedAt, now)}</time>
      <div class="np-row__body">
        <Kicker item={item} />
        <h3 class="np-row__title"><a href={href}>{item.headline}</a></h3>
        {item.subtitle && <p class="np-row__dek">{item.subtitle}</p>}
        <p class="np-meta"><SampleTag item={item} />{placeLine(item.countries)}{item.source ? `${placeLine(item.countries) ? ' · ' : ''}${U.via} ${item.source}` : ''}{` · ${item.readingMinutes} ${U.minRead}`}</p>
      </div>
      {item.image && <a class="np-row__thumb" href={href} tabIndex={-1} aria-hidden="true"><Picture img={item.image} sizes="160px" ratio="3 / 2" /></a>}
    </article>
  );
  return (
    <article class="np-card">
      <Kicker item={item} />
      <h3 class="np-card__title"><a href={href}>{item.headline}</a></h3>
      {item.subtitle && <p class="np-card__dek">{item.subtitle}</p>}
      <Meta item={item} now={now} />
    </article>
  );
}

/** Where to go instead when there is nothing here yet (usability review, fix 10): the day's top AI stories and the
 *  Intelligence Hub's global developments, both live pages. `only` limits the links (e.g. ['hub'] on the digest page). */
export const EmptyNext = ({ only = ['digest', 'hub'] }) => {
  const N = X.next;
  const links = only.map((k) => [N[k], N[`${k}Href`]]).filter(([t, h]) => t && h);
  return <p class="np-next">{N.title} {links.map(([t, h], i) => <>{i ? ' · ' : ''}<a href={h}>{brandify(t)}</a></>)}</p>;
};
export const Empty = ({ title = U.empty, note = U.emptyNote, next = true }) => (
  <div class="np-empty"><p class="np-empty__title">{title}</p>{note && <p class="np-empty__note">{brandify(note)}</p>}{next && <EmptyNext />}</div>
);
export const Failed = ({ onRetry }) => (
  <div class="np-empty" role="alert"><p class="np-empty__title">{U.offline}</p>{onRetry && <button type="button" class="np-btn" onClick={onRetry}>{U.retry}</button>}</div>
);

// App News (owner, 2 Dec 2026: "smaller, with the option to open one when needed"): one compact row per story, the
// section and the headline; a tap opens the summary and the link to the article in place.
export function Fold({ item, now }) {
  const href = articleHref(item.slug);
  return (
    <details class="np-fold">
      <summary><Kicker item={item} link={false} /><span class="np-fold__h">{item.headline}</span><span class="np-fold__go" aria-hidden="true">+</span></summary>
      <div class="np-fold__body">
        {(item.subtitle || item.excerpt) && <p>{item.subtitle || item.excerpt}</p>}
        <Meta item={item} now={now} />
        <a class="np-more" href={href}>{U.readMore}<span aria-hidden="true"> →</span></a>
      </div>
    </details>
  );
}

// App News, a news-app front page (owner, 2 Dec 2026: "mini news formats, with pictures … as if I would open CNN or
// BBC"): the lead story with its picture across the screen, then one row per story, a picture on the left and the
// section, headline and time on the right. The whole card opens the article.
export function AppLead({ item, now }) {
  const href = articleHref(item.slug);
  return (
    <a class="nx-lead" href={href}>
      <span class="nx-lead__pic"><Visual item={item} sizes="100vw" eager ratio="16 / 9" /></span>
      <span class="nx-lead__text">
        <Kicker item={item} link={false} />
        <span class="nx-lead__h">{item.headline}</span>
        {item.subtitle && <span class="nx-lead__dek">{item.subtitle}</span>}
        <Meta item={item} now={now} />
      </span>
    </a>
  );
}
export function AppRow({ item, now }) {
  const href = articleHref(item.slug);
  return (
    <a class="nx-row" href={href}>
      <span class="nx-row__pic"><Visual item={item} sizes="120px" ratio="1 / 1" compact /></span>
      <span class="nx-row__text">
        <Kicker item={item} link={false} />
        <span class="nx-row__h">{item.headline}</span>
        <Meta item={item} now={now} showSource={false} />
      </span>
    </a>
  );
}
