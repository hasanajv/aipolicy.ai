// Where an observatory page gets its data (docs/OBSERVATORIES.md §9–§10).
//   * normally: the public API (GET /v1/observatories/<key>/…), which serves PUBLISHED items only;
//   * in the owner's review preview (a build made with PUBLIC_OBS_REVIEW_PREVIEW=1; never production): a snapshot of the
//     collected candidates baked into the page at build time (api: npm run observatories:preview-export). The same paths
//     are answered locally from the snapshot, with the same filters, sort, search and paging as the API.
import { useEffect, useState } from 'preact/hooks';
import { API_BASE, apiEnabled } from '../../../lib/api.js';

/** A data source for one observatory: { mode: 'api' | 'preview' | 'offline', get(path) → Promise<{ status, data }> }. */
export function sourceFor(key, preview) {
  if (preview) return { mode: 'preview', get: async (path) => localGet(preview, path) };
  if (!apiEnabled) return { mode: 'offline', get: async () => ({ status: 0, data: null }) };
  return {
    mode: 'api',
    get: async (path) => {
      const res = await fetch(`${API_BASE}/v1/observatories/${encodeURIComponent(key)}${path}`, { credentials: 'omit', referrerPolicy: 'no-referrer' });
      return { status: res.status, data: res.ok ? await res.json() : null };
    },
  };
}

/**
 * A part of an observatory that shows only some records of a former observatory view (Phase 1 regrouping, 7 Dec 2026;
 * content/arms/observatories.json part `scope`, mirroring api/src/modules/datasets/grouping.ts): the view's answers narrowed
 * to the part's trackers (with their charts, figures, questions, feed items and method entries) and to the part's links
 * under "Related in our databases". A part without trackers counts the records of its links. Anything outside the scope
 * (e.g. the geopolitics agreements, held for the owner's decision) is never shown on the part.
 */
export function scopedSource(src, scope) {
  if (!scope) return src;
  const T = new Set(scope.trackers ?? []);
  const R = new Set(scope.related ?? []);
  let chartTracker = null;   // chart id → tracker (the overview lists charts without their tracker; the indicators say it)
  const chartsOk = async () => {
    if (chartTracker) return chartTracker;
    const ind = T.size ? await src.get('/indicators') : { data: null };
    chartTracker = Object.fromEntries((ind.data?.charts ?? []).map((c) => [c.id, c.tracker]));
    return chartTracker;
  };
  const chartIn = (ct, id) => T.size > 0 && (ct[id] == null || T.has(ct[id]));
  const narrowQuestions = (qs, ct, heads) => (qs ?? []).map((q) => ({ ...q, charts: (q.charts ?? []).filter((id) => chartIn(ct, id)),
    headlines: (q.headlines ?? []).filter((id) => !heads || heads.has(id)) })).filter((q) => q.charts.length || q.headlines.length);
  return {
    mode: src.mode,
    scope,
    get: async (path) => {
      const [route] = path.split('?');
      const r = await src.get(path);
      const d = r.data;
      if (!d) return r;
      const ok = (data) => ({ ...r, data });
      if (route === '' || route === '/') {
        const ct = await chartsOk();
        const trackers = (d.trackers ?? []).filter((t) => T.has(t.key));
        const charts = (d.charts ?? []).filter((c) => chartIn(ct, c.id));
        let published = trackers.reduce((n, t) => n + (t.items ?? 0), 0);
        if (!trackers.length && R.size) {
          const rel = await src.get('/related');
          published = (rel.data?.items ?? []).filter((x) => R.has(x.href)).reduce((n, x) => n + (x.published_records ?? 0), 0);
        }
        const sum = T.size ? await src.get('/summary') : { data: null };
        const heads = sum.data ? new Set((sum.data.headlines ?? []).filter((h) => T.has(h.tracker)).map((h) => h.id)) : null;
        return ok({ ...d, trackers, charts, published_items: published, latest_activity: trackers.length ? d.latest_activity : null,
          lead_chart: charts.some((c) => c.id === d.lead_chart) ? d.lead_chart : null, questions: narrowQuestions(d.questions, ct, heads), planned: [] });
      }
      if (route === '/summary') {
        const ct = await chartsOk();
        return ok({ ...d, headlines: (d.headlines ?? []).filter((h) => T.has(h.tracker)), lead_chart: chartIn(ct, d.lead_chart) ? d.lead_chart : null });
      }
      if (route === '/indicators') return ok({ ...d, charts: (d.charts ?? []).filter((c) => T.has(c.tracker)) });
      if (route === '/related') return ok({ ...d, items: (d.items ?? []).filter((x) => R.has(x.href)) });
      if (route === '/method') {
        const ct = await chartsOk();
        return ok({ ...d, sources: T.size ? d.sources : [], trackers: (d.trackers ?? []).filter((t) => T.has(t.key)),
          charts: (d.charts ?? []).filter((c) => chartIn(ct, c.id)), questions: narrowQuestions(d.questions, ct, null) });
      }
      if (route === '/feed') {
        // the feed of a view lists its developments and its trackers' items; a part keeps its own trackers' items only
        const keep = (it) => T.has(it.tracker);
        const items = (d.items ?? []).filter(keep), recent = (d.recent ?? []).filter(keep);
        const all = items.length === (d.items ?? []).length && recent.length === (d.recent ?? []).length;
        return ok({ ...d, items, recent, months: all ? d.months : [], total: all ? d.total : recent.length, month_total: items.length, not_listed: all ? d.not_listed : 0 });
      }
      const m = /^\/trackers\/([a-z_-]+)/.exec(route);
      if (m && !T.has(m[1])) return { status: 404, data: null };
      return r;
    },
  };
}

/** GET a path of the source → { state: offline | loading | ok | empty | failed, data }. 404 = not public (yet). */
export function useGet(src, path) {
  const [r, set] = useState({ state: src.mode === 'offline' ? 'offline' : 'loading', data: null, path: null });
  useEffect(() => {
    if (src.mode === 'offline' || path == null) return;
    let live = true;
    set((x) => ({ ...x, state: x.data ? 'ok' : 'loading', loading: true }));
    src.get(path).then((x) => {
      if (!live) return;
      if (x.status === 404) set({ state: 'empty', data: null, path });
      else if (!x.data) set({ state: 'failed', data: null, path });
      else set({ state: 'ok', data: x.data, path });
    }).catch(() => live && set({ state: 'failed', data: null, path }));
    return () => { live = false; };
  }, [src, path]);
  return r;
}

// ------------------------------------------------------------------ the preview's local answers
const norm = (s) => String(s ?? '').toLowerCase();
function localGet(p, path) {
  const [route, qs] = path.split('?');
  const q = Object.fromEntries(new URLSearchParams(qs ?? ''));
  const ok = (data) => ({ status: 200, data });
  if (route === '' || route === '/') return ok(p.overview);
  if (route === '/feed') return ok(q.month && p.feedByMonth?.[q.month] ? p.feedByMonth[q.month] : q.month ? { ...p.feed, month: q.month, items: [] } : p.feed);
  if (route === '/indicators') return ok(p.indicators);
  if (route === '/summary') return ok(p.summary);
  if (route === '/method') return ok(p.method);
  if (route === '/related') return ok(p.related);
  if (route === '/briefing') return ok({ observatory: p.overview.key, ...p.overview.briefing });
  const m = /^\/trackers\/([a-z_-]+)(\/compare)?$/.exec(route);
  if (m) {
    const def = p.overview.trackers.find((t) => t.key === m[1]);
    const snap = p.trackers?.[m[1]];
    if (!def || !snap) return { status: 404, data: null };
    if (m[2]) {
      const ids = (q.ids ?? '').split(',').filter(Boolean).slice(0, def.compare?.max ?? 4);
      return ok({ tracker: def.key, note: def.compare?.note, fields: (def.compare?.fields ?? []).map((k) => def.fields.find((f) => f.key === k)).filter(Boolean),
        items: ids.map((id) => snap.items.find((x) => x.id === id)).filter(Boolean) });
    }
    if (def.view === 'link') return ok(snap);   // counts and facets only: the items are a database's records
    if (def.view === 'profiles') {
      let list = snap.profiles ?? [];
      if (q.q) list = list.filter((x) => norm(x.name).includes(norm(q.q)));
      const size = Math.min(Number(q.pageSize) || 20, 100), page = Math.max(1, Number(q.page) || 1);
      return ok({ ...snap, total: list.length, page, pageSize: size, profiles: list.slice((page - 1) * size, page * size) });
    }
    return ok(localRows(def, snap.items ?? [], q));
  }
  return { status: 404, data: null };
}

function localRows(def, all, q) {
  const match = (it, skip) => {
    for (const f of def.filters) {
      const v = q[f.field];
      if (!v || f.field === skip) continue;
      const x = it.values[f.field];
      if (f.kind === 'enum_list' ? !(x ?? []).includes(v) : String(x ?? '') !== v) return false;
    }
    if (q.q && skip !== 'q') {
      const s = norm(q.q);
      const hay = [it.title, ...Object.values(it.values).flat()].map(norm).join(' ');
      if (!hay.includes(s)) return false;
    }
    return true;
  };
  const rows = all.filter((it) => match(it));
  const sortKey = q.sort || def.default_sort;
  const sort = def.sorts.find((s) => s.key === sortKey) ?? def.sorts[0];
  const val = (it) => (sort.key === 'date' ? it.date : sort.key in it.values ? it.values[sort.key] : it.title);
  rows.sort((a, b) => {
    const x = val(a), y = val(b);
    if (x == null && y == null) return norm(a.title).localeCompare(norm(b.title));
    if (x == null) return 1;
    if (y == null) return -1;
    const c = norm(x).localeCompare(norm(y));
    return (sort.dir === 'desc' ? -c : c) || norm(a.title).localeCompare(norm(b.title));
  });
  const facets = {};
  for (const f of def.filters) {
    const counts = new Map();
    for (const it of all.filter((x) => match(x, f.field))) {
      const vs = f.kind === 'enum_list' ? it.values[f.field] ?? [] : [it.values[f.field]];
      for (const v of vs) if (v != null) counts.set(v, (counts.get(v) ?? 0) + 1);
    }
    const cb = def.fields.find((x) => x.key === f.field)?.codebook;
    const order = cb ? Object.keys(cb) : null;
    facets[f.field] = [...counts.entries()].map(([value, n]) => ({ value, label: cb?.[value]?.label ?? value, n }))
      .sort((a, b) => (order ? order.indexOf(a.value) - order.indexOf(b.value) : a.label.localeCompare(b.label)));
  }
  const size = Math.min(Number(q.pageSize) || 25, 100), page = Math.max(1, Number(q.page) || 1);
  return { tracker: def.key, mode: 'preview', total: rows.length, page, pageSize: size, sort: sort.key, facets, items: rows.slice((page - 1) * size, page * size) };
}

// ------------------------------------------------------------------ formatting
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** A date as the source gives it (YYYY, YYYY-MM or YYYY-MM-DD) in words, without inventing precision. */
export function dateText(d) {
  if (!d) return '';
  const m = /^(\d{4})(?:-(\d{2}))?(?:-(\d{2}))?/.exec(String(d));
  if (!m) return String(d);
  if (m[3]) return `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]} ${m[1]}`;
  if (m[2]) return `${MONTHS[Number(m[2]) - 1]} ${m[1]}`;
  return m[1];
}
export const monthText = (ym) => { const [y, m] = String(ym).split('-'); return `${MONTHS[Number(m) - 1]} ${y}`; };
export const monthShort = (ym) => { const [y, m] = String(ym).split('-'); return `${SHORT[Number(m) - 1]} ${y.slice(2)}`; };
export const num = (n) => Number(n ?? 0).toLocaleString('en');
export const fill = (s, o) => String(s).replace(/\{(\w+)\}/g, (_, k) => (o[k] ?? ''));
/** The date range of an event ("6–12 December 2026", "31 July – 6 August 2027"). */
export function rangeText(a, b) {
  if (!a) return '';
  if (!b || b === a) return dateText(a);
  const [ya, ma, da] = a.split('-'), [yb, mb, db] = b.split('-');
  if (!da || !db) return `${dateText(a)} – ${dateText(b)}`;
  if (ya === yb && ma === mb) return `${Number(da)}–${Number(db)} ${MONTHS[Number(mb) - 1]} ${yb}`;
  if (ya === yb) return `${Number(da)} ${MONTHS[Number(ma) - 1]} – ${Number(db)} ${MONTHS[Number(mb) - 1]} ${yb}`;
  return `${dateText(a)} – ${dateText(b)}`;
}

/** CSV of tracker items (every field; lists joined by "; "). Cells that a spreadsheet would run as a formula are quoted
 *  with a leading apostrophe. */
export function toCsv(def, items, extra = []) {
  const cols = def.fields.filter((f) => f.key !== 'source_title');
  const cell = (v) => {
    let x = v == null ? '' : Array.isArray(v) ? v.join('; ') : String(v);
    if (/^[=+\-@\t\r]/.test(x)) x = `'${x}`;
    return /[",\n\r]/.test(x) ? `"${x.replace(/"/g, '""')}"` : x;
  };
  const head = ['id', 'title', 'date', ...cols.map((f) => f.label), 'evidence_class', ...extra.map((e) => e[0])];
  const lines = [head.map(cell).join(',')];
  for (const it of items) lines.push([it.id, it.title, it.date, ...cols.map((f) => (f.kind === 'enum' ? it.labels?.[f.key] ?? it.values[f.key] : f.kind === 'enum_list' ? it.labels?.[f.key] ?? it.values[f.key] : it.values[f.key])),
    it.evidence_class, ...extra.map((e) => e[1](it))].map(cell).join(','));
  return '\ufeff' + lines.join('\r\n');
}
export function download(name, text, type = 'text/csv;charset=utf-8') {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// A quote copied from a source page written in Markdown ("[Hugging Face Hub](https://…)") shows the link text only, never
// the raw Markdown (final review 8 Dec 2026). The words are unchanged; the source link stays on the item.
export const plainQuote = (q) => String(q ?? '').replace(/\[([^\]]+)\]\((?:https?:\/\/|\/)[^)\s]*\)/g, '$1').replace(/\*\*([^*]+)\*\*/g, '$1');
