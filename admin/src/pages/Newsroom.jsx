import { useState, useEffect, useMemo, useRef } from 'preact/hooks';
import { api, useLoad, PageHeader, Loading, Empty, Button, Dialog, Field, Search, Icon, fmtDateTime, ago, toast, errText } from '../ui.jsx';
import { NEWS_KIND, TOPICS } from './NewsDesk.jsx';
import { DEMO } from 'backend';

// AI Policy News: the daily edition, run like a news agency desk.
// The crawler reads the international source register every 30 minutes, groups coverage of the same event,
// and AI drafts the strongest stories. Editors see each draft exactly as readers will, check it, and publish
// 8 to 12 a day. Nothing appears on the website or in the app until an editor accepts it.

const TIER = { 1: 'Primary or wire', 2: 'Established newsroom', 3: 'Specialist or discovery' };
const CATEGORY = { wire: 'News agency', media: 'Newsroom', specialist: 'Specialist outlet', government: 'Government', regulator: 'Regulator', parliament: 'Parliament', court: 'Court', multilateral: 'Multilateral body', standards: 'Standards body', research: 'Research institute', civil_society: 'Civil society', company: 'AI company', search: 'Search' };
const OFFICIAL = new Set(['government', 'regulator', 'parliament', 'court', 'multilateral', 'standards']);
const REGIONS = ['Europe', 'Americas', 'Asia', 'Africa', 'Oceania', 'Global'];
const HEALTH = { ok: ['ok', 'Working'], unverified: ['work', 'Not yet checked'], failing: ['off', 'Failing'], off: ['off', 'Switched off'] };
const HYPE = /\b(landmark|sweeping|groundbreaking|ground-breaking|historic|unprecedented|game[- ]changing|major|revolutionary|massive|huge|shock(ing)?|bombshell)\b/i;
const RELATIVE = /\b(today|yesterday|tomorrow|this week|last week|this morning|tonight)\b/i;
const label = (t) => t.replace(/_/g, ' ');
const words = (t) => (t || '').split(/\s+/).filter(Boolean).length;
/** Where the panel loads a story's picture from: generated pictures come from the API (drafts are not public). */
export const imgSrc = (s) => (!s.image ? null : s.image.kind === 'generated' && !DEMO ? `/admin/api/desk/stories/${s.id}/picture?v=${encodeURIComponent(s.updated_at || '')}` : s.image.url);
const hhmm = (d) => (d ? new Date(d).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : '');

/** Editorial checks an editor would run by eye; computed live, so edits update them as you type. */
function checks(s) {
  const pubs = new Set(s.items.map((i) => i.source));
  const official = s.items.some((i) => OFFICIAL.has(i.category));
  const text = `${s.headline || ''} ${s.dek || ''} ${s.why_it_matters || ''}`;
  return [
    { ok: !!s.headline && s.headline.length <= 90, text: `Headline ${s.headline?.length ?? 0}/90 characters` },
    { ok: !!s.dek && s.dek.length <= 300, text: `Summary ${s.dek?.length ?? 0}/300 characters` },
    { ok: (s.why_it_matters || '').length <= 220, text: `Why it matters ${(s.why_it_matters || '').length}/220 characters` },
    { ok: pubs.size >= 2 || official, text: official ? 'Official source among the sources' : `${pubs.size} publisher${pubs.size === 1 ? '' : 's'} (two or more, or an official source)` },
    { ok: s.grounding?.ok !== false, text: s.grounding?.ok === false ? 'Automatic fact checks flagged something (see below)' : 'Quotes and numbers found in the sources' },
    { ok: !HYPE.test(text), text: HYPE.test(text) ? `Remove “${text.match(HYPE)[0]}”: no adjectives of significance` : 'No hype words' },
    { ok: !RELATIVE.test(text), text: RELATIVE.test(text) ? `Replace “${text.match(RELATIVE)[0]}” with a date` : 'Dates written as dates' },
    { ok: (s.jurisdictions || []).length > 0, text: 'Jurisdiction tagged' },
    { ok: words(s.body) >= 140 && words(s.body) <= 280, text: s.body ? `Article ${words(s.body)} words (about 200)` : 'No article text yet' },
    { ok: !!s.image, text: s.image ? (s.image.kind === 'source' ? 'Picture: publisher’s image (check you may use it)' : 'Picture: AI illustration, labelled') : 'No picture yet' },
  ];
}

// ---------------------------------------------------------------- preview: the story as readers will see it
function SiteCard({ s, lead }) {
  const primary = s.items.find((i) => i.id === s.primary_item) || s.items[0];
  return (
    <article class={`pv-item${lead ? ' pv-item--lead' : ''}`}>
      {imgSrc(s) && <div class="pv-img"><img src={imgSrc(s)} alt={s.image.alt || ''} loading="lazy" /></div>}
      <div class="pv-meta"><span class="pv-source">{primary?.source}</span><span>{s.published_at ? hhmm(s.published_at) : 'now'}</span></div>
      <h3 class="pv-title"><a href={primary?.url} target="_blank" rel="noopener noreferrer">{s.headline || 'Headline'}</a></h3>
      {s.dek && <p class="pv-summary">{s.dek}</p>}
      {s.why_it_matters && <p class="pv-why"><strong>Why it matters:</strong> {s.why_it_matters}</p>}
      {s.body && <p class="pv-more">Read the article →</p>}
      {s.items.length > 1 && <p class="pv-sources">▸ {s.items.length} sources</p>}
      <div class="pv-tags">{(s.jurisdictions || []).map((j) => <span class="pv-tag pv-tag--j">{j}</span>)}{(s.topics || []).map((t) => <span class="pv-tag">{label(t)}</span>)}</div>
    </article>
  );
}

const OFFICIAL_CAT = OFFICIAL;
function StoryPage({ s }) {
  const date = new Date(s.published_at || Date.now()).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  return (
    <article class="pv-story">
      <p class="pv-eyebrow">AI Policy News · {NEWS_KIND[s.kind] || 'News'}</p>
      <h1 class="pv-story__title">{s.headline || 'Headline'}</h1>
      {s.dek && <p class="pv-story__dek">{s.dek}</p>}
      <p class="pv-story__meta">{date} · {(s.jurisdictions || []).join(', ')} · {s.items.length} source{s.items.length === 1 ? '' : 's'}</p>
      {imgSrc(s) && <figure class="pv-story__fig"><img src={imgSrc(s)} alt={s.image.alt || ''} /><figcaption>{s.image.credit}</figcaption></figure>}
      <div class="pv-story__body">{(s.body || '').split(/\n{2,}/).filter(Boolean).map((p) => <p>{p}</p>)}</div>
      {s.why_it_matters && <div class="pv-story__why"><strong>Why it matters</strong><p>{s.why_it_matters}</p></div>}
      <h2 class="pv-story__h">Sources</h2>
      <ol class="pv-story__src">{s.items.map((i) => <li><a href={i.url} target="_blank" rel="noopener noreferrer">{i.title}</a> <span>{i.source}{OFFICIAL_CAT.has(i.category) ? ' · official' : ''}</span></li>)}</ol>
      <div class="pv-tags">{(s.topics || []).map((t) => <span class="pv-tag">{label(t)}</span>)}</div>
      <p class="pv-story__note">aipolicy writes each story from the sources listed and checks every quote and number against them. Corrections are noted on the story.</p>
    </article>
  );
}

function Preview({ s }) {
  const [view, setView] = useState('story');
  return (
    <div class="stack" style="gap:10px">
      <div class="chips" role="group" aria-label="Preview">
        {[['story', 'Full story page'], ['lead', 'Website: top story'], ['card', 'Website: in the list'], ['app', 'App']].map(([v, l]) => <button type="button" class="chip" aria-pressed={view === v} onClick={() => setView(v)}>{l}</button>)}
      </div>
      <div class={`pv${view === 'app' ? ' pv--app' : ''}`} aria-label="Preview of the published story">
        {view === 'story' ? <div class="pv-page"><StoryPage s={s} /></div> : view === 'app' ? (
          <div class="pv-phone"><div class="pv-phone__screen">
            <p class="pv-eyebrow">● Newsroom</p><p class="pv-h2">AI Policy News</p>
            <SiteCard s={s} />
          </div></div>
        ) : (
          <div class="pv-page"><p class="pv-eyebrow">Newsroom</p><p class="pv-h2">AI Policy News</p>
            <div class={view === 'lead' ? '' : 'pv-grid'}><SiteCard s={s} lead={view === 'lead'} />{view === 'card' && <div class="pv-item pv-item--ghost" aria-hidden="true" />}</div>
          </div>
        )}
      </div>
      <p class="muted" style="font-size:12.5px; margin:0">The headline links to the {s.items.find((i) => i.id === s.primary_item) ? 'primary source' : 'first source'}. Readers can open the list of all sources.</p>
    </div>
  );
}

// ---------------------------------------------------------------- the desk: queue + story panel
function StoryPanel({ s, onChanged, onReject }) {
  const [edit, setEdit] = useState(null);
  const [busy, setBusy] = useState('');
  useEffect(() => { setEdit(null); }, [s.id]);
  const live = edit ? { ...s, ...edit, jurisdictions: edit.jurisdictions.split(/[,\s]+/).map((x) => x.trim().toUpperCase()).filter(Boolean) } : s;
  const list = checks(live);
  const failing = list.filter((c) => !c.ok).length;
  const act = async (what, msg, method = 'POST', body) => {
    setBusy(what);
    const r = await api(method, what === 'save' ? `/desk/stories/${s.id}` : `/desk/stories/${s.id}/${what}`, body);
    setBusy('');
    if (!r.ok) return toast(r.data?.error === 'ai_unavailable' ? 'No AI model is set up. An admin can add one under AI & automation.' : r.data?.fields ? 'Check the highlighted lengths: headline 10–90, summary 10–320 characters.' : errText(r), 'bad');
    toast(msg); if (what === 'save') setEdit(null); onChanged();
  };
  const startEdit = () => setEdit({ headline: s.headline || '', dek: s.dek || '', body: s.body || '', why_it_matters: s.why_it_matters || '', kind: s.kind || 'government', jurisdictions: (s.jurisdictions || []).join(', '), topics: s.topics || [] });
  const set = (k) => (e) => setEdit({ ...edit, [k]: e.currentTarget.value });
  const save = () => act('save', 'Changes saved', 'PUT', { ...edit, jurisdictions: live.jurisdictions });

  return (
    <div class="stack">
      <div class="card card__pad stack" style="gap:12px">
        <div class="row" style="gap:8px">
          {s.kind && <span class="pill pill--info">{NEWS_KIND[s.kind] || s.kind}</span>}
          {s.status === 'published' && <span class="pill pill--ok">Published {fmtDateTime(s.published_at)}</span>}
          {s.status === 'rejected' && <span class="pill pill--off">{s.rejected_by_ai ? 'Rejected by AI' : 'Rejected'}</span>}
          {s.status === 'candidate' && <span class="pill pill--work">Not drafted yet</span>}
          <span class="spacer" />
          <span class="muted" style="font-size:12.5px">{s.drafted_at ? `Drafted ${ago(s.drafted_at)}` : `First seen ${ago(s.first_seen_at)}`}{s.edited ? ' · edited' : ''}</span>
        </div>
        <div class="row" style="gap:8px">
          {edit ? <>
            <Button variant="primary" loading={busy === 'save'} onClick={save}><Icon name="check" size={16} />Save changes</Button>
            <Button variant="ghost" onClick={() => setEdit(null)}>Discard</Button>
          </> : s.status === 'published' ? <>
            <Button onClick={startEdit}><Icon name="note" size={16} />Correct</Button>
            <Button variant="danger" loading={busy === 'unpublish'} onClick={() => act('unpublish', 'Taken off the website and the app')}>Take off the website</Button>
          </> : <>
            <Button variant="primary" disabled={!s.headline || !s.dek} loading={busy === 'accept'} onClick={() => act('accept', 'Published on the website and in the app')}><Icon name="check" size={16} />Publish</Button>
            {s.headline && <Button onClick={startEdit}><Icon name="note" size={16} />Edit</Button>}
            <Button loading={busy === 'redraft'} onClick={() => act('redraft', 'Redrafted from the sources')}><Icon name="refresh" size={16} />{s.headline ? 'Redraft' : 'Draft with AI'}</Button>
            {s.status !== 'rejected' && <Button variant="ghost" onClick={onReject}>Reject</Button>}
          </>}
        </div>
        {s.status === 'rejected' && <p style="margin:0"><strong>Reason:</strong> {s.reject_reason}</p>}
      </div>

      {edit && <div class="card card__pad stack" style="gap:12px">
        <Field label={`Headline (${edit.headline.length}/90)`}><input id="nr-headline" class="input" maxLength={90} value={edit.headline} onInput={set('headline')} /></Field>
        <Field label={`Summary (${edit.dek.length}/300)`} hint="Two sentences: who, what, when. Facts as the sources state them."><textarea id="nr-dek" class="textarea" maxLength={320} value={edit.dek} onInput={set('dek')} /></Field>
        <Field label={`Article (${words(edit.body)} words; aim for about 200)`} hint="Three or four short paragraphs, separated by an empty line. Every sentence must be backed by the sources."><textarea id="nr-body" class="textarea" style="min-height:260px" maxLength={2400} value={edit.body} onInput={set('body')} /></Field>
        <Field label={`Why it matters (${edit.why_it_matters.length}/220)`} hint="One sentence for a regulator or compliance reader. Leave empty rather than speculate."><textarea id="nr-why" class="textarea" style="min-height:60px" maxLength={240} value={edit.why_it_matters} onInput={set('why_it_matters')} /></Field>
        <div class="grid grid--2">
          <Field label="Kind"><select id="nr-kind" class="select" value={edit.kind} onChange={set('kind')}>{Object.entries(NEWS_KIND).map(([k, v]) => <option value={k}>{v}</option>)}</select></Field>
          <Field label="Jurisdictions" hint="Country codes, EU or INT"><input id="nr-jur" class="input" value={edit.jurisdictions} onInput={set('jurisdictions')} /></Field>
        </div>
        <fieldset style="border:0; padding:0; margin:0"><legend style="font-size:13px; font-weight:600; margin-bottom:8px">Topics (up to 6)</legend>
          <div class="chips">{TOPICS.map((t) => <button type="button" class="chip" aria-pressed={edit.topics.includes(t)} onClick={() => setEdit({ ...edit, topics: edit.topics.includes(t) ? edit.topics.filter((x) => x !== t) : [...edit.topics, t].slice(0, 6) })}>{label(t)}</button>)}</div>
        </fieldset>
      </div>}

      {(live.headline || s.status === 'published') && s.status !== 'rejected' && <Pictures s={s} onChanged={onChanged} />}
      {(live.headline || s.status === 'published') ? <div class="card card__pad"><h2 class="nr-h">How it will look</h2><Preview s={live} /></div>
        : <div class="card card__pad"><h2 class="nr-h">{s.items[0]?.title}</h2><p class="muted" style="margin:0">Not drafted yet. Press “Draft with AI” to write it from the sources.</p></div>}

      {s.status !== 'rejected' && s.status !== 'candidate' && <div class="card card__pad">
        <h2 class="nr-h">Editor’s checklist {failing ? <span class="pill pill--work">{failing} to fix</span> : <span class="pill pill--ok">All clear</span>}</h2>
        <ul class="nr-checks">{list.map((c) => <li class={c.ok ? 'ok' : 'no'}><Icon name={c.ok ? 'check' : 'alert'} size={16} />{c.text}</li>)}</ul>
        {s.grounding?.ok === false && <ul class="nr-issues">{s.grounding.issues.map((i) => <li>{i}</li>)}</ul>}
      </div>}

      {!!s.key_facts?.length && <div class="card card__pad">
        <h2 class="nr-h">Facts checked against the sources</h2>
        <ul class="stack" style="gap:10px; padding:0; margin:0; list-style:none">{s.key_facts.map((k) => <li><strong>{k.text}</strong><blockquote class="nr-quote">“{k.quote}”</blockquote><span class="muted" style="font-size:12.5px">{k.url ? <a href={k.url} target="_blank" rel="noopener noreferrer">{k.publisher}</a> : k.publisher}</span></li>)}</ul>
      </div>}

      <div class="card card__pad">
        <h2 class="nr-h">Sources ({s.items.length})</h2>
        <ul class="stack" style="gap:8px; padding:0; margin:0; list-style:none">{s.items.map((i) => <li>
          <a href={i.url} target="_blank" rel="noopener noreferrer"><strong>{i.title}</strong></a>
          <div class="muted" style="font-size:12.5px">{i.source} · {CATEGORY[i.category] || i.category} · {TIER[i.tier] || ''}{i.id === s.primary_item ? ' · primary source' : ''}{i.text_status === 'robots' ? ' · text not read (robots.txt)' : ''}</div>
        </li>)}</ul>
      </div>
    </div>
  );
}

function Pictures({ s, onChanged }) {
  const { data, reload } = useLoad(`/desk/stories/${s.id}/images`);
  const [brief, setBrief] = useState('');
  const [busy, setBusy] = useState('');
  const set = async (body, msg) => {
    setBusy(body.kind + (body.url || ''));
    const r = await api('POST', `/desk/stories/${s.id}/image`, body);
    setBusy('');
    if (!r.ok) return toast(r.data?.error === 'ai_unavailable' ? 'No image model is set up (OpenAI key needed).' : r.data?.error === 'ai_failed' ? 'The illustration could not be created. Try again.' : errText(r), 'bad');
    toast(msg); reload(); onChanged();
  };
  return (
    <div class="card card__pad stack" style="gap:12px">
      <h2 class="nr-h" style="margin:0">Picture</h2>
      <div class="pic">
        <div class="pic__now">{imgSrc(s) ? <img src={imgSrc(s)} alt={s.image.alt || ''} /> : <span class="muted">No picture</span>}</div>
        <div class="stack" style="gap:8px; min-width:0">
          {s.image && <p style="margin:0; font-size:13.5px"><strong>{s.image.kind === 'generated' ? 'AI illustration (used because the sources have no photo)' : 'Photo from the source'}</strong> · {s.image.credit}</p>}
          {s.image?.kind === 'source' && <div class="notice notice--warn"><Icon name="alert" size={16} /><span>The photo belongs to its publisher and is credited under the story. Check that the publisher allows reuse, or replace it with an illustration.</span></div>}
          <Field label="Describe the illustration (optional)" hint="Objects and setting only: no people, faces, text or logos. Leave empty to use the AI’s suggestion."><input id="pic-brief" class="input" value={brief} maxLength={300} onInput={(e) => setBrief(e.currentTarget.value)} /></Field>
          <div class="row" style="gap:8px">
            <Button loading={busy === 'generate'} disabled={data && !data.canGenerate} onClick={() => set({ kind: 'generate', ...(brief.trim().length >= 5 ? { brief: brief.trim() } : {}) }, 'Illustration created')}><Icon name="refresh" size={15} />{s.image?.kind === 'generated' ? 'Create a new illustration' : 'Use an AI illustration instead'}</Button>
            {s.image && <Button variant="ghost" loading={busy === 'none'} onClick={() => set({ kind: 'none' }, 'Picture removed')}>Remove picture</Button>}
          </div>
        </div>
      </div>
      {!!data?.candidates?.length && <div>
        <p style="margin:0 0 8px; font-size:13px; font-weight:600">Photos published by the sources</p>
        <ul class="pic__cands">{data.candidates.map((c) => <li><img src={c.url} alt="" loading="lazy" referrerpolicy="no-referrer" /><span>{c.publisher}</span>
          <Button size="sm" loading={busy === 'source' + c.url} onClick={() => set({ kind: 'source', url: c.url }, 'Source photo selected')}>Use this</Button></li>)}</ul>
      </div>}
    </div>
  );
}

function RejectDialog({ s, onClose, onDone }) {
  const [reason, setReason] = useState('');
  const go = async () => { const r = await api('POST', `/desk/stories/${s.id}/reject`, { reason }); if (!r.ok) return toast(errText(r), 'bad'); toast('Rejected'); onDone(); };
  return (
    <Dialog open onClose={onClose} title="Reject this story" footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="danger" disabled={reason.trim().length < 2} onClick={go}>Reject</Button></>}>
      <div class="chips" style="margin-bottom:10px">{['Not about AI policy', 'Not news', 'Promotional', 'Duplicate', 'Needs a better source', 'Hold for tomorrow'].map((t) => <button type="button" class="chip" aria-pressed={reason === t} onClick={() => setReason(t)}>{t}</button>)}</div>
      <Field label="Reason (kept with the story)"><input id="nr-reason" class="input" value={reason} onInput={(e) => setReason(e.currentTarget.value)} /></Field>
    </Dialog>
  );
}

function Desk({ status, onCount }) {
  const [q, setQ] = useState('');
  const { data, loading, reload } = useLoad(`/desk/stories?status=${status}&q=${encodeURIComponent(q)}`);
  const [selId, setSelId] = useState(null);
  const [rejecting, setRejecting] = useState(null);
  const panel = useRef(null);
  const items = data?.items ?? [];
  useEffect(() => { if (items.length && !items.some((x) => x.id === selId)) setSelId(items[0].id); }, [data]);
  useEffect(() => { if (data) onCount?.(data.counts); }, [data]);
  const sel = items.find((x) => x.id === selId);
  const pick = (id) => { setSelId(id); if (matchMedia('(max-width: 1100px)').matches) requestAnimationFrame(() => panel.current?.scrollIntoView({ block: 'start' })); };
  if (loading && !data) return <div class="card"><Loading /></div>;
  return (
    <div class="nr-desk">
      <div class="stack" style="gap:10px">
        <Search value={q} onInput={setQ} placeholder="Search headlines" />
        {!items.length ? <div class="card"><Empty icon="news" title={status === 'proposed' ? 'No drafts waiting' : 'Nothing here'} text={status === 'proposed' ? 'New drafts arrive after each collection, about every 30 minutes.' : undefined} /></div> :
          <ol class="nr-queue" aria-label="Stories">{items.map((s) => {
            const bad = s.status === 'proposed' && checks(s).some((c) => !c.ok);
            return <li><button type="button" class="nr-row" aria-current={s.id === selId ? 'true' : undefined} onClick={() => pick(s.id)}>
              <span class="nr-row__top"><span class="sev" aria-label={`Significance ${s.significance || 0} of 5`}>{[1, 2, 3, 4, 5].map((i) => <i class={i <= (s.significance || 0) ? 'on' : ''} />)}</span>
                <span class="muted">{s.kind ? NEWS_KIND[s.kind] : 'Undrafted'} · {(s.jurisdictions || []).join(' ') || '—'}</span>
                <span class="spacer" />{status === 'proposed' && <span class={`nr-flag nr-flag--${bad ? 'warn' : 'ok'}`}>{bad ? 'Check' : 'Ready'}</span>}</span>
              <span class="nr-row__main">{imgSrc(s) && <img src={imgSrc(s)} alt="" loading="lazy" />}<strong>{s.headline || s.items[0]?.title}</strong></span>
              <span class="muted" style="font-size:12px">{s.body ? `${words(s.body)} words · ` : ''}{s.items.length} source{s.items.length === 1 ? '' : 's'} · {s.status === 'published' ? `published ${ago(s.published_at)}` : ago(s.drafted_at || s.first_seen_at)}</span>
            </button></li>;
          })}</ol>}
      </div>
      <div ref={panel} class="nr-panel">{sel ? <StoryPanel s={sel} onChanged={reload} onReject={() => setRejecting(sel)} /> : items.length ? null : <div />}</div>
      {rejecting && <RejectDialog s={rejecting} onClose={() => setRejecting(null)} onDone={() => { setRejecting(null); reload(); }} />}
    </div>
  );
}

// ---------------------------------------------------------------- today's edition
function TargetDialog({ target, onClose, onDone }) {
  const [min, setMin] = useState(target.min), [max, setMax] = useState(target.max);
  const go = async () => { const r = await api('PUT', '/newsroom/target', { min: Number(min), max: Number(max) }); if (!r.ok) return toast('The minimum must not be above the maximum.', 'bad'); toast('Daily target saved'); onDone(); };
  return (
    <Dialog open onClose={onClose} title="Daily target" footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" onClick={go}>Save</Button></>}>
      <p class="muted" style="margin-top:0">How many stories a day the edition aims for. AI drafts about half again as many as the maximum, so you always have a choice.</p>
      <div class="grid grid--2">
        <Field label="At least"><input id="nr-min" class="input" type="number" min={1} max={40} value={min} onInput={(e) => setMin(e.currentTarget.value)} /></Field>
        <Field label="At most"><input id="nr-max" class="input" type="number" min={1} max={40} value={max} onInput={(e) => setMax(e.currentTarget.value)} /></Field>
      </div>
    </Dialog>
  );
}

function Today({ goDrafts }) {
  const { data, loading, reload } = useLoad('/newsroom/today');
  const [target, setTarget] = useState(false);
  const [busy, setBusy] = useState('');
  if (loading && !data) return <div class="card"><Loading /></div>;
  if (!data) return <div class="card"><Empty title="Could not load today’s edition" /></div>;
  const { min, max } = data.target;
  const n = data.published.length;
  const status = n >= max ? ['ok', 'Edition full. Hold further stories for tomorrow unless they are urgent.'] : n >= min ? ['ok', `Edition complete. Room for ${max - n} more if they are strong.`] : ['work', `${min - n} more to reach today’s minimum of ${min}.`];
  const maxRegion = Math.max(1, ...data.byRegion.map((r) => r.n));
  const take = async (id) => { setBusy(id); const r = await api('POST', `/desk/stories/${id}/unpublish`); setBusy(''); if (!r.ok) return toast(errText(r), 'bad'); toast('Taken off the website'); reload(); };
  const run = async () => { setBusy('run'); const r = await api('POST', '/desk/run'); setBusy(''); if (!r.ok) return toast(errText(r), 'bad'); toast(`${r.data.newStories} new stor${r.data.newStories === 1 ? 'y' : 'ies'} grouped, ${r.data.drafted} drafted`); reload(); };
  return (
    <div class="stack">
      <div class="card card__pad nr-edition">
        <div>
          <p class="nr-kicker">Today’s edition · {new Date(data.date + 'T12:00:00Z').toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p>
          <p class="nr-big"><b>{n}</b> published <span class="muted">of {min}–{max}</span></p>
          <div class="nr-meter" role="img" aria-label={`${n} of ${min} to ${max} stories published`}>
            {Array.from({ length: max }, (_, i) => <i class={`${i < n ? 'on' : ''}${i === min - 1 ? ' min' : ''}`} />)}
          </div>
          <p class={`nr-status nr-status--${status[0]}`}>{status[1]}</p>
        </div>
        <div class="row" style="gap:8px; align-self:flex-start">
          {data.counts.waiting > 0 && <Button variant="primary" onClick={goDrafts}>Review {data.counts.waiting} draft{data.counts.waiting === 1 ? '' : 's'}<Icon name="go" size={16} /></Button>}
          <Button variant="ghost" onClick={() => setTarget(true)}>Daily target</Button>
        </div>
      </div>

      <div class="card card__pad">
        <div class="row"><h2 class="nr-h" style="margin:0">The wire today</h2><span class="spacer" /><span class="muted" style="font-size:12.5px">Last collection {data.lastRun ? ago(data.lastRun.started_at) : 'not yet'} · every 30 minutes</span>
          <Button size="sm" loading={busy === 'run'} onClick={run}><Icon name="refresh" size={15} />Group and draft now</Button></div>
        <ol class="nr-flow">
          <li><b>{data.counts.collected}</b><span>headlines collected</span></li>
          <li><b>{data.sources.ok}<small>/{data.sources.active}</small></b><span>sources answering</span></li>
          <li><b>{data.counts.drafted}</b><span>drafted by AI</span></li>
          <li><b>{data.counts.rejected_by_ai}</b><span>rejected by AI</span></li>
          <li><b>{data.counts.waiting}</b><span>waiting for you</span></li>
          <li class="is-end"><b>{n}</b><span>published</span></li>
        </ol>
        {!data.ai?.providers?.some((p) => p.configured) && <div class="notice notice--warn" style="margin-top:12px"><Icon name="alert" size={18} /><span>No AI model is set up, so stories wait undrafted. An admin can add one under AI &amp; automation.</span></div>}
      </div>

      <div class="split">
        <div class="card">
          <div class="card__head"><h2>Running order</h2></div>
          {!data.published.length ? <Empty icon="news" title="Nothing published yet today" text="Publish from the drafts. The newest story appears first on the website." /> :
            <ol class="nr-order">{data.published.map((s, i) => <li>
              <span class="nr-order__n">{i === 0 ? 'Top' : i + 1}</span>
              <div style="flex:1; min-width:0"><strong>{s.headline}</strong><div class="muted" style="font-size:12.5px">{hhmm(s.published_at)} · {NEWS_KIND[s.kind] || s.kind} · {(s.jurisdictions || []).join(' ')} · {s.sources} sources · {s.decided_by}</div></div>
              <Button size="sm" variant="ghost" loading={busy === s.id} onClick={() => take(s.id)}>Take off</Button>
            </li>)}</ol>}
        </div>
        <div class="card card__pad">
          <h2 class="nr-h">Where today’s headlines came from</h2>
          <ul class="nr-bars">{data.byRegion.map((r) => <li><span>{r.region === 'Global' ? 'International' : r.region}</span><i style={`--w:${(r.n / maxRegion) * 100}%`} /><b>{r.n}</b></li>)}</ul>
          <p class="muted" style="font-size:12.5px; margin:10px 0 0">{data.sources.active} sources switched on · {data.sources.failing} failing · {data.sources.unverified} not yet checked</p>
        </div>
      </div>
      {target && <TargetDialog target={data.target} onClose={() => setTarget(false)} onDone={() => { setTarget(false); reload(); }} />}
    </div>
  );
}

// ---------------------------------------------------------------- sources
function AddSource({ onClose, onDone }) {
  const [f, setF] = useState({ name: '', url: 'https://', region: 'Europe', country: '', category: 'media', tier: 2, language: 'en', aiOnly: false });
  const [err, setErr] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.currentTarget.type === 'checkbox' ? e.currentTarget.checked : e.currentTarget.value });
  const go = async () => {
    setErr('');
    const r = await api('POST', '/newsroom/sources', { ...f, tier: Number(f.tier), country: f.country.trim().toUpperCase() || null });
    if (!r.ok) return setErr(r.data?.error === 'exists' ? 'A source with this name already exists.' : r.data?.fields?.includes('url') ? 'Enter the full public address of the homepage or newsroom, starting with https://' : 'Check the fields: name, address and a two-letter country code.');
    toast('Source added. Press “Check now” to read it straight away.'); onDone();
  };
  return (
    <Dialog open wide onClose={onClose} title="Add a news source" footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" onClick={go}>Add source</Button></>}>
      <Field label="Publisher"><input id="ns-name" class="input" value={f.name} onInput={set('name')} placeholder="e.g. Nikkei Asia" /></Field>
      <Field label="Homepage or newsroom page" hint="The crawler finds the site’s feed on this page, or reads its list of articles."><input id="ns-url" class="input" value={f.url} onInput={set('url')} /></Field>
      <div class="grid grid--2">
        <Field label="Region"><select id="ns-region" class="select" value={f.region} onChange={set('region')}>{REGIONS.map((r) => <option value={r}>{r === 'Global' ? 'International' : r}</option>)}</select></Field>
        <Field label="Country" hint="Two-letter code, EU or INT"><input id="ns-country" class="input" value={f.country} maxLength={3} onInput={set('country')} /></Field>
        <Field label="Kind"><select id="ns-cat" class="select" value={f.category} onChange={set('category')}>{Object.entries(CATEGORY).filter(([k]) => k !== 'search').map(([k, v]) => <option value={k}>{v}</option>)}</select></Field>
        <Field label="Credibility tier"><select id="ns-tier" class="select" value={f.tier} onChange={set('tier')}>{Object.entries(TIER).map(([k, v]) => <option value={k}>{k} · {v}</option>)}</select></Field>
      </div>
      <label class="check"><input type="checkbox" checked={f.aiOnly} onChange={set('aiOnly')} /><span><strong>Everything this source publishes is about AI</strong><br /><span class="muted" style="font-size:13px">Leave unticked for general newsrooms: then only items about AI are kept.</span></span></label>
      {err && <div class="notice notice--red"><Icon name="alert" size={18} />{err}</div>}
    </Dialog>
  );
}

function SourceItems({ src, onClose }) {
  const { data, loading } = useLoad(`/newsroom/sources/${src.id}/items`);
  return (
    <Dialog open wide onClose={onClose} title={src.name} footer={<Button variant="ghost" onClick={onClose}>Close</Button>}>
      <p class="muted" style="margin-top:0"><a href={src.newsroom_url || src.homepage} target="_blank" rel="noopener noreferrer">{src.newsroom_url || src.homepage}</a> · {CATEGORY[src.category] || src.category} · tier {src.tier} · {src.feed_url ? 'read through its feed' : src.kind === 'page' ? 'read from its list of articles' : 'looking for its feed'}</p>
      {loading && !data ? <Loading rows={4} /> : !data?.items.length ? <Empty icon="news" title="Nothing collected yet" text={src.last_error ? `Last attempt failed: ${src.last_error}` : 'Headlines appear here after the next collection.'} /> :
        <ul class="stack" style="gap:10px; list-style:none; padding:0; margin:0">{data.items.map((i) => <li>
          <a href={i.url} target="_blank" rel="noopener noreferrer"><strong>{i.title}</strong></a>
          <div class="muted" style="font-size:12.5px">{new Date(i.published_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })} · {i.story_status === 'published' ? 'published as a story' : i.story_status === 'proposed' ? 'in a draft' : i.story_status === 'rejected' ? 'rejected' : i.story_status === 'candidate' ? 'waiting to be drafted' : 'not grouped (older than 4 days)'}</div>
        </li>)}</ul>}
    </Dialog>
  );
}

function Sources() {
  const { data, loading, reload } = useLoad('/newsroom/sources');
  const [q, setQ] = useState(''), [region, setRegion] = useState(''), [cat, setCat] = useState(''), [health, setHealth] = useState('');
  const [adding, setAdding] = useState(false);
  const [viewing, setViewing] = useState(null);
  const [busy, setBusy] = useState('');
  const all = data?.items ?? [];
  const rows = useMemo(() => all.filter((s) => (!region || s.region === region) && (!cat || s.category === cat) && (!health || s.health === health)
    && (!q || `${s.name} ${s.country || ''} ${s.homepage}`.toLowerCase().includes(q.toLowerCase()))), [all, q, region, cat, health]);
  const toggle = async (s) => { const r = await api('PUT', `/newsroom/sources/${s.id}`, { active: !s.active }); if (!r.ok) return toast(errText(r), 'bad'); toast(s.active ? 'Switched off' : 'Switched on'); reload(); };
  const check = async (s) => { setBusy(s.id); const r = await api('POST', `/newsroom/sources/${s.id}/check`); setBusy(''); if (!r.ok) return toast(errText(r), 'bad'); toast(r.data.error ? `Could not read it: ${r.data.error}` : `Read it: ${r.data.added} new item${r.data.added === 1 ? '' : 's'}`, r.data.error ? 'bad' : 'ok'); reload(); };
  if (loading && !data) return <div class="card"><Loading /></div>;
  return (
    <div class="stack">
      <div class="nr-regions">{REGIONS.map((r) => { const list = all.filter((s) => s.region === r); return (
        <button type="button" class="card card__pad nr-region" aria-pressed={region === r} onClick={() => setRegion(region === r ? '' : r)}>
          <span>{r === 'Global' ? 'International' : r}</span><b>{list.length}</b><small>{list.filter((s) => s.health === 'ok').length} working · {list.reduce((a, s) => a + s.items_today, 0)} today</small>
        </button>); })}</div>
      <div class="toolbar">
        <Search value={q} onInput={setQ} placeholder="Publisher, country or address" />
        <select id="ns-filter-cat" class="select" style="width:auto" aria-label="Kind" value={cat} onChange={(e) => setCat(e.currentTarget.value)}><option value="">All kinds</option>{Object.entries(CATEGORY).map(([k, v]) => <option value={k}>{v}</option>)}</select>
        <div class="chips" role="group" aria-label="Health">{[['', 'All'], ...Object.entries(HEALTH).map(([k, v]) => [k, v[1]])].map(([v, l]) => <button type="button" class="chip" aria-pressed={health === v} onClick={() => setHealth(v)}>{l}</button>)}</div>
        <span class="spacer" /><Button variant="primary" onClick={() => setAdding(true)}><Icon name="plus" size={16} />Add a source</Button>
      </div>
      <div class="card">
        {!rows.length ? <Empty icon="globe" title="No sources match" /> :
          <div class="table-wrap" tabIndex={0} role="region" aria-label="News sources — scroll sideways for more">
            <table class="t"><thead><tr><th>Publisher</th><th>Kind</th><th>Where</th><th>Tier</th><th>Status</th><th>Today</th><th>7 days</th><th>Published (30 days)</th><th><span class="sr">Actions</span></th></tr></thead>
              <tbody>{rows.map((s) => <tr>
                <td><a href={s.newsroom_url || s.homepage} target="_blank" rel="noopener noreferrer"><strong>{s.name}</strong></a><div class="muted" style="font-size:12px">{s.feed_url ? 'Feed found' : s.kind === 'page' ? 'Reads the article list' : s.discover ? 'Looks for its feed' : s.kind}</div></td>
                <td>{CATEGORY[s.category] || s.category || '—'}</td>
                <td>{s.country || '—'}<div class="muted" style="font-size:12px">{s.region === 'Global' ? 'International' : s.region}</div></td>
                <td>{s.tier}</td>
                <td><span class={`pill pill--${HEALTH[s.health][0]}`}>{HEALTH[s.health][1]}</span>{s.last_fetched_at && <div class="muted" style="font-size:12px">{ago(s.last_fetched_at)}</div>}{s.last_error && <div class="muted" style="font-size:12px">{s.last_error.slice(0, 60)}</div>}</td>
                <td>{s.items_today}</td><td>{s.items_7d}</td><td>{s.stories_30d}</td>
                <td><div class="row" style="gap:6px; flex-wrap:nowrap"><Button size="sm" onClick={() => setViewing(s)}>Headlines</Button><Button size="sm" loading={busy === s.id} onClick={() => check(s)}>Check now</Button><Button size="sm" variant="ghost" onClick={() => toggle(s)}>{s.active ? 'Switch off' : 'Switch on'}</Button></div></td>
              </tr>)}</tbody></table>
          </div>}
      </div>
      {adding && <AddSource onClose={() => setAdding(false)} onDone={() => { setAdding(false); reload(); }} />}
      {viewing && <SourceItems src={viewing} onClose={() => setViewing(null)} />}
    </div>
  );
}

// ---------------------------------------------------------------- style guide
function PromptView() {
  const { data } = useLoad('/desk/prompt');
  return (
    <div class="card card__pad stack" style="gap:10px">
      <h2 class="nr-h" style="margin:0">The exact instructions the AI follows</h2>
      <p class="muted" style="margin:0; font-size:13.5px">This is the full prompt sent with every story{data?.model ? <> to <strong>{data.model}</strong></> : ''}, together with the story’s sources and the headlines of the last two weeks (so it never repeats one). It lives in the code at <code>api/prompts/news-editor.md</code>; changing it is a reviewed code change, and its version ({data?.version ?? '…'}) is saved on every draft.</p>
      {data ? <pre class="nr-prompt" tabIndex={0} aria-label="The news prompt">{data.text}</pre> : <Loading rows={6} />}
    </div>
  );
}

function StyleGuide() {
  return (
    <div class="stack">
    <div class="card card__pad">
      <h2 class="nr-h">The daily rules</h2>
      <ul class="au-notes">
        <li><strong>Up to 5 stories a day.</strong> The crawler ranks every story by source quality, number of independent publishers, official sources, freshness and policy relevance; AI drafts from the top down and stops when 5 are ready.</li>
        <li><strong>No repeats.</strong> A candidate that covers a story we already drafted or published in the last 7 days is skipped before any AI is used; the AI also sees two weeks of our headlines and rejects repeats.</li>
        <li><strong>About 200 words each</strong>, written only from the sources, with every quote and number checked against them.</li>
        <li><strong>Pictures:</strong> the photo the source published with the article (credited “Photo: publisher”). Only when no source has a photo is an illustration created, labelled “Illustration: AI-generated”.</li>
        <li><strong>Nothing is published without you.</strong> You publish, edit or reject every story.</li>
      </ul>
    </div>
    <PromptView />
    <div class="grid grid--2 nr-guide">
      <div class="card card__pad"><h2 class="nr-h">What we publish</h2><ul>
        <li>Laws, bills, regulations, executive orders, guidance, standards and consultations, at a concrete step: introduced, adopted, published, in force, amended, withdrawn.</li>
        <li>Enforcement: fines, investigations opened or closed, court rulings, settlements.</li>
        <li>Government and multilateral decisions, treaties, new AI offices and safety institutes, funding with stated amounts.</li>
        <li>Safety and evaluation findings from credible bodies; documented harm from AI systems.</li>
        <li>Decisions by leading AI developers that matter for governance: safety frameworks, model releases with policy relevance, changes to access or safeguards, major acquisitions.</li>
      </ul></div>
      <div class="card card__pad"><h2 class="nr-h">What we reject</h2><ul>
        <li>Not about AI, or AI only in passing.</li>
        <li>No new fact: opinion, explainers, interviews, lists, predictions.</li>
        <li>Marketing and product launches with no governance relevance.</li>
        <li>The same event again, unless something material changed (then it is an update).</li>
        <li>One weak source for a big claim, or sources that contradict each other.</li>
      </ul><p class="muted" style="margin:0">When in doubt, reject. An empty slot is better than a weak story.</p></div>
      <div class="card card__pad"><h2 class="nr-h">How we write</h2><ul>
        <li><strong>Headline</strong>: up to 90 characters, sentence case, who does what, present tense. No questions, no teasers.</li>
        <li><strong>Summary</strong>: two sentences, up to 300 characters: who, what, when.</li>
        <li><strong>Why it matters</strong>: one sentence, up to 220 characters, for a regulator or compliance reader. Empty is better than speculation.</li>
        <li>Attribute claims: “the Commission said”, “according to the filing”. Allegations are not findings; bills are not laws; adopted is not in force.</li>
        <li>Dates as dates (“14 November 2026”), never “today” or “this week”.</li>
        <li>British English. No “landmark”, “sweeping”, “historic”, “major”. No metaphors, no exclamation marks.</li>
      </ul></div>
      <div class="card card__pad"><h2 class="nr-h">How a story reaches readers</h2><ol>
        <li>The crawler reads every source in the register every 30 minutes, honouring each site’s robots.txt.</li>
        <li>Coverage of the same event from different publishers becomes one story with all its sources.</li>
        <li>Stories are ranked: official sources and agencies first, then the number of independent publishers.</li>
        <li>AI drafts the strongest ones, about half again as many as the day’s maximum.</li>
        <li>Every quote is checked word for word and every number against the sources; failures are removed or flagged.</li>
        <li>An editor reads the preview, works through the checklist, and publishes, edits or rejects.</li>
      </ol></div>
    </div>
    </div>
  );
}

export default function Newsroom() {
  const [tab, setTab] = useState(() => (location.hash.split('?')[1]?.match(/tab=(\w+)/)?.[1]) || 'today');
  const [counts, setCounts] = useState({});
  const { data: srcs } = useLoad('/newsroom/sources');
  useEffect(() => { api('GET', '/desk/stories?status=proposed').then((r) => r.ok && setCounts(r.data.counts)); }, [tab]);
  const go = (t) => { setTab(t); history.replaceState(null, '', `#/newsroom?tab=${t}`); };
  const tabs = [['today', 'Today’s edition'], ['proposed', 'Drafts', counts.proposed], ['published', 'Published', counts.published], ['rejected', 'Rejected', counts.rejected], ['candidate', 'Not drafted', counts.candidate], ['sources', 'Where news comes from', srcs?.items?.length], ['guide', 'How stories are written']];
  return <>
    <PageHeader title="AI Policy News" sub="The day’s top 5 stories, each about 200 words with the source’s photo. AI drafts from the sources; you see each story as readers will, and decide." />
    <div class="tabs" role="tablist">{tabs.map(([id, l, n]) => <button type="button" role="tab" aria-selected={tab === id} onClick={() => go(id)}>{l}{n != null && <span class="count">{n}</span>}</button>)}</div>
    {DEMO && !['sources', 'guide'].includes(tab) && <div class="notice notice--info" style="margin-bottom:16px"><Icon name="info" size={18} /><span><strong>Real crawl, not sample data:</strong> on 15 November 2026 the crawler read the 157 sources, collected 1,115 headlines and gpt-6-luna drafted the strongest stories. Each links to its real source and waits for an editor. Nothing is published.</span></div>}
    {tab === 'today' ? <Today goDrafts={() => go('proposed')} /> : tab === 'sources' ? <Sources /> : tab === 'guide' ? <StyleGuide /> : <Desk key={tab} status={tab} onCount={setCounts} />}
  </>;
}
