// App home: the website home's story, made for the phone (UX review and parity pass, 2 Dec 2026). Same sections in the
// same order as components/HomePage.jsx, minus the film (no film in the app, by design) and the large drawing (linked):
//   hero (the line, the two buttons) · Four arms, one record (each arm with its three links and "All …") ·
//   See how aipolicy is built (About's drawing) · Why aipolicy (four things you can check) · Start here (six doors) ·
//   Advisory.
// Every word is the website's own (content/home.json and content/home-design.json); no new wording. A link to a page of
// a feature that is off is left out (lib/features.js), as on the website.
// Earlier (1 Dec 2026) the app home had only a kinetic title, a stat strip and four tiles; the animated "engine" ticker
// was removed on 1 Dec 2026 (usability review, fix 5) and stays off.
import home from '../content/home.json';
import nav from '../content/navigation.json';   // "Ask aipolicy": the website header's red button, in the app's hero
import H from '../content/home-design.json';
import { hiddenHref } from '../lib/features.js';
import '../styles/app-home.css';
import { brandify } from './Brand.jsx';

const P = home.page;
const open = (l) => l && l.href && !hiddenHref(l.href);
// The news front page is the AI News tab in the app (/app/news/), so its tab lights and its app tabs work.
const to = (h) => (h === '/news/' ? '/app/news/' : h);
const BUILT = '/about/#how-aipolicy-is-built';   // About's drawing (the footer's "How aipolicy is built")

export default function AppHome() {
  const arms = P.hero.arms.filter(open);
  const doors = H.start.doors.filter(open);
  return (
    <div class="ah ah--home">
      <section class="ah-hero">
        <h1 class="ah-title"><span class="visually-hidden">aipolicy: </span><span class="ah-word">{home.kineticWords[0]}</span><br />{P.hero.titleRest}</h1>
        <p class="ah-lede">{brandify(H.hero.line)}</p>
        <div class="ah-btns">
          {open(P.hero.primary) && <a class="ah-btn ah-btn--red" href={P.hero.primary.href}>{P.hero.primary.label}<span aria-hidden="true">→</span></a>}
          {open(P.hero.secondary) && <a class="ah-btn ah-btn--ink" href={P.hero.secondary.href}>{P.hero.secondary.label}<span aria-hidden="true">→</span></a>}
          {open(nav.cta) && <a class="ah-btn ah-btn--line" href={nav.cta.href}><span class="ah-btn__ic" aria-hidden="true"><svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="M3.5 5h13v8.5h-7L6 16.5v-3H3.5z" /></svg></span><span class="ah-btn__t">{brandify(nav.cta.label)}</span><span aria-hidden="true">→</span></a>}
        </div>
      </section>

      <section class="ah-section" aria-labelledby="ah-arms-h">
        <p class="ah-eyebrow"><span class="ah-dot" aria-hidden="true"></span>{H.arms.key}</p>
        <h2 class="ah-h2" id="ah-arms-h">{H.arms.title}</h2>
        <p class="ah-p ah-flow">{H.arms.intro}</p>
        <ul class="ah-arms">
          {arms.map((a) => {
            const x = H.arms.items[a.href] ?? { links: [] };
            return (
              <li class="ah-arm" style={`--c:${a.color}`}>
                <a class="ah-arm__head" href={to(a.href)}>
                  <span class="ah-arm__num" aria-hidden="true">{a.num}</span>
                  <span class="ah-arm__name">{a.name}</span>
                  <span class="ah-arm__text">{a.text}</span>
                  <span class="ah-arm__go" aria-hidden="true">›</span>
                </a>
                <ul class="ah-arm__links">
                  {x.links.filter(open).map((l) => <li><a href={to(l.href)}>{l.label}<span aria-hidden="true">›</span></a></li>)}
                  {x.more && <li><a class="ah-arm__more" href={to(a.href)}>{x.more}<span aria-hidden="true">→</span></a></li>}
                </ul>
              </li>
            );
          })}
        </ul>
        <a class="ah-row" href={BUILT}><span class="ah-row__t">{H.hero.seeBuilt}</span><span aria-hidden="true">›</span></a>
      </section>

      <section class="ah-section" aria-labelledby="ah-why-h">
        <p class="ah-eyebrow"><span class="ah-dot" aria-hidden="true"></span>{H.why.key}</p>
        <h2 class="ah-h2" id="ah-why-h">{H.why.title}</h2>
        <ol class="ah-why">
          {H.why.items.map((w, i) => (
            <li>
              <details>
                <summary><span class="ah-why__n" aria-hidden="true">{i + 1}</span><span>{w.title}</span></summary>
                <p>{w.text}</p>
              </details>
            </li>
          ))}
        </ol>
      </section>

      {doors.length > 0 && (
        <section class="ah-section" aria-labelledby="ah-start-h">
          <p class="ah-eyebrow"><span class="ah-dot" aria-hidden="true"></span>{H.start.key}</p>
          <h2 class="ah-h2" id="ah-start-h">{H.start.title}</h2>
          <p class="ah-p">{H.start.intro}</p>
          <ul class="ah-doors">
            {doors.map((d) => (
              <li>
                <a class="ah-door" href={d.href}>
                  <span class="ah-door__l" aria-hidden="true">{d.letter}</span>
                  <span class="ah-door__who">{d.who}</span>
                  <span class="ah-door__t">{d.title}</span>
                  <span class="ah-door__go">{H.start.startsAt} {d.go}</span>
                  <span class="ah-door__arr" aria-hidden="true">›</span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}

      {open(P.arms.more) && (
        <section class="ah-section ah-section--tight">
          <a class="ah-row" href={P.arms.more.href}><span class="ah-row__t">{P.arms.more.label.replace(/\s*→$/, '')}</span><span aria-hidden="true">›</span></a>
        </section>
      )}
    </div>
  );
}
