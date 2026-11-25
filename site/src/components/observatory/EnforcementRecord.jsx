// AI Enforcement & Litigation Tracker — one action — /enforcement/record/?id=EN-…, published only.
// What it is, how far it has got (status and finding kept apart), the respondent's position while it is not final,
// the official sources, the procedural steps, related records, the dated changes and the correction route.
import T from '../../content/enforcement.json';
import { useApi, pageParam, safeUrl, NOT_FINAL } from './lib.js';

const R = T.record, F = R.fields, C = T.common;
const Row = ({ k, v }) => (v == null || v === '' || (Array.isArray(v) && !v.length) ? null : <div><dt>{k}</dt><dd>{Array.isArray(v) ? v.join('; ') : v}</dd></div>);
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
    <article>
      <h2>{r.title}</h2>
      {NOT_FINAL.includes(r.procedural_status) && <p class="hb-card" role="note"><strong>{C.notAFinding}</strong></p>}
      {r.procedural_status === 'settled' && <p class="hb-card" role="note"><strong>{C.settledNote}</strong></p>}
      <p>{r.summary}</p>
      <dl class="hb-kv">
        <Row k={F.authority} v={r.authority_name} /><Row k={F.respondent} v={r.respondent_name} /><Row k={F.system} v={r.ai_system_name} /><Row k={F.framework} v={r.legal_frameworks} />
        <Row k={F.alleged} v={r.alleged_violation} /><Row k={F.status} v={r.labels.procedural_status} /><Row k={F.statusAsOf} v={r.status_as_of} /><Row k={F.finding} v={r.labels.finding} />
        <Row k={F.opened} v={r.opened_on} /><Row k={F.decided} v={r.decided_on} /><Row k={F.outcome} v={r.outcome} /><Row k={F.sanction} v={sanction} /><Row k={F.remedy} v={r.remedy} />
        <Row k={F.appeal} v={[r.labels.appeal_status, r.appeal_note].filter(Boolean).join(' — ')} /><Row k={F.final} v={r.labels.final_status} /><Row k={F.reference} v={r.case_reference} />
        <Row k={F.position} v={r.respondent_position} />
        {safeUrl(r.official_decision_url) && <div><dt>{F.decision}</dt><dd><a href={safeUrl(r.official_decision_url)} rel="noopener noreferrer">{r.official_decision_url}</a></dd></div>}
      </dl>
      <h3>{R.sources}</h3>
      <ol>{r.sources.map((s) => <li>{safeUrl(s.url) ? <a href={safeUrl(s.url)} rel="noopener noreferrer">{s.title ?? s.url}</a> : s.title}{s.publisher && ` — ${s.publisher}`}{s.date && ` (${s.date})`} · {s.type_label}{s.official && ` · ${R.official}`}{s.licence && <span data-licence>{` · ${R.licence}: ${s.licence}`}</span>}
        {s.quote && <blockquote>{s.quote}</blockquote>}</li>)}</ol>
      {r.events.length > 0 && <><h3>{R.steps}</h3><ul>{r.events.map((e) => <li>{e.date ?? '—'} · {e.type_label}: {e.description}</li>)}</ul></>}
      {r.related.length > 0 && <><h3>{R.related}</h3><ul>{r.related.map((x) => <li>{x.url ? <a href={x.url}>{x.title}</a> : x.title}</li>)}</ul></>}
      {r.changes.length > 0 && <><h3>{R.changes}</h3><ul>{r.changes.map((c) => <li>{c.date?.slice(0, 10)} · {c.change}{c.note ? ` — ${c.note}` : ''}</li>)}</ul></>}
      <p>{R.correction}</p>
    </article>
  );
}
