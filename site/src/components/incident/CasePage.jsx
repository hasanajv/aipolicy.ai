// One case of the Incident Map (/registry/incident-map/case/?id=IM-…), from /v1/incidents/cases/:id.
// The page that matters most for fairness. Its order is fixed:
//   top      the legal status in words, what that status means and does not mean, and the date it was established;
//            for a matter that is not decided, the line "Allegation — not a finding" (or "Reported — not examined by
//            a court or regulator in the sources") stands above everything else; for a matter that was examined and
//            not upheld the line is "Not upheld — not a finding of harm", and a sentence above the summary says that
//            the claim was not upheld or that the decision was annulled; under it the evidence grade;
//   main     the summary, the organisation's position (always shown when the matter is not established; when the
//            data carries none the page says "No public statement found in the sources consulted" and never invents
//            one; for an established matter and for one that was not upheld the position is optional: it is shown
//            when the case carries one and no gap is shown when it does not), the facts as sourced, the timeline with source references, and every source with its type;
//   side     about this record, related items, corrections, how to request a correction or add a position, how to cite.
// Modelled on the Hub record pages (hub/RecordPage.jsx, hub/register/SystemPage.jsx; .rp-* styles). Nothing on this
// page is added by the page: no names, no figures and no wording beyond what the case and the strings file carry.
import { RecordSheet } from '../ds/record/RecordSheet.jsx';   // the record as an annotated sheet (design pass, part 2); "Plain page" shows this layout as it was
import { useEffect, useState } from 'preact/hooks';
import { setDescription } from '../hub/lib.js';
import '../../styles/hub-records.css';
import { IncidentBrief, VerificationDimensions } from '../drafts/DraftFields.jsx';
import FieldProvenance from '../dbviz/FieldProvenance.jsx';   // values backfilled from the source, with their quotation and check (Track B1)
import { T, IM, useIm, useImMeta, fill, longDate, imUrl, caseHref, casesHref, flag, countryName, enumLabel, groupOf, groupLabel, bannerTone, statusDefinition, gradeDefinition, langName, hostOf, isUrl, safeUrl, contactHref, money, Mark, GradeBadge, ImState, Ext } from './lib.jsx';
import { brandify } from '../Brand.jsx';
import { API_BASE, apiEnabled } from '../../lib/api.js';

const P = T.case, C = T.common, BN = T.banner;
const ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{1,80}$/;
const ExtIcon = () => <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><path d="M6 3H3v10h10v-3M9 3h4v4M13 3L7.5 8.5" fill="none" stroke="currentColor" stroke-width="1.8" /></svg>;
const Blank = () => <span class="rp-blank" data-not-stated>{C.notStated}</span>;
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
const OFFICIAL = new Set(T.officialSourceTypes);
const NONE = /^no public statement found/i;

export default function CasePage({ id: given = null, initial = null, initialMeta = null } = {}) {
  // A static case page (WP-5) gives the id and the case taken at build time; the query template reads ?id=.
  const [id, setId] = useState(given);
  useEffect(() => { if (!given) setId(new URLSearchParams(location.search).get('id') ?? ''); }, []);
  const ok = id && ID.test(id);
  const s = useIm(ok ? `/cases/${encodeURIComponent(id)}` : null, initial);
  const meta = useImMeta(initialMeta);
  const r = s.data?.case ?? s.data?.item ?? s.data;
  // The same matter in the AI Enforcement & Litigation Tracker (usability review 1 Dec 2026, fix 17): a tracker record that
  // states it was compiled from this case (its origin_ref, published as a DERIVED_FROM edge of the knowledge graph). Each
  // fact stays in one place; this is only a link, and nothing is shown when no tracker record names this case.
  const [enf, setEnf] = useState([]);
  useEffect(() => {
    if (!ok || !apiEnabled) return;
    let live = true;
    fetch(`${API_BASE}/v1/graph/records/im_cases/${encodeURIComponent(id)}?pageSize=100`, { credentials: 'omit', referrerPolicy: 'no-referrer' })
      .then((x) => (x.ok ? x.json() : null))
      .then((g) => live && setEnf((g?.edges ?? []).filter((e) => e.relation === 'DERIVED_FROM' && e.direction === 'incoming' && e.other?.type === 'obs_records' && e.other?.dataset === 'enforcement' && ID.test(e.other.id ?? ''))))
      .catch(() => {});
    return () => { live = false; };
  }, [id]);
  const title = r?.title;
  useEffect(() => {
    if (!title) return;
    // Tab title (SEO approval pack S33): the database name is dropped when the title would pass 60 characters.
    document.title = `${title} — ${C.titleSuffix}`.length <= 60 ? `${title} — ${C.titleSuffix}` : `${title} — aipolicy`;
    // The description always starts with the legal status, so a link preview never shows a case without it.
    setDescription(`${enumLabel(meta, 'legal_status', r.legal_status)}. ${r.summary ?? ''}`);
    const h = document.querySelector('.hb-title'); if (h) h.textContent = title;
    const l = document.querySelector('.hb-ledebox'); if (l) l.style.display = 'none';
  }, [title, meta]);
  if (id === null) return <p class="hb-muted" role="status">{C.loading}</p>;
  if (!id) return <p class="hb-empty" data-empty>{P.missingId} <a href={`${IM}/cases/`}>{P.toList} →</a></p>;
  if (!ok || s.error === 404) return <p class="hb-empty" data-empty data-not-found>{C.notFound} <a href={`${IM}/cases/`}>{P.toList} →</a></p>;
  if (!r || !title) return <ImState s={s} />;

  const status = r.legal_status, group = groupOf(meta, status, r.status_group), tone = bannerTone(meta, status, r.status_group);
  const [means, notMeans] = statusDefinition(meta, status);
  const B = BN.tones[tone] ?? BN.tones.reported;
  // The API's definition of a status already says what the status does not mean; our own second sentence and the
  // extra notes are added only where they say something the definition does not, so nothing is said twice.
  const fromApi = means !== (T.definitions.legal_status[status]?.[0] ?? '');
  const extra = fromApi ? '' : status === 'settlement_no_admission' ? BN.settlementNote : status === 'study_or_audit_finding' ? BN.studyNote : '';
  const general = tone === 'alleged_or_pending' && status !== 'settlement_no_admission' ? B.note : !fromApi && tone !== 'reported' ? B.note : '';
  const notUpheld = group === 'not_upheld';
  // The organisation's position must be shown for a matter that is alleged, pending or reported (the API says so in
  // subject_position_required); for the other groups it is shown when the case carries one.
  const positionRequired = r.subject_position_required ?? !['established', 'not_upheld'].includes(group);
  const cName = countryName(r.country, r.country_name);
  const others = (r.other_countries ?? []).map((c) => (typeof c === 'string' ? countryName(c) : countryName(c.code, c.name)));
  const sources = r.sources ?? [];
  // A timeline step points at its source by position in the list (0 = the first source), as the data file does.
  const base = (r.timeline ?? []).some((e) => e.source === 0) || !(r.timeline ?? []).some((e) => Number(e.source) >= sources.length) ? 0 : 1;
  const srcNo = (i) => (Number.isInteger(i) && sources[i - base] ? i - base + 1 : null);
  const timeline = [...(r.timeline ?? [])];
  const established = group === 'established';
  const position = r.subject_position && !NONE.test(String(r.subject_position).trim()) ? r.subject_position : null;
  const posSrc = r.subject_position_source ?? null;
  const corrections = r.corrections ?? [];
  const history = (r.history ?? []).filter((h) => h.change ?? h.note);
  const related = r.related ?? [];
  const first = sources.find((x) => isUrl(x.url));
  const dataDate = longDate(meta?.data_as_of ?? r.updated_at ?? r.published_at);
  const pageUrl = () => `${String(import.meta.env.SITE || 'https://aipolicy.ai').replace(/\/$/, '')}${caseHref(r.id)}`;
  const citation = () => fill(P.citeText, { year: String(meta?.data_as_of ?? r.updated_at ?? r.published_at ?? '').slice(0, 4) || String(new Date().getUTCFullYear()), id: r.id, title, status: enumLabel(meta, 'legal_status', status), statusDate: longDate(r.status_as_of), date: dataDate, url: pageUrl() });
  const when = [r.date_start && fill(P.facts.started, { date: longDate(r.date_start) }), r.date_key && fill(P.facts.keyDate, { date: longDate(r.date_key) })].filter(Boolean);
  const list = (a, field) => (a?.length ? a.map((c) => (field ? enumLabel(meta, field, c) : c)).join('; ') : null);
  const grounds = (r.protected_grounds ?? []).filter((g) => g !== 'none_stated');
  const sanction = r.sanction_amount != null ? money(r.sanction_amount, r.sanction_currency) : null;
  const Row = ({ k, children, show = true }) => (show ? <><dt>{k}</dt><dd>{children ?? <Blank />}</dd></> : null);

  // The annotated sheet (design pass, part 2): the notes are built from what this page already shows.
  const qi = sources.findIndex((x) => x.quote);
  const sheet = { sources: sources.map((x) => ({ url: x.url, title: x.title, publisher: x.publisher, type_label: x.type_label ?? T.sourceTypes[x.type] ?? enumLabel(meta, 'source_type', x.type), official: OFFICIAL.has(x.type), link_ok: x.link_ok, last_checked: x.last_checked ?? null })),
    quote: qi >= 0 ? { text: String(sources[qi].quote).replace(/^[“"]|[”"]$/g, ''), lang: sources[qi].language, supports: sources[qi].supports } : null,
    date: r.status_as_of ? { label: P.record.statusAsOf, value: r.status_as_of } : null,
    changes: (r.history ?? []).filter((h) => h.date ?? h.at).map((h) => ({ date: h.date ?? h.at, title: T.changes.types[h.change] ?? h.change_label ?? undefined, kind: h.change, note: h.note })) };
  return (
    <RecordSheet dataset="incident-map" id={r.id} title={title} {...sheet} publishedAt={r.published_at} updatedAt={r.updated_at}
      cite={citation()} page={caseHref(r.id)} api={`/v1/incidents/cases/${encodeURIComponent(r.id)}`} corrections="incident-map">
    <article class="rp im-case" aria-label={`${P.articleLabel}: ${title}`} data-id={r.id} data-status={status} data-group={group} data-tone={tone}>
      <p class="rp-printtitle" aria-hidden="true" data-record-field="title">{title}</p>

      <section class={`rp-top im-top im-top--${tone}`} aria-label={BN.label} data-banner>
        <div class="rp-top__status" data-status-line>
          {B.kicker && <p class="im-kicker" data-kicker><Mark g={group} size={13} />{B.kicker}</p>}
          <p class="im-top__k">{BN.label}</p>
          <p class="rp-head" data-status-label>{!B.kicker && <Mark g={group} size={20} />}{enumLabel(meta, 'legal_status', status)}</p>
          <p class="rp-meaning" data-status-definition>{means}{notMeans && !fromApi && group !== 'not_upheld' ? ` ${notMeans}` : ''}</p>
          {(extra || general) && <p class="rp-meaning im-top__note" data-status-note>{extra || general}</p>}
          <ul class="rp-facts">
            {r.status_as_of && <li class="rp-facts__strong" data-status-as-of data-anchor="date">{fill(BN.asOf, { date: longDate(r.status_as_of) })}</li>}
            {/* One status vocabulary (usability review 1 Dec 2026, fix 20): the map group is named only when the banner has no
                kicker of its own, so a case never reads "Decided, not final" and "Alleged or pending" at once. */}
            {!B.kicker && <li>{groupLabel(meta, group)}</li>}
            <li><a href={`${IM}/methodology/#status`}>{BN.definition}</a></li>
          </ul>
          {r.case_name && <p class="rp-orig" data-case-name><span>{P.caseName}: </span>{r.case_name}</p>}
        </div>
        <div class="rp-top__src" data-anchor={first ? 'source' : undefined}>
          {first ? <>
            <a class="rp-official" data-first-source href={safeUrl(first.url)} target="_blank" rel="noopener noreferrer"><span>{P.open}</span><ExtIcon /><span class="visually-hidden"> {C.opensNew}</span></a>
            <p class="rp-host rp-host--ref">{T.sourceTypes[first.type] ?? enumLabel(meta, 'source_type', first.type)}{first.publisher ? ` · ${first.publisher}` : ''}</p>
            <p class="rp-host">{hostOf(first.url)}</p>
          </> : null}
          <p class="rp-host"><a href="#sources">{fill(P.sourcesCount, { n: sources.length })}</a></p>
        </div>
        <div class="rp-evid" data-grade-line>
          <p class="rp-evid__line"><span class="rp-evid__k">{BN.gradeLabel}</span><GradeBadge grade={r.evidence_grade} /><span class="rp-evid__when">{T.definitions.gradeShort[r.evidence_grade]}</span></p>
          <p class="rp-evid__s">{gradeDefinition(meta, r.evidence_grade)} <a href={`${IM}/methodology/#grades`}>{BN.gradeLink}</a></p>
        </div>
      </section>

      <div class="rp-cols">
        <div class="rp-main">
          <section class="hd-panel" aria-labelledby="im-sum">
            <h2 class="hd-h" id="im-sum">{P.summaryTitle}</h2>
            <p class="hd-note">{brandify(P.summaryNote)}</p>
            {!established && !notUpheld && tone !== 'appeal' && tone !== 'reported' && <p class="im-allegnote" data-summary-alleged>{P.summaryAlleged}</p>}
            {notUpheld && <p class="im-allegnote im-allegnote--not_upheld" data-summary-not-upheld>{P.summaryNotUpheld[status] ?? P.summaryNotUpheld.other}</p>}
            <p class="rp-text" data-summary data-record-field="summary">{r.summary}</p>
          </section>

          {(position || positionRequired) && <section class={`hd-panel im-position ${position ? '' : 'im-position--none'}`} aria-labelledby="im-pos" data-position={position ? 'stated' : 'none'}>
            <h2 class="hd-h" id="im-pos">{P.positionTitle}</h2>
            <p class="hd-note">{r.deployer ? fill(P.positionNote, { name: r.deployer }) : P.positionNoteAnon}</p>
            {position ? <blockquote class="im-position__q" data-position-text>{position}</blockquote> : <p class="im-position__none" data-position-none>{P.positionNone}</p>}
            {posSrc != null && srcNo(Number(posSrc)) && <p class="rp-foot">{P.positionSource}: <a href={`#src-${srcNo(Number(posSrc))}`}>{fill(P.sourceRef, { n: srcNo(Number(posSrc)) })}</a></p>}
            <p class="rp-foot">{P.positionAdd} <a href={contactHref(r.id)} data-contact-position>{P.requestBtn} →</a></p>
          </section>}

          <section class="hd-panel" aria-labelledby="im-facts">
            <h2 class="hd-h" id="im-facts">{P.factsTitle}</h2>
            <p class="hd-note">{P.factsNote}</p>
            <IncidentBrief brief={r.brief} />{/* M2.2 draft: renders nothing until approved and switched on */}
            <VerificationDimensions dims={r.verification_dimensions} hideNotAttempted={!!r.evidence_grade} />{/* M1.10 draft: idem; a graded case hides "Not tried yet" lines (fix 20) */}
            <dl class="rp-kv" data-facts data-record-field="facts">
              <Row k={P.facts.where}>{flag(r.country) && <span aria-hidden="true">{flag(r.country)} </span>}{[r.place, cName].filter(Boolean).join(', ')}{others.length ? <span class="rp-links__m"> · {fill(P.alsoIn, { list: others.join(', ') })}</span> : null}</Row>
              <Row k={P.facts.when}>{when.length ? when.join(' · ') : null}</Row>
              <Row k={P.facts.sector}><a href={casesHref({ sector: r.sector })}>{enumLabel(meta, 'sector', r.sector)}</a></Row>
              <Row k={P.facts.system}>{r.system_name || null}</Row>
              <Row k={P.facts.systemType}>{enumLabel(meta, 'system_type', r.system_type)}<span class="rp-links__m"> · {enumLabel(meta, 'ai_involved', r.ai_involved)}</span></Row>
              <Row k={P.facts.what}>{r.what_the_system_did || null}</Row>
              <Row k={P.facts.deployer}>{r.deployer ? <>{r.deployer}{r.deployer_type && <span class="rp-links__m"> · {enumLabel(meta, 'deployer_type', r.deployer_type)}</span>}</> : null}</Row>
              <Row k={P.facts.developer}>{r.developer || null}</Row>
              <Row k={P.facts.affected}>{list(r.affected_groups)}</Row>
              <Row k={P.facts.harms}>{list(r.harm_types, 'harm_types')}</Row>
              <Row k={P.facts.grounds}>{grounds.length ? list(grounds, 'protected_grounds') : enumLabel(meta, 'protected_grounds', 'none_stated')}</Row>
              <Row k={P.facts.people}>{r.people_affected || null}</Row>
              <Row k={P.facts.outcome}>{r.outcome || null}</Row>
              <Row k={P.facts.sanction} show={!!sanction}>{sanction}</Row>
            </dl>
          </section>

          {!!r.field_provenance?.length && <div class="hd-panel"><FieldProvenance items={r.field_provenance} id="im-fprov" /></div>}

          <section class="hd-panel" aria-labelledby="im-tl">
            <h2 class="hd-h" id="im-tl">{P.timelineTitle}</h2>
            <p class="hd-note">{P.timelineNote}</p>
            {timeline.length ? (
              <ol class="rp-log im-tl" data-timeline data-record-field="timeline">{timeline.map((e) => {
                const n = srcNo(e.source);
                return <li><time datetime={e.date ?? undefined}>{e.date ? longDate(e.date) : ''}</time><div><p class="rp-log__what im-tl__e">{e.event}</p>{n && <p class="rp-log__why"><a href={`#src-${n}`} data-src-ref={n}>{fill(P.sourceRef, { n })}</a>{sources[n - 1]?.publisher ? ` · ${sources[n - 1].publisher}` : ''}</p>}</div></li>;
              })}</ol>
            ) : <p class="rp-quiet">{P.timelineEmpty}</p>}
          </section>

          <section class="hd-panel" aria-labelledby="sources">
            <h2 class="hd-h" id="sources">{P.sourcesTitle} <span class="rp-ai">{fill(P.sourcesCount, { n: sources.length })}</span></h2>
            <p class="hd-note">{P.sourcesNote}</p>
            <ol class="rp-srcs im-srcs" data-sources data-record-field="sources">{sources.map((x, i) => (
              <li class={`rp-srcitem ${OFFICIAL.has(x.type) ? 'rp-srcitem--t1' : ''}`} id={`src-${i + 1}`} data-type={x.type}>
                <p class="rp-srcitem__top"><span class="im-srcno" aria-hidden="true">{i + 1}</span><span class="rp-tier" data-source-type>{x.type_label ?? T.sourceTypes[x.type] ?? enumLabel(meta, 'source_type', x.type)}</span>{isUrl(x.url) ? <Ext href={x.url}>{x.title || hostOf(x.url)}</Ext> : <span>{x.title}</span>}</p>
                <p class="rp-srcitem__meta">
                  {x.publisher && <span>{x.publisher}</span>}
                  {x.date && <span>{fill(P.published, { date: longDate(x.date) })}</span>}
                  {x.language && <span>{fill(P.language, { lang: langName(x.language) })}</span>}
                  {isUrl(x.url) && <span>{hostOf(x.url)}</span>}
                  {x.retrieved_at && <span>{fill(P.retrieved, { date: longDate(x.retrieved_at) })}</span>}
                </p>
                {(x.establishes_status || x.link_ok === false) && <p class="im-srcflags">{x.establishes_status && <span class="im-srcflag" data-establishes>{P.establishes}</span>}{x.link_ok === false && <span class="im-srcflag im-srcflag--down" data-link-down>{P.linkDown}</span>}</p>}
                <dl class="rp-quotes">
                  {x.supports && <div><dt>{P.supports}</dt><dd class="im-supports">{x.supports}</dd></div>}
                  {x.quote && <div><dt>{P.quote}</dt><dd><blockquote lang={x.language || undefined} data-anchor={i === qi ? 'quote' : undefined}>“{String(x.quote).replace(/^[“"]|[”"]$/g, '')}”</blockquote></dd></div>}
                </dl>
              </li>
            ))}</ol>
          </section>
        </div>

        <div class="rp-side">
          <section class="hd-panel" aria-labelledby="im-rec" data-record>
            <h2 class="hd-h" id="im-rec">{P.recordTitle}</h2>
            <dl class="ar-prov">
              <div><dt>{P.record.id}</dt><dd><code>{r.id}</code></dd></div>
              <div><dt>{P.record.statusAsOf}</dt><dd>{r.status_as_of ? longDate(r.status_as_of) : <Blank />}</dd></div>
              {r.published_at && <div><dt>{P.record.published}</dt><dd><time datetime={r.published_at}>{longDate(r.published_at)}</time></dd></div>}
              {r.updated_at && <div data-updated><dt>{P.record.updated}</dt><dd><time datetime={r.updated_at}>{longDate(r.updated_at)}</time></dd></div>}
            </dl>
          </section>

          {!!enf.length && <section class="hd-panel" aria-labelledby="im-enf" data-enforcement>
            <h2 class="hd-h" id="im-enf">{P.enforcementTitle}</h2>
            <p class="rp-text rp-text--s">{P.enforcementNote}</p>
            <ul class="rp-links">{enf.map((e) => <li><a href={`/enforcement/record/?id=${encodeURIComponent(e.other.id)}`}>{e.other.title ?? e.other.id}</a></li>)}</ul>
          </section>}

          <section class="hd-panel im-request" aria-labelledby="im-req" data-request>
            <h2 class="hd-h" id="im-req">{P.requestTitle}</h2>
            <p class="rp-text rp-text--s">{P.requestText}</p>
            <p class="rp-actions"><a class="hd-btn" href={contactHref(r.id)} data-contact>{P.requestBtn}</a></p>
          </section>

          <section class="hd-panel" aria-labelledby="im-corr" data-corrections>
            <h2 class="hd-h" id="im-corr">{P.correctionsTitle}</h2>
            {corrections.length ? <ol class="rp-log rp-log--s">{corrections.map((x) => <li><time datetime={x.date}>{longDate(x.date)}</time><p class="rp-log__what">{x.note}</p></li>)}</ol> : <p class="rp-quiet" data-no-corrections>{P.correctionsNone}</p>}
            {!!history.length && <details class="rp-fold rp-chg-fold"><summary>{P.historyTitle}</summary>
              <ol class="rp-log rp-log--s">{history.map((h) => <li><time datetime={h.date ?? h.at}>{longDate(h.date ?? h.at)}</time><p class="rp-log__what">{T.changes.types[h.change] ?? h.change_label ?? h.change ?? ''}{h.note ? <span class="rp-links__m"> · {h.note}</span> : null}</p></li>)}</ol>
            </details>}
          </section>

          {!!related.length && <section class="hd-panel" aria-labelledby="im-rel" data-related>
            <h2 class="hd-h" id="im-rel">{P.relatedTitle}</h2>
            <ul class="rp-links">{related.map((x) => {
              // A related item is linked only when its address is http(s), or a path of this site; anything else is text.
              const raw = x.id && !x.url ? caseHref(x.id) : x.url;
              const local = typeof raw === 'string' && /^\/(?!\/)/.test(raw) ? raw : null;
              const href = local ?? safeUrl(raw);
              const text = x.note ?? x.title ?? raw;
              return <li><span class="rp-links__m">{P.relatedKinds[x.kind] ?? x.kind_label ?? P.relatedKinds.other} · </span>{href ? (!local && !/^https?:\/\/([^/]*\.)?aipolicy\.ai(\/|$)/i.test(href) ? <Ext href={href}>{text}</Ext> : <a href={href}>{text}</a>) : text}</li>;
            })}</ul>
          </section>}

          <section class="hd-panel rp-citebox" aria-labelledby="im-cite" data-rs-plain>
            <h2 class="hd-h" id="im-cite">{P.citeTitle}</h2>
            <p class="hd-cite" data-citation>{brandify(citation())}</p>
            <p class="rp-foot">{P.citeNote}</p>
            <p class="rp-actions" data-no-print>
              <CopyButton text={citation} label={P.copy} done={P.copied} cls="hd-btn" />
              <CopyButton text={pageUrl} label={P.link} done={P.linkCopied} />
              <a class="hd-btn hd-btn--line" data-json href={imUrl(`/cases/${encodeURIComponent(r.id)}`)} download={`aipolicy-incident-map-${r.id}.json`}>{P.json}</a>
              <button type="button" class="hd-btn hd-btn--line" onClick={() => window.print()}>{P.print}</button>
            </p>
          </section>

          <section class="hd-panel" aria-label={P.toList}>
            <ul class="rp-links">
              <li><a href={casesHref({ country: r.country })}>{fill(P.moreCountry, { name: cName })} →</a></li>
              <li><a href={casesHref({ sector: r.sector })}>{P.moreSector} →</a></li>
              <li><a href={`${IM}/cases/`}>{P.toList} →</a></li>
            </ul>
          </section>
        </div>
      </div>
    </article>
    </RecordSheet>
  );
}
