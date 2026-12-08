// AI Accountability & Remedy Observatory — one record (listed, migration 141; the page itself noindex). /accountability/record/?id=AM-…, published only.
// The mechanism and its institution; the LEGAL BASIS (the formal right: instrument, provision, its text quoted, status) and
// the PRACTICAL AVAILABILITY (a procedure documented by the institution, or evidence of use with its period) in two separate
// sections, each with its own source; the items as the sources state them (or "not stated"); sources, related records
// (confirmed only), changes. Always with the standing note: not legal advice; the official body is the place to ask.
import RecordFrame from '../dbviz/RecordFrame.jsx';
import T from '../../content/accountability.json';
import { useApi, pageParam, safeUrl } from './lib.js';

const R = T.record, F = R.fields, C = T.common, O = R.outcome;
const num = (v) => (v == null || v === '' ? null : Number(v).toLocaleString('en-GB'));
const Row = ({ k, v, a }) => (v == null || v === '' || (Array.isArray(v) && !v.length) ? null : <div data-anchor={a}><dt>{k}</dt><dd>{Array.isArray(v) ? v.join('; ') : v}</dd></div>);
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
    <RecordFrame r={r} T={T} dataset="accountability" base="/accountability/" chips={[r.outcome_type && { label: L.outcome_type ?? O.types[r.outcome_type], tone: 'ok' }, { label: L.mechanism_type }, { label: L.legal_basis_status, tone: r.legal_basis_status === 'quoted' ? 'ok' : 'plain' }, r.country_name && { label: r.country_name }]} notes={[C.standingNote]}>
      {r.outcome_type && <>
        <h3>{R.outcomeHead}</h3>
        <dl class="hb-kv" data-outcome>
          <Row k={O.type} v={L.outcome_type ?? O.types[r.outcome_type]} />
          <Row k={O.otherTypes} v={(r.outcome_other_types ?? []).map((c) => O.types[c] ?? c)} />
          {r.outcome_amount != null && <div><dt>{O.amount}</dt><dd>{r.outcome_currency} {num(r.outcome_amount)}{r.outcome_amount_note && <div><small>{r.outcome_amount_note}</small></div>}</dd></div>}
          {r.outcome_people_covered != null && <div><dt>{O.people}</dt><dd>{num(r.outcome_people_covered)}{r.outcome_people_note && <div><small>{r.outcome_people_note}</small></div>}</dd></div>}
          <Row k={O.date} v={r.outcome_date} a="date" />
          <Row k={O.status} v={r.outcome_status} />
          {r.outcome_source_quote && <div><dt>{O.quote}</dt><dd><blockquote>{r.outcome_source_quote}</blockquote>{r.outcome_quote_translation && <p><small>{O.translation}: {r.outcome_quote_translation}</small></p>}<Link u={r.outcome_source_url} /></dd></div>}
        </dl>
        <p><small>{R.outcomeNote}</small></p>
      </>}
      <dl class="hb-kv">
        <Row k={F.type} v={L.mechanism_type} />
        {r.institution_status === 'named' ? <div><dt>{F.institution}</dt><dd>{r.institution_name} · <Link u={r.institution_source} /></dd></div> : <Row k={F.institution} v={L.institution_status} />}
        <Row k={F.institutionKind} v={L.institution_kind} />
        {r.guidance_url && <div><dt>{F.guidance}</dt><dd><Link u={r.guidance_url} /> <small>({C.officialBody})</small></dd></div>}
        <Row k={F.sectors} v={r.sector_scope === 'specific_sectors' ? r.sectors : L.sector_scope} />
        <Row k={F.statusAsOf} v={r.status_as_of} a="date" />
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
    </RecordFrame>
  );
}
