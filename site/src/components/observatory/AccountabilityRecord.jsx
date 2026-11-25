// AI Accountability & Remedy Observatory — one record (listed, migration 141; the page itself noindex). /accountability/record/?id=AM-…, published only.
// The mechanism and its institution; the LEGAL BASIS (the formal right: instrument, provision, its text quoted, status) and
// the PRACTICAL AVAILABILITY (a procedure documented by the institution, or evidence of use with its period) in two separate
// sections, each with its own source; the items as the sources state them (or "not stated"); sources, related records
// (confirmed only), changes. Always with the standing note: not legal advice; the official body is the place to ask.
import T from '../../content/accountability.json';
import { useApi, pageParam, safeUrl } from './lib.js';

const R = T.record, F = R.fields, C = T.common;
const Row = ({ k, v }) => (v == null || v === '' || (Array.isArray(v) && !v.length) ? null : <div><dt>{k}</dt><dd>{Array.isArray(v) ? v.join('; ') : v}</dd></div>);
const Link = ({ u, t }) => (safeUrl(u) ? <a href={safeUrl(u)} rel="noopener noreferrer">{t ?? u}</a> : null);
const KEYS = ['eligibility', 'procedure', 'time_limits', 'costs', 'human_review', 'appeal', 'remedies', 'languages', 'accessibility'];
export default function AccountabilityRecord({ id: given, initial } = {}) {
  const id = pageParam(given, 'id');
  const { data: r, error } = useApi(id ? `/v1/accountability/records/${encodeURIComponent(id)}` : null, initial);
  // No id, or the record is not public (404): a calm message with the way back; a network error keeps the retry message.
  if (!id || [400, 404, 410].includes(error)) return <p class="hb-empty" data-empty data-not-found>{C.missing} <a href="/accountability/">{C.toList} →</a></p>;
  if (error) return <p role="alert">{C.offline}</p>;
  if (!r) return <p aria-busy="true">…</p>;
  if (typeof document !== 'undefined') document.title = `${r.title} — ${C.titleSuffix}`;
  const L = r.labels;
  return (
    <article>
      <h2>{r.title}</h2>
      <p class="hb-card" role="note"><strong>{C.standingNote}</strong></p>
      <p>{r.summary}</p>
      <dl class="hb-kv">
        <Row k={F.type} v={L.mechanism_type} />
        {r.institution_status === 'named' ? <div><dt>{F.institution}</dt><dd>{r.institution_name} · <Link u={r.institution_source} /></dd></div> : <Row k={F.institution} v={L.institution_status} />}
        <Row k={F.institutionKind} v={L.institution_kind} />
        {r.guidance_url && <div><dt>{F.guidance}</dt><dd><Link u={r.guidance_url} /> <small>({C.officialBody})</small></dd></div>}
        <Row k={F.sectors} v={r.sector_scope === 'specific_sectors' ? r.sectors : L.sector_scope} />
        <Row k={F.statusAsOf} v={r.status_as_of} />
      </dl>
      <p><small>{C.lawNotPractice}</small></p>
      <h3>{R.formalHead}</h3>
      <dl class="hb-kv">
        <Row k={F.legalStatus} v={L.legal_basis_status} /><Row k={F.instrument} v={r.legal_basis_instrument} /><Row k={F.provision} v={r.legal_basis_provision} />
        {r.legal_basis_text && <div><dt>{F.provisionText}</dt><dd><blockquote>{r.legal_basis_text}</blockquote><Link u={r.legal_basis_source} /></dd></div>}
        {!r.legal_basis_text && r.legal_basis_source && <div><dt>{F.instrument}</dt><dd><Link u={r.legal_basis_source} /></dd></div>}
        <div><dt>{F.formalStatus}</dt><dd>{L.formal_status}{r.formal_status_source && <> · <Link u={r.formal_status_source} /></>}</dd></div>
      </dl>
      <h3>{R.practiceHead}</h3>
      <dl class="hb-kv">
        <div><dt>{F.practicalStatus}</dt><dd>{L.practical_status}{r.definitions?.practical_status && <div><small>{r.definitions.practical_status}</small></div>}</dd></div>
        {r.practical_text && <div><dt>{F.practicalText}</dt><dd><blockquote>{r.practical_text}</blockquote><Link u={r.practical_source} /></dd></div>}
        <Row k={F.checkedOn} v={r.practical_checked_on} />
        {r.use_status === 'stated' && <div><dt>{F.use}</dt><dd><blockquote>{r.use_text}</blockquote>{F.period}: {[r.use_period_from, r.use_period_to].filter(Boolean).join(' – ')}{r.use_count != null && ` · ${F.count}: ${r.use_count} ${r.use_unit ?? ''}`} · <Link u={r.use_source} /></dd></div>}
      </dl>
      <h3>{R.contentsHead}</h3>
      <dl class="hb-kv">
        {KEYS.map((k) => <div><dt>{R.contents[k]}</dt><dd>{r[`${k}_status`] === 'stated' ? <><blockquote>{r[`${k}_text`]}</blockquote><Link u={r[`${k}_source`]} /></> : C.notStated}</dd></div>)}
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
