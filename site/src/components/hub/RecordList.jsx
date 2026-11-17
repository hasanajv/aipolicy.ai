// Policy explorer (Regulations; Policies & Strategies): combinable filters answered by the server (/v1/intel/records),
// one page of 25 records at a time, the whole state in the URL, a CSV export of exactly the filtered list, and the
// verification outcome of every record in its own column. On phones the filters open as a sheet.
import { useEffect, useRef, useState } from 'preact/hooks';
import { T, HUB, useApi, useMeta, readQuery, writeQuery, qs, useWatch, fill, num, apiUrl, fmtDate, recordHref, countryHref, flagOf, implLabel } from './lib.js';
import { State, Pager, Select, StatusBadge, VerifyBadge, VerifyLegend } from './ui.jsx';
import COUNTRIES from '../../data/hub-countries.json';

const F = T.lists.filters, X = T.explorer;
const EMPTY = { country: '', region: '', group: '', status: '', subtype: '', institution: '', year_adopted: '', year_published: '', year_in_force: '', implementation: '', outcome: '', sector: '', theme: '', ai: '', lang: '', grade: '', q: '', sort: '', page: 1 };
const KEYS = Object.keys(EMPTY);
const Year = ({ label, value, onChange }) => (
  <label class="hb-field hb-field--year"><span>{label}</span><input type="number" inputmode="numeric" min="1950" max="2100" step="1" placeholder={X.yearPlaceholder} value={value} onChange={(e) => onChange(/^(19|20)\d{2}$/.test(e.currentTarget.value) ? e.currentTarget.value : '')} /></label>
);

function Results({ s, meta, onPage }) {
  const d = s.data;
  return (
    <State s={s} empty={d && !d.items.length} emptyText={T.lists.empty}>
      {d && <>
        <div class="hb-table-wrap"><table class="hb-table hb-table--stack" data-results>
          <caption class="visually-hidden">{X.caption}</caption>
          <thead><tr><th scope="col">{X.cols.instrument}</th><th scope="col">{X.cols.status}</th><th scope="col">{X.cols.dates}</th><th scope="col">{X.cols.verification}</th><th scope="col">{X.cols.implementation}</th></tr></thead>
          <tbody>{d.items.map((r) => (
            <tr>
              <th scope="row"><a href={recordHref(r.id)}>{r.title}</a>
                <div class="hb-small hb-muted">{r.type_label}{r.country ? <> · <a href={countryHref(r.country_slug)}>{flagOf(r.country) && <span aria-hidden="true">{flagOf(r.country)} </span>}{r.country_name}</a></> : ` · ${T.common.international}`}</div></th>
              <td data-th={X.cols.status}>{r.status ? <StatusBadge meta={meta} kind={r.kind} status={r.status} /> : <span class="hb-muted">{T.verify.statusUnknown}</span>}</td>
              <td data-th={X.cols.dates} class="hb-small">{['adopted_on', 'published_on', 'in_force_on'].filter((k) => r[k]).map((k) => <div>{T.record.dates[k]} <time datetime={r[k]}>{fmtDate(r[k])}</time></div>)}</td>
              <td data-th={X.cols.verification}><VerifyBadge meta={meta} outcome={r.verification_outcome} at={r.verification_at} /></td>
              <td data-th={X.cols.implementation} class="hb-small">{implLabel(meta, r.implementation_state)}</td>
            </tr>
          ))}</tbody>
        </table></div>
        <Pager page={d.page} total={d.total} pageSize={d.pageSize} onPage={onPage} />
      </>}
    </State>
  );
}

export default function RecordList({ kind, secondary }) {
  const meta = useMeta();
  const { toggle } = useWatch();
  const [f, setF] = useState(EMPTY);
  const [ready, setReady] = useState(false);
  const [sheet, setSheet] = useState(false);
  const panel = useRef(null);
  useEffect(() => { const q = readQuery(); setF({ ...EMPTY, ...Object.fromEntries(KEYS.filter((k) => q[k] != null).map((k) => [k, q[k]])), page: Number(q.page) || 1 }); setReady(true); }, []);
  const set = (p) => { const n = { ...f, page: 1, ...p }; setF(n); writeQuery({ ...n, page: n.page > 1 ? n.page : '' }); };
  useEffect(() => {
    if (!sheet) return;
    const esc = (e) => e.key === 'Escape' && setSheet(false);
    document.addEventListener('keydown', esc); document.documentElement.classList.add('hb-noscroll'); panel.current?.focus();
    return () => { document.removeEventListener('keydown', esc); document.documentElement.classList.remove('hb-noscroll'); };
  }, [sheet]);
  const query = { ...f, kind, page: f.page > 1 ? f.page : '' };
  const s = useApi(ready ? `/records${qs(query)}` : null);
  const insts = useApi(f.country ? `/institutions?country=${f.country}` : null);
  const kinds = kind.split(',');
  const statuses = Object.assign({}, ...kinds.map((k) => meta?.statuses?.[k] ?? {}));
  const subtypes = Object.assign({}, ...kinds.map((k) => meta?.subtypes?.[k] ?? {}));
  const outcomes = [['verified', X.outcomeVerified], ['unresolved', X.outcomeUnresolved], ...Object.entries(meta?.verificationOutcomes ?? {}).map(([k, v]) => [k, v.label]), ['not_verified', meta?.notVerified?.label ?? T.verify.notVerified]];
  const active = KEYS.filter((k) => f[k] && !['page', 'sort', 'q'].includes(k));
  const exportQs = qs({ ...f, kind, page: '', sort: '' });
  const chipLabel = (k) => ({ country: COUNTRIES.find((c) => c.code === f.country)?.name, region: f.region, group: meta?.groups?.find((g) => g.code === f.group)?.name, status: statuses[f.status], subtype: subtypes[f.subtype],
    institution: insts.data?.items.find((i) => i.id === f.institution)?.name ?? F.institution, year_adopted: `${F.yearAdopted} ${f.year_adopted}`, year_published: `${F.yearPublished} ${f.year_published}`, year_in_force: `${F.yearInForce} ${f.year_in_force}`,
    implementation: `${T.verify.implPrefix}: ${implLabel(meta, f.implementation)}`, outcome: outcomes.find(([c]) => c === f.outcome)?.[1], sector: meta?.sectors?.find((x) => x.code === f.sector)?.name, theme: meta?.themes?.find((x) => x.code === f.theme)?.name,
    ai: T.common.aiRelation[f.ai], lang: meta?.languages?.[f.lang], grade: `${F.grade} ${f.grade}` })[k] ?? f[k];
  return (
    <>
      <nav class="hb-tabs" aria-label={X.tabsLabel}>{X.tabs.map(([href, label, k]) => <a href={`${HUB}/${href}/`} aria-current={k === kind ? 'page' : undefined}>{label}</a>)}</nav>
      <form class="hb-xbar" role="search" onSubmit={(e) => { e.preventDefault(); set({ q: new FormData(e.currentTarget).get('q') }); }}>
        <label class="hb-field hb-xbar__q"><span>{F.q}</span><input type="search" name="q" value={f.q} placeholder={X.qPlaceholder} onChange={(e) => set({ q: e.currentTarget.value })} /></label>
        <Select label={F.sort} value={f.sort} onChange={(v) => set({ sort: v })} options={[['updated', F.sortUpdated], ['title', F.sortTitle], ['country', F.sortCountry], ['verified', F.sortVerified]]} any={F.sortDate} />
        <button type="button" class="hb-btn hb-xbar__open" aria-expanded={sheet} aria-controls="hb-xfilters" onClick={() => setSheet(true)}>{X.filters}{active.length ? ` (${active.length})` : ''}</button>
      </form>
      {sheet && <div class="hb-sheet-back" onClick={() => setSheet(false)} />}
      <div id="hb-xfilters" ref={panel} tabindex="-1" class={`hb-xfilters ${sheet ? 'is-open' : ''}`} role="group" aria-label={X.filters}>
        <div class="hb-xfilters__head"><strong>{X.filters}</strong><button type="button" class="hb-btn hb-btn--ghost" onClick={() => setSheet(false)}>{T.common.close}</button></div>
        <div class="hb-xfilters__grid">
          <Select label={F.country} value={f.country} onChange={(v) => set({ country: v, institution: '' })} options={COUNTRIES.map((c) => [c.code, c.name])} />
          <Select label={F.region} value={f.region} onChange={(v) => set({ region: v })} options={(meta?.regions ?? []).map((r) => [r, r])} />
          <Select label={F.group} value={f.group} onChange={(v) => set({ group: v })} options={(meta?.groups ?? []).map((g) => [g.code, g.name])} />
          <Select label={F.type} value={f.subtype} onChange={(v) => set({ subtype: v })} options={Object.entries(subtypes)} />
          <Select label={F.status} value={f.status} onChange={(v) => set({ status: v })} options={Object.entries(statuses)} />
          <Select label={F.outcome} value={f.outcome} onChange={(v) => set({ outcome: v })} options={outcomes} />
          <Select label={F.implementation} value={f.implementation} onChange={(v) => set({ implementation: v })} options={Object.entries(meta?.implementationStates ?? {}).map(([k, v]) => [k, v.label])} />
          <Select label={F.institution} value={f.institution} onChange={(v) => set({ institution: v })} options={(insts.data?.items ?? []).map((i) => [i.id, i.name])} any={f.country ? T.common.all : X.institutionHint} />
          <Year label={F.yearAdopted} value={f.year_adopted} onChange={(v) => set({ year_adopted: v })} />
          <Year label={F.yearPublished} value={f.year_published} onChange={(v) => set({ year_published: v })} />
          <Year label={F.yearInForce} value={f.year_in_force} onChange={(v) => set({ year_in_force: v })} />
          <Select label={F.theme} value={f.theme} onChange={(v) => set({ theme: v })} options={(meta?.themes ?? []).map((x) => [x.code, x.name])} />
          <Select label={F.sector} value={f.sector} onChange={(v) => set({ sector: v })} options={(meta?.sectors ?? []).map((x) => [x.code, x.name])} />
          <Select label={F.ai} value={f.ai} onChange={(v) => set({ ai: v })} options={Object.entries(T.common.aiRelation)} />
          <Select label={F.language} value={f.lang} onChange={(v) => set({ lang: v })} options={Object.entries(meta?.languages ?? {})} />
          <Select label={F.grade} value={f.grade} onChange={(v) => set({ grade: v })} options={Object.entries(meta?.grades ?? {}).map(([k, g]) => [k, `${k} — ${g.label}`])} />
        </div>
        <div class="hb-xfilters__foot"><button type="button" class="hb-btn hb-btn--ghost" onClick={() => set({ ...EMPTY, q: f.q, sort: f.sort })}>{T.common.reset}</button>
          <button type="button" class="hb-btn" onClick={() => setSheet(false)}>{s.data ? fill(X.show, { n: num(s.data.total) }) : T.common.apply}</button></div>
      </div>
      <div class="hb-xsummary">
        <p class="hb-count" role="status" data-count={s.data?.total ?? ''} style="margin:0">{s.data ? (s.data.total === 1 ? T.common.result1 : fill(T.common.results, { n: num(s.data.total) })) : ''}{s.data && s.data.total > s.data.pageSize ? ` · ${fill(X.perPage, { n: s.data.pageSize })}` : ''}</p>
        {!!active.length && <ul class="hb-chips" aria-label={X.activeLabel} style="margin:0">{active.map((k) => <li class="hb-chip">{chipLabel(k)}<button type="button" aria-label={fill(X.removeFilter, { name: chipLabel(k) })} onClick={() => set({ [k]: '' })}>×</button></li>)}</ul>}
        <p class="hb-xsummary__tools">
          <a class="hb-btn hb-btn--ghost" data-export href={apiUrl(`/export.csv${exportQs}`)}>{X.csv}</a>
          {(active.length > 0 || f.q) && <button type="button" class="hb-btn hb-btn--ghost" onClick={() => toggle('searches', { id: location.search, label: `${document.title.split(' — ')[0]} · ${active.length + (f.q ? 1 : 0)} filter${active.length + (f.q ? 1 : 0) > 1 ? 's' : ''}`, href: location.pathname + location.search })}>{T.watch.saveSearch}</button>}
        </p>
      </div>
      <p class="hb-small hb-muted" style="margin:0 0 12px">{X.csvNote}</p>
      <h2 class="visually-hidden">{T.search.records}</h2>
      <Results s={s} meta={meta} onPage={(p) => { set({ page: p }); scrollTo(0, 0); }} />
      <div style="margin-top:18px"><VerifyLegend meta={meta} impl /></div>
      {secondary && <Secondary secondary={secondary} meta={meta} f={f} />}
    </>
  );
}

function Secondary({ secondary, meta, f }) {
  const [page, setPage] = useState(1);
  const s = useApi(`/records${qs({ country: f.country, region: f.region, group: f.group, sector: f.sector, theme: f.theme, outcome: f.outcome, q: f.q, kind: secondary.kind, page: page > 1 ? page : '' })}`);
  return (
    <section class="hb-section" style="margin-top:40px" aria-labelledby="rl-sec">
      <h2 class="hb-h2" id="rl-sec">{secondary.title}</h2>
      <Results s={s} meta={meta} onPage={setPage} />
    </section>
  );
}
