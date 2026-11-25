// Standards Implementation Tracker — one record (listed, migration 136). /standards-implementation/record/?id=ST-…, published
// only. The standard (reference as the source names it, version or "not stated", title, publishing body — free metadata
// only, never its text), the evidence (kind, what the source states, the body that states it, the official reference for a
// recognition in law, the source's own words quoted), the sources, related records (confirmed only), changes, corrections.
// Always with the standing note: a standard's publication is not its adoption; nothing is shown to comply.
import T from '../../content/standards-implementation.json';
import { useApi, pageParam, safeUrl } from './lib.js';

const R = T.record, F = R.fields, C = T.common;
const Row = ({ k, v }) => (v == null || v === '' || (Array.isArray(v) && !v.length) ? null : <div><dt>{k}</dt><dd>{Array.isArray(v) ? v.join('; ') : v}</dd></div>);
const Link = ({ u, t }) => (safeUrl(u) ? <a href={safeUrl(u)} rel="noopener noreferrer">{t ?? u}</a> : null);
export default function StandardsRecord({ id: given, initial } = {}) {
  const id = pageParam(given, 'id');
  const { data: r, error } = useApi(id ? `/v1/standards-implementation/records/${encodeURIComponent(id)}` : null, initial);
  // No id, or the record is not public (404): a calm message with the way back; a network error keeps the retry message.
  if (!id || [400, 404, 410].includes(error)) return <p class="hb-empty" data-empty data-not-found>{C.missing} <a href="/standards-implementation/">{C.toList} →</a></p>;
  if (error) return <p role="alert">{C.offline}</p>;
  if (!r) return <p aria-busy="true">…</p>;
  if (typeof document !== 'undefined') document.title = `${r.title} — ${C.titleSuffix}`;
  const L = r.labels;
  return (
    <article>
      <h2>{r.title}</h2>
      <p class="hb-card" role="note"><strong>{C.standingNote}</strong></p>
      <p>{r.summary}</p>
      <h3>{R.standardHead}</h3>
      <dl class="hb-kv">
        <Row k={F.standard} v={r.standard_reference} /><Row k={F.standardTitle} v={r.standard_title} /><Row k={F.standardBody} v={r.standard_body} />
        <Row k={F.kind} v={L.standard_kind} /><Row k={F.scope} v={L.standard_scope} />
        <div><dt>{F.version}</dt><dd>{r.version_status === 'stated' ? <>{r.standard_version} · <Link u={r.version_source} /></> : C.notStatedVersion}<div><small>{C.versionNote}</small></div></dd></div>
        <Row k={F.standardPublished} v={r.standard_published_on} />
        <div><dt>{F.textAccess}</dt><dd>{L.text_access}<div><small>{C.noTextNote}</small></div></dd></div>
      </dl>
      <h3>{R.evidenceHead}</h3>
      <dl class="hb-kv">
        <Row k={F.type} v={L.evidence_type} /><Row k={F.status} v={L.adoption_status} />
        {r.recognition_kind && <div><dt>{F.recognition}</dt><dd>{L.recognition_kind}<div><small>{C.recognitionNote}</small></div></dd></div>}
        {r.official_reference && <div><dt>{F.officialReference}</dt><dd>{r.official_reference} · <Link u={r.official_reference_url} /></dd></div>}
        {r.adopting_body_name && <div><dt>{F.body}</dt><dd>{r.adopting_body_name}{L.adopting_body_kind && ` (${L.adopting_body_kind})`} · <Link u={r.adopter_source} /></dd></div>}
        {r.evidence_text && <div><dt>{F.words}</dt><dd><blockquote>{r.evidence_text}</blockquote><Link u={r.evidence_source} /></dd></div>}
        {r.certification_body_name && <div><dt>{F.certification}</dt><dd>{r.certification_body_name}{r.certificate_reference && ` · ${F.certificate}: ${r.certificate_reference}`} · <Link u={r.certification_source} /></dd></div>}
        <Row k={F.organisation} v={r.organisation_name} /><Row k={F.system} v={r.system_name} />
        {r.effective_on && <div><dt>{F.date}</dt><dd>{r.effective_on} · <Link u={r.effective_source} /></dd></div>}
        <Row k={F.sector} v={L.sector} /><Row k={F.statusAsOf} v={r.status_as_of} />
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
