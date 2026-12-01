// aipolicy Monthly (and the aipolicy Weekly editions before it) on the website: the archive (GET /v1/newsletter/editions), one edition (GET /v1/newsletter/editions/:n)
// and the e-mail preferences page (GET/POST /v1/newsletter/preferences?token=). Only editions already sent to
// subscribers are public; drafts and approved-but-unsent editions are never served.
import { EmptyNext } from '../news/parts.jsx';
import { useEffect, useState } from 'preact/hooks';
import W from '../../content/weekly/ui.json';
import { getJson, apiEnabled } from '../../lib/news.js';
import { apiPost } from '../../lib/api.js';
import { publicOrigin } from '../../lib/app-mode.js';
import { brandify } from '../Brand.jsx';
/** "1 page", "3 pages" (QA F17). */
const pagesText = (n) => `${n} ${Number(n) === 1 ? W.page : W.pages}`;

const day = (d) => (d ? new Date(`${String(d).slice(0, 10)}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }) : '');
const SAVED = 'aipolicy.weekly.saved';
const savedList = () => { try { return JSON.parse(localStorage.getItem(SAVED) || '[]'); } catch { return []; } };

// ---------------------------------------------------------------- archive
export function WeeklyArchive() {
  const [items, setItems] = useState(null);
  const [state, setState] = useState(apiEnabled ? 'loading' : 'offline');
  useEffect(() => {
    if (!apiEnabled) return;
    getJson('/v1/newsletter/editions').then((r) => { if (r.ok) { setItems(r.data.items); setState('ok'); } else setState('failed'); });
  }, []);
  if (state === 'offline') return <p class="wk-muted">{W.archiveOffline}</p>;
  if (state === 'failed') return <p class="wk-muted" role="alert">{W.archiveFailed}</p>;
  if (state === 'loading') return <p class="wk-muted" aria-busy="true">{W.loading}</p>;
  if (!items.length) return <div class="wk-empty"><p class="wk-empty__title">{W.archiveEmpty}</p><p class="wk-muted">{W.archiveEmptyNote}</p><EmptyNext only={['digest', 'hub']} /></div>;
  return (<>
    {items.some((e) => e.cadence === 'weekly') && <p class="wk-muted" data-weekly-note>{brandify(W.archiveWeeklyNote)}</p>}
    <ol class="wk-archive">
      {items.map((e) => (
        <li class="wk-archive__item">
          <p class="wk-archive__meta">{e.cadence === 'weekly' && <>{brandify(W.weeklyTitle)} · </>}<span class="wk-num">{W.edition} {e.number}</span> · {day(e.publishedOn)} · {W.period} {day(e.periodStart)} – {day(e.periodEnd)}{e.pages ? ` · ${pagesText(e.pages)}` : ''}</p>
          <h2 class="wk-archive__title"><a href={`/newsletter/edition/?n=${e.number}`}>{e.headline}</a></h2>
          {e.summary && <p class="wk-archive__summary">{e.summary}</p>}
          {e.categories?.length > 0 && <p class="wk-archive__sections"><span class="visually-hidden">{W.sectionsLabel}: </span>{e.categories.map((c) => W.sections[c] ?? c).join(' · ')}</p>}
          <p class="wk-archive__links"><a href={`/newsletter/edition/?n=${e.number}`}>{W.readOnline}</a>{e.pdf && <> · <a href={e.pdf} target="_blank" rel="noopener">{W.pdf}</a></>}</p>
        </li>
      ))}
    </ol>
  </>);
}

// ---------------------------------------------------------------- one edition
export function WeeklyEdition() {
  const [e, setE] = useState(null);
  const [state, setState] = useState(apiEnabled ? 'loading' : 'offline');
  const [saved, setSaved] = useState(false);
  const [note, setNote] = useState('');
  const [n, setN] = useState(null);
  useEffect(() => {
    const num = Number(new URLSearchParams(location.search).get('n'));
    setN(num);
    if (!apiEnabled) return;
    if (!num) { setState('missing'); return; }
    setSaved(savedList().some((x) => x.n === num));
    getJson(`/v1/newsletter/editions/${num}`).then((r) => {
      if (r.ok) { setE(r.data); setState('ok'); document.title = `${r.data.content.headline} — ${r.data.cadence === 'weekly' ? W.weeklyTitle : W.archiveTitle} No. ${num}`; } else setState(r.status === 404 ? 'missing' : 'failed');
    });
  }, []);
  if (state === 'offline') return <p class="wk-muted">{W.archiveOffline}</p>;
  if (state === 'loading') return <p class="wk-muted" aria-busy="true">{W.loading}</p>;
  if (state === 'missing') return <div class="wk-empty"><h1 class="wk-empty__title">{W.notFound}</h1><p><a href="/newsletter/">{W.allEditions} →</a></p></div>;
  if (state === 'failed') return <p class="wk-muted" role="alert">{W.archiveFailed}</p>;
  const c = e.content;
  // An edition of the Weekly archive keeps its wording as published.
  const wk = e.cadence === 'weekly';
  const L = { name: wk ? W.weeklyName : W.name, tagline: wk ? W.weeklyTagline : W.tagline, glance: wk ? W.weeklyAtAGlance : W.atAGlance, watch: wk ? W.weeklyWatchNext : W.watchNext,
    disclosure: wk ? W.weeklyDisclosure : c.drafting === 'template' ? W.disclosureTemplate : W.disclosure };
  const linkOf = (cites = []) => { const s = cites.map((x) => e.sources[x]).find(Boolean); return s ? s.platformUrl || s.url : null; };
  // Numbered references in order of first citation, as in the e-mail.
  const order = [];
  const mark = (cites = []) => cites.filter((x) => e.sources[x]).map((x) => { if (!order.includes(x)) order.push(x); return order.indexOf(x) + 1; });
  const sup = (cites) => { const ns = mark(cites); return ns.length ? <sup class="wk-ref">{ns.map((k, i) => <>{i ? ',' : ''}<a href={`#ref-${k}`}>{k}</a></>)}</sup> : null; };
  const share = async () => {
    const url = `${publicOrigin()}${location.pathname}${location.search}`;
    try { if (navigator.share) { await navigator.share({ title: c.headline, url }); return; } await navigator.clipboard.writeText(url); setNote(W.copied); } catch { /* cancelled */ }
  };
  const toggleSave = () => {
    const list = savedList().filter((x) => x.n !== n);
    if (!saved) list.unshift({ n, headline: c.headline, at: new Date().toISOString() });
    try { localStorage.setItem(SAVED, JSON.stringify(list.slice(0, 100))); } catch { /* storage unavailable */ }
    setSaved(!saved); setNote(saved ? '' : W.savedNote);
  };
  const body = (
    <>
      <h1 class="wk-h1">{c.headline}</h1>
      <p class="wk-intro">{c.intro}</p>
      {c.key_developments?.length > 0 && <aside class="wk-box"><h2 class="wk-boxh">{W.keyDevelopments}</h2><ul>{c.key_developments.map((k) => <li>{k.text}{sup(k.cites)}</li>)}</ul></aside>}
      {c.at_a_glance?.length > 0 && <section class="wk-glance"><h2 class="wk-boxh">{L.glance}</h2><dl>{c.at_a_glance.map((a) => <><dt>{a.label}</dt><dd>{a.text}{sup(a.cites)}</dd></>)}</dl></section>}
      {c.editorial_note && <p class="wk-note"><strong>{W.editorsNote}</strong> {c.editorial_note}</p>}
      {c.sections.map((s) => (
        <section class="wk-sec" aria-labelledby={`sec-${s.id}`}>
          <p class="wk-kicker">{W.sections[s.id] ?? s.title}</p>
          <h2 class="wk-h2" id={`sec-${s.id}`}>{s.title || W.sections[s.id]}</h2>
          {s.intro && <p class="wk-lead">{s.intro}</p>}
          {s.items.map((i) => (
            <article class="wk-item">
              <h3 class="wk-h3">{i.heading}</h3>
              {(i.where || i.who) && <p class="wk-meta">{[i.where, i.who].filter(Boolean).join(' · ')}</p>}
              <p>{i.what}{sup(i.cites)}</p>
              <p><strong class="wk-label">{W.whyItMatters}</strong> {i.why}</p>
              {i.next && <p><strong class="wk-label">{W.next}</strong> {i.next}</p>}
            </article>
          ))}
        </section>
      ))}
      {(c.datasets ?? []).map((d) => (
        <section class="wk-sec" aria-labelledby={`ds-${d.id}`}>
          <h2 class="wk-h2" id={`ds-${d.id}`}>{d.title}</h2>
          {d.intro && <p class="wk-lead">{d.intro}</p>}
          {d.items.map((i) => { const href = linkOf(i.cites); return (
            <article class="wk-item">
              {(i.label || i.date) && <p class="wk-meta">{[i.label, i.date ? day(i.date) : null].filter(Boolean).join(' · ')}</p>}
              <h3 class="wk-h3">{href ? <a href={href}>{i.heading}</a> : i.heading}{sup(i.cites)}</h3>
              {i.text && <p>{i.text}</p>}
            </article>); })}
        </section>
      ))}
      {c.news?.length > 0 && <section class="wk-sec" aria-labelledby="ds-news"><h2 class="wk-h2" id="ds-news">{W.newsThisMonth}</h2>
        {c.news.map((n) => { const href = linkOf(n.cites); return (
          <article class="wk-item">{n.date && <p class="wk-meta">{day(n.date)}</p>}<h3 class="wk-h3">{href ? <a href={href}>{n.headline}</a> : n.headline}{sup(n.cites)}</h3>{n.summary && <p>{n.summary}</p>}</article>); })}</section>}
      {c.platform?.length > 0 && <section class="wk-sec"><h2 class="wk-h2">{W.fromThePlatform}</h2>{c.platform.map((x) => <p>{x.text}{sup(x.cites)}</p>)}</section>}
      {c.watch_next?.length > 0 && <section class="wk-sec"><h2 class="wk-h2">{L.watch}</h2><dl class="wk-watch">{c.watch_next.map((w) => <><dt>{w.date && /^\d{4}-\d{2}-\d{2}$/.test(w.date) ? day(w.date) : W.comingUp}</dt><dd>{w.text}{sup(w.cites)}</dd></>)}</dl></section>}
    </>
  );
  return (
    <article class="wk-edition">
      <header class="wk-mast">
        <p class="wk-mast__name">{brandify(L.name)}</p>
        <p class="wk-mast__tag">{L.tagline}</p>
        <p class="wk-mast__ed">{W.edition} {e.number} · {day(e.publishedOn)} · {W.period} {day(e.periodStart)} – {day(e.periodEnd)}</p>
      </header>
      <div class="wk-tools">
        <button type="button" class="np-btn" onClick={share}>{W.share}</button>
        <button type="button" class="np-btn" aria-pressed={saved} onClick={toggleSave}>{saved ? W.saved : W.save}</button>
        {e.pdf && <a class="np-btn" href={e.pdf} target="_blank" rel="noopener">{W.pdf}{e.pages ? ` · ${pagesText(e.pages)}` : ''}</a>}
        {note && <span class="wk-muted" role="status">{note}</span>}
      </div>
      <div class="wk-body">
        {body}
        <section class="wk-sec"><h2 class="wk-h2">{W.sources}</h2>
          <ol class="wk-srcs">{order.map((id, k) => { const s = e.sources[id]; const href = s.url || s.platformUrl;
            return <li id={`ref-${k + 1}`}>{href ? <a href={href} target="_blank" rel="noopener noreferrer">{s.title}</a> : s.title}{s.platformUrl && s.platformUrl !== href && <> · <a href={s.platformUrl}>{brandify(W.onAipolicy)}</a></>}</li>; })}</ol></section>
        <p class="wk-foot">{brandify(L.disclosure)} {W.corrections} <a href="/contact/">{W.contactPage}</a>.</p>
        <p class="wk-pager"><a href="/newsletter/">{W.allEditions}</a>{e.number > 1 && <> · <a href={`/newsletter/edition/?n=${e.number - 1}`}>{W.previous}</a></>}</p>
      </div>
    </article>
  );
}

// ---------------------------------------------------------------- preferences
const TOPICS = ['policy', 'research', 'society', 'watch'];
export function WeeklyPreferences() {
  const [token, setToken] = useState('');
  const [topics, setTopics] = useState([]);
  const [state, setState] = useState(apiEnabled ? 'loading' : 'offline');
  const [msg, setMsg] = useState('');
  useEffect(() => {
    const t = new URLSearchParams(location.search).get('token') || '';
    setToken(t);
    if (!apiEnabled) return;
    if (!t) { setState('invalid'); return; }
    getJson(`/v1/newsletter/preferences?token=${encodeURIComponent(t)}`).then((r) => { if (r.ok) { setTopics(r.data.topics ?? []); setState('ok'); } else setState('invalid'); });
  }, []);
  const save = async (ev) => {
    ev.preventDefault();
    setMsg('');
    const r = await apiPost(`/v1/newsletter/preferences?token=${encodeURIComponent(token)}`, { topics, frequency: 'monthly', language: 'en' });
    setMsg(r.ok ? W.prefsSaved : r.status === 404 ? W.prefsInvalid : W.prefsFailed);
  };
  const unsubscribe = `/newsletter/unsubscribe/?token=${encodeURIComponent(token)}`;
  if (state === 'offline') return <p class="wk-muted">{W.archiveOffline}</p>;
  if (state === 'loading') return <p class="wk-muted" aria-busy="true">{W.loading}</p>;
  if (state === 'invalid') return <p class="wk-muted" role="alert">{W.prefsInvalid}</p>;
  return (
    <form class="wk-prefs" onSubmit={save}>
      <fieldset><legend>{W.prefsTopics}</legend>
        {TOPICS.map((k) => <label class="wk-check"><input type="checkbox" checked={topics.includes(k)} onChange={() => setTopics(topics.includes(k) ? topics.filter((x) => x !== k) : [...topics, k])} />{W.sections[k]}</label>)}
        <p class="wk-muted">{W.prefsTopicsNote}</p>
      </fieldset>
      <fieldset><legend>{W.prefsFrequency}</legend><label class="wk-check"><input type="radio" checked readOnly />{W.prefsMonthly}</label></fieldset>
      <fieldset><legend>{W.prefsLanguage}</legend><label class="wk-check"><input type="radio" checked readOnly />{W.prefsEnglish}</label></fieldset>
      <button type="submit" class="np-btn np-btn--ink">{W.prefsSave}</button>
      {msg && <p class="wk-muted" role="status" style="margin-top:12px">{msg}</p>}
      <div class="wk-unsub"><a href={unsubscribe}>{brandify(W.prefsUnsubscribe)}</a><p class="wk-muted">{W.prefsUnsubscribeNote}</p></div>
    </form>
  );
}
