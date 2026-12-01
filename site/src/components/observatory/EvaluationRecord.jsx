// AI System Evaluation & Audit Observatory — one record (listed, migration 130; the page itself is noindex). /evaluations/record/?id=EV-…, published
// only. What was tested (system, version, configuration, test period — each as the report states it, or "not stated"),
// who evaluated and whether a source says they are independent (self-reports labelled), the report, a pass/fail, score
// or rating only as stated, what the report states (quoted, or "not stated"), the sources, related records (confirmed
// only), changes, corrections. Always with the standing note: a result applies only to the version, configuration and
// date tested; it does not show that the system is safe, fair or compliant.
import RecordFrame from '../dbviz/RecordFrame.jsx';
import T from '../../content/evaluations.json';
import { useApi, pageParam, safeUrl } from './lib.js';

const R = T.record, F = R.fields, C = T.common;
const CONTENTS = ['methodology', 'benchmark', 'sample', 'population', 'task', 'groups', 'results', 'findings', 'limitations', 'uncertainty', 'replication'];
const Row = ({ k, v, a }) => (v == null || v === '' || (Array.isArray(v) && !v.length) ? null : <div data-anchor={a}><dt>{k}</dt><dd>{Array.isArray(v) ? v.join('; ') : v}</dd></div>);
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
    <RecordFrame r={r} T={T} dataset="evaluations" base="/evaluations/" chips={[{ label: L.evaluation_type }, { label: L.independence, tone: r.independence === 'independent_stated' ? 'ok' : r.independence === 'self_reported_by_developer' ? 'warn' : 'plain' }, r.country_name && { label: r.country_name }]} notes={[C.scopeNote, r.independence === 'self_reported_by_developer' && C.selfReportNote, r.independence === 'not_stated' && C.independenceNote]}>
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
        <Row k={F.publisher} v={r.publisher_name} /><Row k={F.published} v={r.published_on} /><Row k={F.sector} v={L.sector} /><Row k={F.statusAsOf} v={r.status_as_of} a="date" />
        <div><dt>{F.availability}</dt><dd>{L.report_availability}{r.report_url && <> · <Link u={r.report_url} t={r.report_title ?? r.report_url} /></>}</dd></div>
        {r.outcome_stated && <div><dt>{F.outcome}</dt><dd>{r.outcome_stated}{r.outcome_scheme && ` (${r.outcome_scheme})`} · <Link u={r.outcome_source} /><div><small>{C.outcomeNote}</small></div></dd></div>}
      </dl>
      <h3>{R.contents}</h3>
      <dl class="hb-kv">{CONTENTS.map((c) => <div><dt>{R.contentNames[c]}</dt><dd>{r[`${c}_status`] === 'stated'
        ? <><blockquote>{r[`${c}_text`]}</blockquote><Link u={r[`${c}_source`]} /></> : R.notStated}</dd></div>)}</dl>
    </RecordFrame>
  );
}
