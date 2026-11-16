// A country's intelligence profile (/v1/intel/countries/:slug). The page shell is static per country; the data loads here.
import { useState } from 'preact/hooks';
import { T, HUB, useApi, useMeta, get, fill, fmtDate, recordHref, useWatch, flagOf, statusLabel } from './lib.js';
import { State, RecordRow, StatusBadge, Ext } from './ui.jsx';
import { Timeline } from './Developments.jsx';

const P = T.profile, C = T.common;
const STAGE_FILL = { no_verified_information: 'var(--s0)', strategy_or_guidance: 'var(--s1)', legislation_in_preparation: 'var(--s2)', ai_law_adopted: 'var(--s3)', ai_law_applicable: 'var(--s4)' };
const CHRONO = { legislation: ['new_legislation', 'legislative_proposal', 'status_change'], policies: ['strategy', 'guidance', 'government_announcement'], discussions: ['debate', 'consultation'], institutions: ['institutional'],
  enforcement: ['enforcement', 'court_decision'], international: ['international'], implementation: ['implementation', 'report'] };

function Section({ id, title, children, note }) {
  return <section class="hb-section" id={id} aria-labelledby={`${id}-h`}><h2 class="hb-h2" id={`${id}-h`}>{title}</h2>{note && <p class="hb-sub">{note}</p>}{children}</section>;
}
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

export default function CountryProfile({ slug }) {
  const s = useApi(`/countries/${slug}`);
  const meta = useMeta();
  const { w, toggle } = useWatch();
  const [chrono, setChrono] = useState('');
  const d = s.data;
  if (s.error === 404) return <p class="hb-empty">{P.notFound}</p>;
  const findings = d ? Object.fromEntries(d.findings.map((f) => [f.dimension, f])) : {};
  const following = d && w.countries.some((c) => c.id === d.country.code);
  const sec = d?.sections ?? {};
  const toc = d ? [['overview', T.nav.items[0][1]], ['legal', P.sections.legal], ...(sec.eu?.length ? [['eu', P.sections.eu]] : []), ...(d.country.groups?.some((g) => g.code === 'eu') ? [['eu-national', fill(P.sections.euNational, { name: d.country.name })]] : []), ['policy', P.sections.policy], ['institutions', P.sections.institutions],
    ['implementation', P.sections.implementation], ['discussion', P.sections.discussion], ['international', P.sections.international], ['sectors', P.sections.sectors], ['chronology', P.sections.chronology]] : [];
  const sectors = d ? [...new Set([...sec.legal, ...sec.policy, ...sec.research, ...sec.discussion, ...sec.consultation, ...sec.enforcement].flatMap((r) => r.sectors ?? []))] : [];
  const chronoItems = d ? d.developments.filter((x) => !chrono || CHRONO[chrono].includes(x.category)) : [];
  return (
    <State s={s}>
      {d && <>
        <ul class="hb-toc" aria-label="Sections">{toc.map(([id, l]) => <li><a href={`#${id}`}>{l}</a></li>)}</ul>

        <section class="hb-section hb-card" id="overview" aria-labelledby="overview-h">
          <div class="hb-prof-head">
            {flagOf(d.country.code) && <span class="hb-flag" aria-hidden="true">{flagOf(d.country.code)}</span>}
            <div style="flex:1;min-width:240px">
              <h2 class="hb-h2" id="overview-h">{d.country.name}</h2>
              <dl class="hb-kv">
                <dt>{P.region}</dt><dd>{d.country.subregion}, {d.country.region}</dd>
                {!!d.country.groups.length && <><dt>{P.groups}</dt><dd>{d.country.groups.map((g) => <span class="hb-tag">{g.name}</span>)}</dd></>}
                <dt>{P.stage}</dt><dd><span class="hb-stage"><i style={`background:${STAGE_FILL[d.features.stage]}`} aria-hidden="true" />{meta?.stages?.[d.features.stage]?.label ?? d.features.stage.replace(/_/g, ' ')}</span>
                  <br /><span class="hb-small hb-muted">{meta?.stages?.[d.features.stage]?.rule}</span>
                  {d.features.eu_law && <><br /><span class="hb-small">{fill(P.euNote, { name: d.country.name })}</span></>}</dd>
                <dt>{C.lastVerified}</dt><dd>{d.lastVerified ? fmtDate(d.lastVerified) : '—'}</dd>
              </dl>
            </div>
            <button type="button" class="hb-btn hb-btn--ghost" aria-pressed={following} onClick={() => toggle('countries', { id: d.country.code, name: d.country.name, slug: d.country.slug })}>{following ? `✓ ${T.watch.following}` : T.watch.follow}</button>
          </div>
          <div class="hb-tiles" style="margin-top:18px;grid-template-columns:repeat(auto-fill,minmax(min(100%,150px),1fr))">
            {Object.entries(P.counts).map(([k, l]) => <div class="hb-tile"><strong>{d.counts[k]}</strong><span>{l}</span></div>)}
          </div>
          {d.coverage && <div style="margin-top:18px">
            <h3 class="hb-h3">{P.coverage}: {d.coverage.score}/100</h3>
            <div class="hb-grid hb-grid--2" style="gap:8px 20px">{Object.entries(P.coverageParts).map(([k, l]) => {
              const max = k === 'activity' || k === 'recency' ? 20 : 30;
              return <div><div class="hb-small" style="display:flex;justify-content:space-between"><span>{l}</span><span>{d.coverage.parts[k]}/{max}</span></div><div class="hb-bar" aria-hidden="true"><i style={`width:${(d.coverage.parts[k] / max) * 100}%`} /></div></div>;
            })}</div>
            <p class="hb-small hb-muted" style="margin:8px 0 0">{P.coverageNote}</p>
            {!!d.coverage.gaps.length && <p class="hb-small" style="margin:6px 0 0"><strong>{P.gaps}:</strong> {d.coverage.gaps.join(' · ')}</p>}
          </div>}
          {d.country.research_note && <p class="hb-note" style="margin-top:14px"><strong>{P.researchNote}:</strong> {d.country.research_note}</p>}
          {d.briefing && <div class="hb-card hb-block-ai" style="margin-top:18px">
            <h3 class="hb-h3">{d.briefing.title || P.briefing}</h3>
            <p class="hb-small hb-muted" style="margin:0 0 10px"><span class="hb-label-ai">{C.aiLabel}</span> {fill(P.briefingNote, { date: fmtDate(d.briefing.data_cutoff) })}</p>
            {d.briefing.content.sections.map((x) => <div><h4 class="hb-h3" style="font-size:14.5px;margin-top:10px">{x.heading}</h4>{x.paragraphs.map((p) => {
              const src = (id) => d.briefing.content.sources.find((y) => y.id === id);
              return <p style="font-size:14.5px;line-height:1.6;margin:0 0 8px">{p.text} {p.cites.map((c) => { const r = src(c); return r?.record_id ? <a class="hb-cite" href={recordHref(r.record_id)} title={r.title}>[{c}]</a> : <span class="hb-cite">[{c}]</span>; })}</p>;
            })}</div>)}
          </div>}
        </section>

        <Section id="legal" title={P.sections.legal}>
          {sec.legal.length ? <ul class="hb-recs">{sec.legal.map((r) => <RecordRow r={r} meta={meta} showCountry={false} />)}</ul> : <Empty finding="ai_law" findings={findings} />}
        </Section>
        {!!sec.eu?.length && <Section id="eu" title={P.sections.eu} note={fill(P.euNote, { name: d.country.name })}><ul class="hb-recs">{sec.eu.map((r) => <RecordRow r={r} meta={meta} />)}</ul></Section>}
        {d.country.groups?.some((g) => g.code === 'eu') && <Section id="eu-national" title={fill(P.sections.euNational, { name: d.country.name })} note={fill(P.euNationalNote, { name: d.country.name })}>
          {sec.euNational?.length ? <ul class="hb-recs">{sec.euNational.map((r) => <RecordRow r={r} meta={meta} showCountry={false} />)}</ul> : <p class="hb-muted">{fill(P.euNationalEmpty, { name: d.country.name })}</p>}
        </Section>}
        <Section id="policy" title={P.sections.policy}>
          {sec.policy.length ? <ul class="hb-recs">{sec.policy.map((r) => <RecordRow r={r} meta={meta} showCountry={false} />)}</ul> : <Empty finding="strategy" findings={findings} />}
          {!!sec.research.length && <><h3 class="hb-h3" style="margin-top:20px">{P.sections.research}</h3><ul class="hb-recs">{sec.research.map((r) => <RecordRow r={r} meta={meta} showCountry={false} />)}</ul></>}
        </Section>
        <Section id="institutions" title={P.sections.institutions}>
          {d.institutions.length ? <div class="hb-grid hb-grid--2">{d.institutions.map((i) => (
            <div class="hb-card"><h3 class="hb-h3"><a href={`${HUB}/institution/?id=${i.id}`}>{i.name}</a></h3>{i.original_name && <p class="hb-rec__orig">{i.original_name}</p>}
              <p class="hb-small hb-muted" style="margin:4px 0 8px">{meta?.institutionTypes?.[i.type] ?? i.type}{i.established_on ? ` · ${fmtDate(i.established_on)}` : ''}</p>
              {i.mandate && <p style="font-size:14px;line-height:1.55;margin:0 0 6px">{i.mandate}</p>}
              <p class="hb-small" style="margin:0">{P.powers}: {C.yesNo[i.supervisory_powers]} · {P.enforcementPowers}: {C.yesNo[i.enforcement_powers]}{i.website && <> · <Ext href={i.website}>{P.website}</Ext></>}</p></div>
          ))}</div> : <Empty finding="institution" findings={findings} />}
        </Section>
        <Section id="implementation" title={P.sections.implementation} note={T.implementation.lede}>
          {d.implementation.length ? <ImplementationRows items={d.implementation} /> : <Empty finding="enforcement" findings={findings} />}
          {!!sec.enforcement.length && <><h3 class="hb-h3" style="margin-top:20px">{P.sections.enforcement}</h3><ul class="hb-recs">{sec.enforcement.map((r) => <RecordRow r={r} meta={meta} showCountry={false} />)}</ul></>}
          {!!sec.consultation.length && <><h3 class="hb-h3" style="margin-top:20px">{P.sections.consultation}</h3><ul class="hb-recs">{sec.consultation.map((r) => <RecordRow r={r} meta={meta} showCountry={false} />)}</ul></>}
        </Section>
        <Section id="discussion" title={P.sections.discussion} note={P.discussionNote}>
          {sec.discussion.length ? <ul class="hb-recs">{sec.discussion.map((r) => (
            <li class="hb-rec"><div class="hb-rec__top"><span class={r.position_type === 'official_government' || r.position_type === 'regulator' ? 'hb-label-off' : 'hb-tag'}>{C.positionTypes[r.position_type] ?? C.positionTypes.stakeholder}</span><span>{meta?.subtypes?.discussion?.[r.subtype] ?? r.subtype}</span></div>
              <h3 class="hb-rec__title"><a href={recordHref(r.id)}>{r.title}</a></h3>{r.speaker && <p class="hb-rec__orig" style="font-style:normal">{r.speaker}</p>}{r.summary && <p class="hb-rec__sum">{r.summary}</p>}</li>
          ))}</ul> : <Empty />}
        </Section>
        <Section id="international" title={P.sections.international}>
          {d.commitments.length ? <div class="hb-table-wrap"><table class="hb-table"><thead><tr><th scope="col">{P.framework}</th><th scope="col">{P.role}</th><th scope="col">{T.lists.filters.status}</th><th scope="col">{P.signed}</th><th scope="col">{P.ratified}</th><th scope="col">{C.source}</th></tr></thead>
            <tbody>{d.commitments.map((c) => <tr><th scope="row">{c.agreement_id ? <a href={recordHref(c.agreement_id)}>{c.framework}</a> : c.framework}</th><td>{c.role}</td><td>{c.status.replace(/_/g, ' ')}</td><td>{fmtDate(c.signed_on) || '—'}</td><td>{fmtDate(c.ratified_on) || '—'}</td><td>{c.source_url ? <Ext href={c.source_url}>{C.source}</Ext> : '—'}</td></tr>)}</tbody></table></div>
            : <Empty />}
          {!!d.country.groups.length && <p class="hb-small hb-muted" style="margin:8px 0 0">{P.groups}: {d.country.groups.map((g) => g.name).join(', ')}</p>}
        </Section>
        <Section id="sectors" title={P.sections.sectors}>
          {sectors.length ? <div>{sectors.map((x) => <a class="hb-tag" href={`${HUB}/sector/?code=${x}`}>{meta?.sectors?.find((y) => y.code === x)?.name ?? x}</a>)}</div> : <p class="hb-empty">{P.sectorsEmpty}</p>}
        </Section>
        <Section id="chronology" title={P.sections.chronology}>
          <div class="hb-filters" style="padding:10px"><label class="hb-field"><span>{P.chronoFilter}</span>
            <select value={chrono} onChange={(e) => setChrono(e.currentTarget.value)}><option value="">{P.chronoAll}</option>{Object.keys(CHRONO).map((k) => <option value={k}>{({ legislation: T.lists.regulations.title, policies: T.lists.policies.title, discussions: P.sections.discussion, institutions: P.sections.institutions, enforcement: P.sections.enforcement, international: P.sections.international, implementation: P.sections.implementation })[k]}</option>)}</select></label></div>
          {chronoItems.length ? <Timeline items={chronoItems} showCountry={false} /> : <Empty />}
          <AtDate slug={slug} meta={meta} />
        </Section>
        {!!d.findings.length && <Section id="findings" title={P.sections.findings} note={P.findingsNote}>
          <dl class="hb-kv">{d.findings.map((f) => <><dt>{meta?.dimensions?.[f.dimension] ?? f.dimension}</dt><dd><strong>{C.yesNo[f.finding]}</strong>{f.note ? ` — ${f.note}` : ''}{f.source_url && <> · <Ext href={f.source_url}>{C.source}</Ext></>}</dd></>)}</dl>
        </Section>}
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
        {!!r.milestones.length && <ul style="margin:8px 0 0;padding-left:18px;font-size:13.5px;line-height:1.6">{r.milestones.map((m) => <li><time datetime={m.due_on}>{fmtDate(m.due_on)}</time> — {m.title} <span class="hb-muted">({m.status})</span></li>)}</ul>}
        {!!r.gaps.length && <p class="hb-small hb-no" style="margin:6px 0 0">{r.gaps.join(' · ')}</p>}
      </li>
    ))}</ul>
  );
}
export { statusLabel };
