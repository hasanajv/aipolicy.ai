// One study's road to launch: where it stands, the plan (planned dates, who can take part, "announce as upcoming"),
// the pre-launch checks (what the platform verifies, and what only the owner can confirm), and previews.
import { useState, useEffect } from 'preact/hooks';
import { api, useLoad, Loading, Button, Field, Icon, toast, errText, fmtDate } from '../../ui.jsx';
import { LanguagesPanel } from './Languages.jsx';
import { LifecyclePanel } from './Lifecycle.jsx';

const STAGES = [['draft', 'Draft'], ['review', 'In review'], ['approved', 'Approved'], ['soft', 'Soft launch (pilot)'], ['full', 'Published (full launch)'], ['closed', 'Closed']];
const stageOf = (e) => (e.status === 'closed' ? 'closed' : ['live', 'paused'].includes(e.status) ? (e.phase === 'soft' ? 'soft' : 'full') : e.status);
const NEXT = {
  draft: 'Next: complete what is missing below, try the preview, then press “Send for review”.',
  review: 'Next: a second person checks the study and approves it. The person who sent it for review cannot approve it.',
  approved: 'Next: go through the checklist below, then press “Soft launch” to pilot it by link — or “Publish” to open it to everyone.',
  soft: 'The pilot is running: only people with the link can take part. Check the pilot answers, then press “Publish to everyone”.',
  full: 'Published — visible on the website and in the app, open to everyone eligible. You can pause, resume or close it at any time.',
  closed: 'The study is closed. Results and exports stay available.',
};

/** Opens the private preview as a respondent sees it — in a normal window, or in a phone-sized one. */
export async function openPreview(e, size, version) {
  let r = await api('GET', `/experiments/${e.id}/share`);
  if (r.ok && !r.data.previewUrl) r = await api('POST', `/experiments/${e.id}/share/preview`);
  if (!r.ok || !r.data.previewUrl) return toast(errText(r), 'bad');
  // Preview as one version (arm): the preview link takes the version; real respondents are always assigned by the server.
  if (version) r.data.previewUrl += `&version=${encodeURIComponent(version)}`;
  // Demo: the preview page is published beside the demo and runs inside it (no website server exists to open).
  if (!/^https?:/.test(r.data.previewUrl)) return showPreviewFrame(r.data.previewUrl, size);
  const w = size === 'phone' ? window.open(r.data.previewUrl, 'aipolicy-preview-phone', 'popup=yes,width=390,height=844,scrollbars=yes') : window.open(r.data.previewUrl, '_blank', 'noopener');
  if (!w && size === 'phone') toast('Your browser blocked the preview window — allow pop-ups for this page, or copy the link from “Preview & share”.', 'bad');
}

function showPreviewFrame(url, size) {
  const phone = size === 'phone';
  const wrap = document.createElement('div');
  wrap.setAttribute('role', 'dialog'); wrap.setAttribute('aria-modal', 'true'); wrap.setAttribute('aria-label', 'Respondent preview');
  wrap.style.cssText = 'position:fixed;inset:0;z-index:1000;background:rgba(22,26,34,.72);display:flex;flex-direction:column;align-items:center;padding:14px;box-sizing:border-box;gap:10px';
  const bar = document.createElement('div');
  bar.style.cssText = 'display:flex;gap:12px;align-items:center;color:#F6F3EC;font:600 13.5px Sora,sans-serif;width:100%;max-width:' + (phone ? '390px' : '1180px') + ';justify-content:space-between';
  bar.innerHTML = '<span>Preview as a respondent' + (phone ? ' (phone)' : ' (computer)') + '. Answers are checked but never saved.</span>';
  const close = document.createElement('button');
  close.type = 'button'; close.textContent = 'Close preview';
  close.style.cssText = 'font:700 13px Sora,sans-serif;padding:9px 14px;background:#F6F3EC;color:#161A22;border:0;cursor:pointer';
  const frame = document.createElement('iframe');
  frame.src = url; frame.title = 'Respondent preview';
  frame.style.cssText = 'flex:1;min-height:0;width:100%;max-width:' + (phone ? '390px' : '1180px') + ';border:0;background:#F6F3EC';
  const done = () => { wrap.remove(); document.removeEventListener('keydown', esc); };
  const esc = (ev) => { if (ev.key === 'Escape') done(); };
  close.onclick = done; document.addEventListener('keydown', esc);
  bar.appendChild(close); wrap.appendChild(bar); document.body.appendChild(wrap); close.focus();
  // The preview page (preview.html) is added to the published demo by a separate step. A copy of the demo without it
  // would show the sign-in screen or a "not found" page in the frame, so the page is checked first and, when it is
  // not there, the overlay says so.
  previewAvailable(url).then((ok) => {
    if (!wrap.isConnected) return;
    if (ok) { wrap.appendChild(frame); return; }
    const note = document.createElement('div');
    note.setAttribute('role', 'status'); note.setAttribute('data-preview-missing', '');
    note.style.cssText = 'margin:auto;max-width:460px;background:#F6F3EC;color:#161A22;padding:26px 28px;font:500 15px/1.55 Sora,sans-serif;border-left:4px solid #B23B2E';
    note.innerHTML = '<strong style="display:block;font-size:16px;margin-bottom:6px">The respondent preview is not included in this copy of the demo</strong>The study itself is unchanged. In the live admin panel this button opens the study as a respondent sees it.';
    wrap.appendChild(note);
  });
}
async function previewAvailable(url) {
  try {
    const res = await fetch(String(url).split('?')[0], { cache: 'no-store' });
    if (!res.ok) return false;
    const html = await res.text();
    return html.includes('__aipolicyDemoPreview');   // the preview page's own script; the admin shell does not have it
  } catch { return false; }
}

export function LaunchPlan({ e, me, reload, saved, onEditLanguage }) {
  const admin = me?.role === 'admin';
  // The target and "close at the target" belong to the protocol: an admin (or anyone, in a draft) changes them here with a normal save.
  const canProtocol = admin || e.status === 'draft';
  const autoClose = e.design?.settings?.autoClose !== false;
  const { data: checks, reload: recheck } = useLoad(`/experiments/${e.id}/checks`);
  const blank = { scientific_title: e.scientific_title ?? '', eligibility: e.eligibility ?? '', duration_text: e.duration_text ?? '', planned_soft_on: e.planned_soft_on ?? '', planned_full_on: e.planned_full_on ?? '', planned_close_on: e.planned_close_on ?? '', announce_upcoming: !!e.announce_upcoming, target_n: String(e.target_n), autoClose };
  const [plan, setPlan] = useState(blank);
  const [busy, setBusy] = useState('');
  const [pv, setPv] = useState(e.design.conditions.length > 1 ? e.design.conditions[0].id : '');
  useEffect(() => { setPlan(blank); recheck(); }, [e.updated_at, e.status, saved]);
  const dirty = JSON.stringify(plan) !== JSON.stringify(blank);
  const set = (p) => setPlan({ ...plan, ...p });
  const closed = e.status === 'closed' && !admin;
  const save = async () => {
    setBusy('plan');
    const { target_n, autoClose: ac, ...rest } = plan;
    if (canProtocol && (Number(target_n) !== e.target_n || ac !== autoClose)) {
      const settings = { ...(e.design.settings || {}) }; if (ac) delete settings.autoClose; else settings.autoClose = false;
      const p = await api('PUT', `/experiments/${e.id}`, { ...(Number(target_n) !== e.target_n ? { target_n: Number(target_n) } : {}), ...(ac !== autoClose ? { design: { ...e.design, settings } } : {}) });
      if (!p.ok) { setBusy(''); return toast(p.data?.fields?.includes('target_n') ? 'The target must be a whole number of at least 10.' : errText(p), 'bad'); }
    }
    const r = await api('PUT', `/experiments/${e.id}/plan`, { ...rest, planned_soft_on: plan.planned_soft_on || null, planned_full_on: plan.planned_full_on || null, planned_close_on: plan.planned_close_on || null });
    setBusy('');
    if (!r.ok) return toast(r.data?.message ?? (r.data?.fields?.includes('planned_dates') ? 'The planned dates must be in order: soft launch, full launch, close.' : errText(r)), 'bad');
    toast('Plan saved'); reload();
  };
  const tick = async (id, done) => { setBusy(id); const r = await api('POST', `/experiments/${e.id}/checklist`, { id, done }); setBusy(''); if (!r.ok) return toast(errText(r), 'bad'); recheck(); reload(); };
  const stage = stageOf(e), at = STAGES.findIndex(([k]) => k === stage);
  const upcomingPublic = plan.announce_upcoming && stage !== 'full' && stage !== 'closed';

  return (
    <div class="stack" style="gap:16px">
      <section class="card card__pad stack" style="gap:12px">
        <ol class="lp-steps" aria-label="Where this study stands">{STAGES.map(([k, l], i) => <li class={i < at ? 'is-done' : i === at ? 'is-now' : ''} aria-current={i === at ? 'step' : undefined}><span>{i < at ? '✓' : i + 1}</span>{l}{i === at && e.status === 'paused' ? ' — paused' : ''}</li>)}</ol>
        <p style="margin:0">{e.status === 'paused' ? 'The study is paused: nobody can start it. Press “Resume” to open it again.' : NEXT[stage]}</p>
        <div class="row" style="gap:8px">{e.design.conditions.length > 1 && <label class="row" style="gap:6px; font-size:13px; font-weight:600">Preview as <select class="select" style="width:auto" aria-label="Version to preview" value={pv} onChange={(x) => setPv(x.currentTarget.value)}>{e.design.conditions.map((v) => <option value={v.id}>{v.name}</option>)}</select></label>}
          <Button size="sm" onClick={() => openPreview(e, 'desktop', pv)}><Icon name="eye" size={15} />Preview on a computer</Button><Button size="sm" onClick={() => openPreview(e, 'phone', pv)}><Icon name="eye" size={15} />Preview on a phone</Button>
          <span class="muted" style="font-size:12.5px">Exactly what respondents see. Answers in a preview are checked but never saved.</span></div>
      </section>

      <div class="split">
        <section class="card"><div class="card__head"><h2>Plan</h2><span class="muted" style="font-size:12.5px">Can be changed at any time; every change is in the History</span></div>
          <div class="card__pad stack">
            <div class="notice notice--info" style="margin:0"><Icon name="info" size={16} /><span><strong>Dates are plans, not automation.</strong> Nothing launches, pauses or closes by itself on these dates — the study moves only when you press a button.{plan.autoClose ? ' (The one automatic step: it closes when the target number of responses is reached — switch that off below for a target of “at least”.)' : ' This study does not close by itself at the target either.'}</span></div>
            <div class="grid grid--4" style="gap:12px">
              <Field label="Planned soft launch"><input class="input" type="date" disabled={closed} value={plan.planned_soft_on} onInput={(x) => set({ planned_soft_on: x.currentTarget.value })} /></Field>
              <Field label="Planned full launch"><input class="input" type="date" disabled={closed} value={plan.planned_full_on} onInput={(x) => set({ planned_full_on: x.currentTarget.value })} /></Field>
              <Field label="Planned close"><input class="input" type="date" disabled={closed} value={plan.planned_close_on} onInput={(x) => set({ planned_close_on: x.currentTarget.value })} /></Field>
              <Field label={plan.autoClose ? 'Target responses' : 'Target: at least'} hint={canProtocol ? undefined : 'Part of the protocol: change it with Edit.'}><input class="input" type="number" min="10" disabled={!canProtocol} value={plan.target_n} onInput={(x) => set({ target_n: x.currentTarget.value })} /></Field>
            </div>
            <label class="check"><input type="checkbox" disabled={!canProtocol} checked={plan.autoClose} onChange={(x) => set({ autoClose: x.currentTarget.checked })} /><span><strong>Close automatically when the target is reached</strong> — {plan.autoClose ? `the study closes by itself at ${Number(plan.target_n).toLocaleString('en')} responses.` : `off: the target means “at least ${Number(plan.target_n).toLocaleString('en')}”. The study keeps collecting answers until you close it.`}</span></label>
            <label class="check"><input type="checkbox" disabled={closed} checked={plan.announce_upcoming} onChange={(x) => set({ announce_upcoming: x.currentTarget.checked })} /><span><strong>Announce as upcoming</strong> — show the study on the website’s Research page and in the app as “Upcoming”, with its title, description, who can take part, the duration and the planned full-launch date. The questions are never shown, and nobody can take part until the full launch.</span></label>
            {upcomingPublic && !plan.planned_full_on && <p class="muted" style="font-size:12.5px; margin:0">No planned full-launch date yet: the public card will say “Opening date to be announced”.</p>}
            <Field label="Who can take part" hint="One sentence, shown on the study’s card and on its first screen."><input class="input" maxLength={300} disabled={closed} value={plan.eligibility} onInput={(x) => set({ eligibility: x.currentTarget.value })} /></Field>
            <div class="grid" style="grid-template-columns:minmax(0,1fr) minmax(0,2fr); gap:12px">
              <Field label="Duration shown" hint={`Empty: “About ${e.minutes} min”.`}><input class="input" maxLength={60} disabled={closed} value={plan.duration_text} placeholder="e.g. 8 to 10 minutes" onInput={(x) => set({ duration_text: x.currentTarget.value })} /></Field>
              <Field label="Scientific title" hint="The full academic title; the public title stays short. Shown here and on the pre-registration page."><input class="input" maxLength={300} disabled={closed} value={plan.scientific_title} onInput={(x) => set({ scientific_title: x.currentTarget.value })} /></Field>
            </div>
            <div class="row" style="gap:8px"><Button variant="primary" disabled={!dirty || closed} loading={busy === 'plan'} onClick={save}>Save plan</Button>{dirty && <Button variant="ghost" onClick={() => setPlan(blank)}>Discard</Button>}
              {e.announce_upcoming && stage !== 'full' && stage !== 'closed' && <span class="tag">Announced as upcoming{e.planned_full_on ? ` · opens ${fmtDate(e.planned_full_on)}` : ''}</span>}</div>
          </div>
        </section>

        <section class="card"><div class="card__head"><h2>Pre-launch checks</h2>{checks && <span class={`tag${checks.blocking ? '' : checks.ownerOpen ? ' tag--warn' : ' tag--ok'}`}>{checks.blocking ? `${checks.blocking} to do` : checks.ownerOpen ? `${checks.ownerOpen} not confirmed` : 'All done'}</span>}</div>
          {!checks ? <Loading rows={6} /> : <div class="card__pad stack" style="gap:14px">
            <ul class="lp-checks">{checks.items.filter((i) => !i.id.startsWith('owner:')).map((i) => <li class={`lp-check lp-check--${i.level}`}><span class="lp-check__i" aria-hidden="true">{{ ok: '✓', todo: '!', warn: '○', info: 'i' }[i.level]}</span><span><span class="sr">{{ ok: 'Done: ', todo: 'To do: ', warn: 'Recommended: ', info: 'Note: ' }[i.level]}</span>{i.text}{i.hint && <small>{i.hint}</small>}</span></li>)}</ul>
            {checks.checklist.length > 0 && <fieldset class="lp-owner"><legend>{checks.advisory ? 'Only you can confirm these — recommended before any launch (as admin you can publish anyway)' : 'Only you can confirm these — all must be ticked before any launch'}</legend>
              {checks.checklist.map((it) => <label class={`check lp-owner__item${it.done ? ' is-done' : ''}`}><input type="checkbox" checked={it.done} disabled={busy === it.id || closed} onChange={(x) => tick(it.id, x.currentTarget.checked)} /><span>{it.text}{it.done && <small>Confirmed by {it.by} on {fmtDate(it.at)}</small>}</span></label>)}
            </fieldset>}
            <p class="muted" style="font-size:12.5px; margin:0">The platform checks the design and the process. Ethics approval, data protection and permissions are your responsibility; ticking a box records your name and the date in the study’s History. The ethics decision itself (body, date, reference, documents) is recorded under “Lifecycle and approvals” below.</p>
          </div>}
        </section>
      </div>
      <LifecyclePanel e={e} me={me} reload={() => { recheck(); reload(); }} />
      <LanguagesPanel e={e} me={me} reload={() => { recheck(); reload(); }} onEdit={onEditLanguage} />
    </div>
  );
}
