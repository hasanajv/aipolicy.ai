// The small decorative motif of a database panel (Hub entrance, the app's AI Hub tab, any arm page that shows a
// database panel). One kind per database, each quietly suggesting what the database holds, all drawn on the same
// pixel grid as the Register's original ledger motif (cells of 14, pitch 19, 19 x 4 cells) in the panel palette:
// ink #161A22, the beige rules #DCD6C8 / #E4DFD2, white, the ochre #B8801F, and the law database's teal on its own
// panel only. Decorative only (aria-hidden), no text, no data (except `incident`, which keeps the live markers of the
// Incident Map: one per placed case), no motion. Kinds are the panel ids, so the motif moves with its panel:
//   law · register · incident · bias · enforcement · procurement · impact-assessments · evaluations ·
//   standards-implementation · accountability · governance-implementation
import { useIm, useShapes, project } from '../incident/lib.jsx';

const P = 19, C = 14, W = 18 * P + C, H = 3 * P + C;   // 356 x 71
const R = (x, y, w, h, c) => <rect x={x} y={y} width={w} height={h} class={c} />;
/** A line of "words": bars of the given widths with a fixed gap, as text is drawn in the motifs (never letters). */
const words = (x, y, h, ws, c, gap = 6) => ws.map((w) => { const r = R(x, y, w, h, c); x += w + gap; return r; });

/** Law & Standards: two articles of a statute. A pixel § opens each article, the heading is set in ink, its numbered
 *  paragraphs are indented one and two steps, each with its small ochre number block. */
const SECTION = ['.###', '#...', '.##.', '#..#', '.##.', '...#', '###.'];
const sect = (x, y) => SECTION.flatMap((row, j) => [...row].map((c, i) => (c === '#' ? R(x + i * 2, y + j * 2, 2, 2, 'm-teal') : null)));
const Law = () => [
  sect(3, 0), R(P, 3, 128, 8, 'm-ink'),
  R(P + 3, P + 3, 8, 8, 'm-gold'), words(2 * P, P + 4.5, 5, [54, 30, 70, 44, 66, 40], 'm-rule'),
  R(2 * P + 3, 2 * P + 3, 8, 8, 'm-gold'), words(3 * P, 2 * P + 4.5, 5, [40, 62, 28, 50, 46], 'm-rule'),
  sect(3, 3 * P), R(P, 3 * P + 3, 90, 8, 'm-ink'), words(5 * P + 21, 3 * P + 4.5, 5, [48, 66, 36], 'm-rule'),
];

/** Algorithm Register: a ledger of entries, one row each: an ID tick and its ID digits, a ruled column, the system's
 *  name and holder, a status cell (filled = entry, ochre = official entry, open = declared, not yet confirmed) and the
 *  tally of its sources. */
const REG = [[96, 60, 'm-ink', 2, '101'], [70, 80, 'm-gold', 3, '110'], [120, 48, 'm-open', 1, '011'], [84, 72, 'm-ink', 2, '100']];
const Register = () => REG.map(([a, b, st, src, id], r) => { const y = r * P; return [
  R(0, y, 4, C, 'm-ink'), [...id].map((d, i) => R(9 + i * 7, y + 4.5, 5, 5, d === '1' ? 'm-ink' : 'm-rule')),
  R(34, y, 1.5, C, 'm-rule'), R(42, y + 4, a, 6, 'm-ink'), R(180, y + 4, b, 6, 'm-rule'),
  R(282, y, C, C, st), Array.from({ length: src }, (_, i) => R(310 + i * 8, y + 2, 4, 10, 'm-ink')),
  r < 3 && R(0, y + 16.5, W, 1, 'm-hair')]; });

/** Bias Registry: identical anonymous report slips, none told apart from another, gathered into an aggregate count
 *  (tally groups of five). The aggregate is all that is shown; no single slip carries anything. */
const slip = (x, y) => [R(x, y, 11, C, 'm-open m-open--rule'), <path d={`M${x + 7} ${y}h4v4z`} class="m-rule" />];
const Bias = () => [
  [[0, 0], [19, 10], [6, 28], [30, 38], [0, 57], [22, 57], [44, 18], [50, 0]].map(([x, y]) => slip(x, y)),
  [0, 1, 2].map((i) => R(80 + i * 5, 33.5 - Math.abs(1 - i) * 5, 4, 4, 'm-ink')),
  [5, 4, 3].map((n, row) => Array.from({ length: n }, (_, g) => { const x = 116 + g * 48, y = row * 25;
    return [[0, 1, 2, 3].map((i) => R(x + i * 8, y, 2.5, 18, 'm-ink')), <path d={`M${x - 3} ${y + 15}L${x + 30} ${y + 3}`} class="m-stroke m-stroke--gold" />]; })),
];

/** Enforcement & Litigation: a row of docket cards under their ink header strip; some carry a round serrated seal
 *  (one in ochre), one an open seal (pending), the others their docket number blocks. */
const seal = (cx, cy, c) => [<circle cx={cx} cy={cy} r="13" class={`m-seal ${c}`} />, <circle cx={cx} cy={cy} r="8" class={`m-ring ${c}`} />, R(cx - 2, cy - 2, 4, 4, c === 'is-gold' ? 'm-gold' : c === 'is-open' ? 'm-rule' : 'm-ink')];
const ENF = [['seal', 'is-ink', [36, 28, 40]], ['num', '', [30, 40, 24]], ['seal', 'is-gold', [40, 22, 34]], ['seal', 'is-ink', [26, 38, 30]], ['num', '', [38, 30, 20]], ['seal', 'is-open', [32, 40, 26]]];
const Enforcement = () => ENF.map(([k, c, ls], i) => { const x = i * 60 + 1; return [
  R(x, 1, 50, H - 2, 'm-card'), R(x - 1, 0, 52, 5, 'm-ink'), ls.map((w, j) => R(x + 6, 12 + j * 7, w, 3, j ? 'm-rule' : 'm-ink')),
  k === 'seal' ? seal(x + 26, 50, c) : [0, 1, 2, 3].map((j) => R(x + 6 + j * 8, 52, 5, 5, j === 3 ? 'm-gold' : 'm-ink'))]; });

/** Procurement & Vendors: tender to award. A field of bids narrows through a shortlist to one award (ochre), which
 *  runs on as a contract line with its delivery milestones. */
const BIDS = '0110101101101011';
const chev = (x, y) => [0, 1, 2].map((i) => R(x + i * 5, y - Math.abs(1 - i) * 5, 4, 4, 'm-ink'));
const Procurement = () => [
  [...BIDS].map((b, i) => R((i % 4) * P, Math.floor(i / 4) * P, C, C, b === '1' ? 'm-ink' : 'm-rule')),
  chev(4 * P - 1, 33.5),
  [0, 1, 2, 3].map((i) => R(5 * P + 6 + (i % 2) * P, P + Math.floor(i / 2) * P, C, C, i === 1 ? 'm-gold' : i === 2 ? 'm-ink' : 'm-rule')),
  chev(7 * P + 9, 33.5),
  R(8 * P + 8, P, 2 * P - 5, 2 * P - 5, 'm-gold'),
  R(10 * P + 8, 34, W - 10 * P - 8, 3, 'm-ink'),
  [0, 1, 2, 3].map((i) => R(10 * P + 30 + i * 40, 30, 11, 11, i < 2 ? 'm-ink' : 'm-open')),
  words(10 * P + 8, 50, 4, [60, 40, 52], 'm-rule'),
];

/** Impact Assessments: a two-column checklist. Boxes ticked, one in progress, some still open, each with its line. */
const tick = (x, y, gold) => <path d={`M${x + 3} ${y + 7.5}L${x + 6} ${y + 10.5}L${x + 11.5} ${y + 4}`} class={`m-stroke m-stroke--tick${gold ? ' m-stroke--gold' : ''}`} />;
const IA = [[['x', 120], ['x', 92], ['p', 136], ['', 80]], [['x', 104], ['', 130], ['g', 86], ['p', 112]]];
const Impact = () => IA.map((col, c) => col.map(([s, w], r) => { const x = c * 186, y = r * P; return [
  R(x + 0.75, y + 0.75, C - 1.5, C - 1.5, 'm-box'), s === 'x' ? tick(x, y) : s === 'g' ? tick(x, y, true) : s === 'p' ? R(x + 4, y + 4, 6, 6, 'm-ink') : null,
  R(x + 22, y + 4.5, w, 5, s && s !== 'p' ? 'm-ink' : 'm-rule')]; }));

/** Evaluations & Audits: test runs measured against a baseline. One mark per run on its stem from the dashed
 *  baseline; inside the tolerance band in ink, outside it in ochre. */
const DEV = [0, 1, -1, 0, 2, 1, 0, -1, -2, 0, 1, 0, 3, 1, 0, -1, 0, 1, -3];
const Evaluations = () => [
  R(0, 26.5, W, 18, 'm-band'),
  Array.from({ length: 30 }, (_, i) => R(i * 12, 35, 8, 1.5, 'm-ink')),
  DEV.map((d, i) => { const x = i * P + 3, y = 35.75 - d * 9; return [d && R(x + 3, Math.min(y, 35.75), 2, Math.abs(d) * 9, 'm-rule'), R(x, y - 4, 8, 8, Math.abs(d) >= 2 ? 'm-gold' : 'm-ink')]; }),
];

/** Standards Implementation: a ruler with minor, middle and major notches; versions of a standard stand on it as
 *  flags (past ones in ink, the current one in ochre), each followed by its band of implementation. */
const Standards = () => [
  R(0, 63, W, 2, 'm-ink'),
  Array.from({ length: 38 }, (_, i) => R(i * 9.5, i % 10 === 0 ? 51 : i % 5 === 0 ? 56 : 59, 1.5, i % 10 === 0 ? 12 : i % 5 === 0 ? 7 : 4, i % 5 ? 'm-rule m-rule--dark' : 'm-ink')),
  [[38, 'm-ink', 95, 1], [133, 'm-ink', 114, 0.62], [247, 'm-gold', 109, 0.2]].map(([x, c, w, done], i) => [
    R(x, 4, 1.5, 47, 'm-ink'), R(x + 1.5, 4, 12, 9, c),
    R(x + 1.5, 22 + i * 8, w - 4, 5, 'm-rule'), R(x + 1.5, 22 + i * 8, Math.round((w - 4) * done), 5, c === 'm-gold' ? 'm-gold' : 'm-ink')]),
];

/** Accountability & Remedy: the path of a complaint, step by step: complaint, review, appeal, and the remedy (ochre);
 *  a second, fainter path leaves after the first step and closes there. */
const ST = [[0, 3], [5, 2], [10, 1]];
const Accountability = () => [
  <path d={`M${C} ${3 * P + 7}H${7 * P}`} class="m-path m-path--faint" />, R(7 * P + 0.75, 3 * P + 0.75, C - 1.5, C - 1.5, 'm-box m-box--faint'),
  ST.map(([c, r], i) => { const [nc, nr] = ST[i + 1] ?? [15, 1];
    return <path d={i < 2 ? `M${c * P + C} ${r * P + 7}H${nc * P + 7}V${nr * P + C}` : `M${c * P + C} ${r * P + 7}H${nc * P}`} class="m-path" />; }),
  ST.map(([c, r]) => R(c * P, r * P, C, C, 'm-ink')),
  R(15 * P, 0, 2 * P - 5 + 4, 2 * P - 5 + 4, 'm-gold'),
];

/** Governance Implementation: separate indicator columns side by side, each its own scale (a track with its top and
 *  base), each with its own marks: confirmed (ink), noted (ochre), not yet confirmed (open). Deliberately not a
 *  ranking: no column is taller or fuller than its neighbours, no order, no total. */
const GOV = [[[6, 'i'], [30, 'o'], [52, 'i']], [[16, 'g'], [44, 'i']], [[4, 'o'], [24, 'i'], [50, 'o']], [[34, 'i'], [10, 'i']], [[20, 'o'], [48, 'g']],
  [[8, 'i'], [40, 'o'], [54, 'i']], [[28, 'i'], [14, 'o']], [[6, 'g'], [36, 'i'], [52, 'o']], [[22, 'i'], [46, 'i']]];
const Governance = () => GOV.map((marks, i) => { const x = 11 + i * 40; return [
  R(x + 6, 0, 2, H, 'm-rule'), R(x, 0, C, 2, 'm-rule m-rule--dark'), R(x, H - 2, C, 2, 'm-rule m-rule--dark'),
  marks.map(([y, k]) => (k === 'o' ? R(x + 2.75, y + 2.75, 8.5, 8.5, 'm-box') : R(x + 2, y + 2, 10, 10, k === 'g' ? 'm-gold' : 'm-ink')))]; });

/** Incident Map: the map's own silhouette with one marker per placed case, in the map's marker shapes (the only
 *  motif that reads live data; it is the same picture the Incident Map opens with). */
function Incident() {
  const shapes = useShapes(), map = useIm('/map');
  const pts = (map.data?.points ?? []).filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lon));
  return (
    <span class="he-visual he-visual--incident" aria-hidden="true">
      {shapes && <svg viewBox="40 30 880 360" preserveAspectRatio="xMidYMid slice" focusable="false">
        <path class="he-im-land" d={shapes.shapes.map((x) => x.d).join('')} />
        {pts.map((p) => { const [x, y] = project(p.lon, p.lat), g = p.status_group;
          return g === 'established' ? <circle class="he-im-pt is-est" cx={x} cy={y} r="7" />
            : g === 'alleged_or_pending' ? <path class="he-im-pt is-all" d={`M${x} ${y - 8.5}L${x + 8.5} ${y}L${x} ${y + 8.5}L${x - 8.5} ${y}Z`} />
            : g === 'reported' ? <path class="he-im-pt is-rep" d={`M${x} ${y - 8}L${x + 8} ${y + 6}L${x - 8} ${y + 6}Z`} />
            : <rect class="he-im-pt is-other" x={x - 6} y={y - 6} width="12" height="12" />; })}
      </svg>}
    </span>
  );
}

const KINDS = { law: Law, register: Register, bias: Bias, enforcement: Enforcement, procurement: Procurement, 'impact-assessments': Impact, evaluations: Evaluations, 'standards-implementation': Standards, accountability: Accountability, 'governance-implementation': Governance };

export default function Motif({ kind }) {
  if (kind === 'incident') return <Incident />;
  const Draw = KINDS[kind] ?? Register;
  return (
    <span class={`he-visual he-visual--grid he-motif he-motif--${kind}`} data-motif={kind} aria-hidden="true">
      <svg viewBox={`-1 -1 ${W + 2} ${H + 2}`} preserveAspectRatio="xMinYMid meet" focusable="false"><Draw /></svg>
    </span>
  );
}
