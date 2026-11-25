// AI Impact Assessment Registry — one record. /impact-assessments/record/?id=IA-…, published only.
// Who assessed which system under which framework, whether a source states completion (planned is not completed), whether
// the document is published, the level only as stated, the conclusion only as quoted, what the document covers (quoted,
// or "not stated"), the sources, related records (confirmed only), changes, corrections. Always with the standing note:
// an assessment is not proof that the system is lawful, safe or fair.
import T from '../../content/impact-assessments.json';
import { useApi, pageParam, safeUrl } from './lib.js';

const R = T.record, F = R.fields, C = T.common;
const CONTENTS = ['risks', 'affected_groups', 'consultation', 'mitigation', 'oversight', 'monitoring'];
const Row = ({ k, v }) => (v == null || v === '' || (Array.isArray(v) && !v.length) ? null : <div><dt>{k}</dt><dd>{Array.isArray(v) ? v.join('; ') : v}</dd></div>);
const Link = ({ u, t }) => (safeUrl(u) ? <a href={safeUrl(u)} rel="noopener noreferrer">{t ?? u}</a> : null);
export default function ImpactAssessmentRecord({ id: given, initial } = {}) {
  const id = pageParam(given, 'id');
  const { data: r, error } = useApi(id ? `/v1/impact-assessments/records/${encodeURIComponent(id)}` : null, initial);
  // No id, or the record is not public (404): a calm message with the way back; a network error keeps the retry message.
  if (!id || [400, 404, 410].includes(error)) return <p class="hb-empty" data-empty data-not-found>{C.missing} <a href="/impact-assessments/">{C.toList} →</a></p>;
  if (error) return <p role="alert">{C.offline}</p>;
  if (!r) return <p aria-busy="true">…</p>;
  if (typeof document !== 'undefined') document.title = `${r.title} — ${C.titleSuffix}`;
  const L = r.labels;
  return (
    <article>
      <h2>{r.title}</h2>
      <p class="hb-card" role="note"><strong>{C.notProofNote}</strong></p>
      {r.completion_status !== 'completed' && <p class="hb-card" role="note"><strong>{C.notCompletedNote}</strong></p>}
      <p>{r.summary}</p>
      <dl class="hb-kv">
        <Row k={F.type} v={L.assessment_type} /><Row k={F.framework} v={L.legal_framework} /><Row k={F.frameworkDetail} v={r.legal_framework_detail} />
        <div><dt>{F.completion}</dt><dd>{L.completion_status}{r.completion_source_url && <> · <Link u={r.completion_source_url} /></>}</dd></div>
        <Row k={F.assessed} v={r.assessed_on} /><Row k={F.published} v={r.published_on} /><Row k={F.statusAsOf} v={r.status_as_of} />
        <Row k={F.organisation} v={r.authority_name} /><Row k={F.author} v={r.author_name} />
        {r.reviewer_name && <div><dt>{F.reviewer}</dt><dd>{r.reviewer_name} · <Link u={r.reviewer_source_url} /></dd></div>}
        <Row k={F.system} v={r.ai_system_name} /><Row k={F.sector} v={L.sector} />
        <div><dt>{F.availability}</dt><dd>{L.document_availability}{r.document_url && <> · <Link u={r.document_url} t={r.document_title ?? r.document_url} /></>}</dd></div>
        {r.risk_level_stated && <div><dt>{F.level}</dt><dd>{r.risk_level_stated}{r.risk_level_scheme && ` (${r.risk_level_scheme})`} · <Link u={r.risk_level_source} /><div><small>{C.levelNote}</small></div></dd></div>}
        {r.conclusion_stated && <div><dt>{F.conclusion}</dt><dd><blockquote>{r.conclusion_stated}</blockquote><Link u={r.conclusion_source} /></dd></div>}
      </dl>
      <h3>{R.contents}</h3>
      <dl class="hb-kv">{CONTENTS.map((c) => <div><dt>{R.contentNames[c]}</dt><dd>{r[`${c}_status`] === 'stated'
        ? <><blockquote>{r[`${c}_text`]}</blockquote><Link u={r[`${c}_source`]} /></> : R.notStated}</dd></div>)}</dl>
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
