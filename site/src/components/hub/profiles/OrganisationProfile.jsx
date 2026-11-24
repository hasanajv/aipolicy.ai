// /intelligence-hub/profiles/organisation/?id=E-… (DRAFT, unlisted): the published records that name one organisation, by
// database and role as the records give them, and the links between those records that a person has confirmed
// (GET /v1/intelligence/organisations/:id). The grouping rule is stated on the page.
import { useEffect, useMemo } from 'preact/hooks';
import { X, C, ROOT, fill, num, day, useQuery, useIntel, Status, Standing, Provenance, How } from './lib.jsx';
import { setBrandText } from '../../../lib/brand.js';

const T = X.organisation;

export default function OrganisationProfile() {
  const q = useQuery();
  const id = q?.get('id') ?? null;
  const s = useIntel(id ? `/organisations/${encodeURIComponent(id)}` : null);
  const d = s.data;
  const names = useMemo(() => new Map((d?.datasets ?? []).map((b) => [b.dataset, b.name])), [d]);
  useEffect(() => {
    if (s.body?.moved_to) { location.replace(`${ROOT}/organisation/?id=${encodeURIComponent(s.body.moved_to)}`); return; }
    if (!d) return;
    const t = document.querySelector('[data-pf-title]'); if (t) t.textContent = d.organisation.name;
    const l = document.querySelector('[data-pf-lede]'); if (l) setBrandText(l, fill(T.lede, { name: d.organisation.name }));
    document.title = fill(T.pageTitle, { name: d.organisation.name });
  }, [d, s.body]);
  const o = d?.organisation;
  return (
    <div class="ci cv" data-organisation-profile={o?.id ?? ''}>
      <Standing />
      {s.body?.moved_to ? <p class="hb-empty" role="status">{T.merged}</p> : <Status s={s} />}
      {d && <>
        <section class="hd-panel" aria-labelledby="pf-grp-h">
          <h2 class="hd-h" id="pf-grp-h">{T.groupingTitle}</h2>
          <p class="hd-note">{o.type_label}{o.regulator ? ` · ${X.organisations.regulator}` : ''}{o.country_name ? ` · ${o.country_name}` : ''} — {d.grouping.reviewed ? X.organisations.reviewed : X.organisations.notReviewed}</p>
          <p class="hd-note" style="margin:0">{d.grouping.note}</p>
          <h3 class="hd-note" style="margin:10px 0 0;font-weight:700">{T.namesTitle}</h3>
          <ul class="pf-list">{o.names_in_published_records.map((n) => <li>{n}</li>)}</ul>
          {o.parent && <p class="hd-note" style="margin:8px 0 0">{T.parent}: <a href={`${ROOT}/organisation/?id=${o.parent.id}`}>{o.parent.name}</a></p>}
          {o.units.length > 0 && <><h3 class="hd-note" style="margin:10px 0 0;font-weight:700">{T.units}</h3><ul class="pf-list">{o.units.map((u) => <li><a href={`${ROOT}/organisation/?id=${u.id}`}>{u.name}</a></li>)}</ul></>}
          {o.record_countries.length > 0 && <p class="hd-note" style="margin:8px 0 0">{T.countries}: {o.record_countries.map((c) => <a href={`${ROOT}/country/?code=${c}`} style="margin-right:8px">{c}</a>)}</p>}
        </section>

        <section class="hd-panel" aria-labelledby="pf-rec-h">
          <h2 class="hd-h" id="pf-rec-h">{T.byDatabaseTitle}</h2>
          <p class="hd-note">{X.apiNotes.roles}</p>
          {d.datasets.map((b) => <div data-dataset={b.dataset} style="margin-top:12px">
            <h3 class="hd-note" style="margin:0;font-weight:700">{b.name} — {b.published_records === 1 ? X.common.published1 : fill(X.common.published, { n: num(b.published_records) })}</h3>
            <p class="hd-note" style="margin:2px 0 0">{T.roles}: {b.roles.map((r) => `${r.label} (${num(r.published_records)})`).join(', ')}</p>
            <ul class="pf-list">{b.records.map((r) => <li><a href={r.url}>{r.title}</a> <span class="pf-sub" style="display:inline">· {r.roles.map((x) => x.label).join(', ')}{r.country ? ` · ${r.country}` : ''}{r.published_at ? ` · ${day(r.published_at)}` : ''}</span></li>)}</ul>
            {b.more > 0 && <p class="hd-note" style="margin:4px 0 0">{fill(T.more, { n: num(b.more) })}</p>}
          </div>)}
        </section>

        <section class="hd-panel" aria-labelledby="pf-links-h" data-pf-links={d.confirmed_links.length}>
          <h2 class="hd-h" id="pf-links-h">{T.linksTitle}</h2>
          <p class="hd-note">{X.apiNotes.confirmed_links_only}</p>
          {d.confirmed_links.length ? <ul class="pf-list">{d.confirmed_links.map((l) => <li><a href={l.from.url}>{l.from.title}</a> — {X.relationLabels[l.relation]?.outgoing ?? l.relation_label} — <a href={l.to.url}>{l.to.title}</a></li>)}</ul>
            : <p class="cy-line">{T.linksNone}</p>}
        </section>
        <Provenance items={d.datasets.map((b) => ({ ...b.provenance, rules: { published: b.provenance.counted_from } }))} names={names} />
      </>}
      <How />
    </div>
  );
}
