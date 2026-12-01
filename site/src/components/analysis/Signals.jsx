// Signals (/research/signals/?month=YYYY-MM&rule=&j=): significant developments month by month, by written rules
// (GET /v1/analysis/signals). Each item names its rule (and version), links to its record and to its source; the rules
// are listed in words below. Not a judgement of importance. The address holds the view.
import { useEffect, useMemo, useState } from 'preact/hooks';
import { A, C, fill, num, fmtDate, flagOf, safeHref, NAME, JURIS, useAnalysis, Status, Provenance, readQuery, writeQuery } from './lib.jsx';

const K = A.signals;
const money = (d) => (d?.sanction_amount != null ? `${d.sanction_currency ?? ''} ${Number(d.sanction_amount).toLocaleString('en-GB')}`.trim() : null);

export default function Signals() {
  const [f, setF] = useState(null);
  useEffect(() => { const q = readQuery(); setF({ month: /^\d{4}-\d{2}$/.test(q.month ?? '') ? q.month : '', rule: q.rule ?? '', j: NAME[(q.j ?? '').toUpperCase()] ? q.j.toUpperCase() : '', page: 1 }); }, []);
  const set = (patch) => { const n = { ...f, page: 1, ...patch }; setF(n); writeQuery({ month: n.month, rule: n.rule, j: n.j }); };
  const qs = f ? new URLSearchParams(Object.entries({ month: f.month, rule: f.rule, jurisdiction: f.j, page: String(f.page), pageSize: '50' }).filter(([, v]) => v)).toString() : null;
  const s = useAnalysis(qs != null ? `/signals?${qs}` : null);
  const d = s.data;
  const rule = useMemo(() => Object.fromEntries((d?.rules ?? []).map((r) => [r.id, r])), [d]);
  const blocks = useMemo(() => {
    const out = [];
    for (const x of d?.items ?? []) {
      const m = /^\d{4}-\d{2}/.test(x.event_date) ? x.event_date.slice(0, 7) : x.event_date.slice(0, 4);
      if (!out.length || out[out.length - 1].key !== m) out.push({ key: m, items: [] });
      out[out.length - 1].items.push(x);
    }
    return out;
  }, [d]);
  if (!f) return null;
  const pages = d ? Math.max(1, Math.ceil(d.total / d.pageSize)) : 1;
  return (
    <div class="an" data-signals>
      <section class="an-panel" aria-labelledby="an-sg-f">
        <h2 class="an-h visually-hidden" id="an-sg-f">{K.month}</h2>
        <div class="an-row">
          <label class="an-field"><span>{K.month}</span><select value={f.month} onChange={(e) => set({ month: e.currentTarget.value })}>
            <option value="">{K.allMonths}</option>{(d?.months ?? []).map((m) => <option value={m.month}>{fmtDate(m.month)} ({num(m.n)})</option>)}
            {f.month && !(d?.months ?? []).some((m) => m.month === f.month) && <option value={f.month}>{fmtDate(f.month)}</option>}</select></label>
          <label class="an-field"><span>{K.rules}</span><select value={f.rule} onChange={(e) => set({ rule: e.currentTarget.value })}>
            <option value="">{K.allRules}</option>{(d?.rules ?? []).map((r) => <option value={r.id}>{r.label}</option>)}</select></label>
          <label class="an-field"><span>{K.jurisdiction}</span><select value={f.j} onChange={(e) => set({ j: e.currentTarget.value })}>
            <option value="">{C.all}</option>{JURIS.map((c) => <option value={c.code}>{c.name}</option>)}</select></label>
        </div>
      </section>
      <Status s={s}>{d && <>
        <p class="an-count" role="status">{d.total === 1 ? K.count1 : fill(K.count, { n: num(d.total) })}</p>
        {!d.total ? <p class="an-empty">{K.none}</p> : <ol class="an-tl">{blocks.map((b) => (
          <li class="an-tl__block"><h3 class="an-tl__h">{fmtDate(b.key)}</h3>
            <ul class="an-tl__list">{b.items.map((x) => (
              <li class="an-tl__ev" data-rule={x.rule}>
                <span class="an-tl__date">{fmtDate(x.event_date)}</span>
                <span class="an-tl__body">
                  <span class="an-tag" title={rule[x.rule]?.rule}>{x.label}</span>
                  <span class="an-tl__j">{(x.jurisdictions?.length ? x.jurisdictions : [x.jurisdiction]).filter(Boolean).map((c) => `${flagOf(c) ? flagOf(c) + ' ' : ''}${NAME[c] ?? c}`).join(', ')}</span>
                  <span class="an-tl__t">{safeHref(x.href) ? <a href={x.href}>{x.title}</a> : x.title}</span>
                  <span class="an-tl__meta">{[`${K.by} ${x.rule} v${x.rule_version}`, money(x.detail), x.detail?.observatory_name, x.detail?.kind_label, x.detail?.source_publisher, x.detail?.legal_status?.replace(/_/g, ' '), x.detail?.procedural_status?.replace(/_/g, ' ')].filter(Boolean).join(' · ')}
                    {safeHref(x.source_url) && <> · <a href={x.source_url} rel="noopener nofollow" target="_blank">{C.source}<span class="visually-hidden"> ({x.title})</span></a></>}</span>
                </span>
              </li>))}</ul></li>))}</ol>}
        {pages > 1 && <p class="an-pager"><button type="button" class="an-btn an-btn--ghost" disabled={f.page <= 1} onClick={() => setF({ ...f, page: f.page - 1 })}>←</button>
          <span>{f.page} / {pages}</span><button type="button" class="an-btn an-btn--ghost" disabled={f.page >= pages} onClick={() => setF({ ...f, page: f.page + 1 })}>→</button></p>}
        <p class="an-note">{K.notJudgement}</p>
        {d.not_assessed?.length > 0 && <p class="an-small">{fill(K.notAssessed, { n: num(d.not_assessed.length) })}</p>}
        <details class="an-rules" open={false}><summary>{K.rulesTitle}</summary><dl>{d.rules.map((r) => <><dt>{r.label} <span class="an-muted">({r.id}, v{r.version})</span></dt><dd>{r.rule} <span class="an-muted">Date: {r.date}. {r.source}.</span></dd></>)}</dl></details>
        <Provenance d={d} />
      </>}</Status>
    </div>
  );
}
