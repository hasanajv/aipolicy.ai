// "One key question per observatory" (moved from the home page to the Observatories page, owner's home restructure of
// 2 Dec 2026; the component and its wording are unchanged: content/home-design.json live.multiples). For each
// observatory that has published items: its first key question that has a figure, with the figure and, where the API
// returns one, its bar chart (GET /v1/observatories, then /{key}, /{key}/summary and /{key}/indicators). PUBLISHED data
// only; nothing is typed in. Without the API, or when no observatory has a figure, nothing is shown.
import { obsHref, OBS_PARTS } from '../../lib/obs-address.js';   // Phase 1 regrouping: new observatory addresses
import O from '../../content/arms/observatories.json';
import { useEffect, useState } from 'preact/hooks';
import H from '../../content/home-design.json';
import { API_BASE, apiEnabled } from '../../lib/api.js';
import { hiddenHref } from '../../lib/features.js';
import { Figure, Chart } from '../ds/Figure.jsx';
import { hbars, C } from '../ds/charts.js';
import '../../styles/ds.css';

const L = H.live;
const fill = (t, o) => String(t).replace(/\{(\w+)\}/g, (_, k) => String(o[k] ?? ''));
const strip = (t) => String(t ?? '').replace(/^DRAFT\s*[—–-]\s*/, '');
const nf = new Intl.NumberFormat('en-GB');
const getJson = (path) => fetch(`${API_BASE}${path}`, { credentials: 'omit', referrerPolicy: 'no-referrer' }).then((r) => (r.ok ? r.json() : null)).catch(() => null);

// The figure that answers a key question, as { value, text } for a headline.
function figure(h) {
  if (!h || (!h.value && !h.text)) return null;
  if (h.kind === 'share' || (h.kind === 'distinct' && h.of_distinct)) return h.of > 0 ? { value: fill(L.multiples.of, { value: nf.format(h.value), of: nf.format(h.of) }), text: strip(h.label) } : null;
  if (h.kind === 'top' || h.kind === 'next') return h.text ? { value: nf.format(h.value || 0), text: `${strip(h.label)}: ${String(h.text).split(' — ')[0]}` } : null;
  if (h.kind === 'rising') return h.insufficient || h.value == null ? null : { value: nf.format(h.value), text: strip(h.label) };
  return h.value ? { value: nf.format(h.value), text: strip(h.label) } : null;
}
// Phase 8 B #6: one card per regrouped observatory (the four of content/arms/observatories.json, in their order): its
// first key question with a figure across the observatory's parts, numbered as the observatory cards (2.1-2.4).
const obsOf = (apiKey, tracker) => OBS_PARTS.find((p) => p.part.api === apiKey && (!p.part.scope || (p.part.scope.trackers ?? []).includes(tracker)));
async function loadMultiples() {
  const idx = await getJson('/v1/observatories');
  const withData = (idx?.items ?? []).filter((o) => o.published_items > 0 && !hiddenHref(obsHref(o.key)));
  const found = (await Promise.all(withData.map(async (o) => {
    const [ov, sum, ind] = await Promise.all([getJson(`/v1/observatories/${o.key}`), getJson(`/v1/observatories/${o.key}/summary`), getJson(`/v1/observatories/${o.key}/indicators`)]);
    const heads = Object.fromEntries((sum?.headlines ?? []).map((h) => [h.id, h])), charts = Object.fromEntries((ind?.charts ?? []).map((c) => [c.id, c]));
    const out = [];
    for (const q of ov?.questions ?? []) {
      const fh = (q.headlines ?? []).map((id) => heads[id]).find((h) => figure(h));
      const fig = fh && figure(fh);
      if (!fig) continue;
      // a view split between parts (Phase 1): the question belongs to the part that shows the figure's tracker
      const part = obsOf(o.key, fh.tracker);
      if (!part || hiddenHref(part.href)) continue;
      const chart = (q.charts ?? []).map((id) => charts[id]).find((c) => c && Array.isArray(c.bars) && c.bars.some((b) => b.total > 0));
      out.push({ key: o.key, tracker: fh.tracker, part, question: strip(q.question), fig, chart });
    }
    return out;
  }))).flat();
  return O.items.map((obs, i) => {
    const mine = found.filter((x) => x.part.obs.slug === obs.slug).sort((a, b) => a.part.index - b.part.index);
    const first = mine[0];
    return first ? { ...first, name: obs.name, no: obs.num ?? String(i + 1), href: first.part.href } : null;
  }).filter(Boolean);
}

const PALETTE = [C.c1, C.other, C.c3, C.c4];
function barsOf(chart) {
  const bars = chart.bars.filter((b) => b.total > 0).slice(0, 5), series = (chart.series ?? []).slice(0, 4).map((s, i) => ({ name: s.label, color: s.key === 'not_stated' ? C.other : PALETTE[i === 1 && s.key !== 'not_stated' ? 2 : i] ?? C.c1, key: s.key }));
  const rows = bars.map((b) => ({ label: b.label, vals: series.map((s) => b.parts?.find((p) => p.key === s.key)?.n ?? 0) }));
  return { svg: hbars(rows, series, { W: 320, labelW: 168, bh: 12, gap: 10, axis: false, fs: 13.5, wrap: true, right: 30, label: strip(chart.label) }), shown: bars.length, total: chart.bars.filter((b) => b.total > 0).length + (chart.other?.values ?? 0), legend: series.length > 1 ? series.map((s) => ({ label: s.name, color: s.color })) : null };
}


export default function ObsKeyQuestions() {
  const [items, set] = useState(null);
  useEffect(() => {
    if (!apiEnabled) return undefined;
    let on = true;
    loadMultiples().catch(() => []).then((x) => { if (on) set(x ?? []); });
    return () => { on = false; };
  }, []);
  if (!apiEnabled || (items && !items.length)) return null;
  return (
    <section class="arm-section okq" aria-labelledby="okq-h" aria-busy={items ? 'false' : 'true'} data-no-justify>
      <div class="okq__head"><h2 class="arm-h2" id="okq-h">{L.multiples.title}</h2><p>{L.multiples.intro}</p></div>
      {!items ? <div class="okq__wait"><p class="visually-hidden">{L.loading}</p><div class="okq__skel" aria-hidden="true"><i /><i /><i /><i /></div></div> : (
        <div class="okq__grid">
          {items.map((s) => {
            const b = s.chart ? barsOf(s.chart) : null;
            return (
              <Figure as="h3" no={s.no} kicker={s.name} title={s.question} headline={s.fig} legend={b?.legend}
                chart={b && <Chart svg={b.svg} />} foot={b && b.total > b.shown ? fill(L.multiples.shown, { n: b.shown, total: b.total }) : undefined}
                more={{ href: s.href, label: L.multiples.open }} />
            );
          })}
        </div>
      )}
    </section>
  );
}
