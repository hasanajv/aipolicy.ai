// AI Enforcement & Litigation Tracker — one action — /enforcement/record/?id=EN-…, published only.
// What it is, how far it has got (status and finding kept apart), the respondent's position while it is not final,
// the official sources, the procedural steps, related records, the dated changes and the correction route.
import RecordFrame from '../dbviz/RecordFrame.jsx';
import T from '../../content/enforcement.json';
import { useApi, pageParam, safeUrl, NOT_FINAL } from './lib.js';

const R = T.record, F = R.fields, C = T.common;
const Row = ({ k, v, a }) => (v == null || v === '' || (Array.isArray(v) && !v.length) ? null : <div data-anchor={a}><dt>{k}</dt><dd>{Array.isArray(v) ? v.join('; ') : v}</dd></div>);
export default function EnforcementRecord({ id: given, initial } = {}) {
  const id = pageParam(given, 'id');
  const { data: r, error } = useApi(id ? `/v1/enforcement/records/${encodeURIComponent(id)}` : null, initial);
  // No id, or the record is not public (404): a calm message with the way back; a network error keeps the retry message.
  if (!id || [400, 404, 410].includes(error)) return <p class="hb-empty" data-empty data-not-found>{C.missing} <a href="/enforcement/">{C.toList} →</a></p>;
  if (error) return <p role="alert">{C.offline}</p>;
  if (!r) return <p aria-busy="true">…</p>;
  if (typeof document !== 'undefined') document.title = `${r.title} — ${C.titleSuffix}`;
  const sanction = r.sanction_amount != null ? `${r.labels.sanction_type ?? ''} ${new Intl.NumberFormat('en', { maximumFractionDigits: 0 }).format(r.sanction_amount)} ${r.sanction_currency ?? ''}`.trim() : r.labels.sanction_type;
  return (
    <RecordFrame r={r} T={T} dataset="enforcement" base="/enforcement/" chips={[{ label: r.labels.procedural_status, tone: NOT_FINAL.includes(r.procedural_status) ? 'pending' : r.procedural_status === 'final_decision' ? 'ok' : 'plain' }, { label: r.labels.action_type }, r.country_name && { label: r.country_name }]} notes={[NOT_FINAL.includes(r.procedural_status) && C.notAFinding, r.procedural_status === 'settled' && C.settledNote]}>
      <dl class="hb-kv">
        <Row k={F.authority} v={r.authority_name} /><Row k={F.respondent} v={r.respondent_name} /><Row k={F.system} v={r.ai_system_name} /><Row k={F.framework} v={r.legal_frameworks} />
        <Row k={F.alleged} v={r.alleged_violation} /><Row k={F.status} v={r.labels.procedural_status} /><Row k={F.statusAsOf} v={r.status_as_of} a="date" /><Row k={F.finding} v={r.labels.finding} />
        <Row k={F.opened} v={r.opened_on} /><Row k={F.decided} v={r.decided_on} /><Row k={F.outcome} v={r.outcome} /><Row k={F.sanction} v={sanction} /><Row k={F.remedy} v={r.remedy} />
        <Row k={F.appeal} v={[r.labels.appeal_status, r.appeal_note].filter(Boolean).join(' — ')} /><Row k={F.final} v={r.labels.final_status} /><Row k={F.reference} v={r.case_reference} />
        <Row k={F.position} v={r.respondent_position} />
        {safeUrl(r.official_decision_url) && <div><dt>{F.decision}</dt><dd><a href={safeUrl(r.official_decision_url)} rel="noopener noreferrer">{r.official_decision_url}</a></dd></div>}
      </dl>
    </RecordFrame>
  );
}
