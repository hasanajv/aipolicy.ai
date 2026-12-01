// Worked examples on the matrix methodology page (/ai-law-provisions/methodology/#figures): three small figures counted
// in the browser from the published answers (GET /v1/law-provisions/matrix), each by the written rule beside it, drawn
// with the design system's Figure (Chart / Table / Rule as layers). Real data only: without the API, or before anything
// is published, the figures are left out (docs/DESIGN-SYSTEM.md: a figure without data is not shown).
// General laws relevant to AI are never counted into an AI-law figure; they are stated apart.
// Wording: content/law-provisions.json → design.figures (DRAFT). `rules`: rows of the "Each figure and its rule" table
// and the Compare rules, passed from the page so the methodology content stays out of the browser bundle.
import { useEffect, useRef, useState } from 'preact/hooks';
import { apiEnabled, fill, useJson } from '../dbviz/lib.js';
import { Figure, Chart, DataTable, MethodSheet } from '../ds/Figure.jsx';
import { hbars, C as COLORS } from '../ds/charts.js';
import T from '../../content/law-provisions.json';
import { Mark, VALUE_KEYS, valueLabel } from './marks.jsx';
import { compareRow, headName, isGeneral } from './ProvisionMatrix.jsx';

const F = T.design.figures;
function useWidth(initial = 640) {
  const ref = useRef(null);
  const [w, setW] = useState(initial);
  useEffect(() => {
    const el = ref.current; if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(280, Math.round(e.contentRect.width))));
    ro.observe(el); return () => ro.disconnect();
  }, []);
  return [ref, w];
}

export default function MethodFigures({ rules = {}, labels = {} }) {
  const { data } = useJson(apiEnabled ? '/v1/law-provisions/matrix' : null);
  const [ref, outer] = useWidth();
  const W = Math.max(250, outer - (outer < 700 ? 32 : 48));   // the chart is drawn at the width it is shown at, inside the figure's frame
  if (!data?.laws?.length) return <div ref={ref} />;
  const ai = data.laws.filter((l) => !isGeneral(l)), gen = data.laws.filter(isGeneral);
  const cellsOf = (ls) => ls.flatMap((l) => Object.values(data.cells?.[l.id] ?? {}));
  const aiCells = cellsOf(ai), genCells = cellsOf(gen);
  const keys = data.values?.map((v) => v.key) ?? VALUE_KEYS;
  const byValue = keys.map((k) => ({ k, n: aiCells.filter((c) => c.value === k).length }));
  const total = data.provisions.length;
  const perLaw = ai.map((l) => ({ l, n: Object.keys(data.cells?.[l.id] ?? {}).length }));
  const full = perLaw.filter((x) => x.n === total).length;
  const chosen = ai.slice(0, 3);
  const states = data.provisions.map((p) => compareRow(data.cells, chosen, p.key));
  const nDiff = states.filter((s) => s === 'diff').length;
  const sample = data.provisions.slice(0, 6);
  const phone = W < 520, lw = phone ? 120 : 190, fs = phone ? 13 : 12.5;
  const rule = (rows) => <MethodSheet rows={rows.filter((r) => r && r.v)} />;
  const genLine = gen.length > 0 && <p class="mxm-genrow"><span class="ds-tag mx-gentag">{labels.kindGeneral}</span>{F.byValue.generalRow}: {genCells.length}</p>;
  if (!aiCells.length) return <div ref={ref} />;
  return (
    <div class="mxm-figs" ref={ref} data-no-justify>
      <p class="ds-key mxm-figs__k">{F.key}</p>
      <p class="mxm-figs__i">{F.intro}</p>
      <Figure no={F.byValue.no} title={F.byValue.title} as="h3" headline={{ value: aiCells.length.toLocaleString('en'), text: F.byValue.headline }} tabs={F.tabs}
        chart={<><Chart svg={hbars(byValue.map((x) => ({ label: valueLabel(x.k), vals: [x.n] })), [{ name: F.byValue.answers, color: COLORS.c1 }], { W, labelW: phone ? 112 : 140, fs, right: 48, axis: false, label: F.byValue.aria })} />
          <p class="mxm-sum">{fill(F.byValue.sum, { parts: byValue.map((x) => x.n).join(' + '), total: aiCells.length })}</p>{genLine}</>}
        table={<DataTable caption={F.byValue.aria} head={[F.byValue.value, { label: F.byValue.answers, n: true }]} rows={byValue.map((x) => [<span class="mx-v"><Mark v={x.k} />{valueLabel(x.k)}</span>, x.n])} />}
        method={rule([{ k: rules.cells?.[0], v: rules.cells?.[2] }, { k: rules.byValue?.[0], v: rules.byValue?.[2] }])} />
      <Figure no={F.byLaw.no} title={F.byLaw.title} as="h3" headline={{ value: `${full} of ${ai.length}`, text: fill(F.byLaw.headline, { total }) }} tabs={F.tabs}
        chart={<Chart svg={hbars(perLaw.map((x) => ({ label: headName(x.l, 60), vals: [x.n] })), [{ name: F.byLaw.answers, color: COLORS.c1 }], { W, labelW: lw, fs, right: 40, max: total, bh: 12, gap: 9, ticks: [0, total], label: F.byLaw.aria })} />}
        table={<DataTable caption={F.byLaw.aria} head={[F.byLaw.law, { label: F.byLaw.answers, n: true }]} rows={perLaw.map((x) => [x.l.short_name, x.n])} />}
        method={rule([{ k: rules.byLaw?.[0], v: rules.byLaw?.[2] }, { k: rules.laws?.[0], v: rules.laws?.[2] }])} />
      {chosen.length >= 2 && (
        <Figure no={F.compare.no} title={F.compare.title} as="h3" headline={{ value: `${nDiff} of ${total}`, text: fill(F.compare.headline, { laws: chosen.map((l) => headName(l, 40)).join(', ') }) }} tabs={{ chart: F.tabs.chart, method: F.tabs.method }}
          chart={<div class="ds-scroll" tabIndex={0} role="region" aria-label={F.compare.title}>
            <table class="mxm-fig-mini"><caption class="ds-sr">{F.compare.title}</caption>
              <thead><tr><th scope="col">{F.compare.question}</th>{chosen.map((l) => <th scope="col">{headName(l, 24)}</th>)}<th scope="col">{F.compare.result}</th></tr></thead>
              <tbody>{sample.map((p) => { const s = compareRow(data.cells, chosen, p.key); return (
                <tr class={`is-${s}`}><th scope="row">{p.label}</th>{chosen.map((l) => { const v = data.cells?.[l.id]?.[p.key]?.value; return <td><span class="mx-v"><Mark v={v} />{valueLabel(v)}</span></td>; })}
                  <td class="mxm-res">{s === 'diff' ? F.compare.differs : s === 'same' ? F.compare.same : F.compare.notCompared}</td></tr>); })}</tbody></table></div>}
          method={rule((rules.compare ?? []).map((v, i) => ({ k: `${F.ruleLabel} ${i + 1}`, v })))}
          foot={fill(F.compare.foot, { n: sample.length })} />)}
    </div>
  );
}
