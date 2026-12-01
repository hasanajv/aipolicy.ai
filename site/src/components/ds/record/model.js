// What the annotated record sheet may say about one record (components/ds/record/RecordSheet.jsx).
// Pure functions: the record's own public payload and the common record layer's answer (GET /v1/records/:dataset/:id/meta)
// go in, the notes come out. Rule (DECISIONS.md, 1 Dec 2026, "Truthful verification wording"): a note states only what
// is recorded for this one record. A check that is not recorded is listed as "not recorded", never as passed; the
// approval basis is the one the database stores (a person / the owner's bulk decision of 24 Nov 2026 / the AI-checked
// first release), never "reviewed by a person" by default.
import S from '../../../content/record-sheet.json';

const N = S.notes;
export const fillIn = (t, o) => String(t ?? '').replace(/\{(\w+)\}/g, (_, k) => String(o[k] ?? ''));

/** 2026-11-25T… / 2026-11 / 2026 → "25 Nov 2026" / "Nov 2026" / "2026" (as precise as the value). */
export function day(d) {
  if (!d) return '';
  const m = /^(\d{4})(?:-(\d{2}))?(?:-(\d{2}))?/.exec(String(d));
  if (!m) return String(d);
  const dt = new Date(Date.UTC(+m[1], m[2] ? +m[2] - 1 : 0, m[3] ? +m[3] : 1));
  return dt.toLocaleDateString('en-GB', { day: m[3] ? 'numeric' : undefined, month: m[2] ? 'short' : undefined, year: 'numeric', timeZone: 'UTC' });
}

/**
 * The approval basis of a record, as stored: the key of S.notes.approval.
 * `ke` is the `record` of GET /v1/records/:dataset/:id/meta (null while it is not known: then no basis is stated).
 * The stored basis wins; "person" is said only when the review dimension says a person reviewed this record on its own.
 */
export function approvalOf(ke) {
  if (!ke) return null;
  const basis = ke.provenance?.approval_basis ?? ke.provenance?.confirmation_basis, hr = ke.verification?.human_review;
  if (basis === 'first_release_ai_checked' || basis === 'owner_decision' || basis === 'migration_carry_over') return basis;
  if (hr === 'individually_reviewed') return 'person';
  if (hr === 'bulk_published_no_individual_review') return 'bulk';
  if (hr === 'not_reviewed') return 'not_reviewed';
  return 'unknown';
}

/** The checks that are recorded for this record (`done`) and the ones that are not (`open`). Nothing is inferred. */
export function checksOf({ sources = [], quote = null, lastChecked = null }, ke) {
  const C = N.checks, done = [], open = [];
  const n = sources.length || Number(ke?.provenance?.sources) || (ke?.source?.url ? 1 : 0);
  if (n) done.push(fillIn(n === 1 ? C.sources : C.sourcesMany, { n }));
  const official = sources.some((s) => s.official === true) || ['tier1_official_primary', 'tier2_igo'].includes(ke?.source?.authority);
  if (official) done.push(C.official);
  if (quote?.text) done.push(C.quote); else open.push(C.noQuote);
  const opened = sources.find((s) => s.link_ok === true && s.last_checked);
  if (opened) done.push(fillIn(C.link, { date: day(opened.last_checked) }));
  if (ke) {
    const v = ke.verification ?? {};
    if (v.claim_support === 'supported') done.push(C.supported);
    else if (v.claim_support === 'partly_supported') done.push(C.partly);
    else open.push(C.noClaimCheck);
    if (v.classification_confidence === 'stated_by_source') done.push(C.statedBySource);
    const at = v.last_verified_at ?? lastChecked;
    // an Incident Map date that is only the retrieval date of the sources is labelled as that, never as a check or a verification
    if (at) done.push(fillIn(v.last_verified_at && v.last_verified_basis === 'sources_last_read' ? C.sourcesRead ?? 'Sources last read: {date}' : C.checkedOn, { date: day(at) }));
    if (v.human_review !== 'individually_reviewed') open.push(C.noPerson);
  } else if (lastChecked) done.push(fillIn(C.checkedOn, { date: day(lastChecked) }));
  return { done, open };
}

/**
 * The notes of a sheet, in the order of their points on the sheet. Left: what the record's own payload carries (source,
 * quote, date). Right: the evidence class, the checks recorded and the approval basis; the class and the approval appear
 * once the common record layer has answered (the checks note is then renumbered once).
 * Each note: { key, n, side: 'l' | 'r', title }.
 */
export function notesOf(model, ke) {
  const out = [];
  if (model.sources?.length) out.push({ key: 'source', side: 'l', title: N.source.title });
  if (model.quote?.text) out.push({ key: 'quote', side: 'l', title: N.quote.title });
  if (model.date?.value) out.push({ key: 'date', side: 'l', title: N.date.title });
  if (ke) out.push({ key: 'class', side: 'r', title: N.class.title });
  out.push({ key: 'checks', side: 'r', title: N.checks.title });
  if (ke) out.push({ key: 'approval', side: 'r', title: N.approval.title });
  return out.map((x, i) => ({ ...x, n: i + 1 }));
}

/** BibTeX of a record (a @misc entry; the title is kept as it is, braces and backslashes removed). */
export function bibtex({ id, title, datasetName, url, year, version }) {
  const clean = (s) => String(s ?? '').replace(/[{}\\]/g, '');
  const key = `aipolicy_${String(id).replace(/[^A-Za-z0-9]+/g, '_')}`;
  return `@misc{${key},\n  author = {{aipolicy}},\n  title = {${clean(title)}},\n  year = {${clean(year)}},\n  howpublished = {${clean(datasetName)}, record ${clean(id)}${version ? `, version ${version}` : ''}},\n  url = {${url}}\n}\n`;
}
