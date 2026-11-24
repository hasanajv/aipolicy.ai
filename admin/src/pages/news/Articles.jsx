// AIPolicy News → Articles: generated articles, their checks and costs, the editor, preview and publication.
import { useState } from 'preact/hooks';
import { api, useLoad, PageHeader, Loading, Empty, Button, Icon, Dialog, Field, Pager, toast, ago, fmtDateTime } from '../../ui.jsx';
import { Pill, STATUS, CONF, SEVERITY, REASON, CLAIM, CATEGORY, Cost, Ext, num, usd, words, msg, hashQuery, href, dur } from './common.jsx';

const LIST = { awaiting_verification: 'Awaiting review', generated: 'Written', approved: 'Approved', scheduled: 'Scheduled', published: 'Published', archived: 'Archived', rejected: 'Rejected', awaiting_generation: 'Being written' };

export default function Articles() {
  const [status, setStatus] = useState(hashQuery().get('status') ?? '');
  const [page, setPage] = useState(1);
  const { data, loading } = useLoad(`/news/articles?page=${page}${status ? `&status=${status}` : ''}`);
  return (
    <div class="stack">
      <PageHeader title="Articles" sub="Articles the writing model produced from selected stories, with automatic checks. Legal and regulatory developments, sensitive or uncertain stories and articles with conflicting sources always wait for a person." />
      <div class="chips" role="group" aria-label="Status"><button type="button" class="chip" aria-pressed={!status} onClick={() => { setStatus(''); setPage(1); }}>All current</button>
        {Object.entries(LIST).map(([k, v]) => <button type="button" class="chip" aria-pressed={status === k} onClick={() => { setStatus(k); setPage(1); }}>{v}</button>)}</div>
      <div class="card">
        {loading && !data ? <Loading /> : !data?.items.length ? <Empty icon="news" title="No articles here" text="Articles appear after selected stories are written." /> : <>
          <div class="table-wrap" tabIndex={0} role="region" aria-label="Articles">
            <table class="t"><thead><tr><th>Article</th><th>Status</th><th>Checks</th><th class="num">Words</th><th>Model</th><th class="num">Cost</th><th>When</th></tr></thead>
              <tbody>{data.items.map((a) => { const failed = (a.quality?.checks ?? []).filter((c) => !c.ok && !c.overridden); const block = failed.filter((c) => c.severity === 'block').length;
                return <tr class="click" onClick={() => { location.hash = href(`articles/${a.id}`); }}>
                  <td style="max-width:480px"><a href={href(`articles/${a.id}`)}><strong>{a.headline}</strong></a>{a.breaking && <span class="pill pill--new" style="margin-left:6px">Breaking</span>}
                    <div class="muted" style="font-size:12px">{CATEGORY[a.category] ?? a.category} · {(a.countries ?? []).join(', ')} · score {a.editorial_score ?? '—'}{a.review_reasons?.length ? ` · ${a.review_reasons.map((r) => REASON[r] ?? r).join(', ')}` : ''}</div></td>
                  <td><Pill map={STATUS} v={a.status} /></td>
                  <td>{!a.quality ? '—' : block ? <span class="pill pill--bad">{block} blocking</span> : failed.length ? <span class="pill pill--work">{failed.length} to look at</span> : <span class="pill pill--ok">All passed</span>}</td>
                  <td class="num">{a.words ?? '—'}</td>
                  <td class="muted" style="font-size:12.5px">{a.gen?.model ?? '—'}{a.gen?.escalated ? ' (escalated)' : ''}</td>
                  <td class="num"><Cost v={a.costs?.total} /></td>
                  <td class="muted">{a.published_at ? `published ${ago(a.published_at)}` : a.scheduled_for ? `for ${fmtDateTime(a.scheduled_for)}` : a.generated_at ? `written ${ago(a.generated_at)}` : '—'}</td>
                </tr>; })}</tbody></table>
          </div>
          <Pager page={data.page} total={data.total} pageSize={data.pageSize} onPage={setPage} />
        </>}
      </div>
    </div>
  );
}

export function ArticleEditor({ id }) {
  const { data, loading, reload } = useLoad(`/news/articles/${id}`);
  const [draft, setDraft] = useState(null);
  const [note, setNote] = useState({ kind: 'correction', text: '' });
  const [busy, setBusy] = useState('');
  const [dlg, setDlg] = useState(null);
  const [preview, setPreview] = useState(false);
  const [version, setVersion] = useState(null);
  if (loading && !data) return <div class="card"><Loading rows={10} /></div>;
  if (!data) return <div class="card"><Empty title="Article not found" /></div>;
  const a = data.article, tax = data.taxonomy;
  const f = draft ?? { headline: a.headline ?? '', dek: a.subtitle ?? '', body: a.body ?? '', category: a.category ?? '', tags: a.tags ?? [], jurisdictions: (a.countries ?? []).join(', '), event_date: a.event_date ?? '', image_asset_id: a.image?.id ?? null, breaking: !!a.breaking };
  const set = (k, v) => setDraft({ ...f, [k]: v });
  const dirty = !!draft;
  const published = a.status === 'published';
  // Only a change to the text readers see needs a public correction or update note.
  const textChanged = dirty && (f.headline.trim() !== (a.headline ?? '') || f.dek.trim() !== (a.subtitle ?? '') || f.body.trim() !== (a.body ?? ''));
  const failed = (a.quality?.checks ?? []).filter((c) => !c.ok);
  const blocking = failed.filter((c) => c.severity === 'block' && !c.overridden);
  const save = async () => {
    const body = { ...(f.headline.trim() !== (a.headline ?? '') ? { headline: f.headline.trim() } : {}), ...(f.dek.trim() !== (a.subtitle ?? '') ? { dek: f.dek.trim() } : {}),
      ...(f.body.trim() !== (a.body ?? '') ? { body: f.body.trim() } : {}), category: f.category, tags: f.tags, jurisdictions: f.jurisdictions.split(/[,\s]+/).map((x) => x.trim().toUpperCase()).filter(Boolean),
      event_date: f.event_date || null, image_asset_id: f.image_asset_id, breaking: f.breaking };
    if (published && textChanged) { if (note.text.trim().length < 5) return toast('A published article changes only with a public correction or update note.', 'bad'); body.note = { kind: note.kind, text: note.text.trim() }; }
    setBusy('save');
    const r = await api('PUT', `/news/articles/${a.id}`, body);
    setBusy('');
    if (!r.ok) return toast(r.data?.fields ? `Please check: ${r.data.fields.join(', ')}` : msg(r), 'bad');
    toast(`Saved as version ${r.data.version}`); setDraft(null); setNote({ kind: 'correction', text: '' }); reload();
  };
  const action = async (name, body = {}, ok) => {
    setBusy(name);
    const r = await api('POST', `/news/articles/${a.id}/${name}`, body);
    setBusy('');
    if (!r.ok) { toast(msg(r), 'bad'); return false; }
    toast(ok ?? (r.data.status === 'scheduled' ? `Scheduled for ${fmtDateTime(r.data.at)}` : r.data.status === 'published' ? 'Published' : 'Done')); reload(); return true;
  };
  return (
    <div class="stack">
      <PageHeader back={{ href: href('articles'), label: 'Articles' }} title={a.headline} sub={<span class="row" style="gap:8px"><Pill map={STATUS} v={a.status} />{a.confidence && <Pill map={CONF} v={a.confidence} />}<span>version {a.version} · score {a.editorial_score ?? '—'}{a.slug ? ` · /news/${a.slug}/` : ''}</span></span>}
        actions={<><Button onClick={() => setPreview(true)}>Preview</Button></>} />
      {a.review_reasons?.length > 0 && <div class="notice notice--warn"><Icon name="alert" size={18} /><span><strong>A person must approve this article:</strong> {a.review_reasons.map((r) => REASON[r] ?? r).join(' · ')}.</span></div>}
      {a.research_note && <div class="notice notice--info"><Icon name="info" size={18} /><span>{a.status === 'awaiting_verification' && !a.body ? 'The writer held this story: ' : 'Note: '}{a.research_note}</span></div>}
      <div class="ih-side">
        <section class="card card__pad stack" style="gap:12px">
          <h2 class="nr-h">Article</h2>
          <Field label={`Headline (${f.headline.length} characters)`}><input class="input" value={f.headline} onInput={(e) => set('headline', e.currentTarget.value)} maxLength={140} /></Field>
          <Field label="Subtitle"><textarea class="textarea" style="min-height:60px" value={f.dek} onInput={(e) => set('dek', e.currentTarget.value)} maxLength={320} /></Field>
          <Field label={`Body (${words(f.body)} words; paragraphs separated by a blank line)`}><textarea class="textarea" style="min-height:340px" value={f.body} onInput={(e) => set('body', e.currentTarget.value)} maxLength={4000} /></Field>
          <div class="nw-form">
            <Field label="Category"><select class="select" value={f.category} onChange={(e) => set('category', e.currentTarget.value)}>{tax.categories.map((c) => <option value={c.slug}>{c.name}</option>)}</select></Field>
            <Field label="Countries (codes)"><input class="input" value={f.jurisdictions} onInput={(e) => set('jurisdictions', e.currentTarget.value)} /></Field>
            <Field label="Event date"><input class="input" type="date" value={f.event_date} onInput={(e) => set('event_date', e.currentTarget.value)} /></Field>
            <Field label="Image"><select class="select" value={f.image_asset_id ?? ''} onChange={(e) => set('image_asset_id', e.currentTarget.value ? Number(e.currentTarget.value) : null)}>
              <option value="">No image (category cover)</option>{(a.images ?? []).filter((i) => i.status === 'approved').map((i) => <option value={i.id}>{i.attribution} · {i.licence}</option>)}</select></Field>
          </div>
          <fieldset class="ih-box"><legend style="font-weight:700; font-size:13px">Tags</legend><div class="chips">{tax.tags.filter((t) => t.active !== false).map((t) => <button type="button" class="chip" aria-pressed={f.tags.includes(t.slug)} onClick={() => set('tags', f.tags.includes(t.slug) ? f.tags.filter((x) => x !== t.slug) : [...f.tags, t.slug].slice(0, 6))}>{t.name}</button>)}</div></fieldset>
          <label class="row" style="gap:8px; flex-wrap:nowrap; align-items:flex-start"><input type="checkbox" style="margin-top:4px" checked={f.breaking} onChange={(e) => set('breaking', e.currentTarget.checked)} />Breaking news (the site shows a breaking strip for 24 hours; use only for exceptional developments)</label>
          {published && textChanged && <div class="ih-box"><strong style="font-size:13px">Public note (required for a published article)</strong>
            <div class="row" style="margin:6px 0"><label class="row" style="gap:4px"><input type="radio" checked={note.kind === 'correction'} onChange={() => setNote({ ...note, kind: 'correction' })} />Correction</label><label class="row" style="gap:4px"><input type="radio" checked={note.kind === 'update'} onChange={() => setNote({ ...note, kind: 'update' })} />Update</label></div>
            <textarea class="textarea" style="min-height:60px" value={note.text} onInput={(e) => setNote({ ...note, text: e.currentTarget.value })} placeholder="What changed, in a sentence readers will see" maxLength={500} /></div>}
          <div class="row nw-actions">
            {dirty && <><Button variant="primary" loading={busy === 'save'} onClick={save}>Save changes</Button><Button variant="ghost" onClick={() => setDraft(null)}>Discard</Button></>}
            {!dirty && ['generated', 'awaiting_verification', 'approved'].includes(a.status) && <>
              <Button variant="primary" disabled={blocking.length > 0} loading={busy === 'publish'} onClick={() => action('publish')}>Approve and publish now</Button>
              <Button disabled={blocking.length > 0} loading={busy === 'approve'} onClick={() => action('approve', { slot: true })}>Approve for the next slot ({fmtDateTime(data.nextSlot)})</Button>
              <Button disabled={blocking.length > 0} onClick={() => setDlg('schedule')}>Schedule…</Button></>}
            {!dirty && a.status === 'scheduled' && <><Button variant="primary" onClick={() => action('publish')}>Publish now</Button><Button onClick={() => setDlg('schedule')}>Reschedule…</Button></>}
            {!dirty && published && <><Button onClick={() => setDlg('unpublish')}>Unpublish</Button><Button onClick={() => action('notify', {}, 'Notification sent')}>Send breaking-news notification</Button></>}
            {!dirty && !published && a.status !== 'archived' && <Button variant="ghost" onClick={() => setDlg('regenerate')}>Write again…</Button>}
            {!dirty && a.status !== 'archived' && <Button variant="ghost" onClick={() => action('archive', {}, 'Archived')}>Archive</Button>}
            {blocking.length > 0 && <span class="muted" style="font-size:12.5px">Approval is blocked by {blocking.length} failed check{blocking.length === 1 ? '' : 's'}.</span>}
          </div>
        </section>
        <div class="stack">
          <section class="card"><div class="card__head"><h2>Automatic checks</h2><div class="row" style="gap:8px">{a.quality && <span class={`pill pill--${blocking.length ? 'bad' : failed.length ? 'work' : 'ok'}`}>{blocking.length ? 'Blocked' : failed.length ? 'Look at these' : 'All passed'}</span>}
              {a.body && <Button size="sm" variant="ghost" title="Runs the checks on the article as it stands now. No AI is used; the second AI review from writing is kept." onClick={async () => { const r = await api('POST', `/news/articles/${a.id}/recheck`, {}); if (!r.ok) return toast(msg(r), 'bad'); toast(r.data.ok ? 'Checks run again: nothing blocks approval' : `Checks run again: ${r.data.failed} to look at`); reload(); }}>Run checks again</Button>}</div></div>
            {!a.quality ? <p class="card__pad muted" style="margin:0">Not checked yet.</p> : <ul class="nw-checks">{a.quality.checks.map((c) => <li class={c.ok ? 'is-ok' : c.overridden ? 'is-over' : `is-${c.severity}`}>
              <Icon name={c.ok ? 'check' : 'alert'} size={16} /><div><strong>{c.label}</strong>{!c.ok && <Pill map={SEVERITY} v={c.severity} />}{c.detail && <div class="muted" style="font-size:12.5px">{c.detail}</div>}
                {c.overridden && <div class="muted" style="font-size:12px">Accepted by {c.overridden.by}: {c.overridden.reason}</div>}
                {!c.ok && !c.overridden && c.severity === 'review' && <button type="button" class="linkbtn" style="font-size:12.5px" onClick={() => setDlg({ override: c })}>Accept with a reason</button>}</div></li>)}</ul>}
            {a.quality?.sources_disagree && <p class="card__pad" style="margin:0; font-size:13px"><strong>Sources disagree:</strong> {a.quality.sources_disagree}</p>}
          </section>
          <section class="card"><div class="card__head"><h2>Claims and evidence</h2></div>
            {!a.claims?.length ? <p class="card__pad muted" style="margin:0">No claims recorded.</p> : <ul class="ih-quotes card__pad" style="font-size:13px; gap:10px">{a.claims.map((c) => <li><span class="tag">{CLAIM[c.type] ?? c.type}</span> {c.text}{c.quote && <div><q>{c.quote}</q> — {c.url ? <Ext href={c.url}>{c.publisher}</Ext> : c.publisher}</div>}</li>)}</ul>}
          </section>
          <section class="card"><div class="card__head"><h2>Sources ({a.sources?.length ?? 0})</h2></div>
            <table class="t t--mini"><tbody>{(a.sources ?? []).map((s) => <tr><td style="max-width:360px"><Ext href={s.url}>{s.title}</Ext>{s.title_en && s.title_en !== s.title && <div class="muted" style="font-size:12px">{s.title_en}</div>}</td><td>{s.publisher}<div class="muted" style="font-size:11.5px">{CATEGORY[s.kind] ?? s.kind} · tier {s.tier}{s.language ? ` · ${s.language}` : ''}</div></td></tr>)}</tbody></table>
          </section>
          <section class="card"><div class="card__head"><h2>Generation</h2></div>
            <dl class="kv card__pad" style="font-size:13px">
              <div><dt>Model</dt><dd>{a.gen?.model ?? '—'}{a.gen?.escalated ? ' (escalated for a complex story)' : ''}</dd></div>
              <div><dt>Prompt version</dt><dd>{a.gen?.prompt_version ?? a.prompt?.version ?? '—'}</dd></div>
              <div><dt>Tokens</dt><dd>{num(a.gen?.input)} in · {num(a.gen?.output)} out</dd></div>
              <div><dt>Time</dt><dd>{dur(a.gen?.ms)} · attempt {a.gen?.attempts ?? '—'}</dd></div>
              <div><dt>Cost (all calls)</dt><dd><Cost v={a.costs?.total} /></dd></div>
            </dl>
            {a.costs?.calls?.length > 0 && <table class="t t--mini"><thead><tr><th>Task</th><th>Model</th><th class="num">In</th><th class="num">Out</th><th class="num">Cost</th></tr></thead><tbody>{a.costs.calls.map((x) => <tr><td>{x.task}</td><td class="muted">{x.model}</td><td class="num">{num(x.input_tokens)}</td><td class="num">{num(x.output_tokens)}</td><td class="num">{x.cost_usd == null ? <span class="muted">not priced</span> : usd(x.cost_usd)}</td></tr>)}</tbody></table>}
          </section>
          <section class="card"><div class="card__head"><h2>Image</h2><a href={href('images')} class="muted" style="font-size:13px">Images →</a></div>
            <div class="card__pad" style="font-size:13px">{a.image ? <>{a.image.preview && <img src={a.image.preview} alt={a.image.alt ?? ''} style="max-width:100%; border-radius:8px" />}<p class="muted" style="margin:6px 0 0">{a.image.attribution} · {a.image.licence}</p></> :
              <p class="muted" style="margin:0">No approved image: the site shows the designed cover for the category. {(a.images ?? []).filter((i) => i.status === 'candidate').length} candidate{(a.images ?? []).filter((i) => i.status === 'candidate').length === 1 ? '' : 's'} waiting for a licence decision.</p>}</div>
          </section>
          <section class="card"><div class="card__head"><h2>Versions</h2></div>
            <ul class="activity">{(a.versions ?? []).map((v) => <li><span style="flex:1"><strong>v{v.version}</strong> · {v.source === 'ai' ? 'AI' : v.source === 'editor' ? v.editor : 'system'} · {v.note}</span><time>{fmtDateTime(v.at)}</time><button type="button" class="linkbtn" onClick={() => setVersion(v.version)}>View</button></li>)}</ul>
          </section>
          {(a.corrections ?? []).length > 0 && <section class="card card__pad"><h2 class="nr-h">Public notes</h2>{a.corrections.map((c) => <p style="margin:0 0 6px; font-size:13px"><strong>{c.kind === 'correction' ? 'Correction' : 'Update'}</strong> ({fmtDateTime(c.at)}): {c.text}</p>)}</section>}
        </div>
      </div>
      {preview && <Preview id={a.id} onClose={() => setPreview(false)} />}
      {version && <VersionView id={a.id} v={version} current={a} onClose={() => setVersion(null)} />}
      <ScheduleDialog open={dlg === 'schedule'} slot={data.nextSlot} onClose={() => setDlg(null)} onConfirm={async (at) => { if (await action('schedule', { at })) setDlg(null); }} />
      <ReasonBox open={dlg === 'unpublish'} title="Take this article off the site" label="Reason" onClose={() => setDlg(null)} onConfirm={async (reason) => { if (await action('unpublish', { reason }, 'Taken off the site')) setDlg(null); }} />
      <ReasonBox open={dlg === 'regenerate'} title="Write this article again" label="What should change (the writer sees this note)" text="Articles are only written again for a reason. The current text stays in the version history." onClose={() => setDlg(null)} onConfirm={async (reason) => { if (await action('regenerate', { reason }, 'Writing queued in the background')) setDlg(null); }} />
      <ReasonBox open={!!dlg?.override} title={`Accept “${dlg?.override?.label ?? ''}”`} label="Why this is acceptable" onClose={() => setDlg(null)}
        onConfirm={async (reason) => { const r = await api('POST', `/news/articles/${a.id}/override`, { check: dlg.override.id, reason }); if (!r.ok) return toast(msg(r), 'bad'); toast('Check accepted'); setDlg(null); reload(); }} />
    </div>
  );
}


function ScheduleDialog({ open, slot, onClose, onConfirm }) {
  const local = (iso) => { const d = new Date(iso); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };
  const [at, setAt] = useState(slot ? local(slot) : '');
  return <Dialog open={open} title="Schedule publication" onClose={onClose}
    footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" disabled={!at} onClick={() => onConfirm(new Date(at).toISOString())}>Schedule</Button></>}>
    <Field label="Publish at (your local time)" hint={`Next free slot: ${fmtDateTime(slot)}. Scheduling approves the article.`}><input class="input" type="datetime-local" value={at} onInput={(e) => setAt(e.currentTarget.value)} /></Field>
  </Dialog>;
}

function ReasonBox({ open, title, label, text, onClose, onConfirm }) {
  const [r, setR] = useState('');
  return <Dialog open={open} title={title} onClose={() => { setR(''); onClose(); }}
    footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="primary" disabled={r.trim().length < 5} onClick={() => { onConfirm(r.trim()); setR(''); }}>Confirm</Button></>}>
    {text && <p style="margin:0 0 8px">{text}</p>}
    <Field label={label} hint="Kept in the history and the audit log."><textarea class="textarea" value={r} onInput={(e) => setR(e.currentTarget.value)} maxLength={500} /></Field>
  </Dialog>;
}

/** The article as the public site lays it out (same order and parts); images in the demo are not stored. */
function Preview({ id, onClose }) {
  const { data: p } = useLoad(`/news/articles/${id}/preview`);
  return <Dialog open wide title="Preview" onClose={onClose}>
    {!p ? <Loading rows={6} /> : <article class="nw-preview">
      <p class="nw-preview__kicker">{CATEGORY[p.category] ?? p.category}{(p.countries ?? []).length ? ` · ${p.countries.join(', ')}` : ''}</p>
      <h1>{p.headline}</h1>
      <p class="nw-preview__dek">{p.subtitle}</p>
      <p class="nw-preview__meta">AI Policy News · {fmtDateTime(p.publishedAt)}{p.updatedAt ? ` · updated ${fmtDateTime(p.updatedAt)}` : ''} · AI-assisted, based on the sources below</p>
      {p.image ? (p.image.preview && <figure><img src={p.image.preview} alt={p.image.alt ?? ''} /><figcaption>{p.image.attribution}</figcaption></figure>)
        : <div class={`nw-cover nw-cover--${p.category}`} aria-hidden="true"><span>{CATEGORY[p.category] ?? p.category}</span></div>}
      {p.body.map((x) => <p>{x}</p>)}
      {(p.corrections ?? []).map((c) => <p class="nw-preview__note"><strong>{c.kind === 'correction' ? 'Correction' : 'Update'}:</strong> {c.text}</p>)}
      <h2>Sources</h2>
      <ol>{p.sources.map((s) => <li><Ext href={s.url}>{s.title}</Ext> — {s.publisher}{s.official ? ' (official source)' : ''}</li>)}</ol>
    </article>}
  </Dialog>;
}

function VersionView({ id, v, current, onClose }) {
  const { data } = useLoad(`/news/articles/${id}/versions/${v}`);
  const d = data?.data;
  const diff = (k, label, now) => d && (d[k] ?? '') !== (now ?? '') ? <div class="ih-box" style="margin-bottom:8px"><strong style="font-size:13px">{label}</strong><div class="nw-diff"><del>{String(d[k] ?? '—')}</del><ins>{String(now ?? '—')}</ins></div></div> : null;
  return <Dialog open wide title={`Version ${v}`} onClose={onClose}>
    {!d ? <Loading rows={4} /> : <div>
      <p class="muted" style="margin:0 0 10px; font-size:13px">{data.source === 'ai' ? 'Written by AI' : data.source === 'editor' ? `Edited by ${data.editor}` : 'System'} · {fmtDateTime(data.at)} · {data.note}. Differences with the current text are shown (old struck through).</p>
      {diff('headline', 'Headline', current.headline)}{diff('dek', 'Subtitle', current.subtitle)}{diff('body', 'Body', current.body)}{diff('category', 'Category', current.category)}
      {!['headline', 'dek', 'body', 'category'].some((k) => (d[k] ?? '') !== ({ headline: current.headline, dek: current.subtitle, body: current.body, category: current.category }[k] ?? '')) && <p class="muted">Same text as the current version.</p>}
    </div>}
  </Dialog>;
}
