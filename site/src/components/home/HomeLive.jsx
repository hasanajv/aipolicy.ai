// "What is new, and what it shows" on the home page (design pass, 1 Dec 2026): featured content read from the public
// API in the browser. PUBLISHED data only; there is no sample data and nothing is typed in:
//   - Latest confirmed records   the most recently published record of each of five databases
//                                (GET /v1/{dataset}/records?sort=-published&pageSize=1). Each says "source checked"
//                                only when the API states it for THAT record: claim-to-source support "supported" (or
//                                evidence class "verified") in GET /v1/records/{dataset}/{id}/meta AND a quoted source in
//                                the record itself; otherwise "source linked" when it has a source address, else
//                                nothing (lead decision 1 Dec 2026, "Truthful verification wording")
//   - Today's top 5              the approved daily selection (GET /v1/news/digest); the panel is not shown when no
//                                day is approved
//   - From the Provision Matrix  one provision across every coded law, with one exact quotation from the API
//                                (GET /v1/law-provisions/provisions/{key})
//   - One key question per observatory   for each observatory that has published items: its first key question that
//                                has a figure, with the figure and, where the API returns one, its bar chart
//                                (GET /v1/observatories, then /{key}, /{key}/summary and /{key}/indicators)
// A panel without data is left out; when nothing at all can be shown (no API, or nothing published) the whole section
// is left out. Wording: content/home-design.json `live` (DRAFT). "DRAFT — " prefixes of API wording are removed.
import { useEffect, useState } from 'preact/hooks';
import H from '../../content/home-design.json';
import { API_BASE, apiEnabled } from '../../lib/api.js';
import { hiddenHref } from '../../lib/features.js';
import { Figure, Chart } from '../ds/Figure.jsx';
import { Quote } from '../ds/Sheet.jsx';
import { StatusChip } from '../ds/StatusChip.jsx';
import { hbars, C } from '../ds/charts.js';
import '../../styles/ds.css';
import '../../styles/home-ds.css';

const L = H.live;
const fill = (t, o) => String(t).replace(/\{(\w+)\}/g, (_, k) => String(o[k] ?? ''));
const strip = (t) => String(t ?? '').replace(/^DRAFT\s*[—–-]\s*/, '');
const nf = new Intl.NumberFormat('en-GB');
const getJson = (path) => fetch(`${API_BASE}${path}`, { credentials: 'omit', referrerPolicy: 'no-referrer' }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
const safeUrl = (u) => { try { const x = new URL(u); return /^https?:$/.test(x.protocol) ? x.toString() : null; } catch { return null; } };
const utcTime = (iso) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? '' : `${d.toISOString().slice(11, 16)} UTC`; };
const dayText = (iso) => { const d = new Date(`${iso}T00:00:00Z`); return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }); };

async function loadRecords() {
  const [ds, ...lists] = await Promise.all([getJson('/v1/datasets'), ...L.records.datasets.map((d) => getJson(`${d.api}/records?sort=-published&pageSize=1`))]);
  const names = Object.fromEntries((ds?.items ?? []).map((d) => [d.id, d.short_name ?? d.name]));
  const recs = L.records.datasets.map((d, i) => { const r = lists[i]?.items?.[0]; return r ? { id: r.id, title: r.title, country: r.country, at: r.published_at, href: `${d.base}record/?id=${encodeURIComponent(r.id)}`, db: names[d.id] ?? '', api: d.api, dataset: d.id } : null; })
    .filter(Boolean).sort((a, b) => String(b.at).localeCompare(String(a.at)));
  // what the API states about each record's source: never assumed
  await Promise.all(recs.map(async (r) => {
    const meta = (await getJson(`/v1/records/${r.dataset}/${encodeURIComponent(r.id)}/meta`))?.record;
    r.source = meta?.source?.url ? 'linked' : null;
    if (meta && (meta.verification?.claim_support === 'supported' || meta.evidence_class === 'verified')) {
      const full = await getJson(`${r.api}/records/${encodeURIComponent(r.id)}`);
      if ((full?.sources ?? []).some((s) => s.quote && s.url)) r.source = 'checked';
    }
  }));
  return recs;
}
async function loadDigest() {
  const d = await getJson('/v1/news/digest');
  const items = (d?.items ?? []).filter((x) => x.headline && safeUrl(x.url)).slice(0, 5);
  return d?.day && items.length ? { day: d.day, items } : null;
}
async function loadMatrix() {
  const d = await getJson(`/v1/law-provisions/provisions/${L.matrix.provision}`);
  const rows = (d?.laws ?? []).filter((x) => x.cell);
  if (!rows.length) return null;
  const quoted = rows.find((x) => x.law.id === L.matrix.quoteLaw && x.cell.quote) ?? rows.find((x) => x.cell.value === 'present' && x.cell.quote && x.cell.quote_language === 'en');
  return { question: d.provision.question, rows, quoted, present: rows.filter((x) => x.cell.value === 'present').length, partial: rows.filter((x) => x.cell.value === 'partial').length };
}
// The figure that answers a key question, as { value, text } for a headline.
function figure(h) {
  if (!h || (!h.value && !h.text)) return null;
  if (h.kind === 'share' || (h.kind === 'distinct' && h.of_distinct)) return h.of > 0 ? { value: fill(L.multiples.of, { value: nf.format(h.value), of: nf.format(h.of) }), text: strip(h.label) } : null;
  if (h.kind === 'top' || h.kind === 'next') return h.text ? { value: nf.format(h.value || 0), text: `${strip(h.label)}: ${String(h.text).split(' — ')[0]}` } : null;
  if (h.kind === 'rising') return h.insufficient || h.value == null ? null : { value: nf.format(h.value), text: strip(h.label) };
  return h.value ? { value: nf.format(h.value), text: strip(h.label) } : null;
}
async function loadMultiples() {
  const idx = await getJson('/v1/observatories');
  const withData = (idx?.items ?? []).filter((o) => o.published_items > 0 && !hiddenHref(`/observatories/${o.key}/`));
  const out = await Promise.all(withData.map(async (o) => {
    const [ov, sum, ind] = await Promise.all([getJson(`/v1/observatories/${o.key}`), getJson(`/v1/observatories/${o.key}/summary`), getJson(`/v1/observatories/${o.key}/indicators`)]);
    const heads = Object.fromEntries((sum?.headlines ?? []).map((h) => [h.id, h])), charts = Object.fromEntries((ind?.charts ?? []).map((c) => [c.id, c]));
    for (const q of ov?.questions ?? []) {
      const fig = (q.headlines ?? []).map((id) => figure(heads[id])).find(Boolean);
      if (!fig) continue;
      const chart = (q.charts ?? []).map((id) => charts[id]).find((c) => c && Array.isArray(c.bars) && c.bars.some((b) => b.total > 0));
      return { key: o.key, name: o.short_name ?? o.name, position: o.position, question: strip(q.question), fig, chart };
    }
    return null;
  }));
  return out.filter(Boolean).sort((a, b) => a.position - b.position);
}

const PALETTE = [C.c1, C.other, C.c3, C.c4];
function barsOf(chart) {
  const bars = chart.bars.filter((b) => b.total > 0).slice(0, 5), series = (chart.series ?? []).slice(0, 4).map((s, i) => ({ name: s.label, color: s.key === 'not_stated' ? C.other : PALETTE[i === 1 && s.key !== 'not_stated' ? 2 : i] ?? C.c1, key: s.key }));
  const rows = bars.map((b) => ({ label: b.label, vals: series.map((s) => b.parts?.find((p) => p.key === s.key)?.n ?? 0) }));
  return { svg: hbars(rows, series, { W: 320, labelW: 168, bh: 12, gap: 10, axis: false, fs: 13.5, right: 30, label: strip(chart.label) }), shown: bars.length, total: chart.bars.filter((b) => b.total > 0).length + (chart.other?.values ?? 0), legend: series.length > 1 ? series.map((s) => ({ label: s.name, color: s.color })) : null };
}

const lawTag = (law) => { const p = String(law.id).split('-'); return p[0] === 'us' && p[1]?.length === 2 ? `US-${p[1].toUpperCase()}` : law.country; };

export default function HomeLive() {
  const [d, set] = useState(null);
  useEffect(() => {
    if (!apiEnabled) return undefined;
    let on = true;
    Promise.all([loadRecords(), loadDigest(), loadMatrix(), loadMultiples()].map((p) => p.catch(() => null))).then(([records, digest, matrix, multiples]) => { if (on) set({ records: records ?? [], digest, matrix, multiples: multiples ?? [] }); });
    return () => { on = false; };
  }, []);
  // Without the API there is nothing to show: no section. While the answer is on its way the section holds its place.
  if (!apiEnabled) return null;
  if (d && !d.records.length && !d.digest && !d.matrix && !d.multiples.length) return null;
  const M = L.matrix;
  return (
    <section class="ds-band ds-band--tint hm" id="live" aria-labelledby="live-h" aria-busy={d ? 'false' : 'true'} data-no-justify>
      <div class="ds-wrap">
        <div class="ds-sec-head"><p class="ds-key">{L.key}</p><h2 id="live-h">{L.title}</h2><p>{L.intro}</p></div>
        {!d ? <p class="ds-note" style="min-height:420px">{L.loading}</p> : (
          <>
            <div class="hm-live-g">
              {d.records.length > 0 && (
                <article class="hm-panel">
                  <header><h3>{L.records.title}</h3></header>
                  <p class="hm-panel__note">{L.records.note}</p>
                  <ol class="hm-recs">
                    {d.records.map((r) => <li><a href={r.href}>{r.title}</a><span class="hm-meta">{[r.id, r.db, r.country].filter(Boolean).join(' · ')}</span>{r.source === 'checked' ? <span class="hm-ok"><span aria-hidden="true">✓ </span>{L.records.checked}</span> : r.source === 'linked' ? <span class="hm-ok hm-ok--linked">{L.records.linked}</span> : <span></span>}</li>)}
                  </ol>
                  <a class="hm-more" href={L.records.more.href}>{L.records.more.label} <span aria-hidden="true">→</span></a>
                </article>
              )}
              {d.digest && (
                <article class="hm-panel" id="today">
                  <header><h3>{L.top5.title}</h3><span class="hm-meta">{dayText(d.digest.day)}</span></header>
                  <ol class="hm-top5">
                    {d.digest.items.map((t, i) => <li><span class="hm-top5__r" aria-hidden="true">{i + 1}</span><a href={safeUrl(t.url)} rel="noopener noreferrer" lang={t.language && t.language !== 'en' ? t.language : undefined}>{t.headline}</a><span class="hm-meta">{[t.source, utcTime(t.publishedAt), `${L.top5.original} ↗`].filter(Boolean).join(' · ')}</span></li>)}
                  </ol>
                  <p class="hm-panel__note" style="margin-top:10px">{L.top5.note}</p>
                  <a class="hm-more" href={L.top5.more.href}>{L.top5.more.label} <span aria-hidden="true">→</span></a>
                </article>
              )}
              {d.matrix && (
                <article class="hm-panel hm-hl">
                  <header><h3>{M.title}</h3><StatusChip /></header>
                  <p class="hm-hl__q">{d.matrix.question}</p>
                  <div class="ds-headline"><b>{fill(M.headline, { n: d.matrix.present, total: d.matrix.rows.length })}</b><span>{M.sub}{d.matrix.partial ? fill(M.subPart, { n: d.matrix.partial }) : ''}.</span></div>
                  <ul class="hm-hl__strip" aria-label={M.strip}>
                    {d.matrix.rows.map((x) => <li title={`${x.law.short_name}: ${M.values[x.cell.value] ?? x.cell.value}`}><i class={`hm-mark hm-mark--${x.cell.value}`} aria-hidden="true"></i><span aria-hidden="true">{lawTag(x.law)}</span><span class="ds-sr">{x.law.short_name}: {M.values[x.cell.value] ?? x.cell.value}</span></li>)}
                  </ul>
                  <ul class="hm-hl__legend" aria-hidden="true">
                    {['present', 'partial', 'absent', 'not_applicable'].filter((v) => d.matrix.rows.some((x) => x.cell.value === v)).map((v) => <li><i class={`hm-mark hm-mark--${v}`}></i>{M.values[v]}</li>)}
                  </ul>
                  {d.matrix.quoted && <Quote lang={d.matrix.quoted.cell.quote_language || undefined} cite={fill(M.cite, { law: d.matrix.quoted.law.short_name, articles: d.matrix.quoted.cell.articles })}>{d.matrix.quoted.cell.quote}</Quote>}
                  <a class="hm-more" href={M.more.href}>{M.more.label} <span aria-hidden="true">→</span></a>
                </article>
              )}
            </div>
            {d.multiples.length > 0 && (
              <>
                <div class="hm-sm-head"><h3>{L.multiples.title}</h3><p>{L.multiples.intro}</p></div>
                <div class="hm-sm">
                  {d.multiples.map((s) => {
                    const b = s.chart ? barsOf(s.chart) : null;
                    return (
                      <Figure as="h4" no={String(s.position).padStart(2, '0')} kicker={s.name} title={s.question} headline={s.fig} legend={b?.legend}
                        chart={b && <Chart svg={b.svg} />} foot={b && b.total > b.shown ? fill(L.multiples.shown, { n: b.shown, total: b.total }) : undefined}
                        more={{ href: `/observatories/${s.key}/`, label: L.multiples.open }} />
                    );
                  })}
                </div>
              </>
            )}
          </>
        )}
      </div>
    </section>
  );
}
