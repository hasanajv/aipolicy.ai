// The Incident Map's three reading pages: the full timeline, the list of changes and the methodology.
//   timeline     every published case on a time axis, by the date of its key ruling, decision or report (/timeline);
//   changes      what was added, updated, corrected or withdrawn (/changes);
//   methodology  what is included and excluded, evidence grades, legal statuses and what each does and does not mean,
//                review before publication, corrections and right of reply. The rules delivered with the data
//                (/methodology, /meta) are shown where the API gives them; the strings file holds the structure,
//                the fallback text and the sections the API does not carry (how this differs, limits).
import { useEffect, useMemo, useState } from 'preact/hooks';
import '../../styles/hub-records.css';
import { T, groupsOf, yearRow, groupShort, useIm, useImMeta, orderYears, fill, num, longDate, yearOf, caseHref, casesHref, flag, countryName, enumLabel, enumOptions, groupOf, groupLabel, statusDefinition, gradeDefinition, readQuery, writeQuery, Mark, GradeBadge, ImState } from './lib.jsx';
import { YearStrip } from './IncidentDashboard.jsx';
import LicenceText from '../LicenceText.jsx';
import { brandify } from '../Brand.jsx';

const C = T.common;

// ---------------------------------------------------------------- timeline
function TimelinePage() {
  const L = T.timeline, F = T.dash.filters;
  const [f, setF] = useState({ group: '', sector: '', from: '', to: '' });
  useEffect(() => { const q = readQuery(); setF((x) => ({ ...x, ...Object.fromEntries(Object.keys(x).filter((k) => q[k]).map((k) => [k, q[k]])) })); }, []);
  const set = (p) => { const n = { ...f, ...p }; [n.from, n.to] = orderYears(n.from, n.to); setF(n); writeQuery(n); };
  const s = useIm('/timeline'), meta = useImMeta();
  const GROUPS = groupsOf(meta);
  const all = useMemo(() => (s.data?.items ?? []).map((e) => ({ ...e, y: e.year ?? yearOf(e.date), g: groupOf(meta, null, e.status_group) })), [s.data, meta]);
  const pre = all.filter((e) => (!f.group || e.g === f.group) && (!f.sector || e.sector === f.sector));
  const items = pre.filter((e) => (!f.from || (e.y != null && e.y >= Number(f.from))) && (!f.to || (e.y != null && e.y <= Number(f.to))));
  const strip = useMemo(() => { const m = new Map(); for (const e of pre) { if (e.y == null) continue; const r = m.get(e.y) ?? yearRow(meta, e.y); r.n += 1; r[e.g] = (r[e.g] ?? 0) + 1; m.set(e.y, r); } return [...m.values()]; }, [s.data, f.group, f.sector, meta]);
  const years = [...new Set(items.map((e) => e.y))].sort((a, b) => (b ?? -1) - (a ?? -1));
  const allYears = [...new Set(all.map((e) => e.y).filter(Boolean))].sort((a, b) => b - a);
  const filtered = Object.values(f).some(Boolean);
  return (
    <div class="hd im im-tlpage">
      <p class="hd-note" style="margin:0;max-width:90ch">{L.note}</p>
      <section class="hd-panel" aria-labelledby="im-tl-strip">
        <h2 class="hd-h" id="im-tl-strip">{T.dash.timeline.title}</h2>
        <div class="im-filters" role="group" aria-label={F.label} data-filters data-no-print>
          <div class="ar-seg im-seg-group" role="group" aria-label={F.group}>
            <button type="button" aria-pressed={!f.group} data-group-btn="all" onClick={() => set({ group: '' })}>{F.groupAll}</button>
            {GROUPS.map((g) => <button type="button" aria-pressed={f.group === g} data-group-btn={g} onClick={() => set({ group: f.group === g ? '' : g })}><Mark g={g} size={12} />{groupLabel(meta, g)}</button>)}
          </div>
          <label class="rx-field"><span>{F.sector}</span><select data-f="sector" value={f.sector} onChange={(e) => set({ sector: e.currentTarget.value })}><option value="">{C.all}</option>{enumOptions(meta, 'sector').map(([v, l]) => <option value={v}>{l}</option>)}</select></label>
          <label class="rx-field im-f-year"><span>{F.from}</span><select data-f="from" value={f.from} onChange={(e) => set({ from: e.currentTarget.value })}><option value="">{C.all}</option>{allYears.map((y) => <option value={y}>{y}</option>)}</select></label>
          <label class="rx-field im-f-year"><span>{F.to}</span><select data-f="to" value={f.to} onChange={(e) => set({ to: e.currentTarget.value })}><option value="">{C.all}</option>{allYears.map((y) => <option value={y}>{y}</option>)}</select></label>
          {filtered && <button type="button" class="rx-btn rx-btn--quiet" data-reset onClick={() => set({ group: '', sector: '', from: '', to: '' })}>{F.reset}</button>}
        </div>
        <ImState s={s}>{s.data && <YearStrip rows={strip} from={f.from} to={f.to} meta={meta} onPick={(from, to) => set({ from, to })} />}</ImState>
      </section>

      <ImState s={s} empty={s.data && !items.length} emptyText={L.empty}>
        {s.data && <>
          <p class="rx-count" role="status" data-count={items.length}><b>{fill(L.count, { n: num(items.length), years: years.filter((y) => y != null).length })}</b></p>
          <div class="im-tlbody" data-timeline-list>
            {years.map((y) => {
              const list = items.filter((e) => e.y === y).sort((a, b) => String(b.date ?? '').localeCompare(String(a.date ?? '')));
              return (
                <section class="im-tly" id={y != null ? `y${y}` : 'undated'} data-year={y ?? ''} aria-labelledby={`im-y-${y}`}>
                  <header class="im-tly__h"><h2 id={`im-y-${y}`}>{y ?? L.undated}</h2><p>{list.length === 1 ? L.yearCount1 : fill(L.yearCount, { n: num(list.length) })}</p>
                    <span class="im-tly__bar" aria-hidden="true">{GROUPS.map((g) => { const n = list.filter((e) => e.g === g).length; return n ? <i class={`im-seg im-seg--${g}`} style={`flex:${n} 0 0`} /> : null; })}</span></header>
                  <ol class="im-tly__l">{list.map((e) => (
                    <li data-id={e.id} data-group={e.g}>
                      <time datetime={e.date ?? undefined}>{e.date ? longDate(e.date).replace(` ${y}`, '') || y : ''}</time>
                      <span class="im-tly__m"><Mark g={e.g} size={13} title={groupLabel(meta, e.g)} /></span>
                      <div><a class="im-tly__t" href={caseHref(e.id)}>{e.title}</a>
                        {e.event && <p class="im-tly__e">{e.event}</p>}
                        <p class="im-tly__c">{flag(e.country) && <span aria-hidden="true">{flag(e.country)} </span>}{[countryName(e.country, e.country_name), enumLabel(meta, 'sector', e.sector), groupLabel(meta, e.g)].filter(Boolean).join(' · ')}</p></div>
                    </li>))}
                  </ol>
                </section>
              );
            })}
          </div>
        </>}
      </ImState>
    </div>
  );
}

// ---------------------------------------------------------------- changes
function ChangesPage() {
  const L = T.changes;
  const [type, setType] = useState('');
  const [page, setPage] = useState(1);
  useEffect(() => { const q = readQuery(); if (L.types[q.change]) setType(q.change); }, []);
  const s = useIm(`/changes?page=${page}${type ? `&type=${type}` : ''}`), meta = useImMeta();
  const items = (s.data?.items ?? []).filter((x) => !type || x.change === type);
  const pages = s.data?.pages ?? (s.data?.total && s.data?.pageSize ? Math.ceil(s.data.total / s.data.pageSize) : null);
  const total = s.data?.total ?? items.length;
  const more = pages ? page < pages : (s.data?.items?.length ?? 0) >= (s.data?.pageSize ?? 50);
  return (
    <div class="hd im">
      <p class="im-read" role="note"><span>{L.note}</span></p>
      <section class="hd-panel" aria-labelledby="im-chg">
        <h2 class="hd-h visually-hidden" id="im-chg">{L.title}</h2>
        <div class="rx-bar ar-chgbar" style="border:0;padding:0 0 14px">
          <label class="rx-field"><span>{L.filter}</span><select data-f="change" value={type} onChange={(e) => { setType(e.currentTarget.value); setPage(1); writeQuery({ change: e.currentTarget.value }); }}><option value="">{C.all}</option>{Object.entries(L.types).map(([v, l]) => <option value={v}>{l}</option>)}</select></label>
          <p class="rx-count" role="status" data-count={total}>{s.data ? <b>{total === 1 ? L.count1 : fill(L.count, { n: num(total) })}</b> : ''}</p>
        </div>
        <ImState s={s} empty={s.data && !items.length} emptyText={L.empty}>
          {s.data && <div class="hd-scroll" tabindex="0" role="group" aria-labelledby="im-chg"><table class="hd-grid ar-grid--wrap im-chgtable" data-changes>
            <thead><tr><th scope="col">{L.date}</th><th scope="col">{L.change}</th><th scope="col">{L.case}</th><th scope="col">{L.what}</th></tr></thead>
            <tbody>{items.map((x) => (
              <tr data-change={x.change}><td class="im-chgtable__d"><time datetime={x.date}>{longDate(x.date)}</time></td>
                <td><span class={`ar-chg ar-chg--${x.change === 'added' ? 'new' : x.change}`}>{L.types[x.change] ?? x.change_label ?? enumLabel(meta, 'change', x.change)}</span></td>
                <th scope="row" class="w">{x.change === 'withdrawn' ? x.title : <a href={caseHref(x.id)}>{x.title}</a>}<span class="ar-sub">{[x.id, countryName(x.country, x.country_name)].filter(Boolean).join(' · ')}</span></th>
                <td class="ar-notes">{x.note ?? ''}</td></tr>))}</tbody>
          </table></div>}
        </ImState>
        {s.data?.baseline?.cases > 0 && !s.data.baseline.included && <p class="ar-rest" data-baseline>{fill(s.data.baseline.cases === 1 ? L.baseline1 : L.baseline, { n: num(s.data.baseline.cases), date: longDate(s.data.baseline.date) })}</p>}
        {(page > 1 || more) && <nav class="hb-pager" aria-label="Pages">
          <button type="button" class="hb-btn hb-btn--ghost" disabled={page <= 1} onClick={() => setPage(page - 1)}>← {T.explorer.previous}</button>
          <span>{pages ? fill(T.explorer.page, { n: page, m: pages }) : page}</span>
          <button type="button" class="hb-btn hb-btn--ghost" disabled={!more} onClick={() => setPage(page + 1)}>{T.explorer.next} →</button>
        </nav>}
      </section>
      <section class="hd-panel" aria-labelledby="im-chgkey">
        <h2 class="hd-h" id="im-chgkey">{L.keyTitle}</h2>
        <ul class="ar-typekey">{Object.entries(L.types).map(([k, l]) => <li><span class={`ar-chg ar-chg--${k === 'added' ? 'new' : k}`}>{l}</span>{L.typeNotes[k]}</li>)}</ul>
      </section>
    </div>
  );
}

// ---------------------------------------------------------------- methodology
const arr = (v) => (v == null ? [] : Array.isArray(v) ? v : [v]).filter((x) => typeof x === 'string' && x.trim());
/** The API's text for a section of this page, when it carries one: { body: [...], list: [...], after: [...] }. */
function apiText(m, id) {
  if (!m) return null;
  const pick = {
    what: () => ({ body: arr(m.what_it_is), list: arr(m.what_it_is_not) }),
    included: () => ({ body: arr(m.inclusion?.intro), list: arr(m.inclusion?.rules) }),
    excluded: () => ({ list: arr(m.inclusion?.excluded) }),
    grades: () => ({ body: arr(m.evidence_grades?.intro), after: arr(m.evidence_grades?.note) }),
    status: () => ({ body: arr(m.legal_statuses?.intro), after: arr(m.legal_statuses?.note) }),
    wording: () => ({ list: [...arr(m.wording), ...arr(m.subject_position)] }),
    review: () => ({ body: arr(m.publication) }),
    updates: () => ({ body: [...arr(m.update?.text), ...arr(m.update?.ai_note)] }),
    corrections: () => ({ body: [...arr(m.corrections?.text ?? m.corrections), ...arr(m.right_of_reply?.text ?? m.right_of_reply)] }),
  }[id]?.();
  return pick && (pick.body?.length || pick.list?.length) ? pick : null;
}
function MethodologyPage() {
  const L = T.methodology;
  const s = useIm('/methodology'), meta = useImMeta();
  const m = s.data?.methodology ?? s.data;
  const statuses = enumOptions(meta, 'legal_status');
  const GROUPS = groupsOf(meta);
  // The paragraph on the cases that were not upheld comes with the data; the strings file is the fallback.
  const notUpheld = arr(m?.legal_statuses?.not_upheld);
  return (
    <div class="ar-method im-method">
      <nav class="ar-toc" aria-label={L.toc}>
        <p class="hd-cite__l">{L.toc}</p>
        <ol>{L.sections.map((x) => <li><a href={`#${x.id}`}>{x.title}</a></li>)}</ol>
      </nav>
      <div class="ar-method__body">
        {L.sections.map((x) => {
          const a = apiText(m, x.id);
          const body = a?.body?.length ? a.body : a ? [] : x.body ?? [], list = a?.list?.length ? a.list : a ? [] : x.list ?? [];
          return (
            <section class="hd-panel" id={x.id} aria-labelledby={`${x.id}-h`} data-section={x.id} data-from={a ? 'api' : 'static'}>
              <h2 class="hd-h" id={`${x.id}-h`}>{x.title}</h2>
              <div class="hb-prose">
                {body.map((p) => <p>{brandify(p)}</p>)}
                {!!list.length && <ul class="im-rules">{list.map((p) => <li>{brandify(p)}</li>)}</ul>}
              </div>
              {x.grades && <div class="hd-scroll"><table class="hd-grid ar-grid--wrap im-deftable" data-grades>
                <thead><tr>{L.gradeCols.map((c) => <th scope="col">{c}</th>)}</tr></thead>
                <tbody>{['A', 'B', 'C'].map((g) => <tr><th scope="row"><GradeBadge grade={g} /></th><td>{gradeDefinition(meta, g)}</td></tr>)}</tbody>
              </table></div>}
              {x.statuses && <div class="hd-scroll" tabindex="0" role="group" aria-labelledby={`${x.id}-h`}><table class="hd-grid ar-grid--wrap im-deftable im-deftable--status" data-statuses>
                <thead><tr>{L.statusCols.map((c) => <th scope="col">{c}</th>)}</tr></thead>
                <tbody>{GROUPS.flatMap((g) => statuses.filter(([code]) => groupOf(meta, code) === g).map(([code, label]) => {
                  const [means, not] = statusDefinition(meta, code);
                  return <tr data-status={code}><th scope="row"><a href={casesHref({ status: code })}>{label}</a></th><td>{means}</td><td>{not}</td><td class="im-deftable__g"><Mark g={g} size={12} />{groupLabel(meta, g)}</td></tr>;
                }))}</tbody>
              </table></div>}
              {x.groups && <div class="hd-scroll"><table class="hd-grid ar-grid--wrap im-deftable" data-groups>
                <thead><tr>{L.groupCols.map((c) => <th scope="col">{c}</th>)}</tr></thead>
                <tbody>{GROUPS.map((g) => <tr data-group={g}><td class="im-deftable__m"><Mark g={g} size={18} title={T.groups[g]?.mark} /></td><th scope="row">{groupLabel(meta, g)}</th>
                  <td>{meta?.status_groups?.find((y) => y.code === g)?.definition ?? groupShort(meta, g)}<span class="ar-sub">{(meta?.status_groups?.find((y) => y.code === g)?.statuses ?? T.statusGroups[g] ?? []).map((c) => enumLabel(meta, 'legal_status', c)).join(' · ')}</span></td></tr>)}</tbody>
              </table></div>}
              {x.groups && (notUpheld.length || x.notUpheld) && <div class="hb-prose" style="margin-top:12px" data-not-upheld-note data-from={notUpheld.length ? 'api' : 'static'}>{(notUpheld.length ? notUpheld : [x.notUpheld]).map((p) => <p>{brandify(p)}</p>)}</div>}
              {!!a?.after?.length && <div class="hb-prose" style="margin-top:12px">{a.after.map((p) => <p>{brandify(p)}</p>)}</div>}
              {x.contact && <p class="rp-actions" style="margin-top:14px"><a class="hd-btn" href="/contact/">{L.contactBtn}</a></p>}
            </section>
          );
        })}
        <p class="hd-note" data-licence><LicenceText text={L.licence} /></p>
      </div>
    </div>
  );
}

export default function IncidentPages({ view }) {
  if (view === 'timeline') return <TimelinePage />;
  if (view === 'changes') return <ChangesPage />;
  return <MethodologyPage />;
}
