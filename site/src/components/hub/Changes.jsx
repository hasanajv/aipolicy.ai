// "What changed in the last update" (/v1/intel/changes): the dashboard panel and, with `full`, the page of its own.
// With a completed monthly run: four lists of published records from the run window (new, changed, newly verified,
// withdrawn or ended). Before the first run the panel says so and shows something different and clearly labelled: what
// was published, and what was verified against a primary source, in the last 31 days. Every count comes from the API.
import { T, HUB, useApi, fill, num, fmtDate, fmtPeriod, recordHref, countryHref, flagOf } from './lib.js';
import { State } from './ui.jsx';

const X = T.changes;
const longDay = (iso) => (iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }) : '');

function List({ id, list, title, note, limit, moreHref }) {
  const items = list.items.slice(0, limit);
  return (
    <section class="hb-chg__col" aria-labelledby={`chg-${id}`} data-changes={id}>
      <p class="hb-chg__n" data-total={list.total}>{num(list.total)}</p>
      <h3 class="hb-chg__h" id={`chg-${id}`}>{title}</h3>
      <p class="hb-chg__note">{note}</p>
      {items.length ? (
        <ul class="hb-chg__list">{items.map((r) => (
          <li>
            <a href={recordHref(r.id)}>{r.title}</a>
            <span class="hb-chg__m">{r.date && <time datetime={r.date}>{fmtDate(r.date)}</time>}
              {r.country_slug ? <a href={countryHref(r.country_slug)}>{flagOf(r.country) && <span aria-hidden="true">{flagOf(r.country)} </span>}{r.country_name}</a> : <span>{r.country_name ?? T.common.international}</span>}
              {r.status_label && <span>{r.status_label}</span>}</span>
          </li>))}
        </ul>
      ) : <p class="hb-chg__none">{X.none}</p>}
      {list.total > items.length && <p class="hb-chg__rest">{fill(X.showing, { shown: items.length, total: num(list.total) })}{moreHref && <> <a href={moreHref}>{X.browse} →</a></>}</p>}
    </section>
  );
}

export default function Changes({ full = false }) {
  const s = useApi('/changes');
  const d = s.data, run = d?.run, sp = d?.since_publication;
  const limit = full ? 10 : 3;
  return (
    <section class={`hd-panel hb-chg${full ? ' hb-chg--full' : ''}`} aria-labelledby="chg-h" data-changes-panel data-run={d ? (run ? run.period : 'none') : undefined}>
      <h2 class="hd-h" id="chg-h">{full ? X.fullTitle : X.title}</h2>
      <State s={s}>{d && (run ? <>
        <p class="hd-note" data-changes-lede>{fill(X.runLine, { period: fmtPeriod(run.period), from: longDay(run.started_at), to: longDay(run.finished_at ?? run.started_at) })}{run.status === 'partial' ? ` ${X.partial}` : ''}</p>
        <div class="hb-chg__grid hb-chg__grid--4">
          <List id="new" list={d.new} title={X.lists.new[0]} note={X.lists.new[1]} limit={limit} />
          <List id="changed" list={d.changed} title={X.lists.changed[0]} note={X.lists.changed[1]} limit={limit} />
          <List id="newly_verified" list={d.newly_verified} title={X.lists.newly_verified[0]} note={X.lists.newly_verified[1]} limit={limit} />
          <List id="ended" list={d.ended} title={X.lists.ended[0]} note={X.lists.ended[1]} limit={limit} />
        </div>
        {d.ended.unpublished > 0 && <p class="hb-small hb-muted" style="margin:14px 0 0">{fill(X.unpublished, { n: num(d.ended.unpublished) })}</p>}
      </> : <>
        <p class="hb-chg__honest" data-changes-lede role="note">{d.schedule?.enabled && d.schedule.next_run_at ? fill(X.noRun, { date: longDay(d.schedule.next_run_at), days: sp.days }) : fill(X.noRunNoDate, { days: sp.days })}</p>
        <div class="hb-chg__grid hb-chg__grid--2">
          <List id="published" list={sp.published} title={fill(X.lists.published[0], { days: sp.days })} note={fill(X.lists.published[1], { date: longDay(sp.since) })} limit={limit} moreHref={`${HUB}/regulations/`} />
          <List id="verified_primary" list={sp.verified_primary} title={fill(X.lists.verified_primary[0], { days: sp.days })} note={fill(X.lists.verified_primary[1], { date: longDay(sp.since) })} limit={limit} moreHref={`${HUB}/regulations/?outcome=verified_primary`} />
        </div>
      </>)}</State>
      {!full && <p class="hd-more"><a href={`${HUB}/changes/`}>{X.all} →</a></p>}
      {full && d && <p class="hb-small hb-muted" style="margin:16px 0 0">{fill(X.capNote, { n: d.cap })} <a href={`${HUB}/methodology/#monitoring`}>{X.how} →</a></p>}
    </section>
  );
}
