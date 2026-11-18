// "What changed over time", public and read-only (owner decision of 18 Nov 2026, night, item 8): the published, applied
// changes of one Law & Standards record or institution from /v1/intel/{records|institutions}/:id/timeline — each version
// written while it was published, and the approved change behind it with its date and sources. Pending proposals,
// suggestions and detected events awaiting review are never in the answer (api/src/intel/change-monitor.ts).
// Same list design as the rest of the record page (rp-log). Every value comes from the API response.
import { useApi, fmtDate, fill } from './lib.js';
import { Ext } from './ui.jsx';
import { L, fmtLong, hostOf } from './records-ui.jsx';

const P = L.record.changes;
const val = (v) => (v == null || v === '' ? P.notRecorded : /^\d{4}(-\d{2}){0,2}$/.test(String(v)) ? fmtLong(String(v)) : String(v));

/**
 * `type`: 'records' | 'institutions'. `fieldName`: field → label. `fallback`: rendered while the timeline cannot be read
 * (loading, offline build, error), so the page never loses what it showed before. `firstAt`: the first publication date
 * for the empty state.
 */
export default function ChangesOverTime({ type, id, fieldName, fallback = null, firstAt = null }) {
  const s = useApi(id ? `/${type}/${id}/timeline` : null);
  const items = s.data?.items;
  if (!items) return fallback;
  const changes = items.filter((e) => e.kind === 'change');
  const first = items.find((e) => e.kind === 'first_published')?.date ?? firstAt;
  const inst = type === 'institutions';
  const name = (f) => fieldName(f.field);
  const line = (e) => {
    const valued = e.fields.filter((f) => 'to' in f), plain = e.fields.filter((f) => !('to' in f));
    return [...valued.map((f) => ('from' in f ? fill(P.value, { field: name(f), from: val(f.from), to: val(f.to) }) : fill(P.valueSet, { field: name(f), to: val(f.to) }))),
      ...(plain.length ? [e.approved ? fill(P.approved, { fields: plain.map(name).join(', ') }) : fill(P.changed, { fields: plain.map(name).join(', ') })] : [])];
  };
  return (
    <div data-timeline={changes.length ? 'changes' : 'none'}>
      {changes.length ? (
        <ol class="rp-log" data-history>
          {items.map((e) => <li data-entry={e.kind}>
            <time datetime={e.date}>{fmtDate(e.date)}</time>
            <div>
              {e.kind === 'first_published' ? <p class="rp-log__what">{P.first}</p>
                : line(e).map((t, i) => <p class={i === 0 ? 'rp-log__what' : 'rp-log__why'}>{t}</p>)}
              {e.detected && <p class="rp-log__why">{P.detected}</p>}
              {!!e.sources?.length && <p class="rp-log__why">{P.source}: {e.sources.map((x, i) => <>{i > 0 && ' · '}<Ext href={x.url}>{x.title || hostOf(x.url)}</Ext></>)}</p>}
            </div>
          </li>)}
        </ol>
      ) : <p class="rp-quiet" data-no-changes>{first ? fill(inst ? P.institutionNone : P.none, { date: fmtLong(String(first).slice(0, 10)) }) : inst ? P.institutionNoneNoDate : P.noneNoDate}</p>}
      <p class="rp-foot">{P.publicNote}</p>
    </div>
  );
}
