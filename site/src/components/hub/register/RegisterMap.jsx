// World map of the Algorithm Register: countries coloured by the number of declared systems (/v1/algorithms/map).
// One teal hue, light to dark, in fixed classes; the same shapes, legend and tooltip pattern as the law database's
// map (WorldMap.jsx). A darker country publishes more entries: the note above the map says so in words.
// Access: hover or focus shows the value; arrow keys move between countries and Enter opens the country page; on touch
// screens the first tap selects and the line under the map carries the link; every value is also listed as a table.
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { U, useAr, fill, num, arCountryHref, flag, countryName, useSmall, ArState } from './lib.jsx';

const D = U.dash;
const RAMP = ['var(--s1)', 'var(--s2)', 'var(--s3)', 'var(--s4)'];
const BINS = [[1, 49], [50, 249], [250, 999], [1000, null]];
const binOf = (v) => BINS.findIndex(([a, b]) => v >= a && (b == null || v <= b));
const binLabel = ([a, b]) => (b == null ? `${num(a)}+` : `${num(a)}–${num(b)}`);
let shapesPromise = null;

export default function RegisterMap({ kind = '' }) {
  const [shapes, setShapes] = useState(null);
  const [tip, setTip] = useState(null);
  const [sel, setSel] = useState(null);
  const box = useRef(null);
  const small = useSmall();
  const s = useAr(`/map${kind ? `?kind=${kind}` : ''}`);
  useEffect(() => { shapesPromise ??= fetch('/intelligence-hub/map.json').then((r) => r.json()).catch(() => null); shapesPromise.then(setShapes); }, []);
  const items = s.data?.items ?? [];
  const by = useMemo(() => new Map(items.map((f) => [f.code, f])), [s.data]);
  const onMap = useMemo(() => items.filter((f) => shapes?.shapes.some((x) => x.c === f.code)), [s.data, shapes]);
  const offMap = useMemo(() => (shapes ? items.filter((f) => !shapes.shapes.some((x) => x.c === f.code)) : []), [s.data, shapes]);
  const text = (f) => `${f.n === 1 ? D.mapTip1 : fill(D.mapTip, { n: num(f.n) })}${f.official != null && f.official !== f.n ? ` · ${fill(D.mapOfficial, { n: num(f.official) })}` : ''}`;
  const show = (e, code) => {
    const f = by.get(code);
    if (!f || !box.current) return setTip(null);
    const r = box.current.getBoundingClientRect();
    setTip({ x: Math.max(0, Math.min(e.clientX - r.left + 12, r.width - 250)), y: e.clientY - r.top + 12, f });
  };
  const open = (f) => { if (f) location.href = arCountryHref(f.code); };
  const click = (e, code) => {
    const f = by.get(code);
    if (!f) return;
    if (e.pointerType === 'touch' || e.pointerType === 'pen' || (typeof matchMedia === 'function' && !matchMedia('(hover: hover)').matches)) { setSel(code); setTip(null); } else open(f);
  };
  const key = (e) => {
    if (!onMap.length) return;
    const i = onMap.findIndex((f) => f.code === sel);
    if (['ArrowRight', 'ArrowDown'].includes(e.key)) { e.preventDefault(); setSel(onMap[(i + 1) % onMap.length].code); }
    else if (['ArrowLeft', 'ArrowUp'].includes(e.key)) { e.preventDefault(); setSel(onMap[(i - 1 + onMap.length) % onMap.length].code); }
    else if (e.key === 'Home') { e.preventDefault(); setSel(onMap[0].code); }
    else if (e.key === 'End') { e.preventDefault(); setSel(onMap[onMap.length - 1].code); }
    else if (e.key === 'Enter' && sel) open(by.get(sel));
    else if (e.key === 'Escape') setSel(null);
  };
  const picked = sel ? by.get(sel) : null;
  const sorted = [...items].sort((a, b) => b.n - a.n);

  return (
    <div class="hb-mapblock" data-register-map>
      {s.error && <ArState s={s} />}
      <div class="hb-map" ref={box} onMouseLeave={() => setTip(null)}>
        {shapes ? (
          <svg viewBox={`0 0 ${shapes.w} ${shapes.h}`} role="group" tabindex="0" aria-label={`${D.mapLabel}. ${D.mapKeys}`} aria-describedby="ar-map-sel" onKeyDown={key}>
            {shapes.shapes.map((x) => {
              const f = by.get(x.c);
              return <path d={x.d} fill={f && f.n > 0 ? RAMP[binOf(f.n)] : 'var(--s0)'} class={`${f ? '' : 'is-none'} ${sel === x.c ? 'is-sel' : ''}`} data-code={x.c} data-n={f?.n ?? 0}
                onPointerMove={(e) => e.pointerType === 'mouse' && show(e, x.c)} onClick={(e) => click(e, x.c)}><title>{f ? `${countryName(f.code, f.name)}: ${text(f)}` : ''}</title></path>;
            })}
          </svg>
        ) : <div style="aspect-ratio:960/470;background:#F1EEE6" aria-hidden="true" />}
        {tip && <div class="hb-tip" style={`left:${tip.x}px;top:${tip.y}px`} aria-hidden="true"><strong>{countryName(tip.f.code, tip.f.name)}</strong>{tip.f.n === 1 ? D.mapTip1 : fill(D.mapTip, { n: num(tip.f.n) })}{tip.f.official != null && tip.f.official !== tip.f.n ? <><br />{fill(D.mapOfficial, { n: num(tip.f.official) })}</> : null}</div>}
      </div>
      <p class="hb-map-sel" id="ar-map-sel" role="status">
        {picked ? <><strong>{flag(picked.code) && <span aria-hidden="true">{flag(picked.code)} </span>}{countryName(picked.code, picked.name)}</strong> — {text(picked)} <a class="hb-btn hb-btn--ghost" href={arCountryHref(picked.code)}>{D.mapOpen} →</a></> : <span class="hb-muted">{D.mapHint}</span>}
      </p>
      <ul class="hb-legend" aria-label={D.mapLegend}>
        <li class="ar-legend__t">{D.mapLegend}</li>
        {BINS.map((b, i) => <li><i style={`background:${RAMP[i]}`} aria-hidden="true" />{binLabel(b)}</li>)}
        <li><i style="background:var(--s0)" aria-hidden="true" />{D.mapNone}</li>
      </ul>
      {!!offMap.length && <p class="hb-map-def" data-off-map>{D.mapOff} {offMap.map((f, i) => <>{i > 0 && ', '}<a href={arCountryHref(f.code)}>{countryName(f.code, f.name)}</a> ({num(f.n)})</>)}.</p>}
      {s.data && <details class="hb-legendbox" open={small}>
        <summary>{fill(D.mapList, { n: items.length })}</summary>
        <div class="hb-table-wrap" style="margin-top:10px;max-height:420px;overflow:auto" tabindex="0" role="region" aria-label={D.mapLegend}><table class="hb-table">
          <caption class="visually-hidden">{D.mapLabel}</caption>
          <thead><tr><th scope="col">{D.country}</th><th scope="col" class="hb-num">{D.systemsCol}</th><th scope="col" class="hb-num">{D.official}</th></tr></thead>
          <tbody>{sorted.map((f) => <tr><th scope="row"><a href={arCountryHref(f.code)}>{countryName(f.code, f.name)}</a></th><td class="hb-num">{num(f.n)}</td><td class="hb-num">{f.official != null ? num(f.official) : ''}</td></tr>)}</tbody>
        </table></div>
      </details>}
    </div>
  );
}
