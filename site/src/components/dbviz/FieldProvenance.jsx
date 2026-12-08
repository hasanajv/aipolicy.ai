// Field-level provenance of backfilled values (Track B1, Dec 2026; api migration 388, field_provenance in the record
// answers). One small plain block per record: for each filled field the value, the quoted source passage, the source and
// its archived copy, the check result and the label "not yet reviewed by a person". Where the official site could not be
// opened automatically, the note "Official source could not be opened automatically; checked via <proxy>. Readers can
// verify it at <official URL>." is shown with the official link. Nothing is shown when no field was backfilled.
import '../../styles/field-provenance.css';
import T from '../../content/field-provenance.json';
import { fmtDate } from './lib.js';

const safe = (u) => { try { const x = new URL(String(u)); return x.protocol === 'https:' || x.protocol === 'http:' ? x.href : null; } catch { return null; } };
const isDate = (v) => /^\d{4}(-\d{2}){0,2}$/.test(String(v ?? ''));
const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u; } };

export default function FieldProvenance({ items, id = 'rec-provenance' }) {
  const list = Array.isArray(items) ? items.filter((p) => p && p.quote) : [];
  if (!list.length) return null;
  return (
    <section class="dv-rec__sec dv-fprov" id={id} aria-labelledby={`${id}-h`} data-field-provenance>
      <h2 id={`${id}-h`}>{T.title}</h2>
      <p class="dv-fprov__note">{T.note}</p>
      <dl class="dv-fprov__list">{list.map((p) => {
        const src = safe(p.source_url), arc = safe(p.archive_url), off = safe(p.official_url);
        const showValue = isDate(p.value) || (String(p.value).length <= 120 && p.value !== p.quote);
        return <div data-field={p.field} data-check={p.check_result}>
          <dt>{p.label ?? p.field}{showValue && <>: <strong>{isDate(p.value) ? fmtDate(p.value) : p.value}</strong></>}</dt>
          <dd>
            <blockquote class="dv-fprov__q"><span class="visually-hidden">{T.quote}: </span>{p.quote}</blockquote>
            {p.translation && <p class="dv-fprov__m">{T.translation}: {p.translation}</p>}
            <p class="dv-fprov__m">{src && <>{T.source}: <a href={src} rel="noopener noreferrer">{host(src)}</a></>}
              {' · '}{arc ? <a href={arc} rel="noopener noreferrer">{T.archive}</a> : T.noArchive}
              {' · '}{p.check_result === 'verified_via_proxy' ? T.checkedProxy : T.checked}{p.checked_on ? ` (${fmtDate(p.checked_on)})` : ''}
              {p.review_label && <>{' · '}{T.notReviewed}</>}</p>
            {p.proxy_note && <p class="dv-fprov__proxy" role="note" data-proxy-note>{off ? <>{p.proxy_note.replace(/\s*Readers can verify it at .*$/, '')} Readers can verify it at <a href={off} rel="noopener noreferrer">{off}</a>.</> : p.proxy_note}</p>}
          </dd>
        </div>;
      })}</dl>
    </section>
  );
}
