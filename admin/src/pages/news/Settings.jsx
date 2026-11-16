// AIPolicy News → Settings: edition, scoring weights, thresholds, models, limits, budgets, automatic publication,
// slots, the taxonomy and the Daily Briefings. Models, budgets, generation limits and automatic publication: admins only.
import { useState } from 'preact/hooks';
import { api, useLoad, PageHeader, Loading, Empty, Button, Icon, Field, toast, fmtDateTime } from '../../ui.jsx';
import { msg, href } from './common.jsx';

const ADMIN_ONLY = new Set(['models', 'budget', 'generation', 'autopublish']);

export default function NewsSettings({ me }) {
  const { data, loading, reload } = useLoad('/news/settings');
  const admin = me.role === 'admin';
  if (loading && !data) return <div class="card"><Loading rows={8} /></div>;
  if (!data) return <div class="card"><Empty title="Could not load settings" /></div>;
  const s = data.settings;
  const Section = ({ k, title, about, children }) => <Block k={k} title={title} about={about} value={s[k]} locked={ADMIN_ONLY.has(k) && !admin} onSaved={reload}>{children}</Block>;
  return (
    <div class="stack">
      <PageHeader title="Settings" sub="How the editorial engine selects, writes and publishes. Changes apply from the next job." />
      <div class="grid grid--2">
        <Section k="edition" title="Daily edition" about="Never filled with weak stories: below the minimum score nothing is selected, whatever the target.">{(v, set) => <div class="nw-form">
          <Field label="Target articles a day"><input class="input" type="number" min="0" value={v.target} onInput={(e) => set({ target: Number(e.currentTarget.value) })} /></Field>
          <Field label="At most a day"><input class="input" type="number" min="0" value={v.max} onInput={(e) => set({ max: Number(e.currentTarget.value) })} /></Field>
          <Field label="Breaking stories beyond the target"><input class="input" type="number" min="0" value={v.breakingMax} onInput={(e) => set({ breakingMax: Number(e.currentTarget.value) })} /></Field></div>}</Section>
        <Section k="weights" title="Editorial score weights" about="The seven dimensions the assessment scores from 0 to 10. The score is the weighted average, scaled to 0–100, so the weights need not add up to 100. Changing them needs no new AI call.">{(v, set) => <>
          <div class="nw-form">{data.dimensions.map((d) => <Field label={d.label}><input class="input" type="number" min="0" max="100" value={v[d.id]} onInput={(e) => set({ [d.id]: Number(e.currentTarget.value) })} /></Field>)}</div>
          <p class="muted" style="margin:6px 0 0; font-size:12.5px">Sum: {Object.values(v).reduce((a, b) => a + Number(b || 0), 0)} (normalised).</p></>}</Section>
        <Section k="thresholds" title="Thresholds" about="The pre-score is rule-based and free; only stories above it are sent to the AI assessment.">{(v, set) => <div class="nw-form">
          <Field label="Minimum pre-score for AI assessment"><input class="input" type="number" value={v.preScore} onInput={(e) => set({ preScore: Number(e.currentTarget.value) })} /></Field>
          <Field label="Minimum editorial score to select"><input class="input" type="number" min="0" max="100" value={v.minScore} onInput={(e) => set({ minScore: Number(e.currentTarget.value) })} /></Field>
          <Field label="Score for breaking news"><input class="input" type="number" min="0" max="100" value={v.breakingScore} onInput={(e) => set({ breakingScore: Number(e.currentTarget.value) })} /></Field>
          <Field label="Minimum confidence"><select class="select" value={v.minConfidence} onChange={(e) => set({ minConfidence: e.currentTarget.value })}><option value="high">High</option><option value="medium">Medium</option><option value="low">Low</option></select></Field>
          <Field label="Oldest item considered (hours)"><input class="input" type="number" min="6" value={v.maxAgeHours} onInput={(e) => set({ maxAgeHours: Number(e.currentTarget.value) })} /></Field>
          <Field label="Stories per assessment call"><input class="input" type="number" min="1" max="30" value={v.assessBatch} onInput={(e) => set({ assessBatch: Number(e.currentTarget.value) })} /></Field>
          <Field label="Stories assessed per cycle"><input class="input" type="number" min="0" value={v.assessPerCycle} onInput={(e) => set({ assessPerCycle: Number(e.currentTarget.value) })} /></Field></div>}</Section>
        <Section k="models" title="Models" about="An economical model for assessment and routine writing; the escalation model only for exceptional stories (breaking, legal, conflicting or five or more sources). Leave escalation empty to never escalate.">{(v, set) => <>
          <datalist id="nw-set-models">{data.models.available.map((m) => <option value={m.id} />)}</datalist>
          <div class="nw-form">{[['assess', 'Assessment'], ['write', 'Writing'], ['escalate', 'Escalation (optional)'], ['verify', 'Second review']].map(([k, l]) =>
            <Field label={l}><input class="input" list="nw-set-models" value={v[k] ?? ''} onInput={(e) => set({ [k]: e.currentTarget.value.trim() || null })} /></Field>)}</div>
          <label class="row" style="gap:8px; margin-top:8px"><input type="checkbox" checked={v.fallback} onChange={(e) => set({ fallback: e.currentTarget.checked })} />Fall back to another provider if OpenAI fails (may cost more)</label>
          <p class="muted" style="margin:6px 0 0; font-size:12.5px">Configured providers: {(data.models.configured?.providers ?? []).map((p) => `${p.name}${p.configured ? '' : ' (not configured)'}`).join(', ') || 'none'}. A model without a price is refused while a money limit is set.</p></>}</Section>
        <Section k="generation" title="Writing limits">{(v, set) => <div class="nw-form">
          <Field label="Minimum words"><input class="input" type="number" value={v.minWords} onInput={(e) => set({ minWords: Number(e.currentTarget.value) })} /></Field>
          <Field label="Maximum words"><input class="input" type="number" value={v.maxWords} onInput={(e) => set({ maxWords: Number(e.currentTarget.value) })} /></Field>
          <Field label="Maximum input tokens"><input class="input" type="number" value={v.maxInputTokens} onInput={(e) => set({ maxInputTokens: Number(e.currentTarget.value) })} /></Field>
          <Field label="Maximum output tokens"><input class="input" type="number" value={v.maxOutputTokens} onInput={(e) => set({ maxOutputTokens: Number(e.currentTarget.value) })} /></Field>
          <Field label="Timeout (ms)"><input class="input" type="number" value={v.timeoutMs} onInput={(e) => set({ timeoutMs: Number(e.currentTarget.value) })} /></Field>
          <Field label="Writing attempts per story"><input class="input" type="number" min="1" max="5" value={v.maxAttempts} onInput={(e) => set({ maxAttempts: Number(e.currentTarget.value) })} /></Field>
          <Field label="Evidence characters per source"><input class="input" type="number" value={v.evidenceCharsPerSource} onInput={(e) => set({ evidenceCharsPerSource: Number(e.currentTarget.value) })} /></Field>
          <Field label="Second AI review"><select class="select" value={v.aiReview} onChange={(e) => set({ aiReview: e.currentTarget.value })}><option value="risky">Only risky or uncertain articles</option><option value="always">Every article</option><option value="off">Never</option></select></Field></div>}</Section>
        <Section k="budget" title="Budget" about="Enforced by the server before each AI call. When a limit is reached, jobs wait until the next day (or month) instead of failing. Empty = no limit.">{(v, set) => <div class="nw-form">
          <Field label="Daily limit (US$)"><input class="input" type="number" min="0" step="0.5" value={v.dailyUsd ?? ''} onInput={(e) => set({ dailyUsd: e.currentTarget.value === '' ? null : Number(e.currentTarget.value) })} /></Field>
          <Field label="Monthly limit (US$)"><input class="input" type="number" min="0" step="1" value={v.monthlyUsd ?? ''} onInput={(e) => set({ monthlyUsd: e.currentTarget.value === '' ? null : Number(e.currentTarget.value) })} /></Field>
          <Field label="Maximum AI calls a day"><input class="input" type="number" min="0" value={v.maxCallsPerDay ?? ''} onInput={(e) => set({ maxCallsPerDay: e.currentTarget.value === '' ? null : Number(e.currentTarget.value) })} /></Field></div>}</Section>
        <Section k="autopublish" title="Automatic publication" about="Off by default. When on, an article is published at the next slot only if every check passed, confidence is high, the score is at least the minimum, all sources are within the tier, and nothing requires a person. Legal or regulatory developments, sensitive or political subjects, allegations, conflicting sources, breaking news and uncertain stories always wait for an editor.">{(v, set) => <>
          <label class="row" style="gap:8px"><input type="checkbox" checked={v.enabled} onChange={(e) => set({ enabled: e.currentTarget.checked })} />Publish qualifying articles automatically</label>
          <div class="nw-form" style="margin-top:8px"><Field label="Minimum editorial score"><input class="input" type="number" min="0" max="100" value={v.minScore} onInput={(e) => set({ minScore: Number(e.currentTarget.value) })} /></Field>
            <Field label="Lowest source tier allowed"><select class="select" value={v.maxTier} onChange={(e) => set({ maxTier: Number(e.currentTarget.value) })}><option value="1">Tier 1 only</option><option value="2">Tiers 1–2</option><option value="3">Tiers 1–3</option></select></Field></div></>}</Section>
        <Section k="slots" title="Publication slots (UTC)" about="Approved articles go to the next free slot; one article per slot.">{(v, set) => <Field label="Times, comma-separated (HH:MM)"><input class="input" value={v.times.join(', ')} onInput={(e) => set({ times: e.currentTarget.value.split(/[,\s]+/).filter(Boolean) })} /></Field>}</Section>
      </div>
      <p class="muted" style="margin:0; font-size:13px">Push notifications: {data.push ? 'configured (VAPID keys set)' : 'not configured — set VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY and VAPID_SUBJECT on the server to offer breaking-news notifications'}.</p>
      <Taxonomy />
      <DailyBriefings />
    </div>
  );
}

function Block({ k, title, about, value, locked, onSaved, children }) {
  const [v, setV] = useState(null);
  const [busy, setBusy] = useState(false);
  const cur = v ?? value;
  const save = async () => {
    setBusy(true);
    const r = await api('PUT', `/news/settings/${k}`, cur);
    setBusy(false);
    if (!r.ok) return toast(r.data?.issues ? r.data.issues.join('; ') : msg(r), 'bad');
    toast('Saved'); setV(null); onSaved();
  };
  return <section class="card card__pad stack" style="gap:10px">
    <h2 class="nr-h">{title}{locked && <span class="tag">admins only</span>}</h2>
    {about && <p class="muted" style="margin:0; font-size:12.5px">{about}</p>}
    <fieldset disabled={locked} style="border:0; padding:0; margin:0; min-width:0">{children(cur, (p) => setV({ ...cur, ...p }))}</fieldset>
    {v && !locked && <div class="row"><Button variant="primary" loading={busy} onClick={save}>Save</Button><Button variant="ghost" onClick={() => setV(null)}>Discard</Button></div>}
  </section>;
}

function Taxonomy() {
  const { data, reload } = useLoad('/news/taxonomy');
  const [f, setF] = useState(null);
  const save = async () => {
    const kind = f.kind; const body = { slug: f.slug, name: f.name, ...(kind === 'categories' ? { description: f.description ?? '', ord: Number(f.ord ?? 50) } : { category: f.category || null }), active: f.active !== false };
    const r = await api('POST', `/news/taxonomy/${kind}`, body);
    if (!r.ok) return toast(msg(r), 'bad');
    toast('Saved'); setF(null); reload();
  };
  if (!data) return null;
  return <section class="card"><div class="card__head"><h2>Categories and tags</h2><div class="row"><Button size="sm" onClick={() => setF({ kind: 'categories', slug: '', name: '', description: '', ord: 50 })}>Add category</Button><Button size="sm" onClick={() => setF({ kind: 'tags', slug: '', name: '', category: '' })}>Add tag</Button></div></div>
    <div class="card__pad stack" style="gap:12px">
      {f && <div class="ih-box nw-form">
        <Field label="Short name (letters, digits, hyphens)"><input class="input" value={f.slug} onInput={(e) => setF({ ...f, slug: e.currentTarget.value.toLowerCase() })} /></Field>
        <Field label="Name"><input class="input" value={f.name} onInput={(e) => setF({ ...f, name: e.currentTarget.value })} /></Field>
        {f.kind === 'categories' ? <Field label="What it covers"><input class="input" value={f.description} onInput={(e) => setF({ ...f, description: e.currentTarget.value })} /></Field>
          : <Field label="Usually in category"><select class="select" value={f.category ?? ''} onChange={(e) => setF({ ...f, category: e.currentTarget.value })}><option value="">—</option>{data.categories.map((c) => <option value={c.slug}>{c.name}</option>)}</select></Field>}
        <label class="row" style="gap:8px"><input type="checkbox" checked={f.active !== false} onChange={(e) => setF({ ...f, active: e.currentTarget.checked })} />Active</label>
        <div class="row"><Button variant="primary" disabled={!/^[a-z0-9-]{2,40}$/.test(f.slug) || f.name.trim().length < 2} onClick={save}>Save</Button><Button variant="ghost" onClick={() => setF(null)}>Cancel</Button></div>
      </div>}
      <table class="t t--mini"><thead><tr><th>Category</th><th>Covers</th><th class="num">Published</th><th></th></tr></thead>
        <tbody>{data.categories.map((c) => <tr><td><strong>{c.name}</strong>{!c.active && <span class="tag">off</span>}</td><td class="muted" style="font-size:12.5px">{c.description}</td><td class="num">{c.published}</td><td><button type="button" class="linkbtn" onClick={() => setF({ kind: 'categories', ...c })}>Edit</button></td></tr>)}</tbody></table>
      <div class="chips">{data.tags.map((t) => <button type="button" class="chip" title={`${t.published} published`} onClick={() => setF({ kind: 'tags', ...t })}>{t.name}{!t.active ? ' (off)' : ''}</button>)}</div>
      <p class="muted" style="margin:0; font-size:12.5px">The assessment and the writer choose only from active categories and tags. Regions are fixed: {Object.values(data.regions ?? {}).join(', ')}.</p>
    </div></section>;
}

function DailyBriefings() {
  const { data, reload } = useLoad('/news/briefings');
  const act = async (id, a) => { const r = await api('POST', `/news/briefings/${id}/${a}`); if (!r.ok) return toast(msg(r), 'bad'); toast(a === 'publish' ? 'Published' : 'Withdrawn'); reload(); };
  return <section class="card"><div class="card__head"><h2>Daily Briefings</h2><a class="muted" style="font-size:13px" href={href('control')}>Make today’s in the control centre →</a></div>
    {!data?.items.length ? <p class="card__pad muted" style="margin:0">None yet. The briefing is made each evening from the day’s published articles (at least two).</p> :
      <ul class="activity">{data.items.map((b) => <li style="flex-wrap:wrap"><span style="flex:1"><strong>{b.day}</strong> · {b.headline}<div class="muted" style="font-size:12.5px">{b.intro}</div>
        {b.checks && !b.checks.ok && <div class="err-text" style="font-size:12px">Checks: {b.checks.unknownNumbers?.length ? `numbers not in the articles: ${b.checks.unknownNumbers.join(', ')}` : ''}{b.checks.droppedItems ? ` ${b.checks.droppedItems} items referred to unknown articles` : ''}</div>}</span>
        <span class={`pill pill--${b.status === 'published' ? 'ok' : b.status === 'draft' ? 'new' : 'off'}`}>{b.status}</span>
        {b.status !== 'published' && <Button size="sm" onClick={() => act(b.id, 'publish')}>Publish</Button>}{b.status === 'published' && <Button size="sm" variant="ghost" onClick={() => act(b.id, 'withdraw')}>Withdraw</Button>}</li>)}</ul>}
  </section>;
}
