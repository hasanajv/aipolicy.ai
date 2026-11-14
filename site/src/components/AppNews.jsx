// App "AI News" tab: a call to take part in experiments, then the AI Policy News feed
// (same component and source as the website newsroom).
import N from '../content/newsroom.json';
import NewsFeed from './NewsFeed.jsx';
import '../styles/app-home.css';

export default function AppNews({ title }) {
  const X = N.experiment;
  return (
    <div class="ah">
      <section class="ah-hero">
        <h1 class="ah-title ah-title--page">{title}</h1>
        {X.launched && <a class="ax-card" href={X.href}>
          <span class="ax-card__orbs" aria-hidden="true"><i></i><i></i><i></i></span>
          <span class="ax-card__eyebrow">{X.eyebrow}</span>
          <span class="ax-card__title">{X.title}</span>
          <span class="ax-card__body">{X.body}</span>
          <span class="ax-card__cta">{X.cta}<span aria-hidden="true"> →</span></span>
        </a>}
      </section>
      <section class="ah-section ah-section--tight">
        <p class="ah-eyebrow"><span class="ah-dot" aria-hidden="true"></span>{N.eyebrow}</p>
        <h2 class="ah-h2">{N.title}</h2>
        <NewsFeed variant="app" limit={15} />
      </section>
    </div>
  );
}
