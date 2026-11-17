// One research output in a list: the library listing and "Related research" on an output's page.
import { T, outputHref, fmtDate, kindLabel, peerLabel } from './lib.js';

const C = T.common;

export function ReviewBadge({ status }) {
  const label = peerLabel(status);
  return label ? <span class={`rl-badge${status === 'peer_reviewed' ? ' rl-badge--reviewed' : ''}`}>{label}</span> : null;
}

export default function OutputCard({ o, heading: H = 'h2' }) {
  const by = o.authors ?? o.institution;
  const source = [o.authors ? o.institution : null, o.publisher].filter(Boolean).join(' · ');
  return (
    <li class="rl-card">
      <p class="rl-card__top"><span class="rl-kind">{kindLabel(o.kind)}</span><ReviewBadge status={o.peerReview} /></p>
      <H class="rl-card__title"><a href={outputHref(o.slug)}>{o.title}</a></H>
      {by && <p class="rl-card__by">{by}</p>}
      {o.excerpt && <p class="rl-card__text">{o.excerptIsAiSummary && <span class="rl-ai-tag">{C.aiSummaryTag}</span>}{o.excerpt}</p>}
      <p class="rl-card__meta">
        <span>{o.publishedOn ? <time datetime={o.publishedOn}>{fmtDate(o.publishedOn)}</time> : C.undated}</span>
        {source && <span>{source}</span>}
      </p>
    </li>
  );
}
