// The Incident Map's panel on the Bias Registry arm page (/registry/): one large panel, one link. Same visual
// language as the two database panels of the Intelligence Hub entrance (hub/HubEntrance.jsx): a letter tag, the name
// as the link (stretched over the whole panel: one tab stop, one accessible name), a short description, four figures
// read live from /v1/incidents/dashboard, a motif and an "Open" bar.
// The motif is the world map with one marker per placed case, in the three marker shapes of the map itself
// (filled circle = established, diamond = alleged or pending, hollow triangle = reported). Decorative: the figures
// beside it carry the numbers. Nothing is stored in the page: without the API the figures show a dash.
import '../../styles/incident-map.css';
import { T, IM, useIm, useShapes, num, project, groupOf } from './lib.jsx';

const O = T.outside.panel;
function DotsMotif({ points }) {
  const shapes = useShapes();
  const pts = (points ?? []).filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lon)).map((p) => ({ g: groupOf(null, null, p.status_group), xy: project(p.lon, p.lat) }));
  return (
    <span class="imp-visual" aria-hidden="true">
      {shapes && <svg viewBox="40 30 880 360" preserveAspectRatio="xMidYMid slice" focusable="false">
        <path class="imp-land" d={shapes.shapes.map((s) => s.d).join('')} />
        {pts.map(({ g, xy: [x, y] }) => (g === 'established' ? <circle class="imp-pt imp-pt--established" cx={x} cy={y} r="4.6" />
          : g === 'alleged_or_pending' ? <path class="imp-pt imp-pt--alleged_or_pending" d={`M${x} ${y - 5.8}L${x + 5.8} ${y}L${x} ${y + 5.8}L${x - 5.8} ${y}Z`} />
            : <path class="imp-pt imp-pt--reported" d={`M${x} ${y - 5.6}L${x + 5.4} ${y + 4.2}L${x - 5.4} ${y + 4.2}Z`} />))}
      </svg>}
    </span>
  );
}

export default function IncidentPanel() {
  const s = useIm('/dashboard'), map = useIm('/map');
  const t = s.data?.totals;
  const state = s.data ? 'ok' : s.error === 'offline' ? 'offline' : s.error ? 'error' : 'loading';
  const figures = [[O.figures.cases, t?.cases], [O.figures.countries, t?.countries], [O.figures.established, t?.established], [O.figures.alleged_or_pending, t?.alleged_or_pending]];
  return (
    <div class="imp-wrap">
      <p class="imp-eyebrow">{O.eyebrow}</p>
      <article class="imp" data-panel="incident-map" aria-labelledby="imp-name">
        <div class="imp-main">
          <p class="imp-top"><span class="imp-tag" aria-hidden="true">{O.tag}</span><span class="imp-kicker">{O.kicker}</span></p>
          <h2 class="imp-name" id="imp-name"><a class="imp-link" href={`${IM}/`} aria-describedby="imp-text">{O.name}</a></h2>
          <p class="imp-text" id="imp-text">{O.text}</p>
          <p class="imp-foot">{O.foot}</p>
        </div>
        <div class="imp-data">
          <DotsMotif points={map.data?.points} />
          <dl class="imp-figs" data-figures={state} aria-label={O.figuresLabel}>
            {figures.map(([label, value]) => <div class="imp-fig"><dt>{label}</dt><dd data-value={value ?? ''}>{value != null ? num(value) : <span class="imp-dash" aria-hidden="true">–</span>}</dd></div>)}
          </dl>
          {state !== 'ok' && <p class="imp-state" role="status">{state === 'loading' ? O.figuresLoading : state === 'offline' ? O.figuresOffline : O.figuresError}</p>}
        </div>
        <p class="imp-open" aria-hidden="true">{O.open} <span>→</span></p>
      </article>
    </div>
  );
}
