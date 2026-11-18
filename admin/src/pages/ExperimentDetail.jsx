// Research → one study in the Experiments Lab: overview and fieldwork, protocol (pre-registration), design,
// preview & share, respondents, results (with statistics and publishing) and history.
import { useState, useEffect } from 'preact/hooks';
import { api, useLoad, PageHeader, Loading, Button, Dialog, Field, Tabs, Icon, ExpPill, EXP_STATUS, ago, fmtDate, toast, errText } from '../ui.jsx';
import { QuestionEditor, TYPES, newQuestion, normaliseDesign } from './lab/QuestionEditor.jsx';
import { Fieldwork, Share, Respondents, Results, Settings } from './lab/LabPanels.jsx';
import { FormatBadge } from './lab/common.jsx';
import { LaunchPlan, openPreview } from './lab/LaunchPlan.jsx';
import { LanguageSwitch, TranslationEditor } from './lab/Languages.jsx';
import { DEMO } from 'backend';

export default function ExperimentDetail({ id, me }) {
  const { data: e, loading, reload } = useLoad(`/experiments/${id}`);
  const [tab, setTab] = useState(null);
  const [draft, setDraft] = useState(null);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState('');
  const [dialog, setDialog] = useState(null); // { action, title, text, needsNote }
  const [note, setNote] = useState('');
  const [missing, setMissing] = useState([]);
  const [amending, setAmending] = useState(false);
  const [reason, setReason] = useState('');
  const [launch, setLaunch] = useState({ mode: 'full', email: false, banner: true, news: true, pilot: 'keep' });
  const [lang, setLang] = useState('');            // '' = the source language; otherwise the translation being edited
  const [justPublished, setJustPublished] = useState(false);

  useEffect(() => { if (e) { setAmending(false); setDraft({ title: e.title, summary: e.summary, question: e.question, hypotheses: e.hypotheses, analysis_plan: e.analysis_plan, target_n: e.target_n, minutes: e.minutes, jurisdictions: e.jurisdictions, consent_text: e.consent_text, thanks_text: e.thanks_text, design: e.design }); setDirty(false); } }, [e]);
  useEffect(() => { const warn = (x) => { if (dirty) { x.preventDefault(); x.returnValue = ''; } }; addEventListener('beforeunload', warn); return () => removeEventListener('beforeunload', warn); }, [dirty]);

  if (loading && !e) return <div class="card"><Loading rows={8} /></div>;
  if (!e || !draft) return <div class="card card__pad">Experiment not found. <a href="#/experiments">Back</a></div>;
  // An admin has full freedom at every status: nothing is locked. After approval each save is recorded as an amendment.
  const admin = me.role === 'admin';
  const canAmend = !admin && ['approved', 'live', 'paused'].includes(e.status);
  const locked = !admin && e.status !== 'draft' && !amending;
  const afterApproval = !['draft', 'review'].includes(e.status);
  const openChecks = (e.launch_checklist || []).filter((x) => !x.done).length;
  const keepIds = amending && e.status !== 'approved' ? new Set(e.design.questions.map((q) => q.id)) : null;
  const keepVersions = amending && e.status !== 'approved' ? new Set(e.design.conditions.map((v) => v.id)) : null;
  const pilot = e.status === 'live' && e.phase === 'soft';
  const fielded = ['live', 'paused', 'closed'].includes(e.status);
  const current = tab ?? (fielded ? 'overview' : 'plan');
  const set = (patch) => { setDraft({ ...draft, ...patch }); setDirty(true); };
  const setDesign = (patch) => set({ design: { ...draft.design, ...patch } });

  const body = () => ({ ...draft, design: normaliseDesign({ format: 'survey', settings: { profile: false, showResults: true }, ...draft.design }), target_n: Number(draft.target_n), minutes: Number(draft.minutes) });
  const amend = async () => {
    setBusy('amend');
    const r = await api('POST', `/experiments/${e.id}/amend`, { reason: reason.trim(), changes: body() });
    setBusy('');
    if (!r.ok) return toast(r.data?.error === 'no_changes' ? 'Nothing has changed.' : r.data?.error === 'incompatible_change' ? 'A live study must keep its versions and questions, so earlier answers stay comparable. Duplicate it for a bigger change.' : r.data?.error === 'invalid' && r.data.fields?.includes('reason') ? 'Give a reason of at least 10 characters.' : r.data?.messages?.[0] ? `Check: ${r.data.messages[0]}` : errText(r), 'bad');
    toast(`Saved as protocol version ${r.data.version}`); setDialog(null); setReason(''); setDirty(false); setAmending(false); reload();
  };
  const save = async () => {
    setBusy('save');
    const r = await api('PUT', `/experiments/${e.id}`, body());
    setBusy('');
    if (!r.ok) return toast(r.data?.message ?? (r.data?.messages?.[0] ? `Check: ${r.data.messages[0]}` : errText(r)), 'bad');
    toast(r.data?.amended ? `Saved as protocol version ${r.data.version} — recorded in the History` : 'Saved');
    if (r.data?.translationsToCheck?.length) toast(`${r.data.translationsToCheck.length} translated ${r.data.translationsToCheck.length === 1 ? 'text is' : 'texts are'} now marked “source changed — check translation”.`);
    setDirty(false); reload();
  };
  const step = async (action, body) => {
    if (dirty) { toast('Save your changes first', 'bad'); return; }
    setBusy(action);
    const r = await api('POST', `/experiments/${e.id}/${action}`, body);
    setBusy('');
    if (!r.ok) { if (r.data?.missing) { setMissing(r.data.missing); setTab('protocol'); } if (r.data?.error === 'checklist_open') { setDialog(null); setTab('plan'); }
      if (['ethics_approval_required', 'translation_review_required', 'second_review_required'].includes(r.data?.error)) { setDialog(null); setTab('plan'); toast(`Not launched. ${r.data.message ?? errText(r)}`, 'bad'); return false; }
      toast(r.data?.error === 'checklist_open' ? `Not launched. Confirm the ${r.data.open.length} open ${r.data.open.length === 1 ? 'item' : 'items'} under “Only you can confirm these” first.` : r.data?.error === 'second_person_required' ? (action === 'approve' ? 'You sent this study for review, so someone else must approve it (four-eyes).' : 'You changed the plan during the pilot, so someone else must start the full launch (four-eyes).') : errText(r), 'bad'); return false; }
    setMissing([]); setDialog(null); setNote('');
    if (action === 'go-full' || (action === 'launch' && body?.mode === 'full')) setJustPublished(true);
    toast({ reopen: 'Reopened — paused. Press Resume to open it to respondents.', submit: 'Sent for review', approve: 'Approved — protocol locked', return: 'Returned to draft', launch: body?.mode === 'soft' ? 'Soft launch started — share the link with your pilot group' : e.status === 'paused' ? 'Live again' : 'Published', 'go-full': 'Published', pause: 'Paused', close: 'Closed' }[action] || 'Done');
    if (action === 'duplicate') { location.hash = `#/experiments/${r.data.id}`; return true; }
    reload(); return true;
  };
  void canAmend;
  const remove = async () => { const r = await api('DELETE', `/experiments/${e.id}`); if (!r.ok) return toast(errText(r), 'bad'); toast('Draft deleted'); location.hash = '#/experiments'; };

  const own = e.submitted_by === me.name;
  const actions = {
    draft: <><Button variant="primary" loading={busy === 'submit'} onClick={() => step('submit')}>Send for review <Icon name="go" size={16} /></Button><Button variant="ghost" onClick={() => setDialog({ action: 'delete', title: 'Delete this draft?', text: 'This can’t be undone.' })}>Delete</Button></>,
    review: own && !admin ? <span class="muted" style="font-size:13px">Waiting for someone else to review it.</span>
      : <><Button variant="primary" onClick={() => setDialog({ action: 'approve', title: 'Approve and lock the protocol?', text: `You confirm you checked the research question, hypotheses, analysis plan, consent text and every question. A fingerprint of the protocol is stored; later changes are recorded as amendments.${own ? ' You sent this study for review yourself. Recommended: have a second person review before publishing.' : ''}` })}>Approve</Button>
        <Button onClick={() => setDialog({ action: 'return', title: 'Return with changes requested', text: 'Tell the author what to change. It goes back to draft.', needsNote: true })}>Request changes</Button></>,
    approved: <><Button variant="primary" onClick={() => { setLaunch({ ...launch, mode: 'soft' }); setDialog({ action: 'launch', title: 'Soft launch (pilot)', launch: true }); }}>Soft launch…</Button>
      <Button onClick={() => { setLaunch({ ...launch, mode: 'full' }); setDialog({ action: 'launch', title: 'Publish this study', launch: true }); }}>Publish…</Button></>,
    live: <>{pilot && <Button variant="primary" onClick={() => setDialog({ action: 'go-full', title: 'Publish this study', launch: true })}>Publish to everyone…</Button>}<Button loading={busy === 'pause'} onClick={() => step('pause')}>Pause</Button><Button variant="danger" onClick={() => setDialog({ action: 'close', title: 'Close this study?', text: 'No new responses will be accepted. Results stay available. A closed study can’t be reopened — duplicate it for a new round.' })}>Close</Button></>,
    paused: <><Button variant="primary" loading={busy === 'launch'} onClick={() => step('launch')}>Resume</Button><Button variant="danger" onClick={() => setDialog({ action: 'close', title: 'Close this study?', text: 'No new responses will be accepted. Results stay available.' })}>Close</Button></>,
    closed: admin ? <Button loading={busy === 'reopen'} onClick={() => step('reopen')}>Reopen</Button> : null,
  }[e.status];
  const published = e.status === 'live' && e.phase !== 'soft';
  const totalResponses = Object.values(e.responsesByVersion || {}).reduce((a, b) => a + b, 0);

  return (
    <div class="stack" style="gap:18px">
      <PageHeader back={{ href: '#/experiments', label: 'All experiments' }} title={<span class="row" style="gap:12px">{e.title}<ExpPill s={e.status} /><FormatBadge f={e.design.format} /></span>}
        sub={<>{pilot ? 'Soft launch: open only to people with the link — not listed or announced yet.' : EXP_STATUS[e.status].help} {e.approved_by && <>Approved by {e.approved_by} on {fmtDate(e.approved_at)}.</>} {['live', 'paused', 'closed'].includes(e.status) && <>{totalResponses} responses so far.</>}</>}
        actions={<>{actions}{canAmend && !amending && <Button variant="ghost" onClick={() => { setAmending(true); if (!['questions', 'protocol'].includes(current)) setTab('questions'); }}><Icon name="edit" size={15} />Edit</Button>}<Button variant="ghost" loading={busy === 'duplicate'} onClick={() => step('duplicate')}>Duplicate</Button></>} />

      {published && <div class="notice notice--ok" role="status"><Icon name="check" size={18} /><span><strong>Published — visible on the website and in the app.</strong> It is listed under “Open now” on the website’s Research page and Experiments page and in the app’s Experiments tab; “Participate” opens it. Public link: <a href={e.publicUrl} target="_blank" rel="noopener">{e.publicUrl}</a>
        {DEMO && justPublished && <><br /><em>In this demo the website preview is a separate copy and will not change. On the real system the study appears on the website and app immediately.</em></>}</span></div>}
      {e.status === 'paused' && e.phase !== 'soft' && <div class="notice notice--warn"><Icon name="info" size={18} /><span><strong>Published, but paused.</strong> The website and the app list it as paused and nobody can start. Press Resume to open it again.</span></div>}
      {admin && afterApproval && ['protocol', 'questions'].includes(current) && !lang && <div class="notice notice--info"><Icon name="edit" size={18} /><span><strong>You can edit everything, at any time.</strong> Because this study is already approved, each Save is recorded automatically as an amendment: the protocol version goes up, the fingerprint is recomputed and the previous wording is kept in the History. Answers keep the version they were given under.</span></div>}
      {pilot && <div class="notice notice--warn"><Icon name="flask" size={18} /><span><strong>Soft launch (pilot).</strong> Only people with the link can take part; it is not listed on the website or in the app and nobody has been told. {e.pilotResponses} pilot {e.pilotResponses === 1 ? 'answer' : 'answers'} so far — kept apart from the main data. Check them on the Results tab (tick “Include pilot answers”), fix anything with Edit, then start the full launch.</span></div>}
      {e.invitation && <div class="notice notice--info"><Icon name="mail" size={18} /><span>Study invitation e-mail: {({ queued: 'waiting to be sent', sending: 'being sent', sent: 'sent', failed: 'stopped (the study closed first)' })[e.invitation.status] ?? e.invitation.status} — {e.invitation.recipients} sent{e.invitation.failures ? `, ${e.invitation.failures} failed` : ''}{e.invitation.finished_at ? `, finished ${ago(e.invitation.finished_at)}` : ''}. Only subscribers who said yes to study invitations get it.</span></div>}
      {canAmend && !amending && ['protocol', 'questions'].includes(current) && !lang && <div class="notice notice--info"><Icon name="edit" size={18} /><span><strong>Changes after approval are amendments.</strong> Press Edit to change a text or an option: the change is saved as a new protocol version with a public reason, and every answer records the version it was given under.{e.status !== 'approved' && ' Once the study has answers, questions cannot be removed or change type.'}</span></div>}
      {e.status === 'draft' && ['protocol', 'questions'].includes(current) && <div class="notice notice--info"><Icon name="info" size={18} /><span>Everything can be edited freely while the study is a draft. After approval the protocol is locked, and any later edit is an <strong>amendment</strong>: a new, public protocol version with a reason.</span></div>}
      {amending && <div class="notice notice--warn"><Icon name="edit" size={18} /><span><strong>Editing after approval.</strong> Your changes become protocol version {e.protocol_version + 1}, with a reason that is shown on the public pre-registration.{e.status !== 'approved' && ' Because answers exist, versions and questions cannot be removed — you can reword, add questions and options, and change targets.'} Answers record which version they were given under.</span></div>}

      {admin && e.prereg_hash && !e.fingerprintOk && <div class="notice notice--red"><Icon name="lock" size={18} /><span>The protocol does not match its fingerprint. It was changed outside the panel; check the History.</span></div>}
      {locked && e.prereg_hash && <div class={`notice ${e.fingerprintOk ? 'notice--info' : 'notice--red'}`}><Icon name="lock" size={18} /><span>Pre-registered protocol{e.protocol_version > 1 ? ` (version ${e.protocol_version})` : ''}, locked on {fmtDate(e.approved_at)}. Fingerprint <code class="kbd">{e.prereg_hash.slice(0, 16)}…</code>{e.fingerprintOk ? ' — matches.' : ' — does NOT match. Do not use these data; duplicate and re-approve.'} {canAmend ? 'To change it, use Edit: every change becomes a new, public version with a reason.' : 'To run it again, duplicate the study.'}</span></div>}
      {locked && !e.prereg_hash && <div class="notice notice--warn"><Icon name="lock" size={18} />Locked while it is reviewed. If changes are needed, the reviewer returns it to draft.</div>}
      {missing.length > 0 && <div class="notice notice--red" role="alert"><Icon name="alert" size={18} /><span>Before it can be reviewed, add: {missing.join(' · ')}.</span></div>}

      <Tabs value={current} onChange={setTab} tabs={[...(fielded ? [{ id: 'overview', label: 'Progress' }] : []), { id: 'plan', label: 'Launch plan' }, { id: 'protocol', label: 'Protocol' }, { id: 'questions', label: 'Design', count: draft.design.questions.length },
        { id: 'share', label: 'Preview & share' }, ...(fielded ? [{ id: 'respondents', label: 'Respondents', count: totalResponses || null }, { id: 'results', label: 'Results' }] : []), { id: 'history', label: 'History' }]} />

      {current === 'overview' && <Fieldwork e={e} />}
      {current === 'plan' && <LaunchPlan e={e} me={me} reload={reload} onEditLanguage={(code) => { setLang(code); setTab('protocol'); }} />}
      {['protocol', 'questions'].includes(current) && <LanguageSwitch e={e} value={lang} onChange={(l) => { if (dirty && l) return toast('Save your changes first', 'bad'); setLang(l); }} />}
      {['protocol', 'questions'].includes(current) && lang && <TranslationEditor e={e} lang={lang} part={current === 'protocol' ? 'study' : 'questions'} reload={reload} />}
      {current === 'protocol' && !lang && <div class="split">
        <section class="card"><div class="card__head"><h2>What respondents see</h2></div><div class="card__pad stack">
          <Field label="Title" hint={e.scientific_title ? `The short public title. Scientific title: ${e.scientific_title}` : undefined}><input class="input" disabled={locked} value={draft.title} onInput={(x) => set({ title: x.currentTarget.value })} /></Field>
          <Field label="Description" hint="One short paragraph: what it is about and how long it takes."><textarea class="textarea" disabled={locked} value={draft.summary} onInput={(x) => set({ summary: x.currentTarget.value })} /></Field>
          <Field label="Consent text" hint="Who runs it, that it is voluntary and anonymous, how answers are used, the minimum age."><textarea class="textarea" style="min-height:220px" disabled={locked} value={draft.consent_text} onInput={(x) => set({ consent_text: x.currentTarget.value })} /></Field>
          {draft.design.settings?.consent && <p class="muted" style="font-size:12.5px; margin:-6px 0 0">Under the text respondents choose between “{draft.design.settings.consent.agreeLabel}” and “{draft.design.settings.consent.declineLabel}” (change the buttons on the Design tab, under Format and settings).</p>}
          <Field label="Thank-you message / debriefing" hint="Shown after the answers are submitted. A first line on its own becomes the heading."><textarea class="textarea" style="min-height:160px" maxLength={4000} disabled={locked} value={draft.thanks_text} onInput={(x) => set({ thanks_text: x.currentTarget.value })} /></Field>
          <div class="grid grid--4" style="gap:12px">
            <Field label="Minutes to complete"><input class="input" type="number" min="1" max="60" disabled={locked} value={draft.minutes} onInput={(x) => set({ minutes: x.currentTarget.value })} /></Field>
            <Field label="Target responses"><input class="input" type="number" min="10" disabled={locked} value={draft.target_n} onInput={(x) => set({ target_n: x.currentTarget.value })} /></Field>
          </div>
          <Field label="Jurisdictions in scope" hint="Comma-separated, e.g. CH, DE, FR. Leave empty for everywhere."><input class="input" disabled={locked} value={(draft.jurisdictions || []).join(', ')} onInput={(x) => set({ jurisdictions: x.currentTarget.value.split(',').map((t) => t.trim()).filter(Boolean) })} /></Field>
        </div></section>
        <section class="card"><div class="card__head"><h2>Pre-registration</h2><span class="muted" style="font-size:12.5px">Team only</span></div><div class="card__pad stack">
          <p class="muted" style="margin:0; font-size:13px">Written before any data is collected and locked at approval — the “Method” step of our research process.</p>
          <Field label="Research question"><textarea class="textarea" style="min-height:70px" disabled={locked} value={draft.question} onInput={(x) => set({ question: x.currentTarget.value })} /></Field>
          <Field label="Hypotheses" hint="What you expect, stated so it can be shown wrong."><textarea class="textarea" disabled={locked} value={draft.hypotheses} onInput={(x) => set({ hypotheses: x.currentTarget.value })} /></Field>
          <Field label="Analysis plan" hint="Which comparison, which test, what counts as a result, how you handle exclusions."><textarea class="textarea" style="min-height:120px" disabled={locked} value={draft.analysis_plan} onInput={(x) => set({ analysis_plan: x.currentTarget.value })} /></Field>
        </div></section>
      </div>}
      {current === 'protocol' && !lang && e.amendments?.length > 0 && <section class="card"><div class="card__head"><h2>Changes after approval</h2><span class="muted" style="font-size:12.5px">Public on the pre-registration page</span></div>
        <ul class="activity">{e.amendments.map((a) => <li style="flex-direction:column; gap:2px"><span><strong>Version {a.version}</strong> · {a.amended_by} · changed {a.changed.join(', ').replace('design', 'questions')}</span><span class="muted">“{a.reason}”</span><time class="muted" style="margin:0; font-size:12px">{fmtDate(a.at)}</time></li>)}</ul></section>}

      {current === 'questions' && !lang && <div class="stack">
        <div class="row" style="gap:8px"><Button size="sm" onClick={() => openPreview(e, 'desktop')}><Icon name="eye" size={15} />Preview on a computer</Button><Button size="sm" onClick={() => openPreview(e, 'phone')}><Icon name="eye" size={15} />Preview on a phone</Button><span class="muted" style="font-size:12.5px">{dirty ? 'Save first: the preview shows the saved study.' : 'Shows the saved study exactly as respondents see it.'}</span></div>
        <Settings design={draft.design} locked={locked} onChange={setDesign} />
        <section class="card"><div class="card__head"><h2>Versions</h2><span class="muted" style="font-size:12.5px">Each respondent is randomly given one — the numbers stay balanced</span></div><div class="card__pad stack">
          {draft.design.conditions.map((v, i) => (
            <div class="stack" style="gap:8px; padding-bottom:12px; border-bottom:1px solid var(--rule-2)">
              <div class="row" style="flex-wrap:nowrap"><Field label={`Version ${i + 1} name`}><input class="input" disabled={locked} value={v.name} onInput={(x) => setDesign({ conditions: draft.design.conditions.map((c, k) => (k === i ? { ...c, name: x.currentTarget.value } : c)) })} /></Field>
                {!locked && draft.design.conditions.length > 1 && !keepVersions?.has(v.id) && <button type="button" class="x" style="margin-top:22px" aria-label={`Remove version ${i + 1}`} onClick={() => setDesign({ conditions: draft.design.conditions.filter((_, k) => k !== i), questions: draft.design.questions.map((q) => ({ ...q, conditions: (q.conditions || []).filter((c) => c !== v.id) })) })}><Icon name="trash" size={18} /></button>}</div>
              <Field label="This version’s own consent / briefing text (optional)" hint="Shown instead of the study’s consent text to respondents who are assigned this version. Leave empty to use the study’s."><textarea class="textarea" style={v.consent ? 'min-height:200px' : undefined} disabled={locked} value={v.consent || ''} onInput={(x) => setDesign({ conditions: draft.design.conditions.map((c, k) => { if (k !== i) return c; const n = { ...c, consent: x.currentTarget.value }; if (!n.consent) delete n.consent; return n; }) })} /></Field>
              <Field label="What this version shows first (optional)" hint="For a scenario experiment: the scenario. Keep versions identical except for the detail you test."><textarea class="textarea" disabled={locked} value={v.intro} onInput={(x) => setDesign({ conditions: draft.design.conditions.map((c, k) => (k === i ? { ...c, intro: x.currentTarget.value } : c)) })} /></Field>
            </div>
          ))}
          {!locked && draft.design.conditions.length < 6 && <div><Button size="sm" onClick={() => { const ids = draft.design.conditions.map((c) => c.id); const id = 'abcdef'.split('').find((l) => !ids.includes(l)); setDesign({ conditions: [...draft.design.conditions, { id, name: `Version ${String.fromCharCode(64 + draft.design.conditions.length + 1)}`, intro: '' }] }); }}><Icon name="plus" size={15} />Add a version</Button></div>}
        </div></section>
        {draft.design.questions.map((q, i) => <QuestionEditor q={q} i={i} total={draft.design.questions.length} versions={draft.design.conditions} earlier={draft.design.questions.slice(0, i)} locked={locked} keep={!!keepIds?.has(q.id)}
          onChange={(nq) => setDesign({ questions: draft.design.questions.map((x, k) => (k === i ? nq : x)) })}
          onMove={(d) => { const qs = draft.design.questions.slice(); [qs[i], qs[i + d]] = [qs[i + d], qs[i]]; setDesign({ questions: qs }); }}
          onDelete={() => setDesign({ questions: draft.design.questions.filter((_, k) => k !== i) })} />)}
        {!locked && <div class="card card__pad stack" style="gap:10px"><span class="muted" style="font-size:13px">Add a question or game:</span><div class="row" style="gap:8px">
          {Object.entries(TYPES).map(([k, t]) => <Button size="sm" title={t.hint} onClick={() => setDesign({ questions: [...draft.design.questions, newQuestion(k)] })}><Icon name="plus" size={14} />{t.label}</Button>)}
        </div></div>}
      </div>}

      {current === 'share' && <Share e={e} />}
      {current === 'respondents' && <Respondents e={e} />}
      {current === 'results' && <Results e={e} me={me} />}

      {current === 'history' && <section class="card"><ul class="activity">{e.events.map((x) => <li style="flex-direction:column; gap:2px"><span><strong>{x.actor}</strong> · {({ created: 'created it', submit: 'sent it for review', return: 'requested changes', approve: 'approved it (protocol locked)', launch: 'launched it', 'go-full': 'published it', reopen: 'reopened it', note: 'note', translation: 'edited a translation', language: 'changed a language', amend: 'changed the protocol', plan: 'changed the plan', checklist: 'updated the launch checklist', 'pilot-discarded': 'discarded the pilot answers', invite: 'sent study invitations', pause: 'paused it', close: 'closed it', 'preview-link': 'changed the preview link', 'publish-results': 'published the results', 'unpublish-results': 'took the results offline', ethics: 'ethics', 'second-review': 'second review', archive: 'archived it', unarchive: 'took it out of the archive' })[x.action] || x.action}</span>{x.note && <span class="muted" style="white-space:pre-wrap">“{x.note}”</span>}<time class="muted" style="margin:0; font-size:12px">{ago(x.at)}</time></li>)}</ul></section>}

      {!amending && !locked && dirty && <div style="position:sticky; bottom:16px; z-index:20" class="card card__pad row"><Icon name="info" size={18} /><span>You have unsaved changes.{afterApproval && ' Saving records them as a new protocol version.'}
        {afterApproval && totalResponses > 0 && JSON.stringify(draft.design.questions) !== JSON.stringify(e.design.questions) && <><br /><strong>This changes what respondents see.</strong> Answers collected before and after are marked with different protocol versions so they can be analysed separately.</>}</span><span class="spacer" /><Button variant="ghost" onClick={() => { setDirty(false); reload(); }}>Discard</Button><Button variant="primary" loading={busy === 'save'} onClick={save}>Save changes</Button></div>}
      {amending && <div style="position:sticky; bottom:16px; z-index:20" class="card card__pad row"><Icon name="edit" size={18} /><span>{dirty ? 'Changes not saved yet.' : 'Editing — make your changes, then save them as a new version.'}</span><span class="spacer" /><Button variant="ghost" onClick={() => { setDirty(false); setAmending(false); reload(); }}>Cancel</Button><Button variant="primary" disabled={!dirty} onClick={() => setDialog({ action: 'amend', title: `Save as protocol version ${e.protocol_version + 1}` })}>Save as new version…</Button></div>}

      <Dialog open={!!dialog} onClose={() => { setDialog(null); setNote(''); }} title={dialog?.title} wide={!!dialog?.launch}
        footer={dialog && <><Button variant="ghost" onClick={() => setDialog(null)}>Cancel</Button>
          <Button variant={dialog.action === 'close' || dialog.action === 'delete' ? 'red' : 'primary'} loading={!!busy} disabled={dialog.action === 'amend' && reason.trim().length < 10} onClick={() => (dialog.action === 'delete' ? remove() : dialog.action === 'amend' ? amend()
            : dialog.action === 'launch' ? step('launch', { mode: launch.mode, announce: launch.mode === 'soft' ? { email: false, banner: false, news: false } : { email: launch.email, banner: launch.banner, news: launch.news }, ...(admin && openChecks ? { anyway: true } : {}) })
            : dialog.action === 'go-full' ? step('go-full', { announce: { email: launch.email, banner: launch.banner, news: launch.news }, pilot: launch.pilot, ...(admin && openChecks ? { anyway: true } : {}) })
            : step(dialog.action, dialog.needsNote || note ? { note } : undefined))}>
            {{ approve: 'Approve and lock', return: 'Return to draft', launch: launch.mode === 'soft' ? (admin && openChecks ? 'Start the soft launch anyway' : 'Start the soft launch now') : admin && openChecks ? 'Publish anyway' : 'Publish now', 'go-full': admin && openChecks ? 'Publish anyway' : 'Publish now', amend: 'Save new version', close: 'Close study', delete: 'Delete' }[dialog.action]}</Button></>}>
        {dialog && <>{dialog.text && <p style="margin:0">{dialog.text}</p>}
          {dialog.launch && openChecks > 0 && <div class={`notice ${admin ? 'notice--warn' : 'notice--red'}`} role="alert" style="margin:0"><Icon name="alert" size={18} /><span><strong>{openChecks} of the {e.launch_checklist.length} confirmations {openChecks === 1 ? 'is' : 'are'} not ticked</strong> (ethics approval, data protection, permissions — see Launch plan). {admin ? 'As admin you can go ahead anyway; this is recorded in the History.' : 'They must all be ticked before a launch.'}</span></div>}
          {dialog.launch && <LaunchGateNotice e={e} goFull={dialog.action === 'go-full'} mode={launch.mode} />}
          {dialog.launch && e.approved_by && e.approved_by === e.submitted_by && <p class="muted" style="margin:0; font-size:13px">Recommended: have a second person review before publishing.</p>}
          {dialog.launch && <LaunchOptions value={launch} onChange={setLaunch} goFull={dialog.action === 'go-full'} audience={e.inviteAudience} pilotN={e.pilotResponses} alreadyInvited={!!e.invitation} e={e} />}
          {dialog.action === 'amend' && <Field label="Reason for the change (public)" hint="Shown on the public pre-registration, e.g. “The pilot showed the instruction for question 3 was unclear; it was reworded.”"><textarea class="textarea" value={reason} maxLength={2000} onInput={(x) => setReason(x.currentTarget.value)} /></Field>}
          {(dialog.needsNote || dialog.action === 'approve') && <Field label={dialog.needsNote ? 'What should change?' : 'Comment (optional)'}><textarea class="textarea" value={note} onInput={(x) => setNote(x.currentTarget.value)} /></Field>}</>}
      </Dialog>
    </div>
  );
}

/** The lifecycle gates in the launch dialog: a refusal when a switched-on gate is not met, else a clear warning when no ethics approval is recorded. */
function LaunchGateNotice({ e, goFull, mode }) {
  const L = e.lifecycle;
  if (!L) return null;
  const refusal = goFull ? L.refusals?.goFull : mode === 'soft' ? L.refusals?.soft : L.refusals?.full;
  if (refusal) return <div class="notice notice--red" role="alert" style="margin:0"><Icon name="lock" size={18} /><span><strong>This launch will be refused.</strong> {refusal.message} (Research Lab gate setting; see Lifecycle and approvals on the Launch plan tab.)</span></div>;
  if (L.warning) return <div class="notice notice--warn" role="alert" style="margin:0"><Icon name="alert" size={18} /><span><strong>{L.warning}</strong> {L.settings?.ethicsApprover === 'super_admin' ? 'The owner records his decision under Lifecycle and approvals on the Launch plan tab.' : 'Record the decision under Lifecycle and approvals on the Launch plan tab.'}</span></div>;
  return <p class="muted" style="margin:0; font-size:13px">Ethics: {L.currentEthics?.decision?.replace(/_/g, ' ')} by {L.currentEthics?.approving_body} for this protocol version.</p>;
}

/** Launch choices: a soft launch (pilot) first, or a full launch with the announcements chosen here. */
function LaunchOptions({ value: v, onChange, goFull, audience, pilotN, alreadyInvited, e }) {
  const set = (p) => onChange({ ...v, ...p });
  const full = goFull || v.mode === 'full';
  const planned = full ? e.planned_full_on : e.planned_soft_on;
  return (
    <div class="stack" style="gap:14px">
      <p style="margin:0">{full ? <><strong>After publishing, the study appears on the website’s Research page and in the app’s Experiments tab, and anyone eligible can take part.</strong> (This is the full launch.)</> : <><strong>This starts the pilot now.</strong> Only people who have the study’s link can take part; it is not listed and nobody is told.</>} You can pause it at any time.{planned ? ` Planned date: ${fmtDate(planned)} — a plan only; the study starts when you press the button, today.` : ''}</p>
      {!goFull && <fieldset class="launch-modes"><legend class="sr">How to launch</legend>
        <label class={`launch-mode${v.mode === 'soft' ? ' is-on' : ''}`}><input type="radio" name="mode" checked={v.mode === 'soft'} onChange={() => set({ mode: 'soft' })} /><span><strong>Soft launch (pilot)</strong><small>Open only to people with the link — colleagues or a small test group. Not listed, nobody is told. Pilot answers are kept apart, so you can check the timing and the data, fix wording with Edit, and then launch fully.</small></span></label>
        <label class={`launch-mode${v.mode === 'full' ? ' is-on' : ''}`}><input type="radio" name="mode" checked={v.mode === 'full'} onChange={() => set({ mode: 'full' })} /><span><strong>Publish (full launch)</strong><small>Listed on the Research page and in the app’s Experiments, with the announcements you choose below.</small></span></label>
      </fieldset>}
      {goFull && pilotN > 0 && <fieldset class="stack" style="gap:6px; border:0; padding:0; margin:0"><legend style="font-weight:700; font-size:13.5px; margin-bottom:4px">The {pilotN} pilot {pilotN === 1 ? 'answer' : 'answers'}</legend>
        <label class="check"><input type="radio" name="pilot" checked={v.pilot === 'keep'} onChange={() => set({ pilot: 'keep' })} /><span><strong>Keep them, marked as pilot</strong> — left out of results unless you include them; still in the exports with a pilot column.</span></label>
        <label class="check"><input type="radio" name="pilot" checked={v.pilot === 'discard'} onChange={() => set({ pilot: 'discard' })} /><span><strong>Delete them</strong> — for tests by the team. This can’t be undone.</span></label>
      </fieldset>}
      {full && <fieldset class="stack" style="gap:8px; border:0; padding:0; margin:0"><legend style="font-weight:700; font-size:13.5px; margin-bottom:4px">Tell people about it</legend>
        <label class="check"><input type="checkbox" disabled={alreadyInvited} checked={v.email && !alreadyInvited} onChange={(x) => set({ email: x.currentTarget.checked })} /><span><strong>E-mail study invitation</strong> — {alreadyInvited ? 'already sent for this study.' : <>to the {audience.toLocaleString('en')} Weekly Newsletter {audience === 1 ? 'subscriber' : 'subscribers'} who accept study invitations. Sent once, in batches; every e-mail has a one-click “stop study invitations” link.</>}</span></label>
        <label class="check"><input type="checkbox" checked={v.banner} onChange={(x) => set({ banner: x.currentTarget.checked })} /><span><strong>Pop-up on the website and in the app</strong> — a small notice for each visitor the first time they come back after the launch; once closed it doesn’t return. Shown for 30 days while the study is open.</span></label>
        <label class="check"><input type="checkbox" checked={v.news} onChange={(x) => set({ news: x.currentTarget.checked })} /><span><strong>Item in AI Policy News</strong> — a short “New study” notice at the top of the news section on the website and in the app, for 30 days.</span></label>
        <p class="muted" style="font-size:12.5px; margin:0">A full launch is always listed under Research → Experiments. Each channel gets its own link, so the Fieldwork tab shows which one brought respondents.</p>
      </fieldset>}
    </div>
  );
}
