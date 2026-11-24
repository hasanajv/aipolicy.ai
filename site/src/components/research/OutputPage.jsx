// One research output (/research/output/?slug=…), from /v1/research/outputs/:slug. What the authors wrote (abstract,
// findings, publication details) is kept apart from an AI-assisted summary, which sits in its own labelled box.
// Fields the record does not have are simply not shown: nothing is filled in.
import { useEffect, useState } from 'preact/hooks';
import { T, LIBRARY, useApi, fmtDate, kindLabel, peerLabel, topicLabel, libraryHref, safeUrl, doiUrl } from './lib.js';
import OutputCard, { ReviewBadge } from './OutputCard.jsx';

const O = T.output, C = T.common;
const lines = (s) => String(s ?? '').split(/\n+/).map((x) => x.replace(/^\s*[-•*]\s*/, '').trim()).filter(Boolean);
const Paras = ({ text }) => String(text).split(/\n{2,}/).map((p) => <p>{p}</p>);

export default function OutputPage({ slug: given = null, initial = null } = {}) {
  // A static output page (WP-5) gives the slug and the output taken at build time; the template reads ?slug=.
  const [slug, setSlug] = useState(given);
  useEffect(() => { if (!given) setSlug(new URLSearchParams(location.search).get('slug') ?? ''); }, []);
  const valid = /^[a-z0-9-]{1,120}$/.test(slug ?? '');
  const s = useApi(valid ? `/outputs/${slug}` : null, initial);
  const o = s.data?.output;
  useEffect(() => { if (o) document.title = `${o.title} — ${O.titleSuffix}`; }, [o]);

  const back = <p class="rl-back"><a href={LIBRARY}>← {O.back}</a></p>;
  if (slug === null || (s.loading && !s.data)) return <div>{back}<p class="rl-muted" role="status">{C.loading}</p></div>;
  if (!valid || s.error === 404) return <div>{back}<div class="rl-empty"><p class="rl-empty__lead">{O.notFound}</p><p><a href={LIBRARY}>{O.notFoundLink}</a></p></div></div>;
  if (s.error === 'offline') return <div>{back}<p class="rl-note">{C.offline}</p></div>;
  if (s.error || !o) return <div>{back}<p class="rl-note" role="alert">{C.error}</p></div>;

  const url = safeUrl(o.url), doi = doiUrl(o.doi), findings = lines(o.keyFindings), review = peerLabel(o.peerReview);
  const related = s.data.relatedResearch ?? [], records = s.data.relatedRecords ?? [];
  return (
    <article class="rl-out">
      {back}
      <header class="rl-out__head">
        <p class="rl-card__top"><span class="rl-kind">{kindLabel(o.kind)}</span><ReviewBadge status={o.peerReview} /></p>
        <h1 class="rl-out__title">{o.title}</h1>
        {o.authors && <p class="rl-out__authors"><span class="visually-hidden">{O.authors}: </span>{o.authors}</p>}
        {!o.authors && o.institution && <p class="rl-out__authors">{o.institution}</p>}
      </header>

      {o.correctionNote && <aside class="rl-correction" aria-label={O.correction}><h2>{O.correction}</h2><Paras text={o.correctionNote} /></aside>}

      <div class="rl-out__grid">
        <div class="rl-out__main">
          {o.abstract && <section><h2 class="rl-h2">{O.abstract}</h2><div class="rl-prose"><Paras text={o.abstract} /></div></section>}
          {!!findings.length && <section><h2 class="rl-h2">{O.findings}</h2>{findings.length > 1 ? <ul class="rl-findings">{findings.map((x) => <li>{x}</li>)}</ul> : <div class="rl-prose"><p>{findings[0]}</p></div>}</section>}
          {o.summary && (o.summaryIsAiAssisted
            ? <aside class="rl-ai" aria-labelledby="rl-ai-h"><h2 id="rl-ai-h" class="rl-ai__title">{O.aiTitle}</h2><div class="rl-prose"><Paras text={o.summary} /></div><p class="rl-ai__note">{O.aiNote}</p></aside>
            : <section><h2 class="rl-h2">{O.summary}</h2><div class="rl-prose"><Paras text={o.summary} /></div></section>)}
          {(url || doi) && <p class="rl-actions">
            {url && <a class="rl-btn" href={url} target="_blank" rel="noopener noreferrer">{O.original} ↗</a>}
            {doi && <a class="rl-btn rl-btn--ghost" href={doi} target="_blank" rel="noopener noreferrer">{O.doiLink} ↗</a>}
            <span class="rl-actions__note">{O.externalNote}</span>
          </p>}
        </div>

        <aside class="rl-out__side" aria-label={O.info}>
          <h2 class="rl-h3">{O.info}</h2>
          <dl class="rl-facts">
            <div><dt>{O.type}</dt><dd>{kindLabel(o.kind)}</dd></div>
            {review && <div><dt>{O.reviewStatus}</dt><dd>{review}</dd></div>}
            {o.publishedOn && <div><dt>{O.published}</dt><dd><time datetime={o.publishedOn}>{fmtDate(o.publishedOn)}</time></dd></div>}
            {o.authors && <div><dt>{O.authors}</dt><dd>{o.authors}</dd></div>}
            {o.institution && <div><dt>{O.institution}</dt><dd>{o.institution}</dd></div>}
            {o.publisher && <div><dt>{O.publisher}</dt><dd>{o.publisher}</dd></div>}
            {o.doi && <div><dt>{O.doi}</dt><dd>{doi ? <a href={doi} target="_blank" rel="noopener noreferrer">{o.doi}</a> : o.doi}</dd></div>}
          </dl>
          {!!o.topics.length && <><h2 class="rl-h3">{O.topics}</h2><ul class="rl-tags">{o.topics.map((t) => <li><a href={libraryHref({ topic: t })}>{topicLabel(t)}</a></li>)}</ul></>}
          {!!o.countries.length && <><h2 class="rl-h3">{O.countries}</h2><ul class="rl-tags">{o.countries.map((c) => <li><a href={libraryHref({ country: c.code })}>{c.name}</a></li>)}</ul></>}
        </aside>
      </div>

      {!!records.length && <section class="rl-related">
        <h2 class="rl-h2">{O.relatedRecords}</h2>
        <p class="rl-muted">{O.relatedRecordsNote}</p>
        <ul class="rl-records">{records.map((r) => <li>
          <a href={r.path}>{r.title}</a>
          <span>{[O.recordKinds[r.kind] ?? r.kind, r.countryName ?? (r.country ? r.country : O.international)].filter(Boolean).join(' · ')}</span>
          {r.institution && <span>{O.institutionLabel}: <a href={r.institution.path}>{r.institution.name}</a></span>}
        </li>)}</ul>
      </section>}

      {!!related.length && <section class="rl-related">
        <h2 class="rl-h2">{O.relatedResearch}</h2>
        <ul class="rl-list">{related.map((x) => <OutputCard key={x.slug} o={x} heading="h3" />)}</ul>
      </section>}
    </article>
  );
}
