// Commitments Tracker — one promise — /observatories/frontier-ai-commitments/commitments/record/?id=CT-…, published only.
// Who made it and where, the promise in its own words (our one-line summary marked as ours), the status with its evidence,
// and the dated status history (GET /v1/commitments-tracker/records/:id/status-history). The status is the public one: a
// "not kept" not yet accepted by a person is served as "not yet assessed", without evidence. "Extended" shows both dates and
// the announcement. A disputed status shows the organisation's own position. The approval basis (not yet reviewed by a
// person) is stated from the common record layer, never assumed.
import RecordFrame from '../dbviz/RecordFrame.jsx';
import T from '../../content/commitments-tracker.json';
import { useApi, pageParam, safeUrl } from './lib.js';
import { fmtDate } from '../dbviz/lib.js';

const R = T.record, F = R.fields, C = T.common;
const BASE = '/observatories/frontier-ai-commitments/commitments/';
const Row = ({ k, v, a, empty = C.notRecorded }) => <div data-anchor={a}><dt>{k}</dt><dd>{v == null || v === '' ? <span class="dv-muted">{empty}</span> : v}</dd></div>;
const Link = ({ u, t }) => (safeUrl(u) ? <a href={safeUrl(u)} rel="noopener noreferrer">{t ?? u}</a> : null);
const day = (d) => (d ? (/^\d{4}-\d{2}(-\d{2})?/.test(d) ? fmtDate(d) : d) : null);
// A stated date (YYYY, YYYY-MM or YYYY-MM-DD) or null: "none stated" in the data shows the page's own "None stated".
const stated = (d) => (d && /^\d{4}(-\d{2}){0,2}$/.test(String(d)) ? String(d) : null);
// The check-by date: the record's own where served, else its stated due date when that is what sets it (final review
// 8 Dec 2026: the row read "None stated" for promises whose due date is stated).
const checkByOf = (r) => r.check_by_date ?? (r.check_by_basis === 'due_date' ? stated(r.due_date) : null);

export default function CommitmentsRecord({ id: given, initial } = {}) {
  const id = pageParam(given, 'id');
  const { data: r, error } = useApi(id ? `/v1/commitments-tracker/records/${encodeURIComponent(id)}` : null, initial);
  const { data: meta } = useApi(id ? `/v1/records/commitments-tracker/${encodeURIComponent(id)}/meta` : null);
  const { data: hist } = useApi(id ? `/v1/commitments-tracker/records/${encodeURIComponent(id)}/status-history` : null);
  if (!id || [400, 404, 410].includes(error)) return <p class="hb-empty" data-empty data-not-found>{C.missing} <a href={BASE}>{C.toList} →</a></p>;
  if (error) return <p role="alert">{C.offline}</p>;
  if (!r) return <p aria-busy="true">…</p>;
  if (typeof document !== 'undefined') document.title = `${r.title} — ${C.titleSuffix}`;
  const L = r.labels ?? {};
  const k = meta?.record, basis = k?.provenance?.approval_basis, hr = k?.verification?.human_review;
  const notReviewed = basis === 'owner_decision' || hr === 'bulk_published_no_individual_review';
  const history = hist?.items ?? [];
  return (
    <RecordFrame r={r} T={T} dataset="commitments-tracker" base={BASE} chips={[L.status && { label: L.status }, L.topic && { label: L.topic }, r.disputed === 'yes' && { label: L.disputed, tone: 'pending' }, notReviewed && { label: C.notReviewed, tone: 'pending' }].filter(Boolean)} notes={[C.standingNote]}>
      <h3>{R.whoHead}</h3>
      <dl class="hb-kv">
        <Row k={F.organisation} v={r.organisation_name} /><Row k={F.orgType} v={L.organisation_type} />
        <Row k={F.instrument} v={r.instrument_name} /><Row k={F.instrumentType} v={L.instrument_type} />
        {r.instrument_item && <Row k={F.item} v={r.instrument_item} />}
        <Row k={F.instrumentDate} v={day(r.instrument_date)} />
        {safeUrl(r.instrument_url) && <div><dt>{F.instrumentLink}</dt><dd><Link u={r.instrument_url} /></dd></div>}
      </dl>
      <h3>{R.promiseHead}</h3>
      <dl class="hb-kv">
        <div><dt>{F.quote}</dt><dd><blockquote>{r.promise_quote}</blockquote></dd></div>
        {r.promise_summary && <div><dt>{F.summary}</dt><dd>{r.promise_summary} <span class="dv-muted">({C.ours})</span></dd></div>}
        <Row k={F.topic} v={L.topic} />
        <Row k={F.due} v={day(stated(r.due_date))} empty={C.noneStated} />
        <Row k={F.checkBy} v={day(checkByOf(r))} empty={r.check_by_basis && r.check_by_basis !== 'none_stated' ? C.notRecorded : C.noneStated} />
        {r.what_would_show_kept && <Row k={F.keptIf} v={r.what_would_show_kept} />}
      </dl>
      <h3>{R.statusHead}</h3>
      <dl class="hb-kv">
        <Row k={F.status} v={L.status} a="status" />
        {r.status === 'extended' && <><Row k={F.extendedFrom} v={day(r.check_by_date)} empty={C.noneStated} /><Row k={F.extendedTo} v={day(r.extended_to)} />
          {safeUrl(r.extension_url) && <div><dt>{F.announcement}</dt><dd><Link u={r.extension_url} />{r.extension_quote && <blockquote>{r.extension_quote}</blockquote>}</dd></div>}</>}
        {safeUrl(r.evidence_url) && <div><dt>{F.evidence}</dt><dd><Link u={r.evidence_url} />{r.evidence_quote && <blockquote>{r.evidence_quote}</blockquote>}</dd></div>}
        {L.evidence_type && <Row k={F.evidenceType} v={L.evidence_type} />}
        {r.evidence_date && <Row k={F.evidenceDate} v={day(r.evidence_date)} />}
        <Row k={F.assessed} v={day(r.date_assessed)} a="date" />
      </dl>
      {r.disputed === 'yes' && <>
        <h3>{R.disputeHead}</h3>
        <dl class="hb-kv"><div><dt>{F.position}</dt><dd>{r.organisation_position ? <blockquote>{r.organisation_position}</blockquote> : <span class="dv-muted">{C.notRecorded}</span>}{safeUrl(r.organisation_position_url) && <Link u={r.organisation_position_url} />}</dd></div></dl>
      </>}
      {history.length > 0 && <>
        <h3>{R.historyHead}</h3>
        <p class="dv-muted">{R.historyNote}</p>
        <ol class="hb-list" data-status-history>
          {history.map((h) => <li><strong>{h.status_label}</strong>{h.date_assessed && <> · {day(h.date_assessed)}</>}{h.extended_to && <> · {F.extendedTo}: {day(h.extended_to)}</>}
            {safeUrl(h.evidence_url) && <> · <Link u={h.evidence_url} t={F.evidence} /></>} <span class="dv-muted">({fmtDate(h.recorded_at)})</span></li>)}
        </ol>
      </>}
    </RecordFrame>
  );
}
