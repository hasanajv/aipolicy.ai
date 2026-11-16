// Interactive world map of verified AI governance features. Paths are precomputed (scripts/gen-hub-data.mts →
// /intelligence-hub/map.json); data comes from /v1/intel/countries (or the overview's map array).
// Colour: development stage on a single-hue ordinal ramp; yes/no layers in one hue against neutral. "No verified
// information" is its own neutral, never "no regulation". Keyboard and screen-reader users get the country list on the page.
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { T, get, countryHref, fill } from './lib.js';
import { Select } from './ui.jsx';

const M = T.map;
const STAGE_FILL = { no_verified_information: 'var(--s0)', strategy_or_guidance: 'var(--s1)', legislation_in_preparation: 'var(--s2)', ai_law_adopted: 'var(--s3)', ai_law_applicable: 'var(--s4)' };
const GROUPS = [['eu', 'European Union'], ['western_balkans', 'Western Balkans'], ['wider_europe', 'Wider Europe'], ['north_america', 'North America'], ['latin_america', 'Latin America and the Caribbean'], ['east_asia', 'East Asia'], ['south_asia', 'South Asia'], ['southeast_asia', 'Southeast Asia'], ['middle_east', 'Middle East'], ['sub_saharan_africa', 'Sub-Saharan Africa'], ['oceania', 'Oceania'], ['oecd', 'OECD'], ['coe', 'Council of Europe'], ['g7', 'G7'], ['g20', 'G20'], ['asean', 'ASEAN'], ['african_union', 'African Union']];
let shapesPromise = null;

export default function WorldMap({ features: given, stages, initialLayer = 'stage' }) {
  const [shapes, setShapes] = useState(null);
  const [feats, setFeats] = useState(given ?? null);
  const [layer, setLayer] = useState(initialLayer);
  const [group, setGroup] = useState('');
  const [tip, setTip] = useState(null);
  const box = useRef(null);
  useEffect(() => { shapesPromise ??= fetch('/intelligence-hub/map.json').then((r) => r.json()).catch(() => null); shapesPromise.then(setShapes); }, []);
  useEffect(() => { if (!given) get('/countries').then((d) => setFeats(d.items)).catch(() => setFeats([])); else setFeats(given); }, [given]);
  const by = useMemo(() => new Map((feats ?? []).map((f) => [f.code, f])), [feats]);
  const stageLabel = (s) => stages?.find((x) => x.code === s)?.label ?? s;

  const colour = (f) => {
    if (!f) return '#E9E6DF';
    if (layer === 'stage') return STAGE_FILL[f.stage] ?? 'var(--s0)';
    const v = f[layer] ?? 0;
    if (v > 0) return 'var(--yes)';
    return f.records > 0 || f.institution > 0 ? '#CDD5DF' : 'var(--s0)';
  };
  const valueText = (f) => {
    if (!f) return '';
    if (layer === 'stage') return `${stageLabel(f.stage)}${f.eu_law ? ` · ${M.euApplies}` : ''}`;
    if ((f[layer] ?? 0) > 0) return `${M.layers[layer]}: ${M.has}`;
    return f.records > 0 || f.institution > 0 ? `${M.layers[layer]}: ${M.hasNot}` : M.noData;
  };
  const show = (e, code) => {
    const f = by.get(code);
    if (!f || !box.current) return setTip(null);
    const r = box.current.getBoundingClientRect();
    setTip({ x: Math.min(e.clientX - r.left + 12, r.width - 250), y: e.clientY - r.top + 12, name: f.name, text: valueText(f), records: f.records });
  };

  const legend = layer === 'stage'
    ? [...(stages ?? []).map((s) => [STAGE_FILL[s.code], s.label]), ['url(#hb-eu)', M.euApplies]]
    : [['var(--yes)', M.has], ['#CDD5DF', M.hasNot], ['var(--s0)', M.noData]];

  return (
    <div class="hb-mapblock">
      <div class="hb-map-controls" data-no-print>
        <Select label={M.layer} value={layer} onChange={setLayer} options={Object.entries(M.layers)} any={null} />
        <Select label={M.group} value={group} onChange={setGroup} options={GROUPS} any={M.noGroup} />
      </div>
      <div class="hb-map" ref={box} onMouseLeave={() => setTip(null)}>
        {shapes ? (
          <svg viewBox={`0 0 ${shapes.w} ${shapes.h}`} role="img" aria-label={`${M.label}: ${M.layers[layer]}`}>
            <defs>
              <pattern id="hb-eu" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <rect width="6" height="6" fill="var(--s3)" /><line x1="0" y1="0" x2="0" y2="6" stroke="#fff" stroke-width="2" />
              </pattern>
            </defs>
            {shapes.shapes.map((s) => {
              const f = by.get(s.c);
              const out = group && !(f?.groups ?? []).includes(group);
              const eu = layer === 'stage' && f?.eu_law && !['ai_law_adopted', 'ai_law_applicable'].includes(f.stage);
              return <path d={s.d} fill={eu ? 'url(#hb-eu)' : colour(f)} class={`${f ? '' : 'is-none'} ${out ? 'is-out' : ''}`}
                onMouseMove={(e) => show(e, s.c)} onClick={() => f?.slug && (location.href = countryHref(f.slug))} />;
            })}
          </svg>
        ) : <div style="aspect-ratio:960/470;background:#EEF3F9;border-radius:12px" aria-hidden="true" />}
        {tip && <div class="hb-tip" style={`left:${tip.x}px;top:${tip.y}px`} aria-hidden="true"><strong>{tip.name}</strong>{tip.text}{tip.records ? <><br />{fill(M.tooltipRecords, { n: tip.records })}</> : null}</div>}
      </div>
      <ul class="hb-legend" aria-label={M.legend}>{legend.map(([c, l]) => <li><i style={`background:${c.startsWith('url') ? 'repeating-linear-gradient(45deg,var(--s3) 0 3px,#fff 3px 5px)' : c}`} aria-hidden="true" />{l}</li>)}</ul>
      <p class="hb-small hb-muted" style="margin:8px 0 0">{M.hint}</p>
    </div>
  );
}
