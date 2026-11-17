// Calendar and implementation tracker: two pages that depend on dated milestones and implementation steps. While the
// published records carry none, each page says so in ONE panel (what will appear here, why it is empty now) instead of
// showing empty filters or a list where every instrument reads "Not assessed". Emptiness is read from the API.
import { T, HUB, useApi, fill, num } from './lib.js';
import { State } from './ui.jsx';
import Directory from './Directory.jsx';

function Honest({ id, t, facts, links }) {
  return (
    <section class="hd-panel hb-thin" aria-labelledby={`${id}-h`} data-thin={id}>
      <h2 class="hd-h" id={`${id}-h`}>{t.title}</h2>
      <p class="hb-thin__lead">{facts}</p>
      <dl class="hb-thin__dl">
        <div><dt>{T.common.thinWhat}</dt><dd>{t.what}</dd></div>
        <div><dt>{T.common.thinWhy}</dt><dd>{t.why}</dd></div>
      </dl>
      <p class="hd-more">{links.map(([href, label]) => <a href={href}>{label} →</a>)}</p>
    </section>
  );
}

function Calendar() {
  // Any published milestone at all, past or future: if there is none, the date filters would have nothing to filter.
  const s = useApi('/calendar?from=1990-01-01&to=2100-12-31');
  const st = useApi('/stats');
  const K = T.calendar.thin;
  if (s.data && s.data.items.length) return <Directory view="calendar" />;
  return <State s={s}>{s.data && <Honest id="calendar" t={K} facts={st.data ? fill(K.facts, { n: num(st.data.records) }) : K.factsPlain}
    links={[[`${HUB}/regulations/?status=in_force`, K.linkLaws], [`${HUB}/developments/`, K.linkDevelopments]]} />}</State>;
}

function Implementation() {
  const s = useApi('/implementation');
  const K = T.implementation.thin;
  const items = s.data?.items ?? [];
  const assessed = items.filter((r) => r.milestones.length || r.updates.length || r.enforcement > 0).length;
  if (s.data && assessed > 0) return <Directory view="implementation" />;
  return <State s={s}>{s.data && <Honest id="implementation" t={K} facts={items.length ? fill(K.facts, { n: num(items.length) }) : K.factsNone}
    links={[[`${HUB}/regulations/?status=in_force`, K.linkLaws], [`${HUB}/methodology/#implementation`, K.linkMethod]]} />}</State>;
}

const VIEWS = { calendar: Calendar, implementation: Implementation };
export default function ThinPages({ view }) { const V = VIEWS[view]; return V ? <V /> : null; }
