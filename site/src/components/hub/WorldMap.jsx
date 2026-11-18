// World map with one selectable metric at a time (/v1/intel/map-metrics): national AI strategy, AI-specific law status,
// published records, primary-source verification, monitoring coverage. Categories and counts only: no composite score,
// no ranking. Shapes are precomputed (scripts/gen-hub-data.mts → /intelligence-hub/map.json) from the world-atlas
// package: Natural Earth 1:110m country boundaries, public domain.
// Access: hover or focus shows the value; arrow keys move between jurisdictions and Enter opens the profile; on touch
// screens the first tap selects and the panel under the map carries the link; the same values are listed as a table.
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { T, HUB, get, countryHref, fill, num, flagOf, useSmall, patchQuery } from './lib.js';
import { Select } from './ui.jsx';

const M = T.map;
const RAMP = ['var(--s1)', 'var(--s2)', 'var(--s3)', 'var(--s4)'];
const NONE = '#B8B2A4', EMPTY = 'var(--s0)';
const CLASS_FILL = { strategy: { adopted: 'var(--s3)', in_preparation: 'var(--s1)', none: NONE, no_records: EMPTY }, law: { in_force: 'var(--s4)', adopted: 'var(--s3)', proposed: 'var(--s1)', none: NONE, no_records: EMPTY } };
const GROUPS = [['eu', 'European Union'], ['western_balkans', 'Western Balkans'], ['wider_europe', 'Wider Europe'], ['north_america', 'North America'], ['latin_america', 'Latin America and the Caribbean'], ['east_asia', 'East Asia'], ['south_asia', 'South Asia'], ['southeast_asia', 'Southeast Asia'], ['middle_east', 'Middle East'], ['sub_saharan_africa', 'Sub-Saharan Africa'], ['oceania', 'Oceania'], ['oecd', 'OECD'], ['coe', 'Council of Europe'], ['g7', 'G7'], ['g20', 'G20'], ['asean', 'ASEAN'], ['african_union', 'African Union']];
let shapesPromise = null, metricsPromise = null, groupsPromise = null;
const binOf = (bins, v) => bins.findIndex(([a, b]) => v >= a && (b == null || v <= b));
const binLabel = ([a, b]) => (b == null ? `${a}+` : a === b ? `${a}` : `${a}–${b}`);

export default function WorldMap({ initialMetric = 'law', metricInUrl = false }) {
  const [shapes, setShapes] = useState(null);
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);
  const [members, setMembers] = useState(null);
  const [metric, setMetricState] = useState(initialMetric);
  const [group, setGroupState] = useState('');
  // The highlighted group of countries is kept in the address (?highlight=), so a link shows the same map.
  const setGroup = (g) => { setGroupState(g); patchQuery({ highlight: g }); };
  useEffect(() => { const read = () => { const g = new URLSearchParams(location.search).get('highlight') ?? ''; setGroupState(GROUPS.some(([c]) => c === g) ? g : ''); }; read(); window.addEventListener('popstate', read); return () => window.removeEventListener('popstate', read); }, []);
  const [tip, setTip] = useState(null);
  const [sel, setSel] = useState(null);
  const box = useRef(null);
  const small = useSmall();
  useEffect(() => { shapesPromise ??= fetch('/intelligence-hub/map.json').then((r) => r.json()).catch(() => null); shapesPromise.then(setShapes); }, []);
  useEffect(() => { metricsPromise ??= get('/map-metrics').catch(() => null); metricsPromise.then((d) => (d ? setData(d) : setFailed(true))); }, []);
  useEffect(() => { if (!group || members) return; groupsPromise ??= get('/countries').then((d) => new Map(d.items.map((f) => [f.code, f.groups]))).catch(() => new Map()); groupsPromise.then(setMembers); }, [group]);
  useEffect(() => { if (!metricInUrl) return; const m = new URLSearchParams(location.search).get('metric'); if (m && M.metrics[m]) setMetricState(m); }, []);
  const setMetric = (m) => { setMetricState(m); if (metricInUrl) { patchQuery({ metric: m }); } };

  const defs = data?.metrics ?? {};
  const def = defs[metric];
  const by = useMemo(() => new Map((data?.items ?? []).map((f) => [f.code, f])), [data]);
  const withRecords = useMemo(() => (data?.items ?? []).filter((f) => f.records > 0), [data]);
  const order = useMemo(() => (data?.items ?? []).filter((f) => shapes?.shapes.some((s) => s.c === f.code)), [data, shapes]);

  const colour = (f) => {
    if (!f) return '#E9E6DF';
    if (def?.classes) return CLASS_FILL[metric]?.[f[metric]] ?? EMPTY;
    const i = binOf(def?.bins ?? [], f[metric] ?? 0);
    return i < 0 ? EMPTY : RAMP[i];
  };
  const valueText = (f) => {
    if (!f || !def) return '';
    if (def.classes) return def.classes[f[metric]] ?? '';
    const v = f[metric] ?? 0;
    return v > 0 ? `${def.label}: ${num(v)}` : def.zero;
  };
  const legend = !def ? [] : def.classes ? Object.entries(def.classes).map(([k, l]) => [CLASS_FILL[metric]?.[k] ?? EMPTY, l]) : [...def.bins.map((b, i) => [RAMP[i], binLabel(b)]), [EMPTY, def.zero]];
  const show = (e, code) => {
    const f = by.get(code);
    if (!f || !box.current) return setTip(null);
    const r = box.current.getBoundingClientRect();
    setTip({ x: Math.max(0, Math.min(e.clientX - r.left + 12, r.width - 250)), y: e.clientY - r.top + 12, name: f.name, text: valueText(f), records: f.records });
  };
  const open = (f) => { if (f?.slug) location.href = countryHref(f.slug); };
  const click = (e, code) => {
    const f = by.get(code);
    if (!f) return;
    // A mouse goes straight to the profile; a finger first selects, and the panel below offers the link.
    if (e.pointerType === 'touch' || e.pointerType === 'pen' || (typeof matchMedia === 'function' && !matchMedia('(hover: hover)').matches)) { setSel(code); setTip(null); } else open(f);
  };
  const key = (e) => {
    if (!order.length) return;
    const i = order.findIndex((f) => f.code === sel);
    if (['ArrowRight', 'ArrowDown'].includes(e.key)) { e.preventDefault(); setSel(order[(i + 1) % order.length].code); }
    else if (['ArrowLeft', 'ArrowUp'].includes(e.key)) { e.preventDefault(); setSel(order[(i - 1 + order.length) % order.length].code); }
    else if (e.key === 'Home') { e.preventDefault(); setSel(order[0].code); }
    else if (e.key === 'End') { e.preventDefault(); setSel(order[order.length - 1].code); }
    else if (e.key === 'Enter' && sel) open(by.get(sel));
    else if (e.key === 'Escape') setSel(null);
  };
  const picked = sel ? by.get(sel) : null;

  return (
    <div class="hb-mapblock" data-metric={metric}>
      <div class="hb-map-controls" data-no-print>
        <Select label={M.metric} value={metric} onChange={setMetric} options={Object.entries(M.metrics)} any={null} />
        <Select label={M.group} value={group} onChange={setGroup} options={GROUPS} any={M.noGroup} />
      </div>
      {failed && <p class="hb-note" role="alert">{T.common.error}</p>}
      <div class="hb-map" ref={box} onMouseLeave={() => setTip(null)}>
        {shapes ? (
          <svg viewBox={`0 0 ${shapes.w} ${shapes.h}`} role="group" tabindex="0" aria-label={`${M.label}: ${M.metrics[metric]}. ${M.keys}`} aria-describedby="hb-map-sel" onKeyDown={key}>
            {shapes.shapes.map((s) => {
              const f = by.get(s.c);
              const out = group && members && !(members.get(s.c) ?? []).includes(group);
              return <path d={s.d} fill={colour(f)} class={`${f ? '' : 'is-none'} ${out ? 'is-out' : ''} ${sel === s.c ? 'is-sel' : ''}`} data-code={s.c}
                onPointerMove={(e) => e.pointerType === "mouse" && show(e, s.c)} onClick={(e) => click(e, s.c)}><title>{f ? `${f.name}: ${valueText(f)}` : ''}</title></path>;
            })}
          </svg>
        ) : <div style="aspect-ratio:960/470;background:#F1EEE6;border-radius:2px" aria-hidden="true" />}
        {tip && <div class="hb-tip" style={`left:${tip.x}px;top:${tip.y}px`} aria-hidden="true"><strong>{tip.name}</strong>{tip.text}{tip.records ? <><br />{fill(M.tooltipRecords, { n: tip.records })}</> : null}</div>}
      </div>
      <p class="hb-map-sel" id="hb-map-sel" role="status">
        {picked ? <><strong>{flagOf(picked.code) && <span aria-hidden="true">{flagOf(picked.code)} </span>}{picked.name}</strong> — {valueText(picked)}{picked.records ? ` · ${fill(M.tooltipRecords, { n: picked.records })}` : ''}{picked.eu_member && metric === 'law' ? ` · ${M.euApplies}` : ''} <a class="hb-btn hb-btn--ghost" href={countryHref(picked.slug)}>{M.openProfile} →</a></> : <span class="hb-muted">{M.hint}</span>}
      </p>
      <ul class="hb-legend" aria-label={M.legend}>{legend.map(([c, l]) => <li><i style={`background:${c}`} aria-hidden="true" />{l}</li>)}</ul>
      {def && <p class="hb-map-def"><strong>{def.label}.</strong> {def.definition} {data?.note}</p>}
      {data && <details class="hb-legendbox" open={small}>
        <summary>{fill(M.listTitle, { n: withRecords.length })}</summary>
        {withRecords.length ? <div class="hb-table-wrap" style="margin-top:10px;max-height:420px;overflow:auto" tabindex="0" role="region" aria-label={M.metrics[metric]}><table class="hb-table">
          <caption class="visually-hidden">{M.metrics[metric]}</caption>
          <thead><tr><th scope="col">{T.record.country}</th><th scope="col">{M.metrics[metric]}</th><th scope="col" class="hb-num">{T.countries.records}</th></tr></thead>
          <tbody>{withRecords.map((f) => <tr><th scope="row"><a href={countryHref(f.slug)}>{f.name}</a></th><td>{valueText(f)}</td><td class="hb-num">{num(f.records)}</td></tr>)}</tbody>
        </table></div> : <p class="hb-empty" style="margin-top:10px">{T.verify.noRecordsYet}</p>}
        <p class="hb-small hb-muted" style="margin:8px 0 0">{fill(M.listRest, { n: (data.items.length - withRecords.length) })} <a href={`${HUB}/countries/`}>{T.countries.title} →</a></p>
      </details>}
    </div>
  );
}
