// App home — minimal: title, a stat strip, the live engine, "Start here" (three ways in) and the four arms.
// All wording comes from content/home.json, shared with the website home. Cases and sectors live on the
// AI Bias tab; news on AI News; the Intelligence Hub on AI Hub.
import { Component } from 'preact';
import home from '../content/home.json';
import ScanFeed from './ScanFeed.jsx';
import '../styles/app-home.css';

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

        <section class="ah-section ah-section--tight">
          <ScanFeed cycle cycleEvery={5} />
        </section>

        <section class="ah-section">
          <p class="ah-eyebrow"><span class="ah-dot" aria-hidden="true"></span>{P.start.eyebrow}</p>
          <h2 class="ah-h2">{P.start.title}</h2>
          <ul class="ah-ways">
            {P.start.paths.map((pth, i) => (
              <li>
                <a class="ah-way" href={pth.href}>
                  <span class="ah-way__n" aria-hidden="true">{String(i + 1).padStart(2, '0')}</span>
                  <span class="ah-way__body">
                    <span class="ah-way__tag">{pth.tag.replace(/^\d+\s*—\s*/, '')}</span>
                    <span class="ah-way__title">{pth.title}</span>
                  </span>
                  <span class="ah-way__go" aria-hidden="true">›</span>
                </a>
              </li>
            ))}
          </ul>
        </section>

        <section class="ah-section">
          <p class="ah-eyebrow"><span class="ah-dot" aria-hidden="true"></span>{P.arms.eyebrow}</p>
          <h2 class="ah-h2">{P.arms.title}</h2>
          <p class="ah-p ah-flow">{P.arms.flow}</p>
          <ul class="ah-quad">
            {home.workCycle.map((wc) => (
              <li>
                <a class="ah-quad__tile" href={wc.href} style={`--c:${wc.color}`}>
                  <span class="ah-quad__num">{wc.num}</span>
                  <span class="ah-quad__group">{wc.group}</span>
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
