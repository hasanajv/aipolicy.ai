// Demo backend for the Research Lab lifecycle gates (M7.1): the same answers as api/src/admin/lab-gates.ts, in the
// browser, from sample data. The ethics approver is the owner (Super Administrator; owner decision 18 Nov 2026, night,
// migration 115): the gate is on and only records he signs count.
import { labLifecycle, currentEthics, ethicsClears, unreviewedLanguages, secondReviewDone, parseGates } from '../../api/src/experiments/lifecycle.ts';
import { languageStatus } from '../../api/src/experiments/i18n.ts';

export const labGates = parseGates({ ethicsRequired: true, ethicsApprover: 'super_admin' });
const DOC_TYPES = { 'application/pdf': 'pdf', 'image/png': 'png', 'image/jpeg': 'jpg', 'text/plain': 'txt', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx', 'application/msword': 'doc', 'application/vnd.oasis.opendocument.text': 'odt' };
const LABEL = { approved: 'approved', approved_with_conditions: 'approved with conditions', not_approved: 'not approved', exempt: 'exempt' };
let docSeq = 1, recSeq = 1;

/** The demo's stand-in for the protocol fingerprint: changes whenever the protocol version or approval changes. */
export const fingerprintOf = (e) => `${e.prereg_hash ?? 'draft'}:v${e.protocol_version ?? 1}`;

export function gateStateOf(e) {
  const fp = fingerprintOf(e), ethics = e.ethics ??= [], gates = e.gateRecords ??= [];
  const ownerOnly = labGates.ethicsApprover === 'super_admin';
  const current = currentEthics(ethics, fp, ownerOnly);
  const unreviewed = unreviewedLanguages(languageStatus(e));
  const soft = ['live', 'paused'].includes(e.status) && e.phase === 'soft';
  const secondReview = soft ? secondReviewDone(gates, fp, e.soft_launched_at) : gates.some((g) => g.gate === 'second_review' && g.decision === 'approved');
  const life = labLifecycle({ status: e.status, phase: e.phase ?? 'full', results_public: !!e.results_public, archived_at: e.archived_at ?? null, full_launched_at: e.full_launched_at ?? (e.phase !== 'soft' ? e.launched_at : null), soft_launched_at: e.soft_launched_at ?? null,
    ethicsOk: ethicsClears(current), translationsOk: !unreviewed.length, secondReview });
  return { fingerprint: fp, protocolVersion: e.protocol_version ?? 1, settings: { ...labGates }, ...life, ethics: ethics.map((r) => ({ ...r, current: r.protocol_fingerprint === fp, counts: r.protocol_fingerprint === fp && (!ownerOnly || r.signed_by_owner === true) })),
    currentEthics: current, ethicsOk: ethicsClears(current), unreviewedLanguages: unreviewed.map((l) => l.code), secondReview, gates,
    awaitingOwnerEthics: ownerOnly && !ethicsClears(current) && e.status === 'approved' };
}
export function refusalOf(st, kind) {
  if (st.settings.ethicsRequired && !st.ethicsOk) return { error: 'ethics_approval_required', message: st.settings.ethicsApprover === 'super_admin'
    ? `Awaiting the owner's ethics approval for protocol version ${st.protocolVersion} (its current fingerprint). The owner (Super Administrator) records his decision first.`
    : `No approved ethics record for protocol version ${st.protocolVersion} (its current fingerprint). Record the ethics decision first.` };
  if (st.settings.translationReviewRequired && st.unreviewedLanguages.length) return { error: 'translation_review_required', message: `Offered languages not reviewed: ${st.unreviewedLanguages.join(', ')}.`, languages: st.unreviewedLanguages };
  if (kind === 'go-full' && st.settings.secondReviewRequired && !st.secondReview) return { error: 'second_review_required', message: 'The second review after the pilot is not recorded for the current protocol.' };
  return null;
}
export const warningOf = (st) => (st.ethicsOk ? null : st.settings.ethicsApprover === 'super_admin'
  ? `Awaiting the owner's ethics approval for protocol version ${st.protocolVersion}.${st.settings.ethicsRequired ? ' The ethics gate is on: launching is refused until the owner (Super Administrator) records his decision.' : ' The ethics gate is switched off, so launching is not blocked.'}`
  : `No ethics approval is recorded for protocol version ${st.protocolVersion}.${st.settings.ethicsRequired ? ' The ethics gate is on: launching is refused until one is recorded.' : ' The ethics gate is switched off, so launching is not blocked — the owner decides who approves studies.'}`);
export const lifecycleSummary = (e) => { const st = gateStateOf(e);
  return { stage: st.stage, steps: st.steps, settings: st.settings, ethicsOk: st.ethicsOk, currentEthics: st.currentEthics, awaitingOwnerEthics: st.awaitingOwnerEthics, secondReview: st.secondReview, unreviewedLanguages: st.unreviewedLanguages, warning: warningOf(st),
    refusals: { soft: refusalOf(st, 'soft'), full: refusalOf(st, 'full'), goFull: refusalOf(st, 'go-full') } }; };

/** Settings switches: /experiments/settings/gates. */
export function demoGateSettings({ method, body, ok, bad, me, log }) {
  if (method === 'GET') return ok({ ...labGates });
  if (me.role !== 'admin') return bad(403, 'not_allowed');
  const superAdmin = me.accountRole === 'super_admin';
  if (labGates.ethicsApprover === 'super_admin' && typeof body?.ethicsRequired === 'boolean' && body.ethicsRequired !== labGates.ethicsRequired && !superAdmin) return bad(403, 'super_admin_only');
  if (body?.ethicsApprover && body.ethicsApprover !== labGates.ethicsApprover && !superAdmin) return bad(403, 'super_admin_only');
  for (const k of ['ethicsRequired', 'translationReviewRequired', 'secondReviewRequired']) if (typeof body?.[k] === 'boolean') labGates[k] = body[k];
  if (['super_admin', 'anyone'].includes(body?.ethicsApprover)) labGates.ethicsApprover = body.ethicsApprover;
  log('changed the Research Lab gate settings'); return ok({ ...labGates });
}

/** /experiments/:id/{lifecycle, ethics…, second-review, archive, unarchive}; null when the path is not one of these. */
export function demoGates({ method, seg, q, body, upload, ok, bad, log, me, e }) {
  const now = () => new Date().toISOString();
  const event = (action, note) => e.events.unshift({ actor: me.name, action, note, at: now() });
  const admin = me.role === 'admin';
  if (seg[2] === 'lifecycle') { const st = gateStateOf(e); return ok({ ...st, warning: warningOf(st), refusals: { soft: refusalOf(st, 'soft'), full: refusalOf(st, 'full'), goFull: refusalOf(st, 'go-full') } }); }
  if (seg[2] === 'ethics' && !seg[3] && method === 'POST') {
    const b = body ?? {};
    const owner = labGates.ethicsApprover === 'super_admin';
    if (owner && me.accountRole !== 'super_admin') return bad(403, 'owner_approval_only', { message: 'The owner (Super Administrator) records the ethics decision for each study.' });
    if (owner && (!b.decided_on || !b.reference?.trim())) return bad(400, 'invalid', { fields: [!b.decided_on && 'decided_on', !b.reference?.trim() && 'reference'].filter(Boolean), message: 'Give the date of the decision and a reference.' });
    if (!owner && (!b.approving_body || b.approving_body.trim().length < 2)) return bad(400, 'invalid', { fields: ['approving_body'] });
    if (!LABEL[b.decision]) return bad(400, 'invalid', { fields: ['decision'] });
    if (b.decision === 'exempt' && !b.exempt_reason?.trim()) return bad(400, 'invalid', { fields: ['exempt_reason'], message: 'An exemption needs its reason.' });
    if (b.decision === 'approved_with_conditions' && !b.conditions?.trim()) return bad(400, 'invalid', { fields: ['conditions'], message: 'List the conditions.' });
    const r = { id: recSeq++, protocol_version: e.protocol_version ?? 1, protocol_fingerprint: fingerprintOf(e), approving_body: owner ? 'Owner (Super Administrator)' : b.approving_body.trim(), signed_by_owner: owner, decision: b.decision, exempt_reason: b.decision === 'exempt' ? b.exempt_reason : null,
      decided_on: b.decided_on || null, reference: b.reference || null, conditions: b.conditions || null, note: b.note || null, recorded_by: me.name, recorded_at: now(), documents: [] };
    (e.ethics ??= []).unshift(r);
    event('ethics', `Ethics decision recorded for protocol version ${r.protocol_version}: ${LABEL[r.decision]} (${r.approving_body}${r.reference ? `, ref. ${r.reference}` : ''})`);
    log('recorded an ethics decision for an experiment', e.title); return ok({ id: r.id }, 201);
  }
  if (seg[2] === 'ethics' && seg[4] === 'documents') {
    const r = (e.ethics ?? []).find((x) => String(x.id) === seg[3]);
    if (!r) return bad(404, 'not_found');
    if (method === 'POST') {
      if (!upload) return bad(400, 'empty');
      if (!DOC_TYPES[upload.type]) return bad(415, 'unsupported_type');
      if (upload.size > 10 * 1024 * 1024) return bad(413, 'payload_too_large');
      const filename = String(q.name || upload.name || 'document').replace(/[^\p{L}\p{N} ._()-]+/gu, '_').replace(/\.[a-z0-9]{1,5}$/i, '').slice(0, 120) + '.' + DOC_TYPES[upload.type];
      const d = { id: docSeq++, ethics_id: r.id, filename, mime: upload.type, bytes: upload.size, sha256: '(computed on the real system)', uploaded_by: me.name, uploaded_at: now(), blob: upload };
      r.documents.push(d); event('ethics', `Ethics document added: ${filename}`); log('added an ethics document to an experiment', e.title);
      return ok({ id: d.id, filename, bytes: d.bytes }, 201);
    }
    const d = r.documents.find((x) => String(x.id) === seg[5]);
    if (!d) return bad(404, 'not_found');
    log('downloaded an ethics document', `${e.title} · ${d.filename}`);
    return { ok: true, status: 200, blob: d.blob, name: d.filename };
  }
  if (seg[2] === 'second-review') {
    if (!(['live', 'paused'].includes(e.status) && e.phase === 'soft')) return bad(409, 'wrong_status');
    if (!body?.note || body.note.trim().length < 5) return bad(400, 'reason_required');
    const starter = e.events.find((x) => x.action === 'launch' && /^Soft launch/.test(x.note || ''))?.actor;
    if (starter === me.name && !admin) return bad(403, 'second_person_required');
    (e.gateRecords ??= []).unshift({ gate: 'second_review', decision: body.decision, note: body.note, protocol_version: e.protocol_version ?? 1, protocol_fingerprint: fingerprintOf(e), recorded_by: me.name, recorded_at: now() });
    event('second-review', `${body.decision === 'approved' ? 'Second review after the pilot: ready for the full launch' : 'Second review after the pilot: changes requested'} — ${body.note}`);
    log('recorded the second review of an experiment', e.title); return ok({ ok: true });
  }
  if (seg[2] === 'archive' || seg[2] === 'unarchive') {
    if (!admin) return bad(403, 'not_allowed');
    if (e.status !== 'closed' || (seg[2] === 'archive') === !!e.archived_at) return bad(409, 'wrong_status');
    e.archived_at = seg[2] === 'archive' ? now() : null;
    (e.gateRecords ??= []).unshift({ gate: seg[2], decision: 'recorded', note: body?.note || null, protocol_version: e.protocol_version ?? 1, protocol_fingerprint: fingerprintOf(e), recorded_by: me.name, recorded_at: now() });
    event(seg[2], body?.note || null); log(seg[2] === 'archive' ? 'archived an experiment' : 'took an experiment out of the archive', e.title); return ok({ ok: true });
  }
  return null;
}

// ---------------------------------------------------------------- open-ended languages (demo)
// Interface translations of the runner for languages without built-in strings: in memory, like everything in the demo.
import { RUNNER_INTERFACE } from '../../api/src/experiments/runner-interface.ts';
import { ISO_639_1, textDirection } from '../../api/src/experiments/languages.ts';
const NOT_REVIEWED = 'not yet reviewed by a native-speaking researcher';
export const demoInterfaces = {};   // lang → { texts, review, reviewed_by, reviewed_at, updated_by, updated_at }
const missingOf = (texts) => RUNNER_INTERFACE.required.filter((k) => !(texts[k] ?? '').trim());
export const interfaceStatesDemo = () => Object.fromEntries(Object.entries(demoInterfaces).map(([l, r]) => [l, { missing: missingOf(r.texts), review: r.review, reviewed: r.review === 'reviewed', reviewed_by: r.reviewed_by, reviewed_at: r.reviewed_at }]));
export const nestedUi = (texts) => { const out = {}; for (const [k, v] of Object.entries(texts)) { if (!v.trim()) continue; const p = k.split('.'); let o = out; for (const x of p.slice(0, -1)) o = (o[x] ??= {}); o[p.at(-1)] = v; } return out; };

/** /experiments/interface[/:lang[/review]]; null when the path is something else. */
export function demoInterface({ method, seg, body, ok, bad, me, log }) {
  if (seg[1] !== 'interface') return null;
  const view = (lang) => { const r = demoInterfaces[lang]; return r && { lang, name: ISO_639_1[lang], dir: textDirection(lang), missing: missingOf(r.texts), review: r.review, reviewed: r.review === 'reviewed', reviewed_by: r.reviewed_by, reviewed_at: r.reviewed_at,
    translated: Object.keys(RUNNER_INTERFACE.en).filter((k) => (r.texts[k] ?? '').trim()).length, total: Object.keys(RUNNER_INTERFACE.en).length, required: RUNNER_INTERFACE.required.length }; };
  if (!seg[2]) return ok({ builtIn: RUNNER_INTERFACE.builtIn, required: RUNNER_INTERFACE.required.length, total: Object.keys(RUNNER_INTERFACE.en).length, items: Object.keys(demoInterfaces).sort().map(view) });
  const lang = seg[2];
  if (!ISO_639_1[lang]) return bad(404, 'not_found');
  if (RUNNER_INTERFACE.builtIn.includes(lang)) return bad(409, 'built_in');
  if (seg[3] === 'review') {
    const r = demoInterfaces[lang]; if (!r) return bad(404, 'not_found');
    if (body?.reviewed && missingOf(r.texts).length) return bad(409, 'incomplete');
    Object.assign(r, body?.reviewed ? { review: 'reviewed', reviewed_by: me.name, reviewed_at: new Date().toISOString() } : { review: NOT_REVIEWED, reviewed_by: null, reviewed_at: null });
    log(body?.reviewed ? 'marked a study interface translation as reviewed' : 'withdrew the review of a study interface translation', ISO_639_1[lang]); return ok({ ok: true, state: view(lang) });
  }
  if (method === 'GET') { const r = demoInterfaces[lang], req = new Set(RUNNER_INTERFACE.required);
    return ok({ lang, name: ISO_639_1[lang], dir: textDirection(lang), state: r ? view(lang) : null, items: Object.entries(RUNNER_INTERFACE.en).map(([key, english]) => ({ key, english, text: r?.texts[key] ?? '', required: req.has(key) })) }); }
  const r = (demoInterfaces[lang] ??= { texts: {}, review: NOT_REVIEWED, reviewed_by: null, reviewed_at: null });
  const texts = body?.texts ?? {}, unknown = Object.keys(texts).filter((k) => !(k in RUNNER_INTERFACE.en));
  if (unknown.length) return bad(400, 'invalid', { fields: unknown });
  const changed = Object.keys(texts).filter((k) => (r.texts[k] ?? '') !== texts[k].trim());
  for (const [k, v] of Object.entries(texts)) { if (v.trim()) r.texts[k] = v.trim(); else delete r.texts[k]; }
  if (changed.length && r.review === 'reviewed') Object.assign(r, { review: `edited after review by ${r.reviewed_by}; not re-reviewed`, reviewed_by: null, reviewed_at: null });
  r.updated_by = me.name; r.updated_at = new Date().toISOString();
  if (changed.length) log('edited a study interface translation', ISO_639_1[lang]);
  return ok({ ok: true, changed, state: view(lang) });
}
