// The Incident Map's panel on the Bias Registry arm page (/registry/): one large panel, one link. Same visual
// language as the two database panels of the Intelligence Hub entrance (hub/HubEntrance.jsx): a letter tag, the name
// as the link (stretched over the whole panel: one tab stop, one accessible name), a short description, four figures
// read live from /v1/incidents/dashboard, a motif and an "Open" bar.
// The motif is the world map with one marker per placed case, in the four marker shapes of the map itself
// (filled circle = established, diamond = alleged or pending, hollow triangle = reported, hollow square = not
// upheld). Decorative: the figures beside it carry the numbers: two large ones (cases, countries) and under them
// one line with the count of every status group, each with its marker, so the four counts add up to the cases. Nothing is stored in the page: without the API the figures show a dash.
import '../../styles/incident-map.css';
import { T, IM, useIm, useImMeta, useShapes, num, project, groupOf, groupsOf, groupLabel, Mark } from './lib.jsx';

const O = T.outside.panel;
function DotsMotif({ points }) {
  const shapes = useShapes();
  const pts = (points ?? []).filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lon)).map((p) => ({ g: p.status_group || groupOf(null, null, p.status_group), xy: project(p.lon, p.lat) }));
  return (
    <span class="imp-visual" aria-hidden="true">
      {shapes && <svg viewBox="40 30 880 360" preserveAspectRatio="xMidYMid slice" focusable="false">
        <path class="imp-land" d={shapes.shapes.map((s) => s.d).join('')} />
        {/* One marker per placed case. The shape follows the status group; a group this file has no shape for (the
            API may add groups) is drawn as a plain ring, never dropped. */}
        {pts.map(({ g, xy: [x, y] }) => (g === 'established' ? <circle class="imp-pt imp-pt--established" cx={x} cy={y} r="6.4" />
          : g === 'alleged_or_pending' ? <path class="imp-pt imp-pt--alleged_or_pending" d={`M${x} ${y - 8}L${x + 8} ${y}L${x} ${y + 8}L${x - 8} ${y}Z`} />
            : g === 'reported' ? <path class="imp-pt imp-pt--reported" d={`M${x} ${y - 7.8}L${x + 7.5} ${y + 5.8}L${x - 7.5} ${y + 5.8}Z`} />
              : g === 'not_upheld' ? <rect class="imp-pt imp-pt--not_upheld" x={x - 5.8} y={y - 5.8} width="11.6" height="11.6" />
              : <circle class={`imp-pt imp-pt--other imp-pt--${g}`} cx={x} cy={y} r="5.6" />))}
      </svg>}
    </span>
  );
}

/** `bare`: the panel alone, without its own frame and eyebrow ("Also in the Bias Registry"), when it is one of the
 *  databases listed in the "Databases" section of the AI Bias arm page (BiasDatabases.jsx). */
export default function IncidentPanel({ bare = false }) {
  const s = useIm('/dashboard'), map = useIm('/map'), meta = useImMeta();
  const t = s.data?.totals;
  const state = s.data ? 'ok' : s.error === 'offline' ? 'offline' : s.error ? 'error' : 'loading';
  const figures = [[O.figures.cases, t?.cases], [O.figures.countries, t?.countries]];
  const groups = groupsOf(meta);
  const panel = (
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
          <ul class="imp-groups" data-groups={state} aria-label={O.groupsLabel}>
            {groups.map((g) => <li data-group={g} data-value={t?.[g] ?? ''}><Mark g={g} size={12} /><span>{groupLabel(meta, g)}</span><b>{t?.[g] != null ? num(t[g]) : <span class="imp-dash" aria-hidden="true">–</span>}</b></li>)}
          </ul>
          {state !== 'ok' && <p class="imp-state" role="status">{state === 'loading' ? O.figuresLoading : state === 'offline' ? O.figuresOffline : O.figuresError}</p>}
        </div>
        <p class="imp-open" aria-hidden="true">{O.open} <span class="imp-open__go">→</span></p>
      </article>
  );
  if (bare) return panel;
  return (
    <div class="imp-wrap">
      <p class="imp-eyebrow">{O.eyebrow}</p>
      {panel}
    </div>
  );
}
