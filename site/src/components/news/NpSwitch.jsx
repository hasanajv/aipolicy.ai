// The shared masthead of the News & Publications arm (owner request of 1 Dec 2026: "one arm, two front pages, one
// switch"): "aipolicy News & Publications" and a segmented switch News | Publications. Links, not tabs: each half is a
// page of its own, reachable by keyboard; the current page is marked with aria-current ("page" on the front page itself,
// "true" on the pages under it). Rendered statically by NpSwitch.astro on the website and by AppNews in the app.
// Wording: content/news/news-publications.json (DRAFT).
import X from '../../content/news/news-publications.json';
import { brandify } from '../Brand.jsx';

export default function NpSwitch({ current, exact = true, app = false }) {
  const M = X.masthead;
  const items = [['news', app ? '/app/news/' : '/news/', M.news], ['publications', '/publications/', M.publications]];
  return (
    <nav class={`npx${app ? ' npx--app' : ''}`} aria-label={M.label} data-npx>
      <div class="npx__in">
        <p class="npx__title" aria-hidden="true">{brandify(M.brand)} <span>{M.title}</span></p>
        <ul class="npx__switch" aria-label={M.switchLabel}>
          {items.map(([id, href, label]) => (
            <li><a href={href} class="npx__seg" aria-current={current === id ? (exact ? 'page' : 'true') : undefined}>{label}</a></li>
          ))}
        </ul>
      </div>
    </nav>
  );
}
