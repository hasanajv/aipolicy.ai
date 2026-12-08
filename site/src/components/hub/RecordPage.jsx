// One record (/v1/intel/records/:id), laid out for someone who has to rely on it: what the status is and since when,
// how far that status is backed by a checked source, the official text, the key dates with the passages that confirm
// them, what changed over time, and only then the AI-assisted summary. Every value comes from the API response.
import { useEffect, useState } from 'preact/hooks';
import { T, HUB, useApi, useMeta, get, apiUrl, fmtDate, recordHref, countryHref, useWatch, flagOf, sectorLabel, themeLabel, fill, implLabel } from './lib.js';
import { State, Ext, VerifyBadge, VerifyLegend } from './ui.jsx';
import { L, statusGroup, fmtLong, firstDay, hostOf, Tick, ExtIcon } from './records-ui.jsx';
import ChangesOverTime from './ChangesOverTime.jsx';
import { VerificationDimensions, LegalStatusBrief } from '../drafts/DraftFields.jsx';
import { brandify } from '../Brand.jsx';
import { useJson, W as DV } from '../dbviz/lib.js';
import SH from '../../content/record-sheet.json';
import { RecordSheet } from '../ds/record/RecordSheet.jsx';   // the record as an annotated sheet (design pass, part 2); "Plain page" shows this layout as it was

const R = T.record, C = T.common, V = T.verify, P = L.record;
const DATE_ROWS = ['announced_on', 'introduced_on', 'adopted_on', 'published_on', 'in_force_on', 'applicable_on', 'enforcement_on', 'ends_on'];
const CHANGE_RELS = ['amends', 'replaces', 'supersedes', 'updates'];
const FACTS = ['scope', 'regulated_entities', 'technologies', 'risk_classification', 'main_obligations', 'transparency', 'human_oversight', 'data_governance', 'accountability', 'rights_implications', 'penalties', 'objectives', 'budget', 'responsibilities', 'speaker', 'main_positions'];
const ANALYSIS = ['summary', 'summary_detail', 'key_provisions', 'implications'];
const show = (v) => (Array.isArray(v) ? v.join('; ') : v === true ? C.yesNo.yes : v === false ? C.yesNo.no : v == null ? '—' : String(v));
const fieldName = (f) => P.sources.fields[f] ?? P.dates.labels[f] ?? R.facts[f] ?? R.analysis[f] ?? String(f).replace(/_/g, ' ');
const today = () => new Date().toISOString().slice(0, 10);

/** The status line: a headline that cannot be misread, the legal meaning of the status, and the dates behind it.
 *  A proposal is never given in-force wording; a date that is not recorded is said to be not recorded. */
function statusLine(r, meta) {
  const S = P.status, g = statusGroup(r.status), d = (k) => fmtLong(r[k]);
  if (!r.status) return { head: S.unknown, tone: 'none', meaning: S.unknownMeaning, notes: [] };
  const label = r.status_label ?? r.status.replace(/_/g, ' ');
  if (r.kind !== 'legal') {
    const when = r.status === 'in_force' ? r.in_force_on : g === 'ended' ? null : g === 'pre' ? null : r.adopted_on ?? r.published_on;
    const notes = [];
    if (g === 'pre' && r.announced_on) notes.push(fill(S.announcedOn, { date: d('announced_on') }));
    if (g === 'ended' && r.ends_on) notes.push(fill(S.endedOn, { date: d('ends_on') }));
    return { head: when ? fill(r.status === 'in_force' ? S.since : S.labelDate, { label, date: fmtLong(when) }) : label, tone: g, marker: g === 'pre' ? P.notAdopted : null, meaning: P.kindMeaning[r.kind] ?? null, notes };
  }
  const meaning = meta?.statusDefinitions?.[r.status] ?? null;
  if (g === 'pre') {
    const notes = [];
    if (r.introduced_on) notes.push(fill(S.introducedOn, { date: d('introduced_on') }));
    else if (r.published_on) notes.push(fill(S.draftPublishedOn, { date: d('published_on') }));
    else if (r.announced_on) notes.push(fill(S.announcedOn, { date: d('announced_on') }));
    return { head: fill(S.notLaw, { label: r.status === 'drafted' ? S.draft : label }), tone: 'pre', marker: P.proposal, meaning, notes };
  }
  if (g === 'applies') {
    if (r.status === 'in_force') return { head: r.in_force_on ? fill(S.inForceSince, { date: d('in_force_on') }) : S.inForce, tone: g, meaning, notes: r.in_force_on ? [] : [S.inForceNoDate] };
    if (r.status === 'amended') return { head: r.in_force_on ? fill(S.amendedSince, { date: d('in_force_on') }) : S.amended, tone: g, meaning, notes: r.in_force_on ? [] : [S.inForceNoDate] };
    if (r.status === 'fully_applicable') return { head: r.applicable_on ? fill(S.fullySince, { date: d('applicable_on') }) : S.fully, tone: g, meaning, notes: r.applicable_on ? [] : [S.fullyNoDate] };
    return { head: S.partially, tone: g, meaning, notes: [r.in_force_on ? fill(S.partiallySince, { date: d('in_force_on') }) : S.inForceNoDate] };
  }
  if (g === 'adopted') {
    const future = r.in_force_on && firstDay(r.in_force_on) > today();
    const pub = r.status === 'published';
    const notes = [];
    if (r.adopted_on) notes.push(fill(S.adoptedOn, { date: d('adopted_on') }));
    if (pub && r.published_on) notes.push(fill(S.publishedOn, { date: d('published_on') }));
    notes.push(!r.in_force_on ? S.entryUnknown : fill(future ? S.entersOn : S.entryPast, { date: d('in_force_on') }));
    return { head: future ? (pub ? S.publishedNotYet : S.adoptedNotYet) : (pub ? S.publishedNotRecorded : S.adoptedNotRecorded), tone: g, meaning, notes };
  }
  if (r.status === 'repealed') return { head: r.ends_on ? fill(S.repealedSince, { date: d('ends_on') }) : S.repealed, tone: 'ended', meaning, notes: [] };
  if (r.status === 'withdrawn') return { head: S.withdrawn, tone: 'ended', meaning, notes: [] };
  if (r.status === 'superseded') return { head: S.superseded, tone: 'ended', meaning, notes: [] };
  return { head: label, tone: g, meaning, notes: [] };
}

/** Source checks, one per address (the latest), official sources first. */
function sourceList(vf, evidence) {
  const seen = new Set(), out = [];
  for (const k of [...vf.checks].sort((a, b) => Number(b.current) - Number(a.current) || String(b.checked_at).localeCompare(String(a.checked_at)))) {
    const key = k.url;
    if (seen.has(key)) continue;
    seen.add(key); if (k.final_url) seen.add(k.final_url);
    out.push(k);
  }
  out.sort((a, b) => (a.source_tier ?? 9) - (b.source_tier ?? 9) || Number(b.current) - Number(a.current));
  const listed = [];
  for (const e of evidence) { if (!e.url || seen.has(e.url)) continue; seen.add(e.url); listed.push(e); }
  return { checks: out, listed };
}
const tierName = (k) => P.official.tiers[k.source_tier] ?? (k.source_role === 'official' ? P.official.tiers[1] : P.official.listed);

/** What a reader may open as "the official text": the record's official address unless a source check classed that
 *  address as something other than an official source; failing that, an official source that was checked. */
function officialLink(r, src) {
  const tierOf = (url) => src.checks.find((k) => k.url === url || k.final_url === url)?.source_tier ?? null;
  if (r.official_url && (tierOf(r.official_url) ?? 1) === 1) return { url: r.official_url, label: P.official.button };
  const off = src.checks.find((k) => k.source_tier === 1);
  if (off) return { url: off.final_url ?? off.url, label: P.official.checkedButton };
  return null;
}
function fallbackLink(r, src) {
  if (r.official_url) { const k = src.checks.find((x) => x.url === r.official_url || x.final_url === r.official_url); return { url: r.official_url, label: k ? tierName(k) : P.official.listed }; }
  const k = src.checks[0];
  if (k) return { url: k.final_url ?? k.url, label: tierName(k) };
  const e = src.listed[0];
  return e ? { url: e.url, label: e.grade === 'A' ? P.official.tiers[1] : P.official.listed } : null;
}

function Diff({ id, documents, versions }) {
  const [mode, setMode] = useState(versions.length > 1 ? 'record' : 'document');
  const [from, setFrom] = useState(''), [to, setTo] = useState('');
  const [doc, setDoc] = useState(documents.find((d) => d.versions > 0)?.id ?? documents[0]?.id ?? '');
  const [res, setRes] = useState(null);
  useEffect(() => {
    if (mode === 'record' && versions.length < 2) return setRes(null);
    if (mode === 'document' && !doc) return setRes(null);
    const q = new URLSearchParams(Object.entries({ from, to, ...(mode === 'document' ? { document: doc } : {}) }).filter(([, v]) => v));
    get(`/records/${id}/diff?${q}`).then(setRes).catch(() => setRes(null));
  }, [mode, from, to, doc]);
  const parts = (ps) => ps.map((p) => (p.t === '+' ? <ins>{p.v}</ins> : p.t === '-' ? <del>{p.v}</del> : <span>{p.v}</span>));
  const opts = res?.versions ?? [];
  const optLabel = (v) => (v.version ? `${fill(R.version, { n: v.version })} · ${fmtDate(v.at)}` : fmtDate(v.at));
  return (
    <details class="rp-fold">
      <summary>{P.changes.compare}</summary>
      <div class="rp-diffbar" role="group" aria-label={P.changes.compare}>
        <label class="rx-field"><span>{T.lists.filters.type}</span><select value={mode} onChange={(e) => { setMode(e.currentTarget.value); setFrom(''); setTo(''); }}>
          {versions.length > 1 && <option value="record">{R.diffFields}</option>}{!!documents.length && <option value="document">{R.diffDoc}</option>}</select></label>
        {mode === 'document' && documents.length > 1 && <label class="rx-field"><span>{R.documents}</span><select value={doc} onChange={(e) => setDoc(e.currentTarget.value)}>{documents.map((d) => <option value={d.id}>{(d.title_en || d.title || d.url).slice(0, 60)}</option>)}</select></label>}
        {opts.length > 1 && <>
          <label class="rx-field"><span>{R.diffFrom}</span><select value={from || String(res.from?.id ?? res.from)} onChange={(e) => setFrom(e.currentTarget.value)}>{opts.map((v) => <option value={String(v.version ?? v.id)}>{optLabel(v)}</option>)}</select></label>
          <label class="rx-field"><span>{R.diffTo}</span><select value={to || String(res.to?.id ?? res.to)} onChange={(e) => setTo(e.currentTarget.value)}>{opts.map((v) => <option value={String(v.version ?? v.id)}>{optLabel(v)}</option>)}</select></label>
        </>}
      </div>
      {mode === 'record' && res?.type === 'record' && (res.fields.length ? (
        <div class="hd-scroll"><table class="hd-grid rp-difftable"><thead><tr><th scope="col">{R.ev.field}</th><th scope="col">{R.diffFrom}</th><th scope="col">{R.diffTo}</th></tr></thead>
          <tbody>{res.fields.map((f) => <tr><th scope="row">{fieldName(f.field)}</th>
            {f.words ? <td colspan="2"><div class="hb-diff" style="max-height:220px">{parts(f.words)}</div></td> : <><td><del>{show(f.from)}</del></td><td><ins>{show(f.to)}</ins></td></>}</tr>)}</tbody></table></div>
      ) : <p class="rp-quiet">{R.diffNone}</p>)}
      {mode === 'document' && res?.type === 'document' && (res.versions.length < 2 ? <p class="rp-quiet">{R.diffDocNone}</p> : <>
        <p class="hb-small" style="margin:0 0 8px"><ins>{res.summary.added} words {R.added}</ins> · <del>{res.summary.removed} words {R.removed}</del>{!!res.datesChanged?.length && <> · {R.datesNew}: {res.datesChanged.join(', ')}</>}</p>
        <div class="hb-diff">{parts(res.parts)}</div></>)}
    </details>
  );
}

function CopyButton({ text, label, done, cls = 'hd-btn hd-btn--line' }) {
  const [ok, set] = useState(false);
  const copy = async () => {
    const value = typeof text === 'function' ? text() : text;
    try { await navigator.clipboard.writeText(value); }
    catch { const ta = document.createElement('textarea'); ta.value = value; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); } catch { /* clipboard blocked */ } ta.remove(); }
    set(true); setTimeout(() => set(false), 2000);
  };
  return <button type="button" class={cls} onClick={copy}><span aria-live="polite">{ok ? done : label}</span></button>;
}

export default function RecordPage({ id: given = null, initial = null, initialMeta = null } = {}) {
  // A static record page (WP-5) gives the id and the record taken at build time; the query template reads ?id=.
  const [id, setId] = useState(given);
  useEffect(() => { if (!given) setId(new URLSearchParams(location.search).get('id')); }, []);
  const s = useApi(id && /^[0-9a-f-]{36}$/.test(id) ? `/records/${id}` : null, initial);
  const meta = useMeta(initialMeta);
  // The common record layer's answer for this record (the same request the annotated sheet makes; cached).
  const keJ = useJson(/^[0-9a-f-]{36}$/.test(id ?? '') ? `/v1/records/law-and-standards/${id}/meta` : null);
  const { w, toggle } = useWatch();
  const kind = s.data?.record?.kind;
  useEffect(() => {
    const r = s.data?.record; if (!r) return;
    // Tab title (SEO approval pack S33): the database name is dropped when the title would pass 60 characters.
    document.title = `${r.title} — aipolicy Intelligence Hub`.length <= 60 ? `${r.title} — aipolicy Intelligence Hub` : `${r.title} — aipolicy`;
    const h = document.querySelector('.hb-title'); if (h) h.firstChild.textContent = r.title;
    // The id is in the query string, so the section is only known now: mark it in the Hub menu.
    const sec = r.kind === 'legal' ? 'regulations' : r.kind === 'policy' || r.kind === 'research' ? 'policies' : null;
    if (sec) document.querySelectorAll('.hb-nav__list a').forEach((a) => { if (a.getAttribute('href') === `${HUB}/${sec}/`) a.setAttribute('aria-current', 'page'); });
  }, [s.data, kind]);
  // Printing: folded blocks are opened for the printout and put back afterwards.
  useEffect(() => {
    let opened = [];
    const before = () => { opened = [...document.querySelectorAll('.rp details:not([open])')]; opened.forEach((x) => { x.open = true; }); };
    const after = () => { opened.forEach((x) => { x.open = false; }); opened = []; };
    window.addEventListener('beforeprint', before); window.addEventListener('afterprint', after);
    return () => { window.removeEventListener('beforeprint', before); window.removeEventListener('afterprint', after); };
  }, []);
  if (id !== null && !/^[0-9a-f-]{36}$/.test(id ?? '')) return <p class="hb-empty">{R.notFound}</p>;
  if (s.error === 404) return <p class="hb-empty">{R.notFound}</p>;
  const d = s.data, r = d?.record;
  if (d?.merged_into) return <p class="hb-note">{R.merged} <a href={recordHref(d.merged_into)}>{R.goMerged}</a></p>;
  if (!r) return <State s={s}>{null}</State>;

  const vf = d.verification;
  // Truthful verification wording (DECISIONS.md, 1 Dec 2026): a label that claims verification ("Verified against a
  // primary source") is shown only when the record layer agrees: evidence class Verified, or a source check that
  // supports the record. Otherwise the stored evidence class is shown instead.
  const ke = keJ.data?.record ?? null;
  const claims = vf.group === 'verified';
  const agreed = !!ke && (ke.evidence_class === 'verified' || ['supported', 'partly_supported'].includes(ke.verification?.claim_support));
  const vShown = !claims || agreed;
  const vLabel = vShown ? vf.label : ke ? fill(SH.law.classLine, { label: DV.evidenceClasses[ke.evidence_class ?? 'not_classified'] ?? ke.evidence_class }) : SH.law.pending;
  const saved = w.records.some((x) => x.id === r.id);
  const st = statusLine(r, meta);
  const proposal = st.tone === 'pre';
  const src = sourceList(vf, d.evidence);
  const official = officialLink(r, src), fallback = official ? null : fallbackLink(r, src);
  const current = vf.checks.filter((k) => k.current);
  const supported = new Set(vf.supported_fields);
  // A fact is "confirmed in source" only where a passage quoted from a source of the latest check covers it.
  const confirmedBy = (field) => (supported.has(field) ? [...current].sort((a, b) => (a.source_tier ?? 9) - (b.source_tier ?? 9)).find((k) => k.quotes.some((q) => q.field === field)) ?? null : null);
  const statusCheck = confirmedBy('status');
  const evidenceSentence = !r.status ? P.evidence.noStatus : !vf.outcome ? P.evidence.statusNotVerified
    : statusCheck?.source_tier === 1 ? (vf.group === 'verified' || vf.group === 'partial' ? P.evidence.statusOfficial : P.evidence.statusOfficialUnresolved)
    : supported.has('status') ? P.evidence.statusSecondary : P.evidence.statusAsRecorded;

  // Key dates: a row for every recorded date, plus the dates that matter for this status even when they are blank.
  const g = statusGroup(r.status);
  const expected = r.kind === 'legal'
    ? (g === 'applies' ? ['adopted_on', 'in_force_on', ...(r.status === 'in_force' || r.status === 'amended' ? [] : ['applicable_on'])] : g === 'adopted' ? ['adopted_on', ...(r.status === 'published' ? ['published_on'] : []), 'in_force_on']
      : r.status === 'introduced' || r.status === 'under_review' ? ['introduced_on'] : r.status === 'announced' ? ['announced_on'] : r.status === 'repealed' ? ['in_force_on', 'ends_on'] : [])
    : (g === 'adopted' && !r.adopted_on && !r.published_on ? ['adopted_on'] : []);
  // A date the completeness rule hides is not in the record at all (key absent): no row, not even an expected blank one.
  const dateRows = DATE_ROWS.filter((k) => k in r && (r[k] || expected.includes(k))).map((k) => ({ k, check: r[k] ? confirmedBy(k) : null,
    label: proposal && k === 'in_force_on' ? P.dates.proposedEntry : proposal && k === 'applicable_on' ? P.dates.proposedApplication : P.dates.labels[k] }));
  const anyConfirmed = dateRows.some((x) => x.check);

  const facts = FACTS.filter((k) => r[k] != null && !(Array.isArray(r[k]) && !r[k].length));
  const analysis = ANALYSIS.filter((k) => r[k]);
  const originLabel = r.analysis_origin === 'editor' ? V.summaryEditor : r.published_from_snapshot ? V.summarySnapshot : r.verification === 'human' ? (r.analysis_origin === 'mixed' ? V.summaryMixed : V.summaryAiReviewed) : V.summaryAiUnreviewed;
  const changeLinks = d.relationships.filter((x) => CHANGE_RELS.includes(x.type));
  const related = d.relationships.filter((x) => !CHANGE_RELS.includes(x.type));
  const history = d.history ?? d.versions.map((v, i, all) => ({ version: v.version, at: v.at, created: i === all.length - 1, reason: v.reason, fields: i === all.length - 1 ? [] : (v.changes ?? []).map((c) => c.field) }));
  const edits = history.filter((h) => !h.created);
  const firstAt = history.find((h) => h.created)?.at ?? r.published_at ?? r.created_at;
  const withDocVersions = d.documents.some((x) => x.versions > 0);
  const jurisdiction = r.country_name ?? C.international;
  const unit = ((r.subnational ?? (/^Subnational: ([^.]*)/.exec(r.scope ?? '') ?? [])[1]) ?? '').trim().replace(/^unit not named$/, '');
  // Citations always carry the public address of the site, whatever host this page happens to be served from.
  const pageUrl = () => `${String(import.meta.env.SITE || 'https://aipolicy.ai').replace(/\/$/, '')}/intelligence-hub/record/?id=${r.id}`;
  const citation = () => fill(P.cite.text, { year: String(r.updated_at ?? vf.at ?? '').slice(0, 4) || String(new Date().getUTCFullYear()), title: r.title, jurisdiction, status: r.status_label ?? P.cite.noStatus, verification: vLabel, date: fmtLong(String(r.updated_at ?? vf.at ?? '').slice(0, 10)), url: pageUrl() });
  const firstQuoteId = {};
  const quoteId = (field) => { if (firstQuoteId[field]) return undefined; firstQuoteId[field] = true; return `rp-q-${field}`; };

  // The annotated sheet (design pass, part 2): the notes are built from what this page already shows.
  const top = official ?? fallback;
  const sheetSources = [...(top ? [{ url: top.url, publisher: hostOf(top.url), official: !!official }] : []),
    ...src.checks.filter((k) => (k.final_url ?? k.url) !== top?.url && k.url !== top?.url).map((k) => ({ url: k.final_url ?? k.url, publisher: hostOf(k.final_url ?? k.url), official: k.source_tier === 1 })),
    ...src.listed.filter((e) => e.url !== top?.url).map((e) => ({ url: e.url, publisher: e.publisher || hostOf(e.url) }))];
  const quoteCheck = src.checks.find((k) => k.quotes.length);
  const dateRow = dateRows.find((x) => r[x.k]);
  const sheet = { sources: sheetSources, quote: quoteCheck ? { text: quoteCheck.quotes[0].quote, lang: r.original_language, supports: fieldName(quoteCheck.quotes[0].field) } : null,
    date: dateRow ? { label: dateRow.label, value: r[dateRow.k], basis: dateRow.check ? P.dates.confirmed : null } : null,
    // the timeline shows the dates the record layer keeps (first recorded, last change): the published changes are in "What changed over time" on the sheet
    changes: [] };
  return (
    <RecordSheet dataset="law-and-standards" id={r.id} title={r.title} {...sheet} version={r.version ?? history[0]?.version ?? null} publishedAt={r.published_at} updatedAt={r.updated_at} lastChecked={vf.at}
      cite={citation()} page={`/intelligence-hub/record/?id=${r.id}`} api={`/v1/intel/records/${r.id}`} corrections="law-and-standards">
    <article class="rp" aria-label={`${P.articleLabel}: ${r.title}`} data-kind={r.kind} data-status={r.status ?? ''} data-outcome={vf.outcome ?? 'not_verified'}>
      <p class="rp-printtitle" aria-hidden="true" data-record-field="title">{r.title}</p>

      <section class={`rp-top rp-top--${st.tone}`} aria-label={R.status}>
        <div class="rp-top__status" data-status-line>
          {st.marker && <p class="rp-marker" data-not-law>{st.marker}</p>}
          <p class="rp-head">{st.head}</p>
          {(st.meaning || !!st.notes.length) && <p class="rp-meaning">{st.meaning}{st.meaning && !!st.notes.length ? ' ' : ''}{st.notes.join(' ')}</p>}
          <ul class="rp-facts">
            <li>{r.country ? <a href={countryHref(r.country_slug)}>{flagOf(r.country) && <span aria-hidden="true">{flagOf(r.country)} </span>}{r.country_name}</a> : C.international}</li>
            {/* A state, province or city law names its unit, as written in the record's own scope field (usability review 1 Dec 2026). */}
            {unit && <li data-subnational>{unit}</li>}
            <li>{r.type_label}</li>
            {(r.binding != null || r.binding_if_adopted) && <li class={r.binding ? 'rp-facts__strong' : undefined}>{r.binding_if_adopted ? P.wouldBind : r.binding ? P.binding : P.nonBinding}</li>}
            {r.ai_relation && <li>{C.aiRelation[r.ai_relation]}</li>}
          </ul>
          {r.original_title && r.original_title !== r.title && <p class="rp-orig"><span>{P.originalTitle}: </span><span lang={r.original_language || undefined}>{r.original_title}</span></p>}
          {r.title_machine_translated && <p class="rp-orig">{C.machineTranslation}</p>}
        </div>
        <div class="rp-top__src" data-official data-anchor={top ? 'source' : undefined}>
          {official ? <>
            <a class="rp-official" data-official-link href={official.url} target="_blank" rel="noopener noreferrer" title={fill(P.official.host, { host: hostOf(official.url) })}>
              <span>{official.label}</span><ExtIcon /><span class="visually-hidden"> (opens in a new tab)</span></a>
            <p class="rp-host">{hostOf(official.url)}</p>
            {r.gazette_ref && <p class="rp-host rp-host--ref">{P.official.ref}: {r.gazette_ref}</p>}
          </> : <>
            <p class="rp-nooff" data-no-official>{P.official.none}</p>
            {fallback ? <>
              <a class="rp-official rp-official--line" data-secondary-link href={fallback.url} target="_blank" rel="noopener noreferrer"><span>{fallback.label}</span><ExtIcon /><span class="visually-hidden"> (opens in a new tab)</span></a>
              <p class="rp-host">{hostOf(fallback.url)} · {P.official.noneNote}</p>
            </> : <p class="rp-host">{P.official.noSource}</p>}
          </>}
        </div>
        <div class={`rp-evid rp-evid--${vShown ? vf.group : 'none'}`} data-evidence-line>
          <p class="rp-evid__line">
            <span class="rp-evid__k">{P.evidence.label}</span>
            <VerifyBadge meta={meta} outcome={vShown ? vf.outcome : undefined} label={vLabel} />
            <span class="rp-evid__when">{vf.at ? <>{fill(P.evidence.checked, { date: '' })}<time datetime={vf.at}>{fmtLong(vf.at.slice(0, 10))}</time></> : P.evidence.notChecked}</span>
          </p>
          <p class="rp-evid__s" data-status-evidence={statusCheck?.source_tier === 1 ? 'official' : supported.has('status') ? 'supported' : 'recorded'}>{evidenceSentence} <a href="#rp-sources">{P.evidence.see}</a></p>
        </div>
      </section>

      <div class="rp-cols">
        <div class="rp-main">
          <section class="hd-panel" aria-labelledby="rp-dates">
            <h2 class="hd-h" id="rp-dates">{P.dates.title}</h2>
            {dateRows.length ? <div class="hd-scroll"><table class="hd-grid rp-datetable" data-dates>
              <thead><tr><th scope="col">{P.dates.event}</th><th scope="col">{P.dates.date}</th>{anyConfirmed && <th scope="col">{P.dates.confirmation}</th>}</tr></thead>
              <tbody>{dateRows.map(({ k, check, label }) => <tr data-date={k} data-anchor={k === dateRow?.k ? 'date' : undefined}>
                <th scope="row">{label}</th>
                <td class="rp-date">{r[k] ? <time datetime={r[k]}>{fmtLong(r[k])}</time> : <span class="rp-blank">{P.dates.notRecorded}</span>}</td>
                {anyConfirmed && <td class="rp-conf">{check && <a href={`#rp-q-${k}`} data-confirmed={k}><Tick />{P.dates.confirmed}<span class="rp-conf__host"> · {hostOf(check.final_url ?? check.url)}</span></a>}</td>}
              </tr>)}</tbody>
            </table></div> : <p class="rp-quiet">{P.dates.none}</p>}
            <p class="rp-foot">{!anyConfirmed && !!dateRows.some((x) => r[x.k]) && <>{P.dates.noneConfirmed} </>}{P.dates.note}</p>
          </section>

          <section class="hd-panel" id="rp-sources" aria-labelledby="rp-src-h">
            <h2 class="hd-h" id="rp-src-h">{P.sources.title}</h2>
            <p class="hd-note">{P.sources.note}</p>
            {!src.checks.length && <p class="rp-quiet" data-empty>{P.sources.none}</p>}
            <ol class="rp-srcs">
              {src.checks.map((k) => {
                const byField = new Map();
                for (const q of k.quotes) byField.set(q.field, [...(byField.get(q.field) ?? []), q.quote]);
                const failed = ['access_blocked', 'broken_link', 'error'].includes(k.outcome);
                return (
                  <li class={`rp-srcitem rp-srcitem--t${k.source_tier ?? 0}`} data-tier={k.source_tier ?? ''}>
                    <p class="rp-srcitem__top">
                      <span class="rp-tier" title={k.tier_label ?? undefined}>{tierName(k)}</span>
                      <Ext href={k.final_url ?? k.url}>{hostOf(k.final_url ?? k.url)}</Ext>
                    </p>
                    <p class="rp-srcitem__meta"><span>{fill(P.sources.checked, { date: '' })}<time datetime={k.checked_at}>{fmtDate(k.checked_at)}</time></span><span>{k.outcome_label}</span><span>{V.methods[k.method] ?? k.method}</span>{!k.current && <span>{P.sources.earlier}</span>}</p>
                    {byField.size ? <dl class="rp-quotes">{[...byField].map(([field, quotes]) => <div>
                      <dt>{P.sources.supports}: {fieldName(field)}</dt>
                      {quotes.map((q, i) => <dd><blockquote id={k.current && i === 0 ? quoteId(field) : undefined} data-anchor={k === quoteCheck && i === 0 && field === quoteCheck.quotes[0].field ? 'quote' : undefined}>{q}</blockquote></dd>)}
                    </div>)}</dl> : <p class="rp-quiet">{failed ? P.sources.notRetrieved : P.sources.noQuotes}</p>}
                  </li>
                );
              })}
              {src.listed.map((e) => (
                <li class="rp-srcitem rp-srcitem--listed">
                  <p class="rp-srcitem__top"><span class="rp-tier" title={e.grade && meta?.grades?.[e.grade] ? meta.grades[e.grade].label : undefined}>{P.official.listed}</span><Ext href={e.url}>{e.publisher || hostOf(e.url)}</Ext></p>
                  <p class="rp-srcitem__meta"><span>{P.sources.listedOnly}</span>{e.section && <span>{e.section}</span>}{e.page && <span>p. {e.page}</span>}</p>
                  {e.quote && <dl class="rp-quotes"><div><dt>{P.sources.recordedQuote}{e.field && e.field !== 'record' ? ` · ${fieldName(e.field)}` : ''}</dt><dd><blockquote lang={r.original_language || undefined}>{e.quote}</blockquote></dd></div></dl>}
                </li>
              ))}
            </ol>
          </section>

          <section class="hd-panel" aria-labelledby="rp-chg">
            <h2 class="hd-h" id="rp-chg">{P.changes.title}</h2>
            {/* The published, applied changes with dates and sources (owner decision 18 Nov 2026, night, item 8); the
                record's own version list stays as the fallback while the timeline cannot be read. */}
            <ChangesOverTime type="records" id={r.id} fieldName={fieldName} firstAt={firstAt} fallback={edits.length ? (
              <ol class="rp-log" data-history>
                {history.map((h) => <li>
                  <time datetime={h.at}>{fmtDate(h.at)}</time>
                  <div><p class="rp-log__what">{h.created ? P.changes.first : h.fields.length ? fill(P.changes.changed, { fields: h.fields.map(fieldName).join(', ') }) : P.changes.updated}</p>{h.reason && <p class="rp-log__why" data-record-field="change-note">{h.reason}</p>}</div>
                </li>)}
              </ol>
            ) : <p class="rp-quiet" data-no-changes>{firstAt ? fill(P.changes.none, { date: fmtLong(String(firstAt).slice(0, 10)) }) : P.changes.noneNoDate}</p>} />
            <h3 class="rp-sub">{P.changes.links}</h3>
            {changeLinks.length ? <ul class="rp-links">{changeLinks.map((x) => { const out = x.from_id === r.id; return <li>{out ? <>{V.thisRecord} {R.rel[x.type]} <a href={recordHref(x.to_id)}>{x.to_title}</a></> : <><a href={recordHref(x.from_id)}>{x.from_title}</a> {R.rel[x.type]} {V.thisRecordLower}</>}</li>; })}</ul>
              : <p class="rp-quiet">{P.changes.linksNone}</p>}
            {(history.length > 1 || withDocVersions) && <Diff id={r.id} documents={d.documents} versions={d.versions} />}
          </section>

          {!!analysis.length && <section class="hd-panel rp-summary" aria-labelledby="rp-sum">
            <h2 class="hd-h" id="rp-sum">{P.summary.title} <span class="rp-ai" data-ai-label>{originLabel}</span></h2>
            <p class="hd-note">{V.summaryNote}</p>
            {analysis.map((k) => <>{k !== 'summary' && <h3 class="rp-sub">{R.analysis[k]}</h3>}<p class="rp-text" data-record-field="summary">{r[k]}</p></>)}
          </section>}

          <section class="hd-panel" aria-labelledby="rp-det">
            <h2 class="hd-h" id="rp-det">{P.details.title}</h2>
            <p class="hd-note">{P.details.note}</p>
            <dl class="rp-kv">
              <dt>{R.type}</dt><dd>{r.type_label}</dd>
              {r.ai_relation && <><dt>{P.details.relation}</dt><dd>{C.aiRelation[r.ai_relation]}</dd></>}
              {r.institution_name && <><dt>{R.institution}</dt><dd>{r.institution_ref ? <a href={`${HUB}/institution/?id=${r.institution_ref}`}>{r.institution_name}</a> : r.institution_name}</dd></>}
              {facts.map((k) => <><dt>{R.facts[k]}</dt><dd>{show(r[k])}</dd></>)}
              <dt>{V.implPrefix}</dt><dd data-record-field="implementation">{implLabel(meta, r.implementation_state ?? 'not_assessed')}</dd>
              {(!!r.sectors?.length || !!r.themes?.length) && <><dt>{P.details.topics}</dt><dd>{(r.sectors ?? []).map((x) => <a class="rp-tag" href={`${HUB}/sector/?code=${x}`}>{sectorLabel(meta, x)}</a>)}{(r.themes ?? []).map((x) => <span class="rp-tag">{themeLabel(meta, x)}</span>)}</dd></>}
            </dl>
          </section>

          {!!d.provisions.length && <section class="hd-panel" aria-labelledby="rp-prov">
            <h2 class="hd-h" id="rp-prov">{R.provisions}</h2><p class="hd-note">{R.provisionsNote}</p>
            <dl class="rp-quotes">{d.provisions.map((p) => <div><dt>{p.ref}{p.heading ? ` — ${p.heading}` : ''}{p.obligation_type ? ` · ${p.obligation_type.replace(/_/g, ' ')}` : ''}</dt>
              <dd><blockquote lang={r.original_language || undefined}>{p.text_original}</blockquote>{p.text_en && <p class="rp-foot">{p.text_en}{p.machine_translated ? ` (${C.machineTranslation})` : ''}</p>}</dd></div>)}</dl>
          </section>}

          {(!!d.milestones.length || !!d.implementation.length || !!d.targets.length) && <section class="hd-panel" aria-labelledby="rp-impl">
            <h2 class="hd-h" id="rp-impl">{R.implementation}</h2>
            {!!d.milestones.length && <><h3 class="rp-sub">{R.milestones}</h3><ol class="rp-log">{d.milestones.map((m) => <li><time datetime={m.due_on}>{fmtDate(m.due_on)}</time><div><p class="rp-log__what">{m.title}</p><p class="rp-log__why">{String(m.status).replace(/_/g, ' ')}</p></div></li>)}</ol></>}
            {!!d.implementation.length && <><h3 class="rp-sub">{R.implementation}</h3><ol class="rp-log">{d.implementation.map((m) => <li><time datetime={m.happened_on}>{fmtDate(m.happened_on)}</time><div><p class="rp-log__what">{m.title}</p><p class="rp-log__why">{m.kind.replace(/_/g, ' ')}{m.summary ? ` — ${m.summary}` : ''}</p></div></li>)}</ol></>}
            {!!d.targets.length && <><h3 class="rp-sub">{T.profile.targets}</h3><ul class="rp-links">{d.targets.map((t) => <li>{t.target}{t.deadline ? ` (${fmtDate(t.deadline)})` : ''} — <strong>{t.status.replace(/_/g, ' ')}</strong>{t.progress ? `: ${t.progress}` : ''}</li>)}</ul></>}
          </section>}
        </div>

        <aside class="rp-side">
          <section class="hd-panel rp-citebox" aria-labelledby="rp-cite" data-rs-plain>
            <h2 class="hd-h" id="rp-cite">{P.cite.title}</h2>
            <p class="hd-cite" data-citation>{brandify(citation())}</p>
            <p class="rp-foot">{P.cite.note}</p>
            <p class="rp-actions" data-no-print>
              <CopyButton text={citation} label={P.cite.copy} done={P.cite.copied} cls="hd-btn" />
              <a class="hd-btn hd-btn--line" data-json href={apiUrl(`/records/${r.id}`)} download={`aipolicy-record-${r.id}.json`}>{P.cite.json}</a>
              <button type="button" class="hd-btn hd-btn--line" onClick={() => window.print()}>{P.cite.print}</button>
              <CopyButton text={pageUrl} label={P.cite.link} done={P.cite.linkCopied} />
              <button type="button" class="hd-btn hd-btn--line" aria-pressed={saved} onClick={() => toggle('records', { id: r.id, title: r.title, country: r.country })}>{saved ? `✓ ${C.saved}` : C.save}</button>
            </p>
          </section>

          <section class="hd-panel rp-detail" id="verification" aria-label={P.evidence.detail}>
            <details class="rp-fold" data-evidence-detail>
              <summary><h2 class="hd-h">{P.evidence.detail}</h2></summary>
              <p class="rp-text rp-text--s">{vf.definition}</p>
              {vf.confidence && <>
                <h3 class="rp-sub">{P.detail.confTitle}</h3>
                <dl class="rp-conflist">
                  {[['existence', P.detail.existence, P.detail.existenceNote], ['status', P.detail.status, P.detail.statusNote], ['implementation', P.detail.implementation, P.detail.implementationNote]].map(([k, l, note]) => <div data-confidence={k}>
                    <dt>{l}</dt><dd><b>{V.confLevels[vf.confidence[k]] ?? vf.confidence[k]}</b><span>{note}</span></dd></div>)}
                </dl>
              </>}
              {!!vf.supported_fields.length && <><h3 class="rp-sub">{P.detail.supported}</h3><p class="rp-text rp-text--s">{vf.supported_fields.map(fieldName).join(', ')}</p></>}
              {!!vf.unresolved_fields.length && <><h3 class="rp-sub">{P.detail.unresolved}</h3><p class="rp-text rp-text--s">{vf.unresolved_fields.map(fieldName).join(', ')}</p></>}
              <h3 class="rp-sub">{P.detail.history}</h3>
              {vf.history.length ? <ol class="rp-log rp-log--s">{vf.history.map((h) => <li><time datetime={h.at}>{fmtDate(h.at)}</time><div><p class="rp-log__what">{h.label}</p><p class="rp-log__why">{V.runKinds[h.run_kind] ?? h.run_kind} · {h.sources_checked === 1 ? V.sourcesChecked1 : fill(V.sourcesChecked, { n: h.sources_checked })}</p></div></li>)}</ol>
                : <p class="rp-quiet">{V.historyNone}</p>}
              <h3 class="rp-sub">{P.detail.approval}</h3>
              <p class="rp-text rp-text--s">{r.published_from_snapshot ? V.approvedSnapshot : r.verification ? V.approvedBy[r.verification] : V.approvedUnknown}{r.last_verified_at ? ` · ${fmtDate(r.last_verified_at)}` : ''}</p>
              <VerificationDimensions dims={d.verification_dimensions} />{/* M1.10 draft: renders nothing until approved and switched on */}
              <LegalStatusBrief brief={d.legal_status_brief} />{/* M2.5 draft: idem */}
              <VerifyLegend meta={meta} />
            </details>
          </section>

          {!!d.institutions.length && <section class="hd-panel" aria-labelledby="rp-inst"><h2 class="hd-h" id="rp-inst">{P.aside.institutions}</h2>
            <ul class="rp-links">{d.institutions.map((i) => <li><a href={`${HUB}/institution/?id=${i.id}`}>{i.name}</a>{i.role ? <span class="rp-links__m"> · {String(i.role).replace(/_/g, ' ')}</span> : null}</li>)}</ul></section>}
          {!!d.developments.length && <section class="hd-panel" aria-labelledby="rp-dev"><h2 class="hd-h" id="rp-dev">{P.aside.developments}</h2>
            <ol class="rp-log rp-log--s">{d.developments.map((x) => <li><time datetime={x.event_on ?? undefined}>{fmtDate(x.event_on)}</time><div><p class="rp-log__what">{x.source_url ? <Ext href={x.source_url}>{x.headline}</Ext> : x.headline}</p></div></li>)}</ol></section>}
          {!!related.length && <section class="hd-panel" aria-labelledby="rp-rel"><h2 class="hd-h" id="rp-rel">{P.aside.related}</h2>
            <ul class="rp-links">{related.map((x) => { const out = x.from_id === r.id; return <li>{out ? <>{V.thisRecord} {R.rel[x.type]} <a href={recordHref(x.to_id)}>{x.to_title}</a></> : <><a href={recordHref(x.from_id)}>{x.from_title}</a> {R.rel[x.type]} {V.thisRecordLower}</>}</li>; })}</ul></section>}
          {!!d.documents.length && <section class="hd-panel" aria-labelledby="rp-docs"><h2 class="hd-h" id="rp-docs">{P.aside.documents}</h2>
            <ul class="rp-links">{d.documents.map((x) => <li><Ext href={x.url}>{x.title_en || x.title || hostOf(x.url)}</Ext><span class="rp-links__m">{x.language ? ` · ${x.language}` : ''}{x.fetched_at ? ` · ${fmtDate(x.fetched_at)}` : ''}</span></li>)}</ul></section>}
        </aside>
      </div>
    </article>
    </RecordSheet>
  );
}
