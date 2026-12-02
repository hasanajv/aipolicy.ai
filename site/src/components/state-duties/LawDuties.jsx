// Duties on the state under one law (/ai-law-provisions/state-duties/law/?law=…; design §3.7). Per duty: what must be
// done, by whom, the article and the law's exact words, the deadline (with "computed by aipolicy" where it is counted from
// an event), and per body the status sentence (StatusLine.jsx) with the official source and its words, or the places
// searched with the date each was read. A duty on each member of a group folds its units into a table. The history of a
// duty opens on demand (GET /v1/state-duties/duties/{id}/history). Every row carries the correction route for the
// responsible authority. Wording DRAFT: content/state-duties.json.
import XP from '../../content/explorer.json';
import { useState } from 'preact/hooks';
import { API_BASE } from '../../lib/api.js';
import { apiEnabled, getJson, useJson } from '../dbviz/lib.js';
import T from '../../content/state-duties.json';
import StatusLine, { deadlineSentence, fill, fmtPartial, statusSentence } from './StatusLine.jsx';
// Show what exists first (owner, 2 Dec 2026): done, partly and "as reported" first; then a notice not found; not yet due
// next; "Not yet checked" last. A stable sort, so the article order stays the tiebreak. "Article order" keeps the law's order.
const SF = XP.showFirst;
const TIER = { done: 0, done_after_deadline: 0, partly: 1, as_reported_by_commission: 1, no_official_notice_found: 2, not_yet_due: 3, not_assessed: 4 };
const tierOf = (st) => TIER[st] ?? 2;
const byStatus = (units) => [...units].sort((a, b) => tierOf(a.status) - tierOf(b.status));
const dutyRank = (d) => Math.min(9, ...d.units.map((u) => tierOf(u.status)));

const L = T.law;
const corrHref = (id, kind = 'organisation_response') => `/corrections/?dataset=state-duties&id=${encodeURIComponent(id)}&kind=${kind}`;

function Places({ u }) {
  if (!u.places_searched?.length) return null;
  return (
    <details class="sd-places">
      <summary>{fill(L.placesSearched, { n: u.places_searched.length })} — {L.showList}</summary>
      <ul>{u.places_searched.map((p) => (
        <li><a href={p.url} target="_blank" rel="noopener noreferrer">{p.name}</a> <span class="sd-places__b">({p.body}{p.required ? `, ${L.required}` : ''})</span> · {L.searchedOn} {fmtPartial(p.searched_on)} · {L.results[p.result] ?? p.result}</li>
      ))}</ul>
    </details>
  );
}

function Evidence({ u }) {
  const e = u.evidence;
  if (!e) return null;
  return (
    <div class="sd-ev">
      <blockquote lang={e.language || undefined}>“{e.quote}”</blockquote>
      {e.translation && <p class="sd-ev__tr"><span class="ds-key ds-key--ink">{L.translation}</span>{e.translation}</p>}
      <p class="sd-ev__src"><a href={e.url} target="_blank" rel="noopener noreferrer">{e.title || e.publisher || L.source}</a>{e.publisher && e.title ? ` · ${e.publisher}` : ''} · {fill(L.retrieved, { date: fmtPartial(e.retrieved_at) })}{e.page_dated ? ` · ${fill(L.pageDated, { date: fmtPartial(e.page_dated) })}` : ''}</p>
      {u.date_note && <p class="sd-ev__note"><span class="ds-key ds-key--ink">{L.dateNote}</span>{u.date_note}</p>}
    </div>
  );
}

function UnitLine({ u, d, open }) {
  return (
    <div class="sd-unit">
      <p class="sd-unit__s"><StatusLine u={u} deadline={d.deadline} /></p>
      {open && <Evidence u={u} />}
      <Places u={u} />
      {u.delivery_id && <p class="sd-corr"><a href={corrHref(u.delivery_id)}>{L.correctionLink}</a></p>}
    </div>
  );
}

function History({ id }) {
  const [h, setH] = useState(null);
  const [busy, setBusy] = useState(false);
  const load = async () => { if (h || busy) return; setBusy(true); try { setH(await getJson(`/v1/state-duties/duties/${encodeURIComponent(id)}/history`)); } catch { setH({ error: true }); } setBusy(false); };
  return (
    <details class="sd-hist" onToggle={(e) => e.currentTarget.open && load()}>
      <summary>{L.history}</summary>
      {!h ? <p class="ds-note">{L.historyLoading}</p> : h.error ? <p class="ds-note">{T.board.offline}</p> : (
        <ol>
          {h.versions.map((v) => <li><b>{L.versionKinds[v.change_kind] ?? v.change_kind}</b> · {fill(L.published, { date: fmtPartial(v.published_on) })} · {L.approvalBasis[v.approval_basis] ?? v.approval_basis}{v.change_reason ? ` — ${v.change_reason}` : ''}</li>)}
          {h.delivery.flatMap((x) => x.versions.map((v) => (
            <li><b>{x.unit_name}</b>: {L.versionKinds[v.change_kind] ?? v.change_kind} · {fill(L.published, { date: fmtPartial(String(v.published_at ?? '').slice(0, 10)) })} · {statusSentence({ ...v, deadline_passed: false, date_not_established: v.delivered_on_not_established, evidence: v.evidence_url ? { page_dated: v.evidence_date, retrieved_at: v.evidence_retrieved_at } : null }, null)}{v.change_reason ? ` — ${v.change_reason}` : ''}</li>
          )))}
          {h.corrections?.map((c) => <li><b>{L.versionKinds.correction}</b> · {fmtPartial(c.entry_date)} — {c.summary}</li>)}
        </ol>
      )}
    </details>
  );
}

function Duty({ d }) {
  const group = d.addressee_kind === 'each_of_group';
  const tracked = d.units.filter((u) => u.tracked).length;
  return (
    <article class="sd-duty" id={d.id}>
      <header class="sd-duty__h">
        <p class="ds-key">{T.types[d.duty_type] ?? d.duty_type} · <span class="ds-mono">{d.id}</span></p>
        <h3>{d.what}</h3>
      </header>
      <dl class="sd-duty__facts">
        <div><dt>{L.addressee}</dt><dd>{d.addressee_as_written}{group && d.addressee_group ? ` (${fill(L.group, { group: d.addressee_group })})` : ''}</dd></div>
        <div><dt>{L.deadline}</dt><dd>{deadlineSentence(d.deadline)}{d.deadline.quote && <span class="sd-duty__dq"> “{d.deadline.quote}”{d.deadline.articles && d.deadline.articles !== d.articles ? ` (${d.deadline.articles})` : ''}</span>}</dd></div>
      </dl>
      <div class="sd-duty__words">
        <p class="sd-duty__art">{d.articles}</p>
        <blockquote lang={d.quote_language || undefined}>“{d.quote}”</blockquote>
        {d.quote_translation && <p class="sd-ev__tr"><span class="ds-key ds-key--ink">{L.translation}</span>{d.quote_translation}</p>}
        <p class="sd-ev__src"><a href={d.source_url} target="_blank" rel="noopener noreferrer">{L.words} ↗</a></p>
      </div>
      {d.note && <p class="sd-duty__note"><span class="ds-key ds-key--ink">{L.note}</span>{d.note}</p>}
      {!group ? byStatus(d.units).map((u) => <UnitLine u={u} d={d} open />) : (
        <details class="sd-group" open={d.units.length <= 3}>
          <summary>{fill(L.units, { n: d.units.length })} · {fill(L.unitsTracked, { n: tracked })}</summary>
          <div class="ds-scroll" tabindex="0" role="region" aria-label={d.what}>
            <table class="ds-table sd-group__t">
              <thead><tr><th scope="col">{L.unit}</th><th scope="col">{L.status}</th></tr></thead>
              <tbody>{byStatus(d.units).map((u) => <tr><th scope="row">{u.unit_name}</th><td><UnitLine u={u} d={d} open={u.status !== 'not_assessed'} /></td></tr>)}</tbody>
            </table>
          </div>
        </details>
      )}
      <History id={d.id} />
    </article>
  );
}

export default function LawDuties() {
  const law = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('law') : null;
  const [order, setOrder] = useState('status');
  const meta = useJson('/v1/state-duties/meta');
  const one = useJson(law ? `/v1/state-duties/laws/${encodeURIComponent(law)}` : null);
  if (!apiEnabled) return <p class="sd-state">{T.board.notConnected}</p>;
  if ((meta.loading && !meta.data) || (one.loading && !one.data)) return <p class="sd-state" role="status">{T.board.loading}</p>;
  const laws = meta.data?.laws ?? [];
  const pick = (
    <nav class="sd-pick" aria-label={L.choose}>
      <p class="ds-key ds-key--ink">{L.choose}</p>
      <ul>{laws.map((l) => <li><a href={`?law=${encodeURIComponent(l.id)}`} aria-current={l.id === law ? 'page' : undefined}>{l.short_name}</a></li>)}</ul>
    </nav>
  );
  if (!law || !one.data) return <div class="sd-law">{law && <p class="sd-state">{L.noLaw}</p>}{pick}</div>;
  const d = one.data, units = d.duties.reduce((a, x) => a + x.units.length, 0);
  if (typeof document !== 'undefined') document.title = `${d.law.short_name}: ${T.law.title} — aipolicy`;
  return (
    <div class="sd-law" data-no-justify>
      <header class="sd-law__h">
        <p class="ds-key">{d.law.jurisdiction}</p>
        <h2>{d.law.short_name}</h2>
        <p class="sd-law__sum ds-mono">{fill(L.summary, { n: d.duties.length, units })}</p>
        <p class="sd-law__tv">{fill(L.textVersion, { text: d.law.text_version })} {L.currentText}</p>
        <p class="sd-law__links">
          <a href={d.law.matrix_page}>{L.matrixLink} →</a>
          {d.law.record_page && <> · <a href={d.law.record_page}>{L.recordLink} →</a></>}
          {' '}· <a href={`${API_BASE}/v1/state-duties/deadlines?law=${encodeURIComponent(d.law.id)}`}>{T.board.downloads.json}</a>
        </p>
      </header>
      <div class="sd-order" role="group" aria-label={SF.sortLabel}>
        <span class="sd-order__k" aria-hidden="true">{SF.sortLabel}</span>
        <button type="button" aria-pressed={order === 'status' ? 'true' : 'false'} onClick={() => setOrder('status')}>{SF.statusFirst}</button>
        <button type="button" aria-pressed={order === 'article' ? 'true' : 'false'} onClick={() => setOrder('article')}>{SF.articleOrder}</button>
      </div>
      <div class="sd-law__list">{(order === 'status' ? [...d.duties].sort((a, b) => dutyRank(a) - dutyRank(b)) : d.duties).map((x) => <Duty d={x} />)}</div>
      <p class="ds-note sd-corrnote">{L.correctionNote}</p>
      {pick}
    </div>
  );
}
