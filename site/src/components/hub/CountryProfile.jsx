// A country's intelligence profile (/v1/intel/countries/:slug). The page shell is static per country; the data loads here.
import { useEffect, useState } from 'preact/hooks';
import { T, HUB, useApi, useMeta, useSmall, get, fill, num, fmtDate, recordHref, useWatch, flagOf, statusLabel, outcomeGroup } from './lib.js';
import { State, RecordRow, StatusBadge, Ext, VerifyBadge, VerifyLegend, VerifyBreakdown, ImplBadge, MonitoringLine, Fold } from './ui.jsx';
import { isSignedIn, accountFetch, onAccountChange } from '../../lib/account.js';
import { Timeline } from './Developments.jsx';
import { articleHref, categoryName, longDate } from '../../lib/news.js';

const P = T.profile, C = T.common, V = T.verify;

/** Empty state: a recorded finding if there is one, else "no verified information yet" — never "no regulation". */
function Empty({ finding, findings }) {
  const f = finding ? findings?.[finding] : null;
  return <p class="hb-empty">{f ? <><strong>{C.yesNo[f.finding] ?? f.finding}.</strong> {f.note}{f.source_url && <> <Ext href={f.source_url}>{C.source}</Ext></>}</> : <><strong>{C.noVerified}.</strong> {C.noVerifiedNote}</>}</p>;
}

function AtDate({ slug, meta }) {
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [res, setRes] = useState(null);
  const go = async (e) => { e.preventDefault(); try { setRes(await get(`/countries/${slug}/at?date=${date}`)); } catch { setRes({ items: [], error: true }); } };
  return (
    <div class="hb-card" style="margin-top:16px">
      <h3 class="hb-h3">{P.atTitle}</h3>
      <form onSubmit={go} style="display:flex;gap:10px;flex-wrap:wrap;align-items:flex-end">
        <label class="hb-field"><span>{P.atLabel}</span><input type="date" value={date} onInput={(e) => setDate(e.currentTarget.value)} /></label>
        <button class="hb-btn" type="submit">{P.atGo}</button>
      </form>
      {res && (res.items.length ? <ul class="hb-recs" style="margin-top:12px">{res.items.map((r) => (
        <li class="hb-rec"><div class="hb-rec__top">{r.unknown ? <span class="hb-status hb-status--other">{P.atUnknown}</span> : r.at ? <StatusBadge meta={meta} kind={r.kind} status={r.at} /> : <span class="hb-status hb-status--other">{P.atNotYet}</span>}
          <span>{C.kinds[r.kind]}</span></div><p class="hb-rec__title" style="font-size:15px"><a href={recordHref(r.id)}>{r.title}</a></p></li>
      ))}</ul> : <p class="hb-empty" style="margin-top:12px">{C.noVerified}</p>)}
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
  useEffect(() => {
    let live = true;
    const look = async () => {
      const s = isSignedIn();
      if (live) setSigned(s);
      if (!s) return;
      const r = await accountFetch('/follows');
      if (live && r.ok) setOn(r.data.follows.some((f) => f.kind === 'country' && f.ref === code));
    };
    look();
    const stop = onAccountChange(look);
    return () => { live = false; stop(); };
  }, [code]);
  if (signed === null) return null;
  if (!signed) return <a class="hb-btn" href="/auth/" data-follow="signed-out">{fill(P.followSignIn, { name })}</a>;
  const toggle = async () => {
    const r = on ? await accountFetch(`/follows/country/${encodeURIComponent(code)}`, { method: 'DELETE' }) : await accountFetch('/follows', { method: 'POST', body: { kind: 'country', ref: code } });
    if (!r.ok) { setMsg(r.status === 409 ? P.followLimit : P.followFailed); return; }
    setMsg(''); setOn(!on);
  };
  return <><button type="button" class="hb-btn" aria-pressed={on} data-follow="signed-in" onClick={toggle}>{on ? `${P.followingAccount}: ${name}` : fill(P.followAccount, { name })}</button>{msg && <span class="hb-small hb-no" role="status">{msg}</span>}</>;
}

/** One instrument as a card: type, precise legal status, the dates that are recorded, and the verification outcome in words. */
function Instruments({ items, total, meta, more, showCountry = false }) {
  return (
    <>
      <ul class="hb-recs">{items.map((r) => <RecordRow r={r} meta={meta} showCountry={showCountry} />)}</ul>
      {total > items.length && <p class="hb-more"><a href={more}>{fill(P.allInExplorer, { n: total })} →</a></p>}
    </>
  );
}

const DATE_STEPS = ['announced_on', 'introduced_on', 'adopted_on', 'published_on', 'in_force_on', 'applicable_on'];
/** Chronology: only dates that are recorded on the instruments shown on this page, oldest first. */
function chronologyOf(recs) {
  const seen = new Set();
  return recs.filter((r) => !seen.has(r.id) && seen.add(r.id)).flatMap((r) => DATE_STEPS.filter((k) => r[k]).map((k) => ({ date: r[k], step: k, r }))).sort((a, b) => String(a.date).localeCompare(String(b.date)));
}

function SourceRow({ k, meta }) {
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

export default function CountryProfile({ slug }) {
  const s = useApi(`/countries/${slug}`);
  const meta = useMeta();
  const small = useSmall();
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
  const findings = d ? Object.fromEntries(d.findings.map((f) => [f.dimension, f])) : {};
  const pinned = d && w.countries.some((c) => c.id === d.country.code);
  const sec = d?.sections ?? {}, tot = d?.totals ?? {};
  const code = d?.country.code;
  const explorer = (page, extra = '') => `${HUB}/${page}/?country=${code}${extra}`;
  const isEu = d?.country.groups?.some((g) => g.code === 'eu');
  const chrono = d ? chronologyOf([...sec.legal, ...sec.strategy, ...sec.policy]) : [];
  const primary = d ? d.sources.checks.filter((k) => k.source_role === 'official' || k.source_tier === 1) : [];
  const secondary = d ? d.sources.checks.filter((k) => !primary.includes(k)) : [];
  const v = d?.verification;
  const toc = d ? [['strategy', P.sections.strategy], ['legal', P.sections.legal], ['institutions', P.sections.institutions], ['implementation', P.sections.implementation], ['chronology', P.sections.chronology], ['sources', P.sections.sources], ['developments', P.sections.developments], ['more', P.sections.more]] : [];
  return (
    <State s={s}>
      {d && <>
        <section class="hb-section hb-card" id="overview" aria-labelledby="overview-h">
          <div class="hb-prof-head">
            {flagOf(code) && <span class="hb-flag" aria-hidden="true">{flagOf(code)}</span>}
            <div style="flex:1;min-width:220px">
              <h2 class="hb-h2" id="overview-h">{P.overviewTitle}</h2>
              <p class="hb-sub" style="margin:0">{d.country.subregion}, {d.country.region}{!!d.country.groups.length && <> · {d.country.groups.map((g) => g.name).join(' · ')}</>}</p>
            </div>
            <div class="hb-prof-actions" data-no-print>
              <FollowCountry code={code} name={d.country.name} />
              <button type="button" class="hb-btn hb-btn--ghost" aria-pressed={pinned} onClick={() => toggle('countries', { id: code, name: d.country.name, slug: d.country.slug })}>{pinned ? `✓ ${P.pinned}` : P.pin}</button>
            </div>
          </div>
          <p class="hb-small hb-muted" style="margin:8px 0 0">{P.followNote}</p>

          {!d.records && <p class="hb-empty" data-empty style="margin-top:16px"><strong>{V.noRecordsYet}</strong> {C.noVerifiedNote}</p>}
          <dl class="hb-strip" data-strip>
            <div><dt>{P.strip.legal}</dt><dd>{num(tot.legal)}</dd></div>
            <div><dt>{P.strip.strategy}</dt><dd>{num(tot.strategy)}</dd></div>
            <div><dt>{P.strip.policy}</dt><dd>{num(tot.policy - tot.strategy)}</dd></div>
            <div><dt>{P.strip.institutions}</dt><dd>{num(d.institutions.length)}</dd></div>
            <div class="hb-strip__wide"><dt>{P.strip.verified}</dt><dd data-coverage>{fill(P.strip.verifiedValue, { x: num(v.verified), y: num(v.total) })}</dd></div>
          </dl>
          {v.total > 0 && <VerifyBreakdown items={v.by_outcome} total={v.total} />}
          <MonitoringLine monitoring={d.monitoring} lastVerified={v.last_at} />
          <VerifyLegend meta={meta} impl />
          {d.features.eu_law && <p class="hb-note" style="margin-top:14px">{fill(P.euNote, { name: d.country.name })}</p>}
          {d.country.research_note && <p class="hb-note" style="margin-top:14px"><strong>{P.researchNote}:</strong> {d.country.research_note}</p>}
          {d.briefing && <details class="hb-card hb-block-ai" style="margin-top:18px">
            <summary class="hb-h3" style="cursor:pointer">{d.briefing.title || P.briefing} <span class="hb-label-ai">{V.aiAssisted}</span></summary>
            <p class="hb-small hb-muted" style="margin:10px 0">{fill(P.briefingNote, { date: fmtDate(d.briefing.data_cutoff) })}</p>
            {d.briefing.content.sections.map((x) => <div><h3 class="hb-h3" style="font-size:14.5px;margin-top:10px">{x.heading}</h3>{x.paragraphs.map((p) => {
              const src = (id) => d.briefing.content.sources.find((y) => y.id === id);
              return <p style="font-size:14.5px;line-height:1.6;margin:0 0 8px">{p.text} {p.cites.map((c) => { const r = src(c); return r?.record_id ? <a class="hb-cite" href={recordHref(r.record_id)} title={r.title}>[{c}]</a> : <span class="hb-cite">[{c}]</span>; })}</p>;
            })}</div>)}
          </details>}
        </section>

        <nav aria-label={P.tocLabel}><ul class="hb-toc">{toc.map(([id, l]) => <li><a href={`#${id}`}>{l}</a></li>)}</ul></nav>

        <Fold id="strategy" title={P.sections.strategy} count={tot.strategy} small={small} keep>
          {sec.strategy.length ? <Instruments items={sec.strategy} total={tot.strategy} meta={meta} more={explorer('policies', '&subtype=national_ai_strategy')} /> : <Empty finding="strategy" findings={findings} />}
        </Fold>

        <Fold id="legal" title={P.sections.legal} count={tot.legal} small={small} note={P.legalNote}>
          {sec.legal.length ? <Instruments items={sec.legal} total={tot.legal} meta={meta} more={explorer('regulations')} /> : <Empty finding="ai_law" findings={findings} />}
          {!!sec.eu?.length && <><h3 class="hb-h3" style="margin-top:22px">{P.sections.eu}</h3><Instruments items={sec.eu} total={sec.eu.length} meta={meta} showCountry /></>}
          {isEu && <><h3 class="hb-h3" style="margin-top:22px">{fill(P.sections.euNational, { name: d.country.name })}</h3><p class="hb-sub">{fill(P.euNationalNote, { name: d.country.name })}</p>
            {sec.euNational?.length ? <Instruments items={sec.euNational} total={sec.euNational.length} meta={meta} /> : <p class="hb-muted">{fill(P.euNationalEmpty, { name: d.country.name })}</p>}</>}
          {!!sec.policy.length && <><h3 class="hb-h3" style="margin-top:22px">{P.sections.policy}</h3><Instruments items={sec.policy} total={tot.policy - tot.strategy} meta={meta} more={explorer('policies')} /></>}
        </Fold>

        <Fold id="institutions" title={P.sections.institutions} count={d.institutions.length} small={small}>
          {d.institutions.length ? <div class="hb-grid hb-grid--2">{d.institutions.map((i) => (
            <div class="hb-card"><h3 class="hb-h3"><a href={`${HUB}/institution/?id=${i.id}`}>{i.name}</a></h3>{i.original_name && <p class="hb-rec__orig">{i.original_name}</p>}
              <p class="hb-small hb-muted" style="margin:4px 0 8px">{meta?.institutionTypes?.[i.type] ?? i.type}{i.established_on ? ` · ${fmtDate(i.established_on)}` : ''}</p>
              <p class="hb-small" style="margin:0 0 6px"><strong>{P.rolesLabel}:</strong> {i.roles.length ? i.roles.map((r) => P.roles[r] ?? r).join(', ') : P.rolesNone}</p>
              {i.mandate && <p style="font-size:14px;line-height:1.55;margin:0 0 6px">{i.mandate}</p>}
              <p class="hb-small" style="margin:0 0 8px">{P.powers}: {C.yesNo[i.supervisory_powers]} · {P.enforcementPowers}: {C.yesNo[i.enforcement_powers]}{i.website && <> · <Ext href={i.website}>{P.website}</Ext></>}</p>
              <VerifyBadge meta={meta} outcome={i.verification_outcome} at={i.verification_at} /></div>
          ))}</div> : <Empty finding="institution" findings={findings} />}
        </Fold>

        <Fold id="implementation" title={P.sections.implementation} small={small} note={P.implementationNote}>
          {d.tracker.length ? <div class="hb-table-wrap"><table class="hb-table hb-table--stack">
            <caption class="visually-hidden">{P.sections.implementation}</caption>
            <thead><tr><th scope="col">{P.tracker.instrument}</th><th scope="col">{P.tracker.status}</th><th scope="col">{P.tracker.state}</th><th scope="col">{P.tracker.evidence}</th></tr></thead>
            <tbody>{d.tracker.map((t) => { const ev = d.implementation.find((x) => x.id === t.id); return (
              <tr><th scope="row"><a href={recordHref(t.id)}>{t.title}</a><div class="hb-small hb-muted">{t.type_label}</div></th>
                <td data-th={P.tracker.status}><StatusBadge meta={meta} kind={t.kind} status={t.status} /></td>
                <td data-th={P.tracker.state}><ImplBadge meta={meta} state={t.implementation_state} /></td>
                <td data-th={P.tracker.evidence} class="hb-small">{ev && (ev.milestones.length || ev.updates.length) ? <>{ev.milestones.map((m) => <div><time datetime={m.due_on}>{fmtDate(m.due_on)}</time> — {m.title} ({T.implementation.status[m.status] ?? m.status})</div>)}{ev.updates.map((u) => <div>{u.happened_on ? <><time datetime={u.happened_on}>{fmtDate(u.happened_on)}</time> — </> : null}{u.title}</div>)}</> : t.implementation_state === 'not_assessed' ? <span class="hb-muted">{P.tracker.none}</span> : <a href={recordHref(t.id)}>{P.tracker.seeRecord}</a>}</td></tr>); })}</tbody>
          </table></div> : <p class="hb-empty"><strong>{P.tracker.empty}</strong></p>}
          {!!sec.enforcement.length && <><h3 class="hb-h3" style="margin-top:20px">{P.sections.enforcement}</h3><Instruments items={sec.enforcement} total={tot.enforcement} meta={meta} more={explorer('regulations', '&kind=enforcement,court')} /></>}
        </Fold>

        <Fold id="chronology" title={P.sections.chronology} small={small} note={P.chronologyNote}>
          {chrono.length ? <ol class="hb-timeline">{chrono.map((x) => (
            <li><div class="hb-tl__meta"><time datetime={x.date}>{fmtDate(x.date)}</time><span>{T.record.dates[x.step]}</span></div>
              <p class="hb-tl__head"><a href={recordHref(x.r.id)}>{x.r.title}</a></p>
              <p class="hb-rec__verify"><VerifyBadge meta={meta} outcome={x.r.verification_outcome} at={x.r.verification_at} /></p></li>
          ))}</ol> : <p class="hb-empty">{P.chronologyEmpty}</p>}
          <AtDate slug={slug} meta={meta} />
        </Fold>

        <Fold id="sources" title={P.sections.sources} small={small} keep note={P.sourcesNote}>
          <div class="hb-grid hb-grid--2">
            <div class="hb-card"><h3 class="hb-h3">{P.sources.primary} <span class="hb-fold__n">{primary.length}</span></h3>
              {primary.length ? <ul class="hb-srcs">{primary.map((k) => <SourceRow k={k} meta={meta} />)}</ul> : <p class="hb-empty">{P.sources.nonePrimary}</p>}</div>
            <div class="hb-card"><h3 class="hb-h3">{P.sources.secondary} <span class="hb-fold__n">{secondary.length}</span></h3>
              {secondary.length ? <ul class="hb-srcs">{secondary.map((k) => <SourceRow k={k} meta={meta} />)}</ul> : <p class="hb-empty">{P.sources.noneSecondary}</p>}</div>
          </div>
          <details class="hb-legendbox" style="margin-top:14px">
            <summary>{fill(P.sources.listed, { n: num(d.sources.listedTotal) })}</summary>
            <p class="hb-small hb-muted" style="margin:10px 0">{P.sources.listedNote}</p>
            {d.sources.listed.length ? <ul class="hb-plain">{d.sources.listed.map((e) => <li><Ext href={e.url}>{e.publisher || e.url}</Ext>{e.grade ? ` · ${meta?.grades?.[e.grade]?.label ?? e.grade}` : ''}{e.retrieved_at ? ` · ${V.retrieved} ${fmtDate(e.retrieved_at)}` : ''}</li>)}</ul> : <p class="hb-empty">{P.sources.noneListed}</p>}
            {d.sources.listedTotal > d.sources.listed.length && <p class="hb-small hb-muted">{fill(P.sources.listedMore, { n: d.sources.listed.length, m: d.sources.listedTotal })}</p>}
          </details>
        </Fold>

        <Fold id="developments" title={P.sections.developments} count={tot.developments} small={small}>
          {d.developments.length ? <Timeline items={d.developments.slice(0, 8)} showCountry={false} verify /> : <Empty />}
          {tot.developments > 0 && <p class="hb-more"><a href={`${HUB}/developments/?country=${code}&all=1`}>{fill(P.allDevelopments, { n: tot.developments })} →</a></p>}
        </Fold>

        {!!d.news?.length && <Fold id="news" title={P.news} small={small} note={fill(P.newsNote, { name: d.country.name })}>
          <ul class="hb-recs">{d.news.map((n) => <li class="hb-rec"><p class="hb-rec__title" style="font-size:15px;margin-top:0"><a href={articleHref(n.slug)}>{n.headline}</a></p>
            <p class="hb-rec__meta"><time datetime={n.published_at}>{longDate(n.published_at)}</time>{n.category && <span>{categoryName(n.category)}</span>}</p></li>)}</ul>
        </Fold>}

        <Fold id="more" title={P.sections.more} small={small}>
          <h3 class="hb-h3">{P.sections.international}</h3>
          {d.commitments.length ? <div class="hb-table-wrap"><table class="hb-table"><thead><tr><th scope="col">{P.framework}</th><th scope="col">{P.role}</th><th scope="col">{T.lists.filters.status}</th><th scope="col">{P.signed}</th><th scope="col">{P.ratified}</th><th scope="col">{C.source}</th></tr></thead>
            <tbody>{d.commitments.map((c) => <tr><th scope="row">{c.agreement_id ? <a href={recordHref(c.agreement_id)}>{c.framework}</a> : c.framework}</th><td>{c.role}</td><td>{c.status.replace(/_/g, ' ')}</td><td>{fmtDate(c.signed_on) || ''}</td><td>{fmtDate(c.ratified_on) || ''}</td><td>{c.source_url ? <Ext href={c.source_url}>{C.source}</Ext> : ''}</td></tr>)}</tbody></table></div>
            : <Empty />}
          {(!!sec.discussion.length || !!sec.consultation.length) && <><h3 class="hb-h3" style="margin-top:22px">{P.sections.discussion}</h3><p class="hb-sub">{P.discussionNote}</p>
            <ul class="hb-recs">{[...sec.consultation, ...sec.discussion].map((r) => (
              <li class="hb-rec"><div class="hb-rec__top"><span class={r.position_type === 'official_government' || r.position_type === 'regulator' ? 'hb-label-off' : 'hb-tag'}>{r.kind === 'consultation' ? C.kinds.consultation : C.positionTypes[r.position_type] ?? C.positionTypes.stakeholder}</span><span>{r.type_label}</span></div>
                <h4 class="hb-rec__title"><a href={recordHref(r.id)}>{r.title}</a></h4>{r.speaker && <p class="hb-rec__orig" style="font-style:normal">{r.speaker}</p>}
                <p class="hb-rec__verify"><VerifyBadge meta={meta} outcome={r.verification_outcome} at={r.verification_at} /></p></li>
            ))}</ul></>}
          {!!sec.research.length && <><h3 class="hb-h3" style="margin-top:22px">{P.sections.research}</h3><Instruments items={sec.research} total={tot.research} meta={meta} more={explorer('policies')} /></>}
          <h3 class="hb-h3" style="margin-top:22px">{P.sections.sectors}</h3>
          {d.sectors.length ? <div>{d.sectors.map((x) => <a class="hb-tag" href={`${HUB}/sector/?code=${x}`}>{meta?.sectors?.find((y) => y.code === x)?.name ?? x}</a>)}</div> : <p class="hb-empty">{P.sectorsEmpty}</p>}
          {!!d.findings.length && <><h3 class="hb-h3" style="margin-top:22px">{P.sections.findings}</h3><p class="hb-sub">{P.findingsNote}</p>
            <dl class="hb-kv">{d.findings.map((f) => <><dt>{meta?.dimensions?.[f.dimension] ?? f.dimension}</dt><dd><strong>{C.yesNo[f.finding]}</strong>{f.note ? ` — ${f.note}` : ''}{f.source_url && <> · <Ext href={f.source_url}>{C.source}</Ext></>}</dd></>)}</dl></>}
        </Fold>
      </>}
    </State>
  );
}

export function ImplementationRows({ items, showCountry }) {
  const I = T.implementation;
  return (
    <ul class="hb-recs">{items.map((r) => (
      <li class="hb-rec">
        <div class="hb-rec__top"><span class="hb-status hb-status--applies">{r.status.replace(/_/g, ' ')}</span>{showCountry && r.country_name && <span>{flagOf(r.country)} {r.country_name}</span>}</div>
        <h3 class="hb-rec__title"><a href={recordHref(r.id)}>{r.title}</a></h3>
        <p class="hb-rec__meta">{['adopted_on', 'published_on', 'in_force_on', 'applicable_on'].filter((k) => r[k]).map((k) => <span>{T.record.dates[k]} {fmtDate(r[k])}</span>)}</p>
        <p class="hb-rec__meta"><span>{r.summary.met} {I.met}</span><span>{r.summary.scheduled} {I.scheduled}</span><span>{r.summary.delayed} {I.delayed}</span><span class={r.summary.unconfirmed ? 'hb-no' : ''}>{r.summary.unconfirmed} {I.unconfirmed}</span><span>{r.updates.length} {I.updates}</span><span>{r.enforcement} {I.enforcement}</span></p>
        {!!r.milestones.length && <ul style="margin:8px 0 0;padding-left:18px;font-size:13.5px;line-height:1.6">{r.milestones.map((m) => <li><time datetime={m.due_on}>{fmtDate(m.due_on)}</time> — {m.title} <span class="hb-muted">({T.implementation.status[m.status] ?? m.status})</span></li>)}</ul>}
        {!!r.gaps.length && <p class="hb-small hb-no" style="margin:6px 0 0">{r.gaps.join(' · ')}</p>}
      </li>
    ))}</ul>
  );
}
export { statusLabel, outcomeGroup };
