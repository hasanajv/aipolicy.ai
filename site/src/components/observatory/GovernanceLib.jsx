// Shared pieces of the AI Governance Implementation Observatory pages (listed, migration 146). Values are shown as words and
// numbers with their sources — never as colours, bars or a scale — and a missing-data state as its label, never 0 or "no".
import T from '../../content/governance-implementation.json';
import { safeUrl, fill } from './lib.js';
import { ObservationNotes } from '../ds/record/RecordSheet.jsx';   // the annotated record, compact form (design pass, part 2)
import { day } from '../ds/record/model.js';
import S from '../../content/record-sheet.json';

const O = S.observation;
/** What is recorded about one coded value, as numbered notes: only what the observation itself carries. */
function notesOf(o) {
  if (o.value_status === 'not_collected') return [];
  return [
    o.source?.url && { title: O.source, text: O.sourceText, mono: [o.source.publisher, o.source.title].filter(Boolean).join(' · ') || o.source.url },
    o.evidence_quote && { title: O.quote, text: `“${o.evidence_quote}”` },
    (o.as_of || o.searched_on) && { title: O.date, mono: [o.as_of && fill(O.asOf, { date: day(o.as_of) }), o.searched_on && fill(O.searched, { date: day(o.searched_on) })].filter(Boolean).join(' · ') },
    o.origin && { title: O.basis, text: o.origin === 'derived_from_platform_data' ? O.derived : O.coded,
      mono: [o.derivation && `${O.rule}: ${o.derivation}`, o.evidence_records?.length && fill(O.records, { n: o.evidence_records.length }), o.confirmed_on && fill(O.confirmed, { date: day(o.confirmed_on) })].filter(Boolean).join(' · ') },
  ];
}

const J = T.jurisdiction;
export const Link = ({ u, t }) => (safeUrl(u) ? <a href={safeUrl(u)} rel="noopener noreferrer">{t || u}</a> : (t ? <span>{t}</span> : null));
export const StatusTag = ({ i }) => <span class="hb-dev">{i.status === 'approved' ? T.common.approvedIndicator : T.common.draftIndicator}</span>;

/** One observation: the value (or its missing-data state), period, source, evidence, who coded it. */
export function Observation({ o }) {
  return (
    <div>
      <p><strong>{o.value_label}</strong>{o.period ? ` · ${o.period}` : ''}{o.as_of ? ` · ${fill(J.asOf, { date: o.as_of })}` : ''}</p>
      {o.source && <p><small><Link u={o.source.url} t={o.source.title} />{o.source.publisher ? ` — ${o.source.publisher}` : ''}</small></p>}
      {o.evidence_quote && <blockquote><small>{o.evidence_quote}</small></blockquote>}
      {o.evidence_records?.length > 0 && <details><summary><small>{J.evidence} ({o.evidence_records.length})</small></summary>
        <ul>{o.evidence_records.map((r) => <li><small>{r.page ? <a href={r.page}>{r.title}</a> : r.title}{r.official_url ? <> · <Link u={r.official_url} t={J.officialSource} /></> : null}{r.entries_held != null ? ` · ${r.entries_held}` : ''}</small></li>)}</ul></details>}
      {o.search_note && <p><small>{o.search_note} {o.searched_on ? fill(J.searched, { date: o.searched_on }) : ''}</small></p>}
      {o.coding_note && o.value_status !== 'not_collected' && <p><small>{o.coding_note}</small></p>}
      {o.origin && <p><small>{/* who confirmed is the stored basis, shown in the notes below (was: "confirmed by a person", J.derived / J.coded) */}{o.origin === 'derived_from_platform_data' ? O.lineDerived : O.lineCoded}{o.confirmed_on ? ` · ${o.confirmed_on}` : ''}</small></p>}
      <ObservationNotes notes={notesOf(o)} dataset="governance-implementation" id={o.id} />
    </div>
  );
}
