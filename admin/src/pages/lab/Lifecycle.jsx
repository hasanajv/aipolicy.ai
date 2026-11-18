// One study's lifecycle and its approvals (M7.1): DRAFT → PROTOCOL REVIEW → ETHICS APPROVAL → TRANSLATION REVIEW → PILOT
// → SECOND REVIEW → FULL LAUNCH → FIELDWORK → ANALYSIS → PUBLICATION → ARCHIVE, the ethics records (approving body,
// decision, date, reference, conditions, documents, recorded by), the second review after a pilot, the archive label
// and — for admins — the Research Lab gate switches. Ethics approver (owner decision 18 Nov 2026, night, item 4): the owner,
// as Super Administrator, signs each study (decision, date, reference; documents optional); the ethics gate is on.
import { useState } from 'preact/hooks';
import { api, useLoad, Loading, Button, Field, Icon, toast, errText, fmtDate, saveBlob } from '../../ui.jsx';
import { DEMO } from 'backend';

const DECISION = { approved: 'Approved', approved_with_conditions: 'Approved with conditions', not_approved: 'Not approved', exempt: 'Exempt (with reason)' };
const MARK = { done: '✓', now: '•', todo: '', missing: '!', skipped: '–' };
const STATE_SR = { done: 'Done: ', now: 'Now: ', todo: 'To come: ', missing: 'Passed without a record: ', skipped: 'Skipped: ' };
const today = () => new Date().toISOString().slice(0, 10);
const blankRecord = (owner) => ({ approving_body: owner ? '' : DEMO ? '(to be decided)' : '', decision: 'approved', exempt_reason: '', decided_on: owner ? today() : '', reference: '', conditions: '', note: '' });

export function LifecyclePanel({ e, me, reload }) {
  const admin = me?.role === 'admin';
  const { data: L, reload: again } = useLoad(`/experiments/${e.id}/lifecycle`);
  const [f, setF] = useState(null);           // the "record a decision" form, when open
  const [rev, setRev] = useState(null);       // second review form
  const [busy, setBusy] = useState('');
  const refresh = () => { again(); reload(); };
  if (!L) return <section class="card"><div class="card__head"><h2>Lifecycle and approvals</h2></div><Loading rows={4} /></section>;
  const pilot = ['live', 'paused'].includes(e.status) && e.phase === 'soft';
  const gates = L.settings;
  const ownerRule = gates.ethicsApprover === 'super_admin';
  const mayRecord = !ownerRule || !!me?.superAdmin;

  const record = async () => {
    setBusy('record');
    const r = await api('POST', `/experiments/${e.id}/ethics`, { ...(ownerRule ? {} : { approving_body: f.approving_body.trim() }), decision: f.decision, ...(f.decision === 'exempt' ? { exempt_reason: f.exempt_reason.trim() } : {}),
      ...(f.decided_on ? { decided_on: f.decided_on } : {}), ...(f.reference.trim() ? { reference: f.reference.trim() } : {}), ...(f.conditions.trim() ? { conditions: f.conditions.trim() } : {}), ...(f.note.trim() ? { note: f.note.trim() } : {}) });
    setBusy('');
    if (!r.ok) return toast(r.data?.message ?? (r.data?.fields?.includes('approving_body') ? 'Name the approving body.' : errText(r)), 'bad');
    toast('Ethics decision recorded'); setF(null); refresh();
  };
  const upload = async (rec, file) => {
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) return toast('Too large (documents: 10 MB at most).', 'bad');
    setBusy(`up${rec.id}`);
    const r = await api('POST', `/experiments/${e.id}/ethics/${rec.id}/documents?name=${encodeURIComponent(file.name)}`, undefined, { upload: file });
    setBusy('');
    if (!r.ok) return toast(errText(r), 'bad');
    toast('Document added'); again();
  };
  const download = async (rec, d) => { const r = await api('GET', `/experiments/${e.id}/ethics/${rec.id}/documents/${d.id}`, undefined, { file: true }); if (!r.ok) return toast(errText(r), 'bad'); saveBlob(r); };
  const second = async () => {
    setBusy('second');
    const r = await api('POST', `/experiments/${e.id}/second-review`, rev);
    setBusy('');
    if (!r.ok) return toast(r.data?.error === 'second_person_required' ? 'You started the pilot, so someone else does the second review (four-eyes).' : r.data?.error === 'reason_required' ? 'Write what you checked (at least a few words).' : errText(r), 'bad');
    toast('Second review recorded'); setRev(null); refresh();
  };
  const archive = async (action) => { setBusy(action); const r = await api('POST', `/experiments/${e.id}/${action}`, {}); setBusy(''); if (!r.ok) return toast(errText(r), 'bad'); toast(action === 'archive' ? 'Archived' : 'Taken out of the archive'); refresh(); };
  const setGate = async (k, v) => { setBusy(k); const r = await api('PUT', '/experiments/settings/gates', { [k]: v }); setBusy(''); if (!r.ok) return toast(errText(r), 'bad'); toast(v ? 'Gate switched on (all studies)' : 'Gate switched off (all studies)'); refresh(); };

  return (
    <section class="card"><div class="card__head"><h2>Lifecycle and approvals</h2><span class="muted" style="font-size:12.5px">Protocol version {L.protocolVersion} · fingerprint <code class="kbd">{String(L.fingerprint).slice(0, 12)}…</code></span></div>
      <div class="card__pad stack" style="gap:14px">
        <ol class="lp-steps" aria-label="Study lifecycle">{L.steps.map((s, i) => <li class={`is-${s.state}`} aria-current={s.state === 'now' ? 'step' : undefined}><span aria-hidden="true">{MARK[s.state] || i + 1}</span><span class="sr">{STATE_SR[s.state]}</span>{s.label}</li>)}</ol>
        {L.steps.some((s) => s.state === 'missing') && <p class="muted" style="margin:0; font-size:12.5px">A dashed step was passed without a record (for example, launched with no ethics approval recorded while the gate was off).</p>}

        {L.awaitingOwnerEthics && <div class="notice notice--warn" role="status" style="margin:0" data-awaiting-ethics><Icon name="alert" size={18} />
          <span><strong>{me?.superAdmin ? 'Awaiting your ethics approval' : 'Awaiting the owner’s ethics approval'}</strong> — protocol version {L.protocolVersion}. {me?.superAdmin ? 'Record your decision below (decision, date and reference; documents optional). The study cannot be launched before you approve it.' : 'Only the owner (Super Administrator) records the ethics decision for each study.'}</span></div>}
        <div class={`notice ${L.ethicsOk ? 'notice--ok' : gates.ethicsRequired ? 'notice--red' : 'notice--warn'}`} role={L.ethicsOk ? undefined : 'status'} style="margin:0"><Icon name={L.ethicsOk ? 'check' : 'alert'} size={18} />
          <span>{L.ethicsOk ? <><strong>Ethics: {DECISION[L.currentEthics.decision].toLowerCase()}</strong> by {L.currentEthics.approving_body}{L.currentEthics.reference ? ` (ref. ${L.currentEthics.reference})` : ''}{L.currentEthics.decided_on ? `, ${fmtDate(L.currentEthics.decided_on)}` : ''} — for the current protocol version.</> : <strong>{L.warning}</strong>}
            {!L.ethicsOk && L.ethics.length > 0 && !L.ethics.some((r) => r.current) && ' The earlier records cover an earlier protocol version (the protocol changed since).'}</span></div>

        <div class="stack" style="gap:10px">
          <div class="row" style="justify-content:space-between"><strong>Ethics records</strong>{!f && mayRecord && <Button size="sm" onClick={() => setF(blankRecord(ownerRule))}><Icon name="plus" size={14} />{ownerRule ? 'Record your decision' : 'Record a decision'}</Button>}</div>
          {f && <div class="card card__pad stack" style="gap:10px; background:var(--paper-2)">
            <div class="grid grid--2" style="gap:12px">
              {ownerRule ? <Field label="Approver" hint="The owner signs each study (owner decision, 18 Nov 2026). Your name is recorded with the decision."><input class="input" value={`Owner (Super Administrator) — ${me?.name ?? ''}`} disabled /></Field>
                : <Field label="Approving body" hint="Free text: the body that approved the study."><input class="input" maxLength={300} value={f.approving_body} onInput={(x) => setF({ ...f, approving_body: x.currentTarget.value })} /></Field>}
              <Field label="Decision"><select class="select" value={f.decision} onChange={(x) => setF({ ...f, decision: x.currentTarget.value })}>{Object.entries(DECISION).map(([k, v]) => <option value={k}>{v}</option>)}</select></Field>
              <Field label={ownerRule ? 'Date of the decision (required)' : 'Date of the decision'}><input class="input" type="date" value={f.decided_on} onInput={(x) => setF({ ...f, decided_on: x.currentTarget.value })} /></Field>
              <Field label={ownerRule ? 'Reference (required)' : 'Reference number'} hint={ownerRule ? 'Your own reference for this approval, e.g. ETH-2026-01.' : undefined}><input class="input" maxLength={120} value={f.reference} onInput={(x) => setF({ ...f, reference: x.currentTarget.value })} /></Field>
            </div>
            {f.decision === 'exempt' && <Field label="Reason for the exemption (required)"><textarea class="textarea" value={f.exempt_reason} onInput={(x) => setF({ ...f, exempt_reason: x.currentTarget.value })} /></Field>}
            <Field label={f.decision === 'approved_with_conditions' ? 'Conditions (required)' : 'Conditions (optional)'}><textarea class="textarea" value={f.conditions} onInput={(x) => setF({ ...f, conditions: x.currentTarget.value })} /></Field>
            <Field label="Note (optional)"><input class="input" maxLength={2000} value={f.note} onInput={(x) => setF({ ...f, note: x.currentTarget.value })} /></Field>
            <p class="muted" style="margin:0; font-size:12.5px">The record covers protocol version {L.protocolVersion} as it is now (its fingerprint). If the protocol is amended later, a new decision is needed for the new version. Documents can be added once the record is saved.</p>
            <div class="row"><Button variant="primary" loading={busy === 'record'} onClick={record}>Save the record</Button><Button variant="ghost" onClick={() => setF(null)}>Cancel</Button></div>
          </div>}
          {!L.ethics.length ? <p class="muted" style="margin:0; font-size:13px">No ethics decision recorded yet.</p>
            : <ul class="activity">{L.ethics.map((r) => <li style="flex-direction:column; align-items:stretch; gap:4px">
              <span><strong>{DECISION[r.decision]}</strong> · {r.approving_body}{r.reference ? ` · ref. ${r.reference}` : ''}{r.decided_on ? ` · ${fmtDate(r.decided_on)}` : ''} <span class={`tag${r.current ? ' tag--ok' : ''}`}>{r.current ? 'current protocol' : `protocol v${r.protocol_version} (earlier)`}</span>{r.signed_by_owner && <span class="tag">signed by the owner</span>}{ownerRule && r.current && !r.signed_by_owner && <span class="tag tag--warn" title="Recorded before the owner became the approver: it does not clear the gate">not signed by the owner</span>}</span>
              {r.exempt_reason && <span class="muted">Exempt because: {r.exempt_reason}</span>}
              {r.conditions && <span class="muted" style="white-space:pre-wrap">Conditions: {r.conditions}</span>}
              {r.note && <span class="muted">{r.note}</span>}
              <span class="muted" style="font-size:12px">Recorded by {r.recorded_by} on {fmtDate(r.recorded_at)}</span>
              <div class="row" style="gap:8px; flex-wrap:wrap">{r.documents.map((d) => <Button size="sm" variant="ghost" onClick={() => download(r, d)}><Icon name="download" size={14} />{d.filename} <span class="muted">({Math.max(1, Math.round(d.bytes / 1024))} KB)</span></Button>)}
                <label class="btn btn--secondary btn--sm" style="cursor:pointer"><Icon name="plus" size={14} />{busy === `up${r.id}` ? 'Uploading…' : 'Add a document'}<input type="file" class="sr" accept=".pdf,.png,.jpg,.jpeg,.txt,.doc,.docx,.odt" onChange={(x) => { upload(r, x.currentTarget.files?.[0]); x.currentTarget.value = ''; }} /></label></div>
            </li>)}</ul>}
          <p class="muted" style="margin:0; font-size:12.5px">Documents are kept with the study and can be opened only by admins and analysts in Research. Every download is recorded in the activity log.</p>
        </div>

        <div class="stack" style="gap:6px">
          <strong>Translation review</strong>
          <p class="muted" style="margin:0; font-size:13px">{L.unreviewedLanguages.length ? `Offered but not reviewed: ${L.unreviewedLanguages.join(', ')}. Mark each language as reviewed in the Languages panel below (who and when is recorded).` : 'Every offered language is reviewed (or only the source language is offered).'} {gates.translationReviewRequired ? 'Required before a launch.' : 'Informational: it does not block a launch.'}</p>
        </div>

        {(pilot || L.gates.some((g) => g.gate === 'second_review')) && <div class="stack" style="gap:6px">
          <div class="row" style="justify-content:space-between"><strong>Second review after the pilot</strong>{pilot && !rev && <Button size="sm" onClick={() => setRev({ decision: 'approved', note: '' })}>Record the second review…</Button>}</div>
          <p class="muted" style="margin:0; font-size:13px">{L.secondReview ? 'Recorded: ready for the full launch.' : 'A second person looks at the pilot answers before the full launch.'} {gates.secondReviewRequired ? 'Required before the full launch.' : 'Informational: it does not block the full launch.'}</p>
          {rev && <div class="card card__pad stack" style="gap:10px; background:var(--paper-2)">
            <label class="check"><input type="radio" name="sr" checked={rev.decision === 'approved'} onChange={() => setRev({ ...rev, decision: 'approved' })} /><span><strong>Ready for the full launch</strong></span></label>
            <label class="check"><input type="radio" name="sr" checked={rev.decision === 'changes_requested'} onChange={() => setRev({ ...rev, decision: 'changes_requested' })} /><span><strong>Changes needed first</strong></span></label>
            <Field label="What you checked (required)"><textarea class="textarea" value={rev.note} onInput={(x) => setRev({ ...rev, note: x.currentTarget.value })} /></Field>
            <div class="row"><Button variant="primary" loading={busy === 'second'} onClick={second}>Save</Button><Button variant="ghost" onClick={() => setRev(null)}>Cancel</Button></div>
          </div>}
          {L.gates.filter((g) => g.gate === 'second_review').map((g) => <span class="muted" style="font-size:12.5px">{g.recorded_by}, {fmtDate(g.recorded_at)}: {g.decision === 'approved' ? 'ready for the full launch' : 'changes needed'} — {g.note}</span>)}
        </div>}

        {admin && e.status === 'closed' && <div class="row" style="justify-content:space-between"><span><strong>Archive</strong> <span class="muted" style="font-size:13px">— a label for finished studies; public pages and results are unchanged.</span></span>
          {e.archived_at ? <Button size="sm" loading={busy === 'unarchive'} onClick={() => archive('unarchive')}>Take out of the archive</Button> : <Button size="sm" loading={busy === 'archive'} onClick={() => archive('archive')}>Archive</Button>}</div>}

        {admin && <fieldset class="lp-owner"><legend>Research Lab gates — apply to every study (admins only)</legend>
          {ownerRule && <p class="muted" style="margin:0 0 6px; font-size:12.5px">Ethics approver: the owner (Super Administrator) signs each study. Only a Super Administrator can change this rule or the ethics switch.</p>}
          {[['ethicsRequired', 'Ethics approval required', ownerRule ? 'Soft and full launch are refused until the owner has approved (or exempted) the current protocol of the study.' : 'Soft and full launch are refused without an approved (or exempt) ethics record for the current protocol.'],
            ['translationReviewRequired', 'Translation review required', 'A launch is refused while an offered language is not marked as reviewed.'],
            ['secondReviewRequired', 'Second review required after a pilot', 'The full launch after a pilot is refused until the second review is recorded.']].map(([k, label, hint]) =>
            <label class="check lp-owner__item"><input type="checkbox" checked={!!gates[k]} disabled={busy === k || (k === 'ethicsRequired' && ownerRule && !me?.superAdmin)} onChange={(x) => setGate(k, x.currentTarget.checked)} /><span><strong>{label}</strong> — {gates[k] ? 'on' : 'off'}<small>{hint} When on, nobody can override it, admins included.</small></span></label>)}
        </fieldset>}
      </div>
    </section>
  );
}
