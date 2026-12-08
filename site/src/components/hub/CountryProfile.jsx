// A jurisdiction's profile (/v1/intel/countries/:slug). The page shell is static per country; the data loads here.
// First screen: what applies here today — a summary band (in force, pending, strategy, lead bodies, last checked) and
// the table of binding instruments in force. Then the pipeline, strategies and guidance, institutions, developments,
// chronology, and — below the substance — how well the profile is evidenced, its sources, and how to cite or download it.
// A jurisdiction with nothing recorded gets one panel that says so, and says that this is not a finding.
import { on as featureOn } from '../../lib/features.js';
import { useEffect, useState } from 'preact/hooks';
import { T, HUB, useApi, useMeta, get, fill, num, fmtDate, recordHref, countryHref, apiUrl, useWatch, flagOf, statusLabel } from './lib.js';
import { State, StatusBadge, Ext, VerifyBadge, VerifyLegend, VerifyBreakdown, ImplBadge, MonitoringLine } from './ui.jsx';
import { isSignedIn, accountFetch, onAccountChange, followSignInHref, pendingFollow, withoutPendingFollow } from '../../lib/account.js';
import { articleHref, categoryName, longDate } from '../../lib/news.js';
import X from '../../content/hub/ui-country.json';
import DownloadLink from '../account/DownloadLink.jsx';
import { brandify } from '../Brand.jsx';

const P = T.profile, C = T.common, V = T.verify, N = X.profile;
const PAGE = 10;   // rows shown before "Show all (n)"
const one = (n, many, single) => fill(n === 1 ? single : many, { n: num(n) });

function AtDate({ slug, meta }) {
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [res, setRes] = useState(null);
  const go = async (e) => { e.preventDefault(); try { setRes(await get(`/countries/${slug}/at?date=${date}`)); } catch { setRes({ items: [], error: true }); } };
  return (
    <div>
      <form onSubmit={go} style="display:flex;gap:10px;flex-wrap:wrap;align-items:flex-end">
        <label class="hb-field"><span>{P.atLabel}</span><input type="date" value={date} onInput={(e) => setDate(e.currentTarget.value)} /></label>
        <button class="cy-btn" type="submit">{P.atGo}</button>
      </form>
      {res && (res.items.length ? <ul class="cy-list" style="margin-top:12px">{res.items.map((r) => (
        <li><span class="cy-list__m">{r.unknown ? P.atUnknown : r.at ? statusLabel(meta, r.kind, r.at) : P.atNotYet} · {C.kinds[r.kind]}</span>
          <span class="cy-list__t"><a href={recordHref(r.id)}>{r.title}</a></span></li>
      ))}</ul> : <p class="cy-line" style="margin-top:12px">{C.noVerified}</p>)}
      {res && <p class="hb-small hb-muted" style="margin:8px 0 0">{P.atNote}</p>}
    </div>
  );
}

/** Follow this country with the reader account (site/src/lib/account.js): it is added to the account's e-mail update.
 *  Signed-out readers get a link to sign in. No separate notification system exists here. */
function FollowCountry({ code, name }) {
  const [signed, setSigned] = useState(null);
  const [on, setOn] = useState(false);
  const [msg, setMsg] = useState('');
  const [done, setDone] = useState(false);   // the message confirms a completed follow (not an error)
  useEffect(() => {
    let live = true;
    const look = async () => {
      const s = isSignedIn();
      if (live) setSigned(s);
      if (!s) return;
      const r = await accountFetch('/follows');
      let following = r.ok && r.data.follows.some((f) => f.kind === 'country' && f.ref === code);
      // A follow that was asked for while signed out comes back from the sign-in as ?follow=<code> (lib/account.js
      // followSignInHref): complete it once, for this country only, say so, and take it out of the address.
      if (r.ok && pendingFollow(location.search).toUpperCase() === String(code).toUpperCase()) {
        try { history.replaceState(null, '', withoutPendingFollow(location)); } catch {}
        if (!following) {
          const p = await accountFetch('/follows', { method: 'POST', body: { kind: 'country', ref: code } });
          if (p.ok) following = true;
          if (live) setMsg(p.ok ? fill(P.followDone, { name }) : p.status === 409 ? P.followLimit : P.followFailed);
          if (live) setDone(p.ok);
        } else if (live) { setMsg(fill(P.followDone, { name })); setDone(true); }
      }
      if (live && r.ok) setOn(following);
    };
    look();
    const stop = onAccountChange(look);
    return () => { live = false; stop(); };
  }, [code]);
  if (signed === null) return null;
  if (!signed) return <a class="hb-btn" href={followSignInHref(location.pathname + location.search, code)} data-follow="signed-out">{fill(P.followSignIn, { name })}</a>;
  const toggle = async () => {
    const r = on ? await accountFetch(`/follows/country/${encodeURIComponent(code)}`, { method: 'DELETE' }) : await accountFetch('/follows', { method: 'POST', body: { kind: 'country', ref: code } });
    if (!r.ok) { setDone(false); setMsg(r.status === 409 ? P.followLimit : P.followFailed); return; }
    setMsg(''); setDone(false); setOn(!on);
  };
  return <><button type="button" class="hb-btn" aria-pressed={on} data-follow="signed-in" onClick={toggle}>{on ? `${P.followingAccount}: ${name}` : fill(P.followAccount, { name })}</button>{msg && <span class={done ? 'hb-small' : 'hb-small hb-no'} role="status" data-follow-msg={done ? 'done' : 'error'}>{msg}</span>}</>;
}

// ---------------------------------------------------------------- tables
const ST_GROUP = {
  legal: { announced: 'pre', under_consultation: 'pre', drafted: 'pre', introduced: 'pre', under_review: 'pre', adopted: 'adopted', published: 'adopted', in_force: 'applies', partially_applicable: 'applies', fully_applicable: 'applies', amended: 'applies', repealed: 'ended', withdrawn: 'ended', superseded: 'ended', expired: 'ended' },
  policy: { announced: 'pre', in_preparation: 'pre', under_consultation: 'pre', adopted: 'applies', being_implemented: 'applies', completed: 'ended', expired: 'ended', superseded: 'ended', withdrawn: 'ended' },
};
/** The recorded status in words, with a shape in front (filled: applies; half: adopted, not in force; hollow: proposal). */
const Stage = ({ r, meta }) => (r.status ? <span class={`cy-st cy-st--${(ST_GROUP[r.kind] ?? ST_GROUP.policy)[r.status] ?? 'other'}`}>{r.status_label ?? statusLabel(meta, r.kind, r.status)}</span> : <span class="cy-none">{N.notRecorded}</span>);
const DateCell = ({ label, v }) => (v ? <td class="d" data-th={label}><time datetime={v}>{fmtDate(v)}</time></td> : <td class="d z" data-th={label}><span class="cy-none">{N.notRecorded}</span></td>);
const Title = ({ r }) => (
  <th scope="row"><a href={recordHref(r.id)} data-record-field="title">{r.title}</a>
    {r.original_title && r.original_title !== r.title && <span class="cy-orig" lang={r.original_language || undefined}>{r.original_title}</span>}</th>
);
const Evidence = ({ r, meta }) => <td data-th={N.cols.evidence}><VerifyBadge meta={meta} outcome={r.verification_outcome} label={r.verification_label} /></td>;
const TypeCell = ({ r }) => <td class="t" data-th={N.cols.type}>{r.type_label}</td>;

const COLS = {
  inForce: [[N.cols.type, TypeCell], [N.cols.inForceSince, ({ r }) => <DateCell label={N.cols.inForceSince} v={r.in_force_on} />], [N.cols.adopted, ({ r }) => <DateCell label={N.cols.adopted} v={r.adopted_on} />], [N.cols.evidence, Evidence]],
  adopted: [[N.cols.type, TypeCell], [N.cols.stage, ({ r, meta }) => <td data-th={N.cols.stage}><Stage r={r} meta={meta} /></td>], [N.cols.adopted, ({ r }) => <DateCell label={N.cols.adopted} v={r.adopted_on ?? r.published_on} />], [N.cols.evidence, Evidence]],
  pipeline: [[N.cols.type, TypeCell], [N.cols.stage, ({ r, meta }) => <td data-th={N.cols.stage}><Stage r={r} meta={meta} /></td>], [N.cols.lastDate, ({ r }) => <DateCell label={N.cols.lastDate} v={r.last_date} />], [N.cols.evidence, Evidence]],
  guidance: [[N.cols.type, TypeCell], [N.cols.status, ({ r, meta }) => <td data-th={N.cols.status}><Stage r={r} meta={meta} /></td>], [N.cols.date, ({ r }) => <DateCell label={N.cols.date} v={r.last_date} />], [N.cols.evidence, Evidence]],
};

/** A dense table of records: ten rows, then "Show all (n)". On phones every row becomes a stack of "label: value" lines. */
function RecTable({ rows, cols, caption, meta, name }) {
  const [all, setAll] = useState(false);
  const shown = all ? rows : rows.slice(0, PAGE);
  return (
    <>
      <table class="cy-table cy-table--rec" data-table={name}>
        <caption class="visually-hidden">{caption}</caption>
        <thead><tr><th scope="col">{N.cols.instrument}</th>{cols.map(([l]) => <th scope="col">{l}</th>)}</tr></thead>
        <tbody>{shown.map((r) => <tr key={r.id} data-status={r.status}><Title r={r} />{cols.map(([, Cell]) => <Cell r={r} meta={meta} />)}</tr>)}</tbody>
      </table>
      {rows.length > PAGE && <p class="cy-tfoot" data-no-print>
        <button type="button" class="cy-btn" aria-expanded={all} onClick={() => setAll(!all)}>{all ? fill(N.showFewer, { n: PAGE }) : fill(N.showAll, { n: num(rows.length) })}</button>
        <span role="status">{fill(N.showing, { n: num(shown.length), m: num(rows.length) })}</span>
      </p>}
    </>
  );
}

const DATE_STEPS = ['announced_on', 'introduced_on', 'adopted_on', 'published_on', 'in_force_on', 'applicable_on'];
/** Chronology: only dates that are recorded on the instruments of this profile, newest first. */
const chronologyOf = (recs) => recs.flatMap((r) => DATE_STEPS.filter((k) => r[k]).map((k) => ({ date: r[k], step: k, r }))).sort((a, b) => String(b.date).localeCompare(String(a.date)));

function Chronology({ items }) {
  const [all, setAll] = useState(false);
  const shown = all ? items : items.slice(0, PAGE);
  return (
    <>
      <ol class="cy-chrono">{shown.map((x) => <li><time datetime={x.date}>{fmtDate(x.date)}</time><span class="s">{T.record.dates[x.step]}</span><a href={recordHref(x.r.id)}>{x.r.title}</a></li>)}</ol>
      {items.length > PAGE && <p class="cy-tfoot" data-no-print><button type="button" class="cy-btn" aria-expanded={all} onClick={() => setAll(!all)}>{all ? fill(N.showFewer, { n: PAGE }) : fill(N.showAll, { n: num(items.length) })}</button></p>}
    </>
  );
}

function SourceRow({ k }) {
  const good = ['supports', 'partly_supports'].includes(k.outcome), bad = ['contradicts', 'does_not_support'].includes(k.outcome);
  let host = k.url; try { host = new URL(k.url).hostname.replace(/^www\./, ''); } catch { /* keep the address */ }
  return (
    <li class="hb-src">
      <p class="hb-src__top"><span class={`hb-vf hb-vf--${good ? (k.outcome === 'supports' ? 'verified' : 'partial') : bad ? 'unresolved' : k.outcome === 'retrieved_not_assessed' ? 'none' : 'unresolved'}`}><i aria-hidden="true" /><span>{k.outcome_label}</span></span>
        <span>{V.checked} <time datetime={k.checked_at}>{fmtDate(k.checked_at)}</time></span>{k.tier_label && <span>{k.tier_label}</span>}</p>
      <p class="hb-src__url"><Ext href={k.final_url ?? k.url}>{host}</Ext>{k.record_title && <> — <a href={recordHref(k.record_id)}>{k.record_title}</a></>}</p>
      {k.quotes?.map((q) => <blockquote class="hb-quote"><span class="hb-quote__label">{V.quoteLabel}{q.field ? ` · ${T.record.facts[q.field] ?? T.record.dates[q.field] ?? q.field.replace(/_/g, ' ')}` : ''}</span>{q.quote}</blockquote>)}
    </li>
  );
}

/** The one panel shown when nothing at all is recorded for a jurisdiction. */
function EmptyState({ d }) {
  const E = N.empty, name = d.country.name, n = d.profile.official_sources, near = d.profile.neighbours;
  const subregion = d.country.subregion || d.country.region;
  return (
    <section class="cy-empty" data-empty-state aria-labelledby="cy-empty-h">
      <h2 class="cy-empty__t" id="cy-empty-h">{fill(E.title, { name })}</h2>
      <p class="cy-empty__n">{fill(E.notFinding, { name })}</p>
      <div class="cy-empty__grid">
        <div>
          <h3>{E.monitorTitle}</h3>
          <p data-sources-monitored={n}>{n > 0 ? fill(n === 1 ? E.sources1 : E.sources, { n: num(n), name }) : fill(E.sourcesNone, { name })}</p>
          {d.country.research_note && <p><strong>{P.researchNote}:</strong> {d.country.research_note}</p>}
          {!!d.findings.length && <><h3 style="margin-top:16px">{E.findingsTitle}</h3>{d.findings.map((f) => <p><strong>{C.yesNo[f.finding] ?? f.finding}.</strong> {f.note}{f.source_url && <> <Ext href={f.source_url}>{C.source}</Ext></>}</p>)}</>}
          <p><a href={`${HUB}/methodology/`}>{E.methodology} →</a></p>
        </div>
        <div>
          <h3>{fill(E.neighboursTitle, { subregion })}</h3>
          {near.length ? <ul class="cy-neigh">{near.map((c) => <li><a href={countryHref(c.slug)}><span>{c.flag && <span aria-hidden="true">{c.flag} </span>}{c.name}</span><span>{one(c.records, E.records, E.records1)}</span></a></li>)}</ul>
            : <p>{fill(E.neighboursNone, { subregion })}</p>}
          <p><a href={`${HUB}/countries/`}>{E.all} →</a></p>
        </div>
      </div>
    </section>
  );
}

export default function CountryProfile({ slug, initial = null, initialMeta = null }) {
  // initial / initialMeta: the profile and the labels taken at build time (static country pages, WP-5).
  const s = useApi(`/countries/${slug}`, initial);
  const meta = useMeta(initialMeta);
  const { w, toggle } = useWatch();
  const d = s.data;
  // A link to a folded section opens it.
  useEffect(() => {
    const openTarget = () => { const el = location.hash && document.getElementById(location.hash.slice(1)); if (el && el.tagName === 'DETAILS') { el.open = true; el.scrollIntoView(); } };
    if (d) openTarget();
    window.addEventListener('hashchange', openTarget);
    return () => window.removeEventListener('hashchange', openTarget);
  }, [d]);
  if (s.error === 404) return <p class="hb-empty">{P.notFound}</p>;
  if (!d) return <State s={s} />;

  const code = d.country.code, name = d.country.name;
  const pr = d.profile, sum = pr.summary, sec = d.sections, tot = d.totals, v = d.verification;
  const pinned = w.countries.some((c) => c.id === code);
  const isEu = d.country.groups?.some((g) => g.code === 'eu');
  const explorer = (page, extra = '') => `${HUB}/${page}/?country=${code}${extra}`;
  const nothing = !d.records && !d.institutions.length && !d.developments.length;
  const lead = sum.lead_institutions;
  const chrono = chronologyOf([...pr.in_force, ...pr.adopted, ...pr.pipeline, ...pr.guidance, ...pr.ended]);
  const primary = d.sources.checks.filter((k) => k.source_role === 'official' || k.source_tier === 1);
  const secondary = d.sources.checks.filter((k) => !primary.includes(k));
  const dataDate = sum.last_checked ?? d.lastVerified ?? d.features.updated_at;
  const debate = [...sec.consultation, ...sec.discussion];
  const hasMore = !!d.tracker.length || !!sec.enforcement.length || !!d.commitments.length || !!debate.length || !!sec.research.length || !!d.sectors.length || !!d.findings.length;

  const top = (
    <div class="cy-top">
      <p class="cy-meta" aria-label={N.metaLabel}>
        {flagOf(code) && <span class="cy-flag" aria-hidden="true">{flagOf(code)}</span>}
        <span>{d.country.groups.length ? d.country.groups.map((g) => g.name).join(' · ') : d.country.subregion || d.country.region}</span>
      </p>
      <div class="cy-actions" data-no-print role="group" aria-label={N.actionsLabel}>
        {featureOn('accounts') && <FollowCountry code={code} name={name} />}
        <button type="button" class="hb-btn" aria-pressed={pinned} onClick={() => toggle('countries', { id: code, name, slug: d.country.slug })}>{pinned ? `✓ ${P.pinned}` : P.pin}</button>
      </div>
      {featureOn('accounts') && <p class="cy-follownote" data-no-print>{P.followNote}</p>}
    </div>
  );

  if (nothing) return <div class="cy">{top}<EmptyState d={d} />{featureOn('accounts') && <p class="cy-follownote cy-follownote--end" data-no-print>{P.followNote}</p>}</div>;

  return (
    <div class="cy">
      {top}

      <ul class="cy-band" data-band aria-label={fill(N.summaryLabel, { name })}>
        <li><a class="cy-cell" href="#in-force">
          <span class="cy-cell__l">{N.band.inForce}</span>
          <span class="cy-cell__n" data-count="in_force">{num(sum.in_force)}</span>
          <span class="cy-cell__s">{isEu && sum.eu_regulations > 0 ? one(sum.eu_regulations, N.band.inForceEu, N.band.inForceEu1) : sum.adopted_not_in_force > 0 ? fill(N.band.adoptedSub, { n: num(sum.adopted_not_in_force) }) : N.band.inForceSub}</span>
        </a></li>
        <li><a class="cy-cell" href="#pipeline">
          <span class="cy-cell__l">{N.band.pipeline}</span>
          <span class="cy-cell__n" data-count="pipeline">{num(sum.pipeline)}</span>
          <span class="cy-cell__s">{N.band.pipelineSub}</span>
        </a></li>
        <li><a class="cy-cell" href="#guidance" data-cell="strategy">
          <span class="cy-cell__l">{N.band.strategy}</span>
          {sum.strategy ? <><span class="cy-cell__t">{sum.strategy.title}</span><span class="cy-cell__s"><b>{sum.strategy.status_label ?? N.notRecorded}</b> · {sum.strategy.type_label}{sum.strategies > 1 ? ` · ${fill(N.band.strategyMore, { n: num(sum.strategies) })}` : ''}</span></>
            : <span class="cy-cell__t cy-cell__t--none">{N.band.noneRecorded}</span>}
        </a></li>
        <li><a class="cy-cell" href="#institutions" data-cell="lead">
          <span class="cy-cell__l">{lead.basis === 'designated' ? (lead.total === 1 ? N.band.lead : N.band.leads) : lead.total ? N.band.recordedBodies : N.band.leads}</span>
          {lead.items.length ? <><span class="cy-cell__t">{lead.items.slice(0, 2).map((i) => i.name).join(' · ')}</span>{lead.total > 2 && <span class="cy-cell__s">{fill(N.band.leadMore, { n: num(lead.total - 2) })}</span>}</>
            : <span class="cy-cell__t cy-cell__t--none">{N.band.noneRecorded}</span>}
        </a></li>
        <li><a class="cy-cell" href="#evidence">
          <span class="cy-cell__l">{N.band.lastChecked}</span>
          {sum.last_checked ? <><span class="cy-cell__d"><time datetime={sum.last_checked}>{fmtDate(sum.last_checked)}</time></span><span class="cy-cell__s">{N.band.lastCheckedSub}</span></>
            : <span class="cy-cell__t cy-cell__t--none">{N.band.lastCheckedNone}</span>}
        </a></li>
      </ul>

      <section class="cy-panel" id="in-force" aria-labelledby="in-force-h">
        <h2 class="hd-h" id="in-force-h">{N.inForce.title} <span class="cy-n">{num(sum.in_force)}</span></h2>
        <p class="hd-note">{fill(N.inForce.note, { name })}</p>
        {pr.in_force.length ? <RecTable name="in_force" rows={pr.in_force} cols={COLS.inForce} caption={N.inForce.title} meta={meta} /> : <p class="cy-line" data-none="in_force">{fill(N.inForce.empty, { name })}</p>}
        {isEu && <div class="cy-eu" data-eu-note>
          <h3>{fill(N.inForce.euTitle, { name })}</h3>
          <p>{fill(N.inForce.euText, { name })} {sum.eu_in_force > 0 && <>{one(sum.eu_in_force, N.inForce.euCount, N.inForce.euCount1)} </>}<a href={countryHref('european-union')}>{N.inForce.euLink} →</a></p>
          {!!pr.eu_in_force.length && <details class="cy-details"><summary>{fill(N.inForce.euShow, { n: num(pr.eu_in_force.length) })}</summary>
            <div class="cy-details__body"><RecTable name="eu_in_force" rows={pr.eu_in_force} cols={COLS.inForce} caption={fill(N.inForce.euCaption, { name })} meta={meta} /></div></details>}
          {!!sec.euNational?.length && <details class="cy-details"><summary>{fill(P.sections.euNational, { name })} ({sec.euNational.length})</summary>
            <div class="cy-details__body"><p style="margin-bottom:8px">{fill(P.euNationalNote, { name })}</p><ul class="cy-list">{sec.euNational.map((r) => <li><span class="cy-list__t"><a href={recordHref(r.id)}>{r.title}</a></span><span class="cy-list__m">{r.type_label}{r.status_label ? ` · ${r.status_label}` : ''}</span></li>)}</ul></div></details>}
        </div>}
        {!!pr.adopted.length && <>
          <h3 class="cy-sub" id="adopted">{N.inForce.adoptedTitle} <span class="cy-n">{num(pr.adopted.length)}</span></h3>
          <p class="hd-note">{N.inForce.adoptedNote}</p>
          <RecTable name="adopted" rows={pr.adopted} cols={COLS.adopted} caption={N.inForce.adoptedTitle} meta={meta} />
        </>}
        {!!pr.ended.length && <details class="cy-details" style="margin-top:10px"><summary>{fill(N.inForce.endedTitle, { n: num(pr.ended.length) })}</summary>
          <div class="cy-details__body"><RecTable name="ended" rows={pr.ended} cols={COLS.adopted} caption={fill(N.inForce.endedTitle, { n: num(pr.ended.length) })} meta={meta} /></div></details>}
      </section>

      <section class="cy-panel" id="pipeline" aria-labelledby="pipeline-h">
        <h2 class="hd-h" id="pipeline-h">{N.pipeline.title} <span class="cy-n">{num(sum.pipeline)}</span></h2>
        {pr.pipeline.length ? <><p class="hd-note">{N.pipeline.note}</p><RecTable name="pipeline" rows={pr.pipeline} cols={COLS.pipeline} caption={N.pipeline.title} meta={meta} /></> : <p class="cy-line" data-none="pipeline">{fill(N.pipeline.empty, { name })}</p>}
      </section>

      <section class="cy-panel" id="guidance" aria-labelledby="guidance-h">
        <h2 class="hd-h" id="guidance-h">{N.guidance.title} <span class="cy-n">{num(sum.guidance)}</span></h2>
        {pr.guidance.length ? <><p class="hd-note">{N.guidance.note}</p><RecTable name="guidance" rows={pr.guidance} cols={COLS.guidance} caption={N.guidance.title} meta={meta} /></> : <p class="cy-line" data-none="guidance">{fill(N.guidance.empty, { name })}</p>}
      </section>

      <div class="cy-row">
        <section class="cy-panel" id="institutions" aria-labelledby="institutions-h">
          <h2 class="hd-h" id="institutions-h">{N.institutions.title} <span class="cy-n">{num(d.institutions.length)}</span></h2>
          {d.institutions.length ? <ul class="cy-list">{d.institutions.map((i) => (
            <li><span class="cy-list__t"><a href={`${HUB}/institution/?id=${i.id}`}>{i.name}</a></span>
              <span class="cy-list__m">{meta?.institutionTypes?.[i.type] ?? i.type.replace(/_/g, ' ')}{i.roles.length ? ` · ${i.roles.map((r) => P.roles[r] ?? r).join(', ')}` : ''}{i.established_on ? ` · ${fmtDate(i.established_on)}` : ''}{i.website && <> · <Ext href={i.website}>{P.website}</Ext></>}</span>
              <VerifyBadge meta={meta} outcome={i.verification_outcome} label={i.verification_label} /></li>
          ))}</ul> : <p class="cy-line" data-none="institutions">{fill(N.institutions.empty, { name })}</p>}
          <p class="cy-more"><a href={`${HUB}/institutions/?country=${code}`}>{N.institutions.all} →</a></p>
        </section>
        <section class="cy-panel" id="developments" aria-labelledby="developments-h">
          <h2 class="hd-h" id="developments-h">{N.developments.title} <span class="cy-n">{num(tot.developments)}</span></h2>
          {d.developments.length ? <ul class="hd-news">{d.developments.slice(0, 6).map((x) => (
            <li><span class="hd-news__m"><span>{x.event_on ? fmtDate(x.event_on) : fill(N.developments.recorded, { date: fmtDate(x.published_on) })}</span><span>{meta?.developmentCategories?.[x.category] ?? x.category?.replace(/_/g, ' ')}</span></span>
              {x.record_id ? <a href={recordHref(x.record_id)} data-record-field="title">{x.headline}</a> : x.source_url ? <a href={x.source_url} data-record-field="title">{x.headline}</a> : <span style="display:block;margin-top:4px;font-weight:700;font-size:0.875rem" data-record-field="title">{x.headline}</span>}</li>
          ))}</ul> : <p class="cy-line" data-none="developments">{fill(N.developments.empty, { name })}</p>}
          {tot.developments > 0 && <p class="cy-more"><a href={`${HUB}/developments/?country=${code}&all=1`}>{fill(P.allDevelopments, { n: num(tot.developments) })} →</a></p>}
        </section>
      </div>

      <section class="cy-panel" id="chronology" aria-labelledby="chronology-h">
        <h2 class="hd-h" id="chronology-h">{N.chronology.title}</h2>
        {chrono.length ? <><p class="hd-note">{N.chronology.note}</p><Chronology items={chrono} /></> : <p class="cy-line">{N.chronology.empty}</p>}
        {d.records > 0 && <details class="cy-details" style="margin-top:8px"><summary>{N.chronology.atOpen}</summary><div class="cy-details__body"><AtDate slug={slug} meta={meta} /></div></details>}
      </section>

      {(hasMore || d.briefing) && <section class="cy-panel" id="more" aria-labelledby="more-h">
        <h2 class="hd-h" id="more-h">{P.sections.more}</h2>
        {d.briefing && <details class="cy-details hb-block-ai"><summary>{d.briefing.title || P.briefing} <span class="hb-label-ai">{V.aiAssisted}</span></summary><div class="cy-details__body">
          <p class="hb-small hb-muted" style="margin:0 0 10px">{fill(P.briefingNote, { date: fmtDate(d.briefing.data_cutoff) })}</p>
          {d.briefing.content.sections.map((x) => <div><h3 class="hb-h3" style="font-size:0.90625rem;margin-top:10px">{x.heading}</h3>{x.paragraphs.map((p) => {
            const src = (id) => d.briefing.content.sources.find((y) => y.id === id);
            return <p style="font-size:0.90625rem;line-height:1.6;margin:0 0 8px">{p.text} {p.cites.map((c) => { const r = src(c); return r?.record_id ? <a class="hb-cite" href={recordHref(r.record_id)} title={r.title}>[{c}]</a> : <span class="hb-cite">[{c}]</span>; })}</p>;
          })}</div>)}
        </div></details>}
        {(!!d.tracker.length || !!sec.enforcement.length) && <details class="cy-details" id="implementation"><summary>{N.more.implementation} ({d.tracker.length + tot.enforcement})</summary><div class="cy-details__body">
          <p class="hd-note">{P.implementationNote}</p>
          {!!d.tracker.length && <table class="cy-table">
            <caption class="visually-hidden">{P.sections.implementation}</caption>
            <thead><tr><th scope="col">{P.tracker.instrument}</th><th scope="col">{P.tracker.status}</th><th scope="col">{P.tracker.state}</th><th scope="col">{P.tracker.evidence}</th></tr></thead>
            <tbody>{d.tracker.map((t) => { const ev = d.implementation.find((x) => x.id === t.id); return (
              <tr><th scope="row"><a href={recordHref(t.id)} data-record-field="title">{t.title}</a><span class="cy-orig">{t.type_label}</span></th>
                <td data-th={P.tracker.status}><StatusBadge meta={meta} kind={t.kind} status={t.status} /></td>
                <td data-th={P.tracker.state}><ImplBadge meta={meta} state={t.implementation_state} /></td>
                <td data-th={P.tracker.evidence} class="hb-small"><div>{ev && (ev.milestones.length || ev.updates.length) ? <>{ev.milestones.map((m) => <div><time datetime={m.due_on}>{fmtDate(m.due_on)}</time> — {m.title} ({T.implementation.status[m.status] ?? m.status})</div>)}{ev.updates.map((u) => <div>{u.happened_on ? <><time datetime={u.happened_on}>{fmtDate(u.happened_on)}</time> — </> : null}{u.title}</div>)}</> : t.implementation_state === 'not_assessed' ? <span class="hb-muted">{P.tracker.none}</span> : <a href={recordHref(t.id)}>{P.tracker.seeRecord}</a>}</div></td></tr>); })}</tbody>
          </table>}
          {!!sec.enforcement.length && <><h3 class="cy-sub">{P.sections.enforcement}</h3><ul class="cy-list">{sec.enforcement.map((r) => <li><span class="cy-list__t"><a href={recordHref(r.id)}>{r.title}</a></span><span class="cy-list__m">{r.type_label}{r.status_label ? ` · ${r.status_label}` : ''}</span></li>)}</ul>
            {tot.enforcement > sec.enforcement.length && <p class="cy-more"><a href={explorer('regulations', '&kind=enforcement,court')}>{fill(P.allInExplorer, { n: tot.enforcement })} →</a></p>}</>}
        </div></details>}
        {!!d.commitments.length && <details class="cy-details"><summary>{N.more.international} ({d.commitments.length})</summary><div class="cy-details__body">
          <table class="cy-table"><thead><tr><th scope="col">{P.framework}</th><th scope="col">{P.role}</th><th scope="col">{T.lists.filters.status}</th><th scope="col">{P.signed}</th><th scope="col">{P.ratified}</th><th scope="col">{C.source}</th></tr></thead>
            <tbody>{d.commitments.map((c) => <tr><th scope="row">{c.agreement_id ? <a href={recordHref(c.agreement_id)}>{c.framework}</a> : c.framework}</th><td data-th={P.role}>{c.role}</td><td data-th={T.lists.filters.status}>{c.status.replace(/_/g, ' ')}</td><DateCell label={P.signed} v={c.signed_on} /><DateCell label={P.ratified} v={c.ratified_on} /><td data-th={C.source} class={c.source_url ? '' : 'z'}>{c.source_url ? <Ext href={c.source_url}>{C.source}</Ext> : ''}</td></tr>)}</tbody></table>
        </div></details>}
        {!!debate.length && <details class="cy-details"><summary>{N.more.discussion} ({debate.length})</summary><div class="cy-details__body">
          <p class="hd-note">{P.discussionNote}</p>
          <ul class="cy-list">{debate.map((r) => (
            <li><span class="cy-list__m">{r.kind === 'consultation' ? C.kinds.consultation : C.positionTypes[r.position_type] ?? C.positionTypes.stakeholder} · {r.type_label}{r.speaker ? ` · ${r.speaker}` : ''}</span>
              <span class="cy-list__t"><a href={recordHref(r.id)}>{r.title}</a></span>
              <VerifyBadge meta={meta} outcome={r.verification_outcome} label={r.verification_label} /></li>
          ))}</ul></div></details>}
        {!!d.sectors.length && <details class="cy-details"><summary>{N.more.sectors} ({d.sectors.length})</summary><div class="cy-details__body">{d.sectors.map((x) => <a class="hb-tag" href={`${HUB}/sector/?code=${x}`}>{meta?.sectors?.find((y) => y.code === x)?.name ?? x.replace(/_/g, ' ')}</a>)}</div></details>}
        {!!d.findings.length && <details class="cy-details"><summary>{N.more.findings} ({d.findings.length})</summary><div class="cy-details__body"><p class="hd-note">{P.findingsNote}</p>
          <dl class="hb-kv">{d.findings.map((f) => <><dt>{meta?.dimensions?.[f.dimension] ?? f.dimension}</dt><dd><strong>{C.yesNo[f.finding]}</strong>{f.note ? ` — ${f.note}` : ''}{f.source_url && <> · <Ext href={f.source_url}>{C.source}</Ext></>}</dd></>)}</dl></div></details>}
      </section>}

      {featureOn('aiWriting') && !!d.news?.length && <section class="cy-panel" id="news" aria-labelledby="news-h">
        <h2 class="hd-h" id="news-h">{P.news}</h2>
        <p class="hd-note">{brandify(fill(P.newsNote, { name }))}</p>
        <ul class="hd-news">{d.news.map((n) => <li><span class="hd-news__m"><span><time datetime={n.published_at}>{longDate(n.published_at)}</time></span>{n.category && <span>{categoryName(n.category)}</span>}</span><a href={articleHref(n.slug)}>{n.headline}</a></li>)}</ul>
      </section>}

      <section class="cy-panel" id="evidence" aria-labelledby="evidence-h">
        <h2 class="hd-h" id="evidence-h">{N.evidence.title}</h2>
        <p class="hd-note">{fill(N.evidence.note, { name })}</p>
        {v.total > 0 && <>
          <p class="cy-statement" data-coverage>{fill(N.evidence.statement, { x: num(v.verified), y: num(v.total) })}</p>
          <VerifyBreakdown items={v.by_outcome} total={v.total} />
        </>}
        <p class="cy-line" style="margin-top:12px" data-sources-monitored={pr.official_sources}>{pr.official_sources > 0 ? fill(pr.official_sources === 1 ? N.evidence.sourcesMonitored1 : N.evidence.sourcesMonitored, { n: num(pr.official_sources), name }) : fill(N.evidence.sourcesNone, { name })}</p>
        {d.country.research_note && <p class="cy-line" style="margin-top:8px"><strong>{P.researchNote}:</strong> {d.country.research_note}</p>}
        <MonitoringLine monitoring={d.monitoring} lastVerified={v.last_at} />
        <VerifyLegend meta={meta} impl />
      </section>

      <details class="cy-panel cy-fold" id="sources">
        <summary><h2 class="hd-h" id="sources-h">{N.sources.title}</h2><span class="cy-fold__s">{fill(N.sources.summary, { checks: num(d.sources.checks.length), listed: num(d.sources.listedTotal) })}</span></summary>
        <div class="cy-fold__body">
          <p class="hd-note">{P.sourcesNote}</p>
          <h3 class="cy-sub" style="margin-top:0">{N.sources.primary} <span class="cy-n">{primary.length}</span></h3>
          {primary.length ? <ul class="hb-srcs">{primary.map((k) => <SourceRow k={k} />)}</ul> : <p class="cy-line">{P.sources.nonePrimary}</p>}
          <h3 class="cy-sub">{N.sources.secondary} <span class="cy-n">{secondary.length}</span></h3>
          {secondary.length ? <ul class="hb-srcs">{secondary.map((k) => <SourceRow k={k} />)}</ul> : <p class="cy-line">{P.sources.noneSecondary}</p>}
          <details class="cy-details" style="margin-top:12px">
            <summary>{fill(P.sources.listed, { n: num(d.sources.listedTotal) })}</summary>
            <div class="cy-details__body">
              <p class="hb-small hb-muted" style="margin:0 0 10px">{P.sources.listedNote}</p>
              {d.sources.listed.length ? <ul class="hb-plain">{d.sources.listed.map((e) => <li><Ext href={e.url}>{e.publisher || e.url}</Ext>{e.grade ? ` · ${meta?.grades?.[e.grade]?.label ?? e.grade}` : ''}{e.retrieved_at ? ` · ${V.retrieved} ${fmtDate(e.retrieved_at)}` : ''}</li>)}</ul> : <p class="cy-line">{P.sources.noneListed}</p>}
              {d.sources.listedTotal > d.sources.listed.length && <p class="hb-small hb-muted">{fill(P.sources.listedMore, { n: d.sources.listed.length, m: d.sources.listedTotal })}</p>}
            </div>
          </details>
        </div>
      </details>

      {d.records > 0 && <section class="cy-panel" id="cite" aria-labelledby="cite-h">
        <h2 class="hd-h" id="cite-h">{N.cite.title}</h2>
        <div class="cy-cite">
          <div>
            <p class="hd-cite__l">{N.cite.label}</p>
            <p class="hd-cite" data-cite>{brandify(fill(N.cite.text, { name, year: String(dataDate ?? '').slice(0, 4) || String(new Date().getUTCFullYear()), date: fmtDate(String(dataDate ?? '').slice(0, 10)), slug: d.country.slug }))}</p>
          </div>
          <div>
            <p class="cy-line">{fill(N.cite.downloadNote, { name })}</p>
            <p class="cy-cite__a"><DownloadLink class="cy-btn cy-btn--solid" data-download href={apiUrl(`/export.csv?country=${code}`)}>{N.cite.download}</DownloadLink><a class="cy-btn" href={`${HUB}/methodology/`}>{N.cite.methodology}</a></p>
          </div>
        </div>
      </section>}
      {featureOn('accounts') && <p class="cy-follownote cy-follownote--end" data-no-print>{P.followNote}</p>}
    </div>
  );
}

export function ImplementationRows({ items, showCountry }) {
  const I = T.implementation;
  return (
    <ul class="hb-recs">{items.map((r) => (
      <li class="hb-rec">
        <div class="hb-rec__top"><span class="hb-status hb-status--applies">{r.status.replace(/_/g, ' ')}</span>{showCountry && r.country_name && <span>{flagOf(r.country)} {r.country_name}</span>}</div>
        <h3 class="hb-rec__title"><a href={recordHref(r.id)} data-record-field="title">{r.title}</a></h3>
        <p class="hb-rec__meta">{['adopted_on', 'published_on', 'in_force_on', 'applicable_on'].filter((k) => r[k]).map((k) => <span>{T.record.dates[k]} {fmtDate(r[k])}</span>)}</p>
        <p class="hb-rec__meta"><span>{r.summary.met} {I.met}</span><span>{r.summary.scheduled} {I.scheduled}</span><span>{r.summary.delayed} {I.delayed}</span><span class={r.summary.unconfirmed ? 'hb-no' : ''}>{r.summary.unconfirmed} {I.unconfirmed}</span><span>{r.updates.length} {I.updates}</span><span>{r.enforcement} {I.enforcement}</span></p>
        {!!r.milestones.length && <ul style="margin:8px 0 0;padding-left:18px;font-size:0.84375rem;line-height:1.6">{r.milestones.map((m) => <li><time datetime={m.due_on}>{fmtDate(m.due_on)}</time> — {m.title} <span class="hb-muted">({T.implementation.status[m.status] ?? m.status})</span></li>)}</ul>}
        {!!r.gaps.length && <p class="hb-small hb-no" style="margin:6px 0 0">{r.gaps.join(' · ')}</p>}
      </li>
    ))}</ul>
  );
}
