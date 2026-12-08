// "Look up a public office": search and browse (Monday prompt of 7 Dec 2026, Phase 9 A.1; docs/OFFICE-LOOKUP.md).
// The index comes with the page (content/office-lookup-live.json, written by the API's go-live job). The search runs
// here, in the reader's browser: what is typed is never sent anywhere and never stored. The reader chooses the country;
// no location is used. Results: best name match first, then alphabetical; browse is alphabetical throughout. No rating.
import { useMemo, useState } from 'preact/hooks';
import { prepare, search, browse } from '../../lib/office-search.js';
import T from '../../content/office-lookup.json';

const S = T.search;
const fill = (t, o) => String(t).replace(/\{(\w+)\}/g, (_, k) => String(o[k] ?? ''));
const systemsText = (n) => (n === 1 ? S.system : fill(S.systems, { n }));
const href = (o) => `/public-offices/${o.id}/`;

function Result({ o }) {
  return (
    <li class="ofl-result">
      <a href={href(o)} class="ofl-result__name">{o.name}</a>
      <span class="ofl-result__meta">{[o.country_name, S.levels[o.level] ?? o.level, o.region || null, systemsText(o.systems)].filter(Boolean).join(' · ')}</span>
      {o.abbreviations?.length > 0 && <span class="ofl-result__meta">{o.abbreviations.join(' / ')}</span>}
    </li>
  );
}

export default function OfficeSearch({ offices = [], compact = false }) {
  const [q, setQ] = useState('');
  const [country, setCountry] = useState('');
  const prepared = useMemo(() => offices.map(prepare), [offices]);
  const countries = useMemo(() => [...new Map(offices.map((o) => [o.jurisdiction, o.country_name])).entries()].sort((a, b) => a[1].localeCompare(b[1])), [offices]);
  const results = useMemo(() => (q.trim().length >= 2 ? search(prepared, q, { country: country || null, limit: 60 }) : []), [prepared, q, country]);
  const tree = useMemo(() => (compact ? [] : browse(country ? offices.filter((o) => o.jurisdiction === country) : offices)), [offices, country, compact]);
  return (
    <div class="ofl">
      <form class="ofl-search" role="search" onSubmit={(e) => e.preventDefault()}>
        <label for="ofl-q" class="ofl-label">{S.label}</label>
        <div class="ofl-row">
          <input id="ofl-q" type="search" autocomplete="off" spellcheck={false} value={q} placeholder={S.placeholder} onInput={(e) => setQ(e.currentTarget.value)} aria-describedby="ofl-hint ofl-privacy" />
          <label class="visually-hidden" for="ofl-country">{S.country}</label>
          <select id="ofl-country" value={country} onChange={(e) => setCountry(e.currentTarget.value)}>
            <option value="">{S.anyCountry}</option>
            {countries.map(([c, n]) => <option value={c}>{n}</option>)}
          </select>
        </div>
        <p id="ofl-hint" class="ofl-small">{S.hint}</p>
        <p id="ofl-privacy" class="ofl-small">{S.privacy}</p>
      </form>
      <div aria-live="polite" class="ofl-results">
        {q.trim().length >= 2 && (results.length
          ? <><p class="ofl-small">{fill(S.results, { n: results.length })}</p><ul class="ofl-list">{results.map((o) => <Result o={o} />)}</ul></>
          : <p class="ofl-empty">{S.none}</p>)}
      </div>
      {!compact && (
        <section class="ofl-browse" aria-labelledby="ofl-browse-h">
          <h2 id="ofl-browse-h" class="hb-h2">{S.browse}</h2>
          <p class="hb-sub">{S.browseIntro}</p>
          {tree.map((c) => (
            <details class="ofl-country">
              <summary>{c.country_name}</summary>
              {c.levels.map((l) => (
                <div class="ofl-level">
                  <h3 class="hb-h3">{S.levels[l.level] ?? l.level}</h3>
                  {l.regions.map((r) => (
                    <div class="ofl-region">
                      {(l.regions.length > 1 || r.region) && <h4 class="ofl-region__h">{r.region || S.noRegion}</h4>}
                      <ul class="ofl-list">{r.offices.map((o) => <Result o={o} />)}</ul>
                    </div>
                  ))}
                </div>
              ))}
            </details>
          ))}
        </section>
      )}
    </div>
  );
}
