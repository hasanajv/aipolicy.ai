// App home — minimal: title, a stat strip and the four arms. The animated "engine" ticker (illustrative scan rows and
// counters) was removed on 1 Dec 2026 (usability review, fix 5): on the app's first screen it read as live activity.
// The /get-app/ page keeps it inside the phone mock-up, labelled as an illustrative preview (owner, 1 Dec 2026).
// All wording comes from content/home.json, shared with the website home. Cases and sectors live on the
// AI Bias tab; news on AI News; the Intelligence Hub on AI Hub.
import { Component } from 'preact';
import home from '../content/home.json';
import '../styles/app-home.css';
import { brandify } from './Brand.jsx';

const P = home.page;

export default class AppHome extends Component {
  state = { word: 0 };

  componentDidMount() {
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches && home.kineticWords.length > 1) {
      this.timer = setInterval(() => this.setState((s) => ({ word: (s.word + 1) % home.kineticWords.length })), 3200);
    }
  }
  componentWillUnmount() { clearInterval(this.timer); }

  render() {
    const word = home.kineticWords[this.state.word] ?? home.kineticWords[0];
    return (
      <div class="ah ah--home">
        <section class="ah-hero">
          <p class="ah-eyebrow">{P.hero.eyebrow}</p>
          <h1 class="ah-title"><span class="ah-word" key={word}>{word}</span><br />{P.hero.titleRest}</h1>
          <dl class="ah-strip">
            {P.hero.stats.map((st) => <div><dt>{st.value}</dt><dd>{st.label}</dd></div>)}
          </dl>
        </section>

        <section class="ah-section">
          <p class="ah-eyebrow"><span class="ah-dot" aria-hidden="true"></span>{brandify(P.arms.eyebrow)}</p>
          <h2 class="ah-h2">{P.arms.title}</h2>
          <p class="ah-p ah-flow">{P.arms.flow}</p>
          <ul class="ah-quad">
            {home.workCycle.map((wc) => (
              <li>
                <a class="ah-quad__tile" href={wc.href} style={`--c:${wc.color}`}>
                  <span class="ah-quad__num">{wc.num}</span>
                  <span class="ah-quad__name">{wc.name}</span>
                  <span class="ah-quad__role">{wc.role}</span>
                </a>
              </li>
            ))}
          </ul>
          <a class="ah-row" href={P.arms.more.href}>{P.arms.more.label.replace(/\s*→$/, '')}<span aria-hidden="true">›</span></a>
        </section>

      </div>
    );
  }
}
