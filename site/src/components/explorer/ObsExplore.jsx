// "Explore records" of an observatory (owner, 2 Dec 2026): the full explorer over each tracker's published items, one
// tracker at a time (a switcher with each tracker's count), drawn in the page and opening over the whole window. The
// tracker is in the address (xt), with the explorer's own x-keys. A linked tracker's items are a database's records: it
// links there instead. Show what exists first: a tracker whose items have a "not yet assessed" state opens on
// "Evidence first" (adapters.js trackerAdapter).
import { useEffect, useMemo, useState } from 'preact/hooks';
import FullExplorer, { writeX } from './FullExplorer.jsx';
import { trackerAdapter } from './adapters.js';
import { num } from '../dbviz/lib.js';
import X from '../../content/explorer.json';

const strip = (s) => String(s ?? '').replace(/^DRAFT — /, '');
const param = (k) => (typeof location === 'undefined' ? null : new URLSearchParams(location.search).get(k));

export default function ObsExplore({ overview }) {
  const all = (overview?.trackers ?? []).filter((t) => t.view === 'table' || t.view === 'calendar');
  // What exists first (owner, 2 Dec 2026): trackers with published items first, in their own order.
  const trackers = useMemo(() => [...all].sort((a, b) => (b.items > 0) - (a.items > 0)), [overview]);
  const links = (overview?.trackers ?? []).filter((t) => t.view === 'link');
  const [key, setKey] = useState(() => (trackers.some((t) => t.key === param('xt')) ? param('xt') : trackers.find((t) => t.items > 0)?.key ?? trackers[0]?.key));
  const [full, setFull] = useState(() => param('fx') === '1');
  useEffect(() => { const pop = () => setFull(param('fx') === '1'); addEventListener('popstate', pop); return () => removeEventListener('popstate', pop); }, []);
  const def = trackers.find((t) => t.key === key);
  const load = useMemo(() => () => Promise.resolve(trackerAdapter(overview, def)), [key, overview]);
  if (!trackers.length) return <p class="fx-muted">{strip(X.text.noTrackers)}</p>;
  const pick = (k) => { if (k === key) return; writeX(null, { extra: { xt: k } }); setKey(k); };
  const goFull = (v) => {
    const u = new URL(location.href);
    if (v) { u.searchParams.set('fx', '1'); history.pushState(history.state, '', u.toString()); } else { u.searchParams.delete('fx'); history.replaceState(history.state, '', u.toString()); }
    setFull(v);
  };
  const head = (
    <div class="fx-trackers" role="group" aria-label={X.ui.tracker}>
      {trackers.map((t) => <button type="button" class="fx-seg fx-seg--t" aria-pressed={t.key === key ? 'true' : 'false'} onClick={() => pick(t.key)}>{t.label} <span class="fx-seg__n">{t.items == null ? '' : num(t.items)}</span></button>)}
    </div>
  );
  return (
    <div class="fx-obs" data-no-justify>
      <p class="fx-obs__lede">{strip(X.text.ledeObs)}</p>
      {def && <FullExplorer key={key} load={load} loadKey={key} full={full} onFull={goFull} inline heading={def.label} head={head} />}
      {links.length > 0 && <ul class="fx-obs__links">{links.map((t) => <li>{t.label}: {strip(X.text.trackerLink)} {t.database?.url || t.database?.page ? <a href={t.database.url ?? t.database.page}>{t.database.name ?? t.label} →</a> : null}</li>)}</ul>}
    </div>
  );
}
