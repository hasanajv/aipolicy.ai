// /intelligence-hub/profiles/organisations/ (DRAFT, unlisted): organisations named by published records, by name
// (GET /v1/intelligence/organisations). The number of published records naming each is shown as a fact, never used to order.
import { useEffect, useState } from 'preact/hooks';
import { X, C, ROOT, fill, num, useQuery, useIntel, Status, Standing, How } from './lib.jsx';
import { Select } from '../ui.jsx';

const T = X.organisations;

export default function Organisations() {
  const q0 = useQuery();
  const [form, setForm] = useState({ q: '', type: '', country: '' });
  const [path, setPath] = useState(null);
  const [page, setPage] = useState(1);
  useEffect(() => { if (!q0) return; const f = { q: q0.get('q') ?? '', type: q0.get('type') ?? '', country: q0.get('country') ?? '' }; setForm(f); go(f, Number(q0.get('page') ?? 1) || 1); }, [q0]);
  function go(f, p = 1) {
    const u = new URLSearchParams();
    if (f.q.trim()) u.set('q', f.q.trim());
    if (f.type) u.set('type', f.type);
    if (/^[A-Za-z]{2,3}$/.test(f.country.trim())) u.set('country', f.country.trim().toUpperCase());
    if (p > 1) u.set('page', String(p));
    setPage(p);
    setPath(`/organisations?${u.toString()}`);
    history.replaceState(null, '', `${location.pathname}${u.toString() ? `?${u}` : ''}`);
  }
  const s = useIntel(path);
  const d = s.data;
  const pages = d ? Math.max(1, Math.ceil(d.total / d.page_size)) : 1;
  return (
    <div class="ci cv" data-organisations>
      <Standing extra={X.apiNotes.organisations} />
      <section class="hd-panel" aria-labelledby="pf-org-h">
        <h2 class="hd-h visually-hidden" id="pf-org-h">{T.title}</h2>
        <form class="pf-form" role="search" onSubmit={(e) => { e.preventDefault(); go(form); }}>
          <label class="hb-field"><span>{T.search}</span><input type="search" value={form.q} onInput={(e) => setForm({ ...form, q: e.currentTarget.value })} data-pf-q /></label>
          <Select label={T.type} value={form.type} onChange={(v) => setForm({ ...form, type: v })} options={(d?.types ?? []).map((t) => [t.id, t.label])} any={T.allTypes} />
          <label class="hb-field"><span>{T.country}</span><input type="text" value={form.country} maxLength={3} size={4} onInput={(e) => setForm({ ...form, country: e.currentTarget.value })} /></label>
          <button class="cy-btn" type="submit">{T.go}</button>
        </form>
        <Status s={s} />
        {d && <>
          <p class="ci-status" role="status" data-pf-total={d.total}>{fill(T.showing, { n: num(d.total) })}</p>
          {d.items.length ? <div class="hd-scroll"><table class="cy-table pf-table" data-pf-orgs>
            <thead><tr><th scope="col">{T.colName}</th><th scope="col">{T.colKind}</th><th scope="col">{T.colRoles}</th><th scope="col">{T.colDatabases}</th><th scope="col" class="n">{T.colRecords}</th></tr></thead>
            <tbody>{d.items.map((o) => <tr data-id={o.id}>
              <th scope="row"><a href={`${ROOT}/organisation/?id=${o.id}`}>{o.name}</a>{o.country && <span class="pf-sub">{o.country}</span>}</th>
              <td data-th={T.colKind}>{o.type_label}{o.regulator ? ` · ${T.regulator}` : ''}<span class="pf-sub">{o.grouping.reviewed ? T.reviewed : T.notReviewed}</span></td>
              <td data-th={T.colRoles}>{o.roles.map((r) => r.label).join(', ')}</td>
              <td data-th={T.colDatabases}>{o.datasets.map((x) => x.short_name).join(' · ')}</td>
              <td class="n" data-th={T.colRecords}>{num(o.published_records)}</td>
            </tr>)}</tbody>
          </table></div> : <p class="cy-line">{T.none}</p>}
          {pages > 1 && <p class="ci-status" style="display:flex;gap:12px;align-items:center;flex-wrap:wrap">
            <button class="cy-btn" type="button" disabled={page <= 1} onClick={() => go(form, page - 1)}>{T.prev}</button>
            <span>{fill(T.page, { p: num(page), n: num(pages) })}</span>
            <button class="cy-btn" type="button" disabled={page >= pages} onClick={() => go(form, page + 1)}>{T.next}</button>
          </p>}
        </>}
      </section>
      <How />
    </div>
  );
}
