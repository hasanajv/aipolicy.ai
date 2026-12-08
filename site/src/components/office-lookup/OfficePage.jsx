// One office page of "Look up a public office" (Monday prompt of 7 Dec 2026, Phase 9 A.2; docs/OFFICE-LOOKUP.md §3).
// Read live from GET /v1/office-lookup/offices/:id (published records only). The same template on every office page;
// systems alphabetical; no rating, score, colour or judging word. Where a statement has no checked source, the page says
// so plainly. The note "What this does and does not tell you" and "How we know this" are always shown.
import { useJson } from '../dbviz/lib.js';
import LetterBuilder from './LetterBuilder.jsx';
import T from '../../content/office-lookup.json';

const O = T.office, C = T.common;
const fill = (t, o) => String(t).replace(/\{(\w+)\}/g, (_, k) => String(o[k] ?? ''));
const monthOf = (snap) => { const m = /^(\d{4})-(\d{2})/.exec(String(snap ?? '')); return m ? new Date(Date.UTC(+m[1], +m[2] - 1, 1)).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }) : null; };
const ext = { rel: 'noopener', target: '_blank' };
const Field = ({ k, children }) => (children == null || children === '' ? null : <><dt>{k}</dt><dd>{children}</dd></>);

function Systems({ d }) {
  if (!d.systems.length) return <p class="ofl-empty">{O.noneListed}</p>;
  return (
    <ul class="ofl-systems">
      {d.systems.map((s) => (
        <li class="hb-card ofl-system" data-withdrawn={s.withdrawn ? 'yes' : undefined}>
          <h3 class="hb-h3">{s.name}</h3>
          {s.withdrawn && <p class="ofl-tag">{fill(O.withdrawn, { date: s.withdrawn })}</p>}
          {!s.withdrawn && monthOf(s.added) && <p class="ofl-small">{fill(O.added, { month: monthOf(s.added) })}</p>}
          {s.description && <p class="ofl-desc" lang="">{s.description}</p>}
          <dl class="ofl-dl">
            <Field k={O.englishName}>{s.name_en}</Field>
            <Field k={O.policyArea}>{s.policy_area?.label}</Field>
            <Field k={O.role}>{s.role_in_decisions?.label}</Field>
            <Field k={O.status}>{s.status}</Field>
            <Field k={O.register}>{s.source_url ? <a href={s.source_url} {...ext}>{s.source}</a> : s.source}</Field>
            <Field k={O.entry}><a href={s.entry_url} {...ext}>{s.entry_url.replace(/^https?:\/\//, '').slice(0, 60)}</a></Field>
            <Field k={O.checked}>{s.last_checked}</Field>
          </dl>
        </li>
      ))}
    </ul>
  );
}

function Rights({ d }) {
  const r = d.rights, country = d.office.country_name;
  if (!r.routes.length) return (
    <div class="hb-note">
      <p>{O.rightsNone}</p>
      {r.dpa && <p>{fill(O.rightsDpa, { authority: '' })}{r.dpa.website ? <a href={r.dpa.website} {...ext}>{r.dpa.authority}</a> : r.dpa.authority}</p>}
    </div>
  );
  return (
    <>
      <p class="hb-sub">{fill(O.rightsIntro, { country })}</p>
      {r.rule === 'regional' && <p class="hb-sub">{O.rightsRegional}</p>}
      <ul class="ofl-routes">
        {r.routes.map((x) => (
          <li class="hb-card">
            <h3 class="hb-h3">{x.authority}{x.authority_original && x.authority_original !== x.authority ? <span class="ofl-small"> ({x.authority_original})</span> : null}</h3>
            {x.right && <p>{x.right}</p>}
            <dl class="ofl-dl">
              <Field k={O.law}>{x.law}</Field>
              <Field k={O.article}>{x.article}</Field>
              <Field k={O.quote}>{x.quote ? <q>{x.quote}</q> : null}</Field>
            </dl>
            <h4 class="ofl-region__h">{O.complainTitle}</h4>
            <dl class="ofl-dl">
              <Field k={O.channel}>{x.channel}</Field>
              <Field k={O.cost}>{x.cost}</Field>
              <Field k={O.deadline}>{x.deadline}</Field>
              <Field k={O.lawyer}>{x.lawyer}</Field>
              <Field k={O.complaintPage}>{x.complaint_page ? <a href={x.complaint_page} {...ext}>{x.complaint_page.replace(/^https?:\/\//, '').slice(0, 60)}</a> : null}</Field>
              <Field k={O.checked}>{x.checked_on}</Field>
            </dl>
            {!x.reviewed_by_person && <p class="ofl-small">{O.notReviewed}</p>}
            <p class="ofl-small"><a href={`/where-to-turn/record/?id=${encodeURIComponent(x.id)}`}>Where to turn: {x.id}</a></p>
          </li>
        ))}
      </ul>
    </>
  );
}

export default function OfficePage({ id }) {
  const { data: d, error, loading } = useJson(id ? `/v1/office-lookup/offices/${id}` : null);
  if (loading && !d) return <p class="ofl-small" aria-busy="true">…</p>;
  if (error === 404) return <p class="ofl-empty">{C.notFound} <a href="/public-offices/">{T.search.label}</a></p>;
  if (error || !d) return <p class="ofl-empty">{C.offline}</p>;
  const o = d.office, cov = d.coverage;
  const covText = cov ? [...cov.levels.map((l) => l.label), ...cov.not_covered.map((l) => `${l.label}: ${l.check ? fill(O.coverageChecked, { date: l.check.checked_on }) : O.coverageNone}`)].join('; ') : C.notRecorded;
  const how = d.how_we_know;
  return (
    <div class="ofl-office">
      <dl class="ofl-dl ofl-facts">
        <Field k={O.level}>{o.level_label}</Field>
        <Field k={O.region}>{o.region}</Field>
        <Field k={O.parent}>{o.parent}</Field>
        <Field k={O.abbreviations}>{o.abbreviations?.length ? o.abbreviations.join(' / ') : null}</Field>
        <Field k={O.aka}>{o.names.length > 1 ? o.names.filter((n) => n.name !== o.name).map((n) => n.name).join(' · ') : null}</Field>
      </dl>

      <section class="hb-section" aria-labelledby="ofl-tells">
        <div class="hb-note" role="note">
          <h2 id="ofl-tells" class="hb-h3">{O.tellsTitle}</h2>
          <ul>{O.tells.map((t) => <li>{t}</li>)}</ul>
          <p>{fill(O.coverage, { country: o.country_name, levels: covText })}</p>
          {cov?.sources?.length > 0 && <p class="ofl-small">{O.coverageSources}: {cov.sources.map((s, i) => <>{i ? ', ' : ''}{s.url ? <a href={s.url} {...ext}>{s.name}</a> : s.name}</>)}</p>}
          {cov?.note && <p class="ofl-small">{cov.note}</p>}
        </div>
      </section>

      <section class="hb-section" aria-labelledby="ofl-pub">
        <h2 id="ofl-pub" class="hb-h2">{O.published}</h2>
        <p class="hb-sub">{O.publishedIntro}</p>
        <Systems d={d} />
        <p class="ofl-small">{O.withheld}</p>
      </section>

      <section class="hb-section" aria-labelledby="ofl-rights">
        <h2 id="ofl-rights" class="hb-h2">{O.rightsTitle}</h2>
        <Rights d={d} />
        <p class="ofl-small"><a href="/glossary/">{O.glossary}</a></p>
      </section>

      <section class="hb-section" aria-labelledby="ofl-contact">
        <h2 id="ofl-contact" class="hb-h2">{O.contactTitle}</h2>
        {o.contact_page || o.website ? <dl class="ofl-dl">
          <Field k={O.contactPage}>{o.contact_page ? <a href={o.contact_page} {...ext}>{o.contact_page.replace(/^https?:\/\//, '')}</a> : null}</Field>
          <Field k={O.website}>{o.website ? <a href={o.website} {...ext}>{o.website.replace(/^https?:\/\//, '')}</a> : null}</Field>
        </dl> : <p class="hb-sub">{O.contactNone}</p>}
      </section>

      <section class="hb-section" aria-labelledby="ofl-letter">
        <h2 id="ofl-letter" class="hb-h2">{T.letter.title}</h2>
        <p class="hb-sub">{T.letter.intro}</p>
        {d.templates.length ? d.templates.map((t) => <LetterBuilder template={t} office={o.name} />) : <p class="ofl-empty">{T.letter.none}</p>}
      </section>

      <section class="hb-section" aria-labelledby="ofl-how">
        <h2 id="ofl-how" class="hb-h3">{O.howTitle}</h2>
        <ul class="ofl-small">
          <li>{fill(O.howSystems, { date: how.systems.date })}</li>
          <li>{how.rights.date ? fill(O.howRights, { date: how.rights.date }) : O.howRightsNone}</li>
          {how.letter && <li>{fill(O.howLetter, { law: how.letter.from, date: how.letter.date ?? '' })}</li>}
        </ul>
      </section>
    </div>
  );
}
