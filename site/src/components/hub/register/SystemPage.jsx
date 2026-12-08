// One entry of the Algorithm Register (/intelligence-hub/algorithm-register/system/?id=AR-…), from
// /v1/algorithms/systems/:id. Modelled on the law database's record page (RecordPage.jsx, .rp-* styles):
//   top      the status as the source gives it, who declared the system, and the link to the official entry;
//            under it the kind of record with its definition;
//   main     the description as published (original language, never translated), what the source states (every
//            row answered: an empty field reads "Not stated by the source"), our four classifications each with
//            its basis, and the history of the entry;
//   side     how to cite, provenance (source, owner, licence, dates), possible duplicates.
// Nothing on this page is written by us except the four classification codes, and those are marked as ours.
import { useEffect, useState } from 'preact/hooks';
import { RecordSheet } from '../../ds/record/RecordSheet.jsx';   // the entry as an annotated sheet (design pass, part 2); "Plain page" shows this layout as it was
import { setDescription } from '../lib.js';
import '../../../styles/hub-records.css';
// M2.10 provenance labels (approved by the owner on 24 Nov 2026, A5.1); used only when the API returns coding_provenance.
import { registerProvenance as RP } from '../../../content/drafts/public-fields.json';
import { U, AR, useAr, useArMeta, safeUrl, fill, longDate, sourceDate, arUrl, systemHref, systemsHref, arCountryHref, flag, countryName, enumLabel, kindLabel, kindDefinition, langName, isBlank, hostOf, isUrl, ArState } from './lib.jsx';
import { brandify } from '../../Brand.jsx';
import FieldProvenance from '../../dbviz/FieldProvenance.jsx';   // values backfilled from the source (Track B1)
import FP from '../../../content/field-provenance.json';

const P = U.system, C = U.common;
const ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{1,80}$/;
const ExtIcon = () => <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><path d="M6 3H3v10h10v-3M9 3h4v4M13 3L7.5 8.5" fill="none" stroke="currentColor" stroke-width="1.8" /></svg>;
const Ext = ({ href, children }) => (safeUrl(href) == null ? <span>{children}</span> : <a href={safeUrl(href)} target="_blank" rel="noopener noreferrer">{children}<span class="visually-hidden"> {C.opensNew}</span></a>);
const Blank = () => <span class="rp-blank" data-not-stated>{C.notStated}</span>;
/** Source text with its web addresses made into links; everything else exactly as published. */
function Linked({ text }) {
  const parts = String(text).split(/(https?:\/\/[^\s<>"')\]]+)/g);
  return <>{parts.map((p, i) => (i % 2 ? <Ext href={p.replace(/[.,;]+$/, '')}>{p}</Ext> : p))}</>;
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

const TONE = { in_use: 'applies', decommissioned: 'ended', not_stated: 'none' };
const DERIVED = [['policy_area', 'policy_area_basis'], ['function', 'function_basis'], ['technology', 'technology_basis'], ['automation_level', 'automation_basis']];

export default function SystemPage() {
  const [id, setId] = useState(null);
  useEffect(() => { setId(new URLSearchParams(location.search).get('id') ?? ''); }, []);
  const ok = id && ID.test(id);
  const s = useAr(ok ? `/systems/${encodeURIComponent(id)}` : null);
  const meta = useArMeta();
  const r = s.data?.system ?? s.data?.item ?? s.data;
  const name = r?.name ?? r?.name_original;
  useEffect(() => {
    if (!name) return;
    document.title = `${name} — ${C.titleSuffix}`;
    setDescription(fill(P.metaDescription, { name, body: r.public_body ?? C.notStated, country: countryName(r.country ?? r.jurisdiction, r.country_name) }));
    const h = document.querySelector('.hb-title'); if (h) { h.firstChild.textContent = name; if (r.language) h.setAttribute('lang', r.language); }
    document.querySelectorAll('.hb-nav__list a').forEach((a) => { if (a.getAttribute('href') === `${AR}/systems/`) a.setAttribute('aria-current', 'page'); });
  }, [name]);
  if (id === null) return <p class="hb-muted" role="status">{C.loading}</p>;
  if (!id) return <p class="hb-empty" data-empty>{P.missingId} <a href={`${AR}/systems/`}>{P.toList} →</a></p>;
  if (!ok || s.error === 404) return <p class="hb-empty" data-empty data-not-found>{C.notFound} <a href={`${AR}/systems/`}>{P.toList} →</a></p>;
  if (!r || !name) return <ArState s={s} />;

  const country = r.country ?? r.jurisdiction, cName = countryName(country, r.country_name);
  const status = r.status ?? 'not_stated', withdrawn = !!r.withdrawn_at;
  const src = r.source ?? {}, srcName = src.name ?? r.source_name, srcId = src.id ?? r.source_id;
  const entryUrl = safeUrl(r.entry_url);
  const dups = (r.possible_duplicates ?? []).map((x) => (typeof x === 'string' ? { id: x } : x));
  const history = r.history ?? [];
  const edits = history.filter((h) => h.change !== 'new');
  const yn = (k) => (isBlank(r[k]) ? <Blank /> : enumLabel(meta, k, r[k]));
  const text = (k, lang) => (r[k] ? <span class="ar-pub" lang={lang ? r.language || undefined : undefined}><Linked text={r[k]} /></span> : <Blank />);
  const fieldName = (k) => meta?.fields?.[k] ?? P.facts[k] ?? P.derived[k] ?? String(k).replace(/_/g, ' ');
  const dataDate = longDate(meta?.data_as_of ?? r.last_seen ?? r.retrieved_at);
  const pageUrl = () => `${String(import.meta.env.SITE || 'https://aipolicy.ai').replace(/\/$/, '')}${systemHref(r.id)}`;
  const citation = () => fill(P.citeText, { year: String(meta?.data_as_of ?? r.last_seen ?? r.retrieved_at ?? '').slice(0, 4) || String(new Date().getUTCFullYear()), name, body: r.public_body, country: cName, id: r.id, date: dataDate, source: srcName ?? '', url: pageUrl() });
  const sinceBits = [r.start_date && fill(P.since, { date: sourceDate(r.start_date) }), r.end_date && fill(P.ended, { date: sourceDate(r.end_date) })].filter(Boolean);

  // The annotated sheet (design pass, part 2): the notes are built from what this page already shows. An entry is shown
  // as its source declares it; it carries no quotation, so no quote note is made.
  const sheet = { sources: entryUrl ? [{ url: entryUrl, publisher: srcName ?? hostOf(entryUrl), type_label: kindLabel(meta, r.kind), official: r.kind === 'official_register', last_checked: r.retrieved_at }] : [],
    date: r.retrieved_at ? { label: P.prov.retrieved, value: r.retrieved_at } : null,
    changes: history.filter((h) => h.snapshot).map((h) => ({ date: h.snapshot, title: P.change[h.change] ?? undefined, kind: h.change })) };
  return (
    <RecordSheet dataset="algorithm-register" id={r.id} title={name} {...sheet} lastChecked={r.retrieved_at}
      cite={citation()} page={systemHref(r.id)} api={`/v1/algorithms/systems/${encodeURIComponent(r.id)}`} corrections="algorithm-register">
    <article class="rp ar-sys" aria-label={`${P.articleLabel}: ${name}`} data-id={r.id} data-kind={r.kind} data-status={status} data-language={r.language ?? ''}>
      <p class="rp-printtitle" aria-hidden="true" data-record-field="title">{name}</p>

      <section class={`rp-top rp-top--${withdrawn ? 'ended' : TONE[status] ?? 'adopted'}`} aria-label={P.statusLabel}>
        <div class="rp-top__status" data-status-line>
          {withdrawn && <p class="rp-marker" data-withdrawn>{P.withdrawnHead}</p>}
          <p class="rp-head">{status === 'not_stated' ? P.statusNotStated : enumLabel(meta, 'status', status)}{sinceBits.length ? <span class="ar-head__s"> · {sinceBits.join(' · ')}</span> : null}</p>
          {(r.src_status || withdrawn) && <p class="rp-meaning">{r.src_status && <span data-src-status>{P.statusSource}: “<span lang={r.language || undefined}>{r.src_status}</span>”</span>}{withdrawn && <> {fill(P.withdrawnText, { date: longDate(r.withdrawn_at) })}</>}</p>}
          <ul class="rp-facts">
            <li class="rp-facts__strong">{r.public_body}</li>
            <li><a href={arCountryHref(country)}>{flag(country) && <span aria-hidden="true">{flag(country)} </span>}{cName}</a></li>
            <li>{enumLabel(meta, 'level', r.level)}{r.subnational_unit ? `: ${r.subnational_unit}` : ''}</li>
          </ul>
          {r.name_en && r.name_en !== name && <p class="rp-orig" data-name-en><span>{P.nameEn}: </span><span lang="en">{r.name_en}</span></p>}
        </div>
        <div class="rp-top__src" data-official data-anchor={entryUrl ? 'source' : undefined}>
          {entryUrl ? <>
            <a class="rp-official" data-official-link href={entryUrl} target="_blank" rel="noopener noreferrer"><span>{P.official}</span><ExtIcon /><span class="visually-hidden"> {C.opensNew}</span></a>
            <p class="rp-host">{hostOf(entryUrl)}</p>
          </> : <p class="rp-nooff">{P.noOfficial}</p>}
          {srcName && <p class="rp-host rp-host--ref">{srcName}</p>}
        </div>
        <div class="rp-evid" data-kind-line>
          <p class="rp-evid__line"><span class="rp-evid__k">{P.kindLabel}</span><span class={`ar-kindbadge ar-kindbadge--${r.kind === 'official_register' ? 'official' : 'other'}`} data-kind-badge>{kindLabel(meta, r.kind)}</span><span class="rp-evid__when">{r.id}</span></p>
          <p class="rp-evid__s">{kindDefinition(meta, r.kind)} <a href={`${AR}/methodology/#kinds`}>{U.methodology.sections.find((x) => x.id === 'kinds').title}</a></p>
        </div>
      </section>

      <div class="rp-cols">
        <div class="rp-main">
          <section class="hd-panel" aria-labelledby="ar-desc">
            <h2 class="hd-h" id="ar-desc">{P.descTitle} {r.language && <span class="rp-ai" data-lang-tag title={P.language}>{langName(r.language)} · {String(r.language).toUpperCase()}</span>}</h2>
            <p class="hd-note" data-original-note>{P.descNote}</p>
            {r.description_original ? <div class="ar-desc" lang={r.language || undefined} data-description>{String(r.description_original).split(/\n{2,}|\r\n\r\n/).map((p) => <p><Linked text={p} /></p>)}</div> : <p class="rp-quiet" data-not-stated>{P.descNone}</p>}
          </section>

          <section class="hd-panel" aria-labelledby="ar-facts">
            <h2 class="hd-h" id="ar-facts">{P.factsTitle}</h2>
            <p class="hd-note">{P.factsNote}</p>
            <dl class="rp-kv" data-facts>
              <dt>{P.facts.status}</dt><dd>{enumLabel(meta, 'status', status)}{r.src_status ? <span class="rp-links__m"> · {P.statusSource}: “<span lang={r.language || undefined}>{r.src_status}</span>”</span> : null}</dd>
              {'start_date' in r && <><dt>{P.facts.start_date}</dt><dd>{r.start_date ? sourceDate(r.start_date) : <Blank />}</dd></>}
              {'end_date' in r && <><dt>{P.facts.end_date}</dt><dd>{r.end_date ? sourceDate(r.end_date) : <Blank />}</dd></>}
              {('developer' in r || 'developer_type' in r) && <><dt>{P.facts.developer}</dt><dd>{r.developer ? <>{r.developer}{!isBlank(r.developer_type) && <span class="rp-links__m"> · {enumLabel(meta, 'developer_type', r.developer_type)}</span>}</> : !isBlank(r.developer_type) ? enumLabel(meta, 'developer_type', r.developer_type) : <Blank />}</dd></>}
              {'src_category' in r && <><dt>{P.facts.src_category}</dt><dd>{text('src_category', true)}</dd></>}
              {'src_risk_label' in r && <><dt>{P.facts.src_risk_label}</dt><dd>{r.src_risk_label ? <><span lang={r.language || undefined}>{r.src_risk_label}</span><span class="rp-links__m"> · {P.riskNote}</span></> : <Blank />}</dd></>}
              {'impact_assessment' in r && <><dt>{P.facts.impact_assessment}</dt><dd>{yn('impact_assessment')}</dd></>}
              {'impact_assessment_detail' in r && <><dt>{P.facts.impact_assessment_detail}</dt><dd>{text('impact_assessment_detail', true)}</dd></>}
              {'personal_data' in r && <><dt>{P.facts.personal_data}</dt><dd>{yn('personal_data')}</dd></>}
              {'human_oversight_original' in r && <><dt>{P.facts.human_oversight_original}</dt><dd>{text('human_oversight_original', true)}</dd></>}
              {'legal_basis_original' in r && <><dt>{P.facts.legal_basis_original}</dt><dd>{text('legal_basis_original', true)}</dd></>}
              {'contact_original' in r && <><dt>{P.facts.contact_original}</dt><dd>{text('contact_original', false)}</dd></>}
              {r.public_body_type && <><dt>{P.facts.public_body_type}</dt><dd>{enumLabel(meta, 'public_body_type', r.public_body_type)}</dd></>}
              {r.notes && <><dt>{P.facts.notes}</dt><dd>{r.notes}</dd></>}
            </dl>
          </section>

          <section class="hd-panel ar-derived" aria-labelledby="ar-der">
            <h2 class="hd-h" id="ar-der">{P.derivedTitle} <span class="rp-ai">{U.methodology.origin.derived}</span></h2>
            <p class="hd-note">{P.derivedNote} <a href={`${AR}/methodology/#derived`}>{U.nav.methodology} →</a></p>
            <div class="hd-scroll"><table class="hd-grid ar-grid--wrap" data-derived>
              <thead><tr><th scope="col">{P.classCol}</th><th scope="col">{P.codeCol}</th><th scope="col">{P.basisCol}</th></tr></thead>
              <tbody>{DERIVED.filter(([k]) => k in r).map(([k, b]) => {   // a field the completeness rule hides is not in the answer
                // With the provenance switch on, the API gives the code and basis in force (a person's current confirmation wins).
                const pv = RP.approved && Array.isArray(r.coding_provenance) ? r.coding_provenance.find((x) => x.field === k) : null;
                // Since 24 Nov 2026 a keyword-rule code of policy area, function or role is not public until a person checks it: code null, basis not_checked.
                const code = pv ? pv.code : r[k];
                const raw = (pv ? pv.basis : r[b]) ?? 'not_coded', withheld = raw === 'not_checked';
                const blank = isBlank(code), basis = withheld ? 'not_checked' : blank && raw !== 'human_confirmed' ? 'not_coded' : raw;   // a person may confirm "not stated"
                const basisLabel = (pv ? RP.values[basis] : null) ?? P.basis[basis] ?? basis;
                return <tr data-field={k} data-basis={basis}><th scope="row">{P.derived[k]}</th>
                  <td>{withheld ? <span class="rp-blank">{C.notChecked}</span> : blank ? <span class="rp-blank">{k === 'automation_level' || k === 'technology' ? enumLabel(meta, k, 'not_stated') : C.notCoded}</span> : <a href={systemsHref({ [k === 'automation_level' ? 'role' : k]: code })}>{enumLabel(meta, k, code)}</a>}</td>
                  <td><span class={`ar-basis ar-basis--${basis}`}>{basisLabel}</span></td></tr>;
              })}</tbody>
            </table></div>
          </section>

          {!!r.field_provenance?.length && <div class="hd-panel"><FieldProvenance items={r.field_provenance} id="ar-fprov" /></div>}

          <section class="hd-panel" aria-labelledby="ar-hist">
            <h2 class="hd-h" id="ar-hist">{P.histTitle}</h2>
            {edits.length ? (
              <ol class="rp-log" data-history>{history.map((h) => <li>
                <time datetime={h.snapshot}>{longDate(h.snapshot)}</time>
                <div><p class="rp-log__what">{P.change[h.change] ?? h.change}</p>
                  {!!h.fields?.length && <div class="hd-scroll"><table class="hd-grid ar-grid--wrap ar-difft"><thead><tr><th scope="col">{P.field}</th><th scope="col">{P.from}</th><th scope="col">{P.to}</th></tr></thead>
                    <tbody>{h.fields.map((x) => <tr><th scope="row">{x.label ?? fieldName(x.field)}</th><td>{x.from ?? <Blank />}</td><td>{x.to ?? <Blank />}</td></tr>)}</tbody></table></div>}
                </div>
              </li>)}</ol>
            ) : <p class="rp-quiet" data-no-changes>{r.first_seen ? fill(P.histNoneDate, { date: longDate(r.first_seen) }) : P.histNone}</p>}
          </section>
        </div>

        <div class="rp-side">
          <section class="hd-panel" aria-labelledby="ar-prov" data-provenance>
            <h2 class="hd-h" id="ar-prov">{P.provTitle}</h2>
            <dl class="ar-prov">
              <div><dt>{P.prov.source}</dt><dd>{srcName ?? <Blank />}{srcId && <span class="ar-prov__a"><a href={`${AR}/sources/#${encodeURIComponent(srcId)}`}>{P.sourcePage}</a>{isUrl(src.url) && <> · <Ext href={src.url}>{hostOf(src.url)}</Ext></>}</span>}</dd></div>
              <div><dt>{P.prov.owner}</dt><dd>{src.owner ?? <Blank />}</dd></div>
              <div><dt>{P.prov.licence}</dt><dd>{src.licence ? <Linked text={src.licence} /> : <Blank />}</dd></div>
              <div><dt>{P.prov.entry}</dt><dd>{entryUrl ? <Ext href={entryUrl}>{hostOf(entryUrl)}</Ext> : <Blank />}{r.source_record_id && <span class="ar-prov__a">{P.prov.sourceId}: <code>{r.source_record_id}</code></span>}</dd></div>
              <div data-anchor="date"><dt>{P.prov.retrieved}</dt><dd>{r.retrieved_at ? <time datetime={r.retrieved_at}>{longDate(r.retrieved_at)}</time> : <Blank />}</dd></div>
              {r.first_published && <div data-first-published><dt>{FP.firstPublished}</dt><dd>{sourceDate(r.first_published)}</dd></div>}
              <div><dt>{P.prov.sourceUpdated}</dt><dd>{r.source_updated ? sourceDate(r.source_updated) : <Blank />}</dd></div>
              {r.first_seen && <div><dt>{P.prov.firstSeen}</dt><dd>{longDate(r.first_seen)}</dd></div>}
              {r.last_seen && <div><dt>{P.prov.lastSeen}</dt><dd>{longDate(r.last_seen)}</dd></div>}
              <div><dt>{P.prov.registerId}</dt><dd><code>{r.id}</code></dd></div>
            </dl>
          </section>

          {!!dups.length && <section class="hd-panel" aria-labelledby="ar-dup" data-duplicates>
            <h2 class="hd-h" id="ar-dup">{P.dupTitle}</h2>
            <p class="rp-foot" style="margin:0 0 6px">{P.dupNote}</p>
            <ul class="rp-links">{dups.map((x) => <li><a href={systemHref(x.id)}>{x.name ?? x.id}</a>{(x.source_name || x.kind) && <span class="rp-links__m"> · {x.source_name ?? kindLabel(meta, x.kind)}</span>}</li>)}</ul>
          </section>}

          <section class="hd-panel rp-citebox" aria-labelledby="ar-cite" data-rs-plain>
            <h2 class="hd-h" id="ar-cite">{P.citeTitle}</h2>
            <p class="hd-cite" data-citation>{brandify(citation())}</p>
            <p class="rp-foot">{P.citeNote}</p>
            <p class="rp-actions" data-no-print>
              <CopyButton text={citation} label={P.copy} done={P.copied} cls="hd-btn" />
              <CopyButton text={pageUrl} label={P.link} done={P.linkCopied} />
              <a class="hd-btn hd-btn--line" data-json href={arUrl(`/systems/${encodeURIComponent(r.id)}`)} download={`aipolicy-algorithm-register-${r.id}.json`}>{P.json}</a>
              <button type="button" class="hd-btn hd-btn--line" onClick={() => window.print()}>{P.print}</button>
            </p>
          </section>

          <section class="hd-panel" aria-label={P.toList}>
            <ul class="rp-links">
              <li><a href={systemsHref({ country, body: r.public_body })}>{P.moreFromBody} →</a></li>
              <li><a href={arCountryHref(country)}>{fill(P.moreFromCountry, { name: cName })} →</a></li>
            </ul>
          </section>
        </div>
      </div>
    </article>
    </RecordSheet>
  );
}
