// Filterable lists of verified records (Regulations; Policies & Strategies). Filters are combinable and kept in the URL.
import { useEffect, useState } from 'preact/hooks';
import { T, useApi, useMeta, readQuery, writeQuery, qs, useWatch, fill } from './lib.js';
import { State, Pager, Count, Select, RecordRow } from './ui.jsx';
import COUNTRIES from '../../data/hub-countries.json';

const F = T.lists.filters;
const EMPTY = { country: '', group: '', status: '', subtype: '', sector: '', theme: '', lang: '', grade: '', verification: '', ai: '', since: '', until: '', q: '', sort: '', page: 1 };

function List({ kind, meta, f, set }) {
  const s = useApi(`/records${qs({ ...f, kind, page: f.page > 1 ? f.page : '' })}`);
  return (
    <State s={s} empty={s.data && !s.data.items.length} emptyText={T.lists.empty}>
      {s.data && <><h2 class="visually-hidden">{T.search.records}</h2><Count n={s.data.total} /><ul class="hb-recs">{s.data.items.map((r) => <RecordRow r={r} meta={meta} />)}</ul>
        <Pager page={s.data.page} total={s.data.total} pageSize={s.data.pageSize} onPage={(p) => { set({ page: p }); scrollTo(0, 0); }} /></>}
    </State>
  );
}

export default function RecordList({ kind, secondary }) {
  const meta = useMeta();
  const { toggle } = useWatch();
  const [f, setF] = useState(EMPTY);
  useEffect(() => { const q = readQuery(); setF({ ...EMPTY, ...q, page: Number(q.page) || 1 }); }, []);
  const set = (p) => { const n = { ...f, page: 1, ...p }; setF(n); writeQuery({ ...n, page: n.page > 1 ? n.page : '' }); };
  const kinds = kind.split(',');
  const statuses = Object.assign({}, ...kinds.map((k) => meta?.statuses?.[k] ?? {}));
  const subtypes = Object.assign({}, ...kinds.map((k) => meta?.subtypes?.[k] ?? {}));
  const active = Object.entries(f).filter(([k, v]) => v && k !== 'page').length;
  return (
    <>
      <div class="hb-filters" role="group" aria-label="Filters">
        <Select label={F.country} value={f.country} onChange={(v) => set({ country: v })} options={COUNTRIES.map((c) => [c.code, c.name])} />
        <Select label={F.group} value={f.group} onChange={(v) => set({ group: v })} options={(meta?.groups ?? []).map((g) => [g.code, g.name])} />
        <Select label={F.status} value={f.status} onChange={(v) => set({ status: v })} options={Object.entries(statuses)} />
        <Select label={F.type} value={f.subtype} onChange={(v) => set({ subtype: v })} options={Object.entries(subtypes)} />
        <Select label={F.sector} value={f.sector} onChange={(v) => set({ sector: v })} options={(meta?.sectors ?? []).map((x) => [x.code, x.name])} />
        <Select label={F.theme} value={f.theme} onChange={(v) => set({ theme: v })} options={(meta?.themes ?? []).map((x) => [x.code, x.name])} />
        <Select label={F.ai} value={f.ai} onChange={(v) => set({ ai: v })} options={Object.entries(T.common.aiRelation)} />
        <Select label={F.language} value={f.lang} onChange={(v) => set({ lang: v })} options={Object.entries(meta?.languages ?? {})} />
        <Select label={F.grade} value={f.grade} onChange={(v) => set({ grade: v })} options={Object.entries(meta?.grades ?? {}).map(([k, g]) => [k, `${k} — ${g.label}`])} />
        <Select label={F.verification} value={f.verification} onChange={(v) => set({ verification: v })} options={Object.entries(T.common.verifiedBy)} />
        <label class="hb-field"><span>{F.since}</span><input type="date" value={f.since} onChange={(e) => set({ since: e.currentTarget.value })} /></label>
        <label class="hb-field"><span>{F.until}</span><input type="date" value={f.until} onChange={(e) => set({ until: e.currentTarget.value })} /></label>
        <label class="hb-field"><span>{F.q}</span><input type="search" value={f.q} onChange={(e) => set({ q: e.currentTarget.value })} /></label>
        <Select label={F.sort} value={f.sort} onChange={(v) => set({ sort: v })} options={[['updated', F.sortUpdated], ['title', F.sortTitle]]} any={F.sortDate} />
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          {active > 0 && <button type="button" class="hb-btn hb-btn--ghost" onClick={() => set(EMPTY)}>{T.common.reset}</button>}
          {active > 0 && <button type="button" class="hb-btn hb-btn--ghost" onClick={() => toggle('searches', { id: location.search, label: `${document.title.split(' — ')[0]} · ${active} filter${active > 1 ? 's' : ''}`, href: location.pathname + location.search })}>{T.watch.saveSearch}</button>}
        </div>
      </div>
      <List kind={kind} meta={meta} f={f} set={set} />
      {secondary && <section class="hb-section" style="margin-top:40px" aria-labelledby="rl-sec">
        <h2 class="hb-h2" id="rl-sec">{secondary.title}</h2>
        <List kind={secondary.kind} meta={meta} f={{ ...f, status: '', subtype: '', page: 1 }} set={() => {}} />
      </section>}
    </>
  );
}
export { fill };
