// AI System Evaluation & Audit Observatory — one record (listed, migration 130; the page itself is noindex). /evaluations/record/?id=EV-…, published
// only. What was tested (system, version, configuration, test period — each as the report states it, or "not stated"),
// who evaluated and whether a source says they are independent (self-reports labelled), the report, a pass/fail, score
// or rating only as stated, what the report states (quoted, or "not stated"), the sources, related records (confirmed
// only), changes, corrections. Always with the standing note: a result applies only to the version, configuration and
// date tested; it does not show that the system is safe, fair or compliant.
import T from '../../content/evaluations.json';
import { useApi, pageParam, safeUrl } from './lib.js';

const R = T.record, F = R.fields, C = T.common;
const CONTENTS = ['methodology', 'benchmark', 'sample', 'population', 'task', 'groups', 'results', 'findings', 'limitations', 'uncertainty', 'replication'];
const Row = ({ k, v }) => (v == null || v === '' || (Array.isArray(v) && !v.length) ? null : <div><dt>{k}</dt><dd>{Array.isArray(v) ? v.join('; ') : v}</dd></div>);
const Link = ({ u, t }) => (safeUrl(u) ? <a href={safeUrl(u)} rel="noopener noreferrer">{t ?? u}</a> : null);
const Scope = ({ k, status, text, src }) => <div><dt>{k}</dt><dd>{status === 'stated' ? <>{text} · <Link u={src} /></> : C.notStatedScope}</dd></div>;
export default function EvaluationRecord({ id: given, initial } = {}) {
  const id = pageParam(given, 'id');
  const { data: r, error } = useApi(id ? `/v1/evaluations/records/${encodeURIComponent(id)}` : null, initial);
  // No id, or the record is not public (404): a calm message with the way back; a network error keeps the retry message.
  if (!id || [400, 404, 410].includes(error)) return <p class="hb-empty" data-empty data-not-found>{C.missing} <a href="/evaluations/">{C.toList} →</a></p>;
  if (error) return <p role="alert">{C.offline}</p>;
  if (!r) return <p aria-busy="true">…</p>;
  if (typeof document !== 'undefined') document.title = `${r.title} — ${C.titleSuffix}`;
  const L = r.labels;
  const tested = r.tested_status === 'stated' ? [r.tested_from, r.tested_to].filter(Boolean).join(' – ') : null;
  return (
    <article>
      <h2>{r.title}</h2>
      <p class="hb-card" role="note"><strong>{C.scopeNote}</strong></p>
      {r.independence === 'self_reported_by_developer' && <p class="hb-card" role="note"><strong>{C.selfReportNote}</strong></p>}
      {r.independence === 'not_stated' && <p class="hb-card" role="note"><strong>{C.independenceNote}</strong></p>}
      <p>{r.summary}</p>
      <h3>{R.scope}</h3>
      <dl class="hb-kv">
        <Row k={F.system} v={r.system_name} /><Row k={F.systemKind} v={L.system_kind} />
        {r.developer_name && <div><dt>{F.developer}</dt><dd>{r.developer_name} · <Link u={r.developer_source} /></dd></div>}
        <Row k={F.deployer} v={r.deployer_name} />
        <Scope k={F.version} status={r.version_status} text={r.version_tested} src={r.version_source} />
        <Scope k={F.configuration} status={r.configuration_status} text={r.configuration_tested} src={r.configuration_source} />
        <Scope k={F.tested} status={r.tested_status} text={tested} src={r.tested_source} />
      </dl>
      <dl class="hb-kv">
        <Row k={F.type} v={L.evaluation_type} /><Row k={F.category} v={L.category} /><Row k={F.otherCategories} v={r.other_categories} />
        {r.evaluator_name && <div><dt>{F.evaluator}</dt><dd>{r.evaluator_name}{L.evaluator_kind && ` (${L.evaluator_kind})`} · <Link u={r.evaluator_source} /></dd></div>}
        <div><dt>{F.independence}</dt><dd>{L.independence}{r.independence_text && <blockquote>{r.independence_text}</blockquote>}{r.independence_source && <Link u={r.independence_source} />}</dd></div>
        <Row k={F.publisher} v={r.publisher_name} /><Row k={F.published} v={r.published_on} /><Row k={F.sector} v={L.sector} /><Row k={F.statusAsOf} v={r.status_as_of} />
        <div><dt>{F.availability}</dt><dd>{L.report_availability}{r.report_url && <> · <Link u={r.report_url} t={r.report_title ?? r.report_url} /></>}</dd></div>
        {r.outcome_stated && <div><dt>{F.outcome}</dt><dd>{r.outcome_stated}{r.outcome_scheme && ` (${r.outcome_scheme})`} · <Link u={r.outcome_source} /><div><small>{C.outcomeNote}</small></div></dd></div>}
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
