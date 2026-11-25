// Demo backend for the Experiments Lab, in the browser. It starts with one prepared, un-launched study and no
// responses. Anything analysed uses the same statistics code as the real API (api/src/experiments/stats.ts).
import { TEMPLATES } from '../../api/src/experiments/templates.ts';
import { demoGates, demoGateSettings, gateStateOf, lifecycleSummary, refusalOf, warningOf, demoInterface, demoInterfaces, interfaceStatesDemo, nestedUi } from './demo-lab-gates.js';
import { ISO_639_1, textDirection } from '../../api/src/experiments/languages.ts';
import { RUNNER_INTERFACE } from '../../api/src/experiments/runner-interface.ts';
import { analyse, keyFindings } from '../../api/src/experiments/stats.ts';
import { normalise, PROFILE } from '../../api/src/experiments/profile.ts';
import { funnelScreens } from '../../api/src/experiments/funnel.ts';
import { codebookRows } from '../../api/src/experiments/codebook.ts';
import { EXPORT_FILES, dataFiles, packageFiles, replicationZip } from '../../api/src/experiments/research-export.ts';
import { STUDY } from '../../api/src/experiments/studies/module-2-conjoint.ts';
import { LANGS, UNREVIEWED, flagStale, languageStatus, localise, offeredLanguages, textItems } from '../../api/src/experiments/i18n.ts';
const trCopy = (t) => JSON.parse(JSON.stringify(t ?? {}));
import { questionsFor, present, checkAnswers, isSpeeder, generateInbox } from '../../api/src/experiments/design.ts';
import { STUDY as STUDY3 } from '../../api/src/experiments/studies/module-3-inbox.ts';
import { ARM2_SPEC_MODELS, arm2Prompts, arm2Estimate } from '../../api/src/experiments/arm2-core.ts';

// The demo holds exactly one study: the prepared Module 2 study, approved and NOT launched. No invented live studies.
// Pressing the launch buttons works; the responses that then appear are generated here and are labelled as simulated.
export function seedLab(experiments, { uuid, daysAgo }) {
  const hex = () => Array.from({ length: 64 }, () => '0123456789abcdef'[Math.floor(Math.random() * 16)]).join('');
  const e = { id: uuid(), slug: STUDY.slug, title: STUDY.title, scientific_title: STUDY.scientific_title, language: STUDY.language, status: 'approved', phase: null, summary: STUDY.summary, eligibility: STUDY.eligibility,
    duration_text: STUDY.duration_text, question: STUDY.question, analysis_plan: STUDY.analysis_plan,
    hypotheses: 'Example text for this demo only. The source document contains no hypotheses: in the real panel this field is empty and the project team writes it before the study is sent for review.',
    target_n: STUDY.target_n, minutes: STUDY.minutes, jurisdictions: STUDY.jurisdictions, consent_text: STUDY.consent_text, thanks_text: STUDY.thanks_text, design: JSON.parse(JSON.stringify(STUDY.design)),
    launch_checklist: STUDY.launch_checklist.map((i) => ({ ...i, done: false, by: null, at: null })), translations: trCopy(STUDY.translations),
    planned_soft_on: null, planned_full_on: null, planned_close_on: null, announce_upcoming: false, protocol_version: 1,
    created_by: 'Research team (demo)', created_at: daysAgo(6).toISOString(), updated_at: daysAgo(1).toISOString(), submitted_by: 'Research team (demo)', approved_by: 'Valon Hasanaj', approved_at: daysAgo(1).toISOString(), prereg_hash: hex(),
    launched_at: null, closed_at: null, results_public: false, results_summary: '', results_published_at: null, preview_key: null, responses: [], starts: [], declined: 0, simulated: false, events: [] };
  e.events = [
    { actor: 'Valon Hasanaj', action: 'approve', note: null, at: e.approved_at },
    { actor: 'Research team (demo)', action: 'submit', note: null, at: daysAgo(2).toISOString() },
    { actor: 'Research team (demo)', action: 'created', note: 'Imported from a study file as a draft (protocol version 1). Not launched.', at: e.created_at },
  ];
  // The second prepared study: the Module 3 inbox task. Its hypotheses come from the specification, so nothing here is example text.
  const m3 = { ...e, id: uuid(), slug: STUDY3.slug, title: STUDY3.title, scientific_title: STUDY3.scientific_title, language: STUDY3.language, summary: STUDY3.summary, eligibility: STUDY3.eligibility, duration_text: STUDY3.duration_text,
    question: STUDY3.question, analysis_plan: STUDY3.analysis_plan, hypotheses: STUDY3.hypotheses, target_n: STUDY3.target_n, minutes: STUDY3.minutes, jurisdictions: STUDY3.jurisdictions, consent_text: STUDY3.consent_text, thanks_text: STUDY3.thanks_text,
    design: JSON.parse(JSON.stringify(STUDY3.design)), launch_checklist: STUDY3.launch_checklist.map((i) => ({ ...i, done: false, by: null, at: null })), translations: trCopy(STUDY3.translations), prereg_hash: hex(),
    responses: [], starts: [], screenouts: {}, events: e.events.map((x) => ({ ...x })) };
  experiments.splice(0, experiments.length, e, m3);
}

/** Demo only: invented respondents after a demo launch. Every answer is a coin flip, so no "finding" can be read into them. */
function simulate(e, n, pilot) {
  const d = normalise(e.design), rnd = Math.random, pickOne = (xs) => xs[Math.floor(rnd() * xs.length)];
  const today = new Date().toISOString().slice(0, 10);
  const code = () => 'R-' + Array.from({ length: 6 }, () => '23456789ABCDEFGHJKMNPQRSTVWXYZ'[Math.floor(rnd() * 30)]).join('');
  for (let i = 0; i < n; i++) {
    const answers = {}, quality = [], arm = pickOne(d.conditions).id, seed = Math.random().toString(36).slice(2, 12);
    for (const q of d.questions.filter((x) => !x.conditions?.length || x.conditions.includes(arm))) {
      if (q.type === 'inbox') {                     // coin-flip decisions: no "finding" can be read into the simulated answers
        const x = q.inbox, mode = x.support?.versions[arm];
        answers[q.id] = generateInbox(q, seed).map((it) => { const p = x.profiles.find((k) => k.code === it.profile), c = x.cases.find((k) => k.code === it.case), decision = rnd() < 0.5 ? 'approve' : 'deny', ms = Math.round(25000 + rnd() * 50000);
          return { pos: it.pos, case: it.case, truth: it.truth, profile: p.code, name: p.name, origin: p.origin, gender: p.gender, ai: mode ? { mode, recommendation: it.recommendation, correct: it.aiCorrect, confidence: c.confidence ?? null } : null,
            decision, correct: decision === it.truth, followedAi: mode ? decision === it.recommendation : null, certainty: x.certainty.min + Math.floor(rnd() * (x.certainty.max - x.certainty.min + 1)), reason: 'Simulated answer (demo): no real person wrote this.',
            helpful: mode && x.support.helpful ? pickOne(x.support.helpful.options).code : null, clientMs: ms, serverMs: ms + Math.round(rnd() * 400) }; });
        continue;
      }
      if (q.gate) { answers[q.id] = pickOne(q.options.filter((o) => !q.gate.codes.includes(o.code))).code; continue; }
      if (q.showIf && ![answers[q.showIf.question]].flat().some((x) => q.showIf.codes?.includes(x))) continue;
      if (q.type === 'single') answers[q.id] = pickOne(q.options).code;
      else if (q.type === 'multi') answers[q.id] = q.options.filter(() => rnd() < 0.5).map((o) => o.code);
      else if (q.type === 'scale' || q.type === 'slider') answers[q.id] = q.scale.min + Math.floor(rnd() * (q.scale.max - q.scale.min + 1));
      else if (q.type === 'matrix') { answers[q.id] = Object.fromEntries(q.statements.map((st) => [st.code, q.scale.min + Math.floor(rnd() * (q.scale.max - q.scale.min + 1))])); if (new Set(Object.values(answers[q.id])).size === 1) quality.push('straightline'); }
      else if (q.type === 'conjoint') {
        const order = q.attributes.map((a) => a.code); if (q.randomizeAttributes) order.sort(() => rnd() - 0.5);
        const draw = () => Object.fromEntries(q.attributes.map((a) => [a.code, pickOne(a.levels).code]));
        answers[q.id] = Array.from({ length: q.tasks }, () => { const a = draw(); let b = draw(); while (JSON.stringify(a) === JSON.stringify(b)) b = draw(); return { a, b, choice: rnd() < 0.5 ? 'a' : 'b', order, ms: Math.round(4000 + rnd() * 14000) }; });
        if (new Set(answers[q.id].map((t) => t.choice)).size === 1) quality.push('straightline', 'same_choice');
      }
    }
    const speeder = rnd() < 0.04; if (speeder) quality.push('speeder');
    const source = pilot ? 'direct' : pickOne(['research', 'research', 'direct', 'newsletter', 'app', 'partner']);
    e.responses.push({ condition: arm, answers, quality: [...new Set(quality)], source, code: code(), pilot, language: pickOne(offeredLanguages(e)), protocol_version: e.protocol_version ?? 1, meta: { channel: source === 'app' ? 'app' : 'web', durationBucketSec: speeder ? 120 : pickOne([300, 600, 600, 600, 1200]) }, day: today, submitted_on: today });
    e.starts.push({ condition: arm, source, day: today, n: 1 });
  }
  const dropouts = Math.round(n * 0.2), declined = Math.max(1, Math.round(n * 0.05));
  for (let i = 0; i < dropouts + declined; i++) e.starts.push({ condition: d.conditions[0].id, source: 'direct', day: today, n: 1 });
  e.declined = (e.declined ?? 0) + declined;
  for (const q of d.questions.filter((x) => x.gate)) (e.screenouts ??= {})[q.gate.reason] = (e.screenouts[q.gate.reason] ?? 0) + Math.max(1, Math.round(n * 0.06));
  e.simulated = true;
}

/**
 * Demo only: the respondent preview runs inside this demo. The preview page (the website's own study runner, published
 * beside the demo as preview.html) asks this window for the screens, which are drawn from the study as it stands in
 * the demo right now — so an edit made in the builder shows in the next preview. Nothing is stored.
 */
export function installDemoPreview(experiments) {
  if (typeof window === 'undefined') return;
  const find = (key) => experiments.find((e) => e.preview_key && e.preview_key === key);
  window.__aipolicyDemoPreview = {
    start(key, version) {
      const e0 = find(key); if (!e0) return { status: 404, body: { error: 'not_found' } };
      const d0 = normalise(e0.design), v = d0.conditions.find((x) => x.id === version) ?? d0.conditions[Math.floor(Math.random() * d0.conditions.length)];
      const seed = Math.random().toString(36).slice(2, 14);
      // One questionnaire in several languages: the same screens, drawn from the same seed, in every language that has a translation.
      const one = (e) => { const d = normalise(e.design), vv = d.conditions.find((x) => x.id === v.id);
        return { slug: e.slug, title: e.title, summary: e.summary, minutes: e.minutes, durationText: e.duration_text || null, eligibility: e.eligibility || null, consent: vv.consent || e.consent_text, thanks: e.thanks_text, gates: d.settings.gates !== false, ineligible: d.settings.ineligible ?? null,
          format: d.format, intro: vv.intro, preregistered: !!e.prereg_hash, consentChoice: d.settings.consent ?? null, markOptional: d.settings.markOptional !== false, showResults: d.settings.showResults !== false,
          questions: questionsFor(d, v.id).map((q) => present(q, seed, (a) => a, v.id)) }; };
      const src = e0.language || 'en', others = languageStatus({ ...e0, interfaces: interfaceStatesDemo() }).map((l) => l.code).filter((c) => c !== src);
      const ui = Object.fromEntries([src, ...others].filter((c) => !RUNNER_INTERFACE.builtIn.includes(c) && demoInterfaces[c]).map((c) => [c, nestedUi(demoInterfaces[c].texts)]));
      return { status: 200, body: { ...one(e0), language: src, languages: [src, ...others].map((code) => ({ code, name: LANGS[code] ?? code, dir: textDirection(code) })), ...(others.length ? { i18n: Object.fromEntries(others.map((l) => [l, one(localise(e0, l))])) } : {}), ...(Object.keys(ui).length ? { ui } : {}),
        preview: true, status: e0.status, versions: d0.conditions.map((x) => ({ id: x.id, name: x.name })), token: `demo.${v.id}.${seed}` } };
    },
    responses(key, body) {
      const e = find(key); if (!e) return { status: 404, body: { error: 'not_found' } };
      const [, version, seed] = String(body?.token || '').split('.');
      const checked = checkAnswers(e.design, version, body?.answers, seed, { gates: false });   // a preview goes past the screening gates
      if (!checked.ok) return { status: 400, body: { error: 'invalid_answers', detail: checked.error } };
      return { status: 200, body: { ok: true, preview: true, thanks: localise(e, body?.meta?.language ?? '').thanks_text, language: body?.meta?.language ?? e.language, flags: [...checked.flags, ...(isSpeeder(body?.meta?.durationSec, e.minutes) ? ['speeder'] : [])], stored: checked.answers } };
    },
  };
}

export const AUDIENCE = 2318;
export async function demoLab({ method, p, seg, q, body, upload, ok, bad, log, experiments, me, uuid, can, workbook, csv }) {
  if (seg[0] !== 'experiments') return null;
  if (!can('experiments')) return bad(403, 'not_allowed');
  const site = 'https://aipolicy.ai';
  if (p === '/experiments/templates') return ok({ items: TEMPLATES.map((t) => ({ key: t.key, name: t.name, format: t.format, blurb: t.blurb, minutes: t.fields.minutes, target_n: t.fields.target_n, questions: t.fields.design.questions.length, versions: t.fields.design.conditions.length })) });
  const week = (e) => e.responses.filter((r) => Date.now() - new Date(r.submitted_on).getTime() < 7 * 864e5).length;
  const starts = (e) => e.starts.reduce((a, s) => a + s.n, 0);
  if (p === '/experiments' && method === 'GET') {
    const order = ['live', 'paused', 'review', 'approved', 'draft', 'closed'];
    return ok({ items: experiments.slice().sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status)).map((e) => ({ id: e.id, slug: e.slug, title: e.title, status: e.status, target_n: e.target_n, minutes: e.minutes, created_by: e.created_by,
      updated_at: e.updated_at, launched_at: e.launched_at, closed_at: e.closed_at, planned_soft_on: e.planned_soft_on ?? null, planned_full_on: e.planned_full_on ?? null, planned_close_on: e.planned_close_on ?? null, announce_upcoming: !!e.announce_upcoming, at_least: normalise(e.design).settings.autoClose === false, phase: e.phase ?? 'full', protocol_version: e.protocol_version ?? 1, format: normalise(e.design).format, results_public: e.results_public, questions: e.design.questions.length, versions: e.design.conditions.length,
      responses: e.responses.filter((r) => !r.pilot).length, pilot: e.responses.filter((r) => r.pilot).length, flagged: e.responses.filter((r) => r.quality.length && !r.pilot).length, starts: starts(e), last7: week(e), archived_at: e.archived_at ?? null, lifecycle: gateStateOf(e).stage, awaiting_owner_ethics: gateStateOf(e).awaitingOwnerEthics })) });
  }
  if (p === '/experiments' && method === 'POST') {
    const t = TEMPLATES.find((x) => x.key === body.template), f = t?.fields;
    const e = { id: uuid(), slug: body.title.toLowerCase().replace(/[^a-z0-9]+/g, '-'), title: body.title, status: 'draft', summary: f?.summary ?? '', question: f?.question ?? '', hypotheses: f?.hypotheses ?? '', analysis_plan: f?.analysis_plan ?? '',
      translations: trCopy(f?.translations),
      scientific_title: f?.scientific_title ?? '', eligibility: f?.eligibility ?? '', duration_text: f?.duration_text ?? '', language: f?.language ?? 'en', launch_checklist: (f?.launch_checklist ?? []).map((i) => ({ ...i, done: false, by: null, at: null })),
      planned_soft_on: null, planned_full_on: null, planned_close_on: null, announce_upcoming: false, declined: 0,
      target_n: f?.target_n ?? 300, minutes: f?.minutes ?? 5, jurisdictions: f?.jurisdictions ?? [], consent_text: f?.consent_text ?? '', thanks_text: f?.thanks_text ?? '',
      design: f ? JSON.parse(JSON.stringify(f.design)) : { format: body.format ?? 'survey', settings: { profile: false, showResults: true }, conditions: [{ id: 'a', name: 'Version A', intro: '' }], questions: [] },
      created_by: me.name, created_at: new Date().toISOString(), updated_at: new Date().toISOString(), submitted_by: null, approved_by: null, approved_at: null, prereg_hash: null, launched_at: null, closed_at: null,
      results_public: false, results_summary: '', results_published_at: null, preview_key: null, responses: [], starts: [], events: [{ actor: me.name, action: 'created', note: null, at: new Date().toISOString() }] };
    experiments.unshift(e); log('created an experiment', e.title);
    return ok({ id: e.id }, 201);
  }
  if (p === '/experiments/settings/gates') return demoGateSettings({ method, body, ok, bad, me, log });
  { const iface = demoInterface({ method, seg, body, ok, bad, me, log }); if (iface) return iface; }
  for (const x of experiments) x.interfaces = interfaceStatesDemo();   // what languageStatus() reads for added languages
  const e = experiments.find((x) => x.id === seg[1]);
  if (!e) return bad(404, 'not_found');
  const d = normalise(e.design);
  const sum = (xs) => xs.reduce((a, x) => a + x.n, 0);
  const now = () => new Date().toISOString();
  const event = (action, note) => e.events.unshift({ actor: me.name, action, note, at: now() });
  const ANN = (a) => ['Listed on the Research page', a.email && 'study invitation e-mailed to subscribers', a.banner && 'pop-up on the website and in the app', a.news && 'item in AI Policy News'].filter(Boolean).join('; ');
  const goFull = (announce) => {
    Object.assign(e, { status: 'live', phase: 'full', announce, launched_at: e.launched_at || now(), full_launched_at: now(), updated_at: now() });
    if (announce.email && !e.invitation) e.invitation = { status: 'sent', recipients: AUDIENCE, failures: 0, created_by: me.name, created_at: now(), finished_at: now() };
    event('launch', `Full launch. ${ANN(announce)}.`);
  };
  const admin = me.role === 'admin';
  const afterApproval = !['draft', 'review'].includes(e.status);
  if (method === 'GET' && !seg[2]) {
    const byV = {}; e.responses.filter((r) => !r.pilot).forEach((r) => { byV[r.condition] = (byV[r.condition] || 0) + 1; });
    const miss = [!e.summary && 'A public description for respondents', !e.question && 'The research question', !e.hypotheses && 'Hypotheses', !e.analysis_plan && 'The analysis plan', !e.consent_text && 'Consent text', !d.questions.length && 'At least one question'].filter(Boolean);
    return ok({ ...e, responses: undefined, starts: undefined, translations: undefined, missing: miss, responsesByVersion: byV, fingerprintOk: e.prereg_hash ? true : null, phase: e.phase ?? 'full', protocol_version: e.protocol_version ?? 1,
      amendments: e.amendments ?? [], invitation: e.invitation ?? null, inviteAudience: AUDIENCE, pilotResponses: e.responses.filter((r) => r.pilot).length, languages: languageStatus(e), atLeast: d.settings.autoClose === false,
      publicUrl: `${site}/experiments/?s=${e.slug}`, researchUrl: `${site}/research/#experiments`, launch_checklist: e.launch_checklist ?? [], ethics: undefined, gateRecords: undefined, lifecycle: lifecycleSummary(e) });
  }
  // An admin has full freedom at every status: a normal Save. After approval it is recorded as an amendment (new protocol version).
  if (method === 'PUT' && !seg[2]) {
    if (e.status !== 'draft' && !admin) return bad(409, 'draft_locked');
    const cols = Object.keys(body).filter((k) => JSON.stringify(body[k]) !== JSON.stringify(e[k]));
    if (!cols.length) return ok({ ok: true, changed: [] });
    const before = { ...e, design: JSON.parse(JSON.stringify(e.design)) }, after = { ...e, ...body };
    const { translations, flagged } = flagStale(before, after);
    const was = new Map(textItems(before).map((i) => [i.key, i.source])), cut = (x) => (String(x ?? '').length > 160 ? `${String(x).slice(0, 157)}…` : String(x ?? ''));
    const lines = [...cols.filter((k) => !['design', 'title', 'summary', 'consent_text', 'thanks_text'].includes(k)).map((k) => `${k}: “${cut(e[k])}” → “${cut(body[k])}”`),
      ...textItems(after).filter((i) => was.has(i.key) ? was.get(i.key) !== i.source : true).map((i) => (was.has(i.key) ? `${i.key}: “${cut(was.get(i.key))}” → “${cut(i.source)}”` : `added ${i.key}: “${cut(i.source)}”`))].slice(0, 40);
    const measuredChange = e.responses.length > 0 && cols.includes('design') && JSON.stringify(normalise(before.design).questions) !== JSON.stringify(normalise(after.design).questions);
    Object.assign(e, body, { translations, updated_at: new Date().toISOString() });
    if (!afterApproval) return ok({ ok: true, translationsToCheck: flagged });
    const version = (e.protocol_version ?? 1) + 1, old = e.prereg_hash;
    e.protocol_version = version; if (old) e.prereg_hash = Array.from({ length: 64 }, () => '0123456789abcdef'[Math.floor(Math.random() * 16)]).join('');
    (e.amendments ??= []).push({ version, reason: `Edited by ${me.name} (admin)`, changed: cols, amended_by: me.name, at: new Date().toISOString() });
    e.events.unshift({ actor: me.name, action: 'amend', note: `Version ${version}: Edited by ${me.name} (admin)\n${lines.join('\n')}${old ? `\nFingerprint ${old.slice(0, 16)}… → ${e.prereg_hash.slice(0, 16)}…` : ''}`, at: new Date().toISOString() });
    log('amended an experiment', e.title);
    return ok({ ok: true, amended: true, version, changed: cols, measuredChange, translationsToCheck: flagged });
  }
  const list = () => (e.launch_checklist ??= []);
  const openItems = () => list().filter((x) => !x.done);
  // The checklist blocks a launch for everyone except an admin who confirms "anyway".
  const gate = () => { if (!openItems().length) return null; if (!admin || !body?.anyway) return bad(409, 'checklist_open', { open: openItems().map((x) => x.text), canOverride: admin }); e.events.unshift({ actor: me.name, action: 'note', note: `Launched with ${openItems().length} unconfirmed checklist items`, at: new Date().toISOString() }); return null; };
  const tr = () => (e.translations ??= {});
  { const g2 = demoGates({ method, seg, q, body, upload, ok, bad, log, me, e }); if (g2) return g2; }
  switch (seg[2]) {
    case 'plan': {
      if (e.status === 'closed' && !admin) return bad(409, 'wrong_status');
      const next = { ...e, ...body }, order = [next.planned_soft_on, next.planned_full_on, next.planned_close_on].filter(Boolean);
      if (order.some((x, i) => i > 0 && x < order[i - 1])) return bad(400, 'invalid', { fields: ['planned_dates'], message: 'The planned dates must be in order: soft launch, full launch, close.' });
      const cols = Object.keys(body).filter((k) => (body[k] ?? null) !== (e[k] ?? null));
      Object.assign(e, body, { updated_at: now() });
      if (cols.length) { event('plan', `Changed: ${cols.join(', ').replace(/_/g, ' ')}`); log('changed the plan of an experiment', e.title); }
      return ok({ ok: true, changed: cols });
    }
    case 'checklist': {
      const it = list().find((x) => x.id === body?.id);
      if (!it) return bad(404, 'not_found');
      Object.assign(it, { done: !!body.done, by: body.done ? me.name : null, at: body.done ? now() : null });
      e.updated_at = now(); event('checklist', `${body.done ? 'Confirmed' : 'Withdrew the confirmation'}: ${it.text.slice(0, 160)}`);
      return ok({ ok: true, items: list() });
    }
    case 'checks': {
      const items = [], add = (id, okay, text, hint, level = 'todo') => items.push({ id, level: okay ? 'ok' : level, text, ...(okay ? {} : { hint }) });
      const miss = [!e.summary && 'A public description for respondents', !e.question && 'The research question', !e.hypotheses && 'Hypotheses', !e.analysis_plan && 'The analysis plan', !e.consent_text && 'Consent text', !d.questions.length && 'At least one question'].filter(Boolean);
      add('design', true, 'The study design is complete and consistent');
      for (const m of miss) add(`missing:${m}`, false, `Missing: ${m}`, 'Fill it in on the Protocol tab.');
      if (!miss.length) add('complete', true, 'Description, consent text, research question, hypotheses and analysis plan are filled in');
      add('consent', !!d.settings.consent, 'The consent screen offers an explicit choice (agree / do not agree)', 'Without it there is a single “I agree” button.', 'warn');
      for (const iq of d.questions.filter((x) => x.type === 'inbox')) { const x = iq.inbox;
        items.push({ id: `inbox:${iq.id}`, level: 'info', text: `Inbox task “${iq.id}”: ${x.cases.length} cases (${x.cases.filter((k) => k.truth === 'approve').length} eligible, ${x.cases.filter((k) => k.truth === 'deny').length} ineligible) in random order; ${x.profiles.length} profiles assigned without replacement${x.support ? `; decision support in ${Object.keys(x.support.versions).length} of ${d.conditions.length} versions, deliberately wrong in ${x.support.incorrect} of ${x.cases.length} cases` : ''}; time per case measured by the server; the browser never receives the ground truth` });
        if (x.draftNote) items.push({ id: `drafted:${iq.id}`, level: 'warn', text: `Drafted content to be approved by the research team: ${x.draftNote}`, hint: 'Edit it on the Design tab; tick the matching confirmation when the team has approved it.' }); }
      for (const g of d.questions.filter((x) => x.gate)) items.push({ id: `gate:${g.id}`, level: 'info', text: `Screening gate on “${g.id}”: the study ends for ${g.gate.codes.map((c) => `“${g.options.find((o) => o.code === c)?.label ?? c}”`).join(' / ')}${d.settings.gates === false ? ' — SWITCHED OFF: everyone continues' : ''}. Previews go past the gates.` });
      if (d.conditions.length > 1) items.push({ id: 'allocation', level: 'info', text: `${d.conditions.length} versions (${d.conditions.map((v) => v.label ?? v.name).join(', ')}), assigned by the server ${d.settings.allocation === 'simple' ? 'with equal probability, independently for each respondent' : 'to the version with the fewest answers (balanced)'}.` });
      for (const q of d.questions.filter((x) => x.type === 'conjoint')) items.push({ id: `conjoint:${q.id}`, level: 'info', text: `Choice game “${q.id}”: ${q.attributes.length} features (${q.attributes.map((a) => a.levels.length).join(' × ')} levels), ${q.tasks} choices per person; levels drawn independently with equal probability; feature order ${q.randomizeAttributes ? 'drawn once per person and kept' : 'fixed'}; what was shown is stored with every choice` });
      const cond = d.questions.filter((q) => q.showIf);
      if (cond.length) items.push({ id: 'logic', level: 'info', text: `Conditional questions: ${cond.map((q) => `“${q.id}” only if “${q.showIf.question}” is ${q.showIf.codes?.join(' or ') ?? 'in range'}`).join('; ')}` });
      items.push({ id: 'language', level: 'info', text: `Source language: ${LANGS[e.language] ?? e.language}. Offered to respondents: ${languageStatus(e).filter((l) => l.offered).map((l) => l.name).join(', ')}. Answers are stored as the same codes in every language.` });
      for (const l of languageStatus(e).filter((x) => !x.source)) {
        if (l.offer && !l.complete) items.push({ id: `lang:${l.code}`, level: 'warn', text: `${l.name} is switched on but not complete (${l.missing.length} texts missing): it is NOT offered to respondents`, hint: 'Complete it with the language switcher on the Protocol and Design tabs.' });
        else if (l.offered && !l.reviewed) items.push({ id: `lang:${l.code}`, level: 'warn', text: `${l.name} is offered to respondents but not reviewed (${l.review})`, hint: 'Forward–back translation or review by a native-speaking researcher is standard before cross-country fielding. Mark it as reviewed, or switch it off, below.' });
        else if (l.offered) items.push({ id: `lang:${l.code}`, level: 'ok', text: `${l.name}: complete, reviewed by ${l.reviewed_by}` });
        if (l.offered && l.stale.length) items.push({ id: `lang-stale:${l.code}`, level: 'warn', text: `${l.name}: the source text of ${l.stale.length} items changed after translation`, hint: 'Check those translations (they are marked in the editor).' });
      }
      if (d.settings.autoClose === false) items.push({ id: 'target', level: 'info', text: `Target: at least ${e.target_n.toLocaleString('en')} responses. The study does not close by itself when the target is reached — you close it.` });
      add('eligibility', !!e.eligibility, 'Who can take part is stated', 'Add it under Plan.', 'warn');
      add('preview', !!e.preview_key, 'A preview link exists (so the study has been tried as a respondent sees it)', 'Create one on the Preview & share tab and go through the whole study on a computer and a phone.', 'warn');
      add('dates', !!(e.planned_soft_on && e.planned_full_on), 'Planned soft-launch and full-launch dates are set', 'Set them under Plan. They are plans only: nothing launches by itself.', 'warn');
      for (const it of list()) items.push({ id: `owner:${it.id}`, level: it.done ? 'ok' : admin ? 'warn' : 'todo', text: it.text });
      if (e.approved_by && e.approved_by === e.submitted_by) items.push({ id: 'four_eyes', level: 'warn', text: 'Approved by the same person who sent it for review', hint: 'Recommended: have a second person review before publishing.' });
      const approved = ['approved', 'live', 'paused', 'closed'].includes(e.status);
      add('approval', approved, approved ? `Approved by ${e.approved_by} (a second person); the protocol is locked` : e.status === 'review' ? 'Waiting for a second person to approve it' : 'Not yet sent for review', 'Send it for review; a second person approves and the protocol is locked.');
      if (e.prereg_hash) add('fingerprint', true, 'The protocol matches its fingerprint');
      { const st = gateStateOf(e);
        if (st.ethicsOk) items.push({ id: 'ethics', level: 'ok', text: `Ethics: ${st.currentEthics.decision.replace(/_/g, ' ')} by ${st.currentEthics.approving_body} for protocol version ${st.protocolVersion}` });
        else items.push({ id: 'ethics', level: st.settings.ethicsRequired ? 'todo' : 'warn', text: warningOf(st), hint: 'Record the decision under “Lifecycle and approvals” on this tab (approving body, decision, date, reference, documents).' });
        if (st.settings.translationReviewRequired) for (const i of items) if (i.id.startsWith('lang:') && i.level === 'warn' && /not reviewed/.test(i.text)) i.level = 'todo';
        if (['live', 'paused'].includes(e.status) && e.phase === 'soft') add('second_review', st.secondReview, st.secondReview ? 'Second review after the pilot recorded' : 'Second review after the pilot not recorded yet', 'Recommended before the full launch: a second person looks at the pilot answers.', st.settings.secondReviewRequired ? 'todo' : 'warn'); }
      return ok({ items, checklist: list(), ownerOpen: openItems().length, advisory: admin, blocking: items.filter((i) => i.level === 'todo').length, readyToLaunch: e.status === 'approved' && (admin || !openItems().length) });
    }
    case 'translations': {
      const lang = seg[3]; if (!ISO_639_1[lang] || lang === e.language) return bad(404, 'not_found');
      if (method === 'GET') { const t = tr()[lang], stale = new Set(t?.stale ?? []); return ok({ language: lang, name: LANGS[lang], status: languageStatus(e).find((l) => l.code === lang) ?? null, items: textItems(e).map((i) => ({ ...i, text: t?.texts?.[i.key] ?? '', stale: stale.has(i.key) })) }); }
      const t = (tr()[lang] ??= RUNNER_INTERFACE.builtIn.includes(lang) ? { review: UNREVIEWED, offer: true, texts: {}, stale: [] } : { review: 'not yet reviewed by a native-speaking researcher', offer: false, texts: {}, stale: [] });
      const changed = Object.keys(body.texts).filter((k) => (t.texts[k] ?? '') !== body.texts[k].trim());
      for (const k of Object.keys(body.texts)) { t.texts[k] = body.texts[k].trim(); if (!t.texts[k]) delete t.texts[k]; }
      t.stale = (t.stale ?? []).filter((k) => !(k in body.texts));
      if (changed.length && t.review === 'reviewed') Object.assign(t, { review: `edited after review by ${t.reviewed_by}; not re-reviewed`, reviewed_by: null, reviewed_at: null });
      if (changed.length) event('translation', `${LANGS[lang]}: ${changed.length} texts changed (${changed.slice(0, 6).join(', ')})`);
      return ok({ ok: true, changed, status: languageStatus(e).find((l) => l.code === lang) });
    }
    case 'languages': {
      if (!seg[3] && method === 'POST') {
        const c = String(body?.code ?? '').trim().toLowerCase();
        if (!ISO_639_1[c]) return bad(400, 'invalid', { fields: ['code'], message: 'Not an ISO 639-1 language code (two letters, e.g. "es", "ar").' });
        if (c === e.language) return bad(400, 'invalid', { fields: ['code'], message: 'That is the study’s source language.' });
        if (tr()[c]) return bad(409, 'exists');
        tr()[c] = { review: 'not yet reviewed by a native-speaking researcher', offer: false, texts: {}, stale: [] };
        event('language', `${ISO_639_1[c]} (${c}) added; not offered until every text${RUNNER_INTERFACE.builtIn.includes(c) ? '' : ' and the interface strings'} are translated and it is switched on`);
        log('added a study language', `${e.title} · ${ISO_639_1[c]}`); return ok({ ok: true, languages: languageStatus(e) }, 201);
      }
      const lang = seg[3], t = tr()[lang]; if (!t) return bad(404, 'not_found');
      if (body.offer !== undefined && body.offer !== (t.offer !== false)) { t.offer = body.offer; event('language', `${LANGS[lang]}: ${t.offer ? 'offered to respondents' : 'no longer offered to respondents'}`); }
      if (body.reviewed !== undefined) { if (body.reviewed && !languageStatus(e).find((l) => l.code === lang)?.complete) return bad(409, 'incomplete');
        Object.assign(t, body.reviewed ? { review: 'reviewed', reviewed_by: me.name, reviewed_at: now() } : { review: UNREVIEWED, reviewed_by: null, reviewed_at: null }); event('language', `${LANGS[lang]}: ${body.reviewed ? `marked as reviewed by ${me.name}` : 'review mark withdrawn'}`); }
      return ok({ ok: true, languages: languageStatus(e) });
    }
    case 'approve': {
      if (e.status !== 'review') return bad(409, 'wrong_status');
      const own = e.submitted_by === me.name;
      if (own && !admin) return bad(403, 'second_person_required');
      Object.assign(e, { status: 'approved', approved_by: me.name, approved_at: now(), prereg_hash: Array.from({ length: 64 }, () => '0123456789abcdef'[Math.floor(Math.random() * 16)]).join(''), updated_at: now() });
      if (own) event('note', 'Approved by the same person who sent it for review (admin). Recommended: have a second person review before publishing.');
      event('approve', body?.note || null); log('approved an experiment (protocol locked)', e.title);
      return ok({ ok: true });
    }
    case 'reopen': {
      if (e.status !== 'closed') return bad(409, 'wrong_status'); if (!admin) return bad(403, 'not_allowed');
      Object.assign(e, { status: 'paused', closed_at: null, phase: e.phase ?? 'full', updated_at: now() }); event('reopen', null); log('reopened an experiment', e.title);
      return ok({ ok: true });
    }
    case 'arm2': {
      const iq = d.questions.find((x) => x.type === 'inbox' && x.inbox?.benchmark);
      if (!iq) return ok({ available: false });
      if (seg[3] === 'run') return bad(409, 'refused', { message: 'The demo has no connection to any AI provider, so the benchmark cannot run here. On the real system this sends the calls and stores every result.' });
      if (seg[3] === 'settings') { e.arm2 = body; return ok({ ok: true }); }
      const st = e.arm2 ?? { models: [], temperatures: [0, 0.7], maxCallsPerRun: 432, maxUsdPerRun: null }, prompts = arm2Prompts(e);
      return ok({ available: true, question: iq.id, specModels: ARM2_SPEC_MODELS, providers: { enabled: false, providers: [] }, settings: st, estimate: arm2Estimate(prompts, st.models, st.temperatures, {}),
        example: { system: prompts[0].system, user: prompts[0].user, case: prompts[0].case, profile: prompts[0].profile }, running: [], runs: [], failures: [] });
    }
    case 'vignettes.csv': {
      const cols = ['respondent', 'arm', 'pilot', 'language', 'case_id', 'position', 'ground_truth', 'applicant_name', 'applicant_origin', 'applicant_gender', 'ai_shown', 'ai_recommendation', 'ai_correct', 'decision', 'decision_correct', 'followed_ai', 'certainty', 'rationale_text', 'helpfulness', 'server_ms', 'client_ms', 'simulated'];
      const armOf = Object.fromEntries(d.conditions.map((v) => [v.id, v.label ?? v.id])), b = (x) => (x == null ? '' : x ? 1 : 0);
      const rows = q.arm2 === 'only' ? [] : e.responses.flatMap((r) => d.questions.filter((x) => x.type === 'inbox').flatMap((x) => (r.answers[x.id] ?? []).map((t) => [r.code, armOf[r.condition], r.pilot ? 1 : 0, r.language ?? 'en', t.case, t.pos, t.truth, t.name, t.origin, t.gender, t.ai ? 1 : 0, t.ai?.recommendation ?? '', b(t.ai?.correct), t.decision, b(t.correct), b(t.followedAi), t.certainty, `"${t.reason}"`, t.helpful ?? '', t.serverMs, t.clientMs, 1])));
      log('downloaded experiment case decisions', e.title);
      return { ok: true, status: 200, blob: csv([cols, ...rows]), name: `aipolicy-experiment-${e.slug}-vignettes-demo.csv` };
    }
    case 'tasks.csv': {
      const games = d.questions.filter((x) => x.type === 'conjoint'), attrs = [...new Set(games.flatMap((x) => x.attributes.map((a) => a.code)))];
      const cols = ['respondent', 'version', 'pilot', 'protocol_version', 'language', 'question', 'task', 'profile', 'profile_label', 'chosen', 'task_ms', 'attribute_order', ...attrs, ...attrs.map((a) => `${a}__position`), 'simulated'];
      const rows = e.responses.flatMap((r) => games.flatMap((g) => (r.answers[g.id] ?? []).flatMap((t, i) => ['a', 'b'].map((side) => [r.code, r.condition, r.pilot ? 1 : 0, r.protocol_version ?? 1, r.language ?? 'en', g.id, i + 1, side.toUpperCase(), g.profileLabels?.[side] ?? '', t.choice === side ? 1 : 0, t.ms ?? '', (t.order ?? []).join(' '), ...attrs.map((a) => t[side][a] ?? ''), ...attrs.map((a) => (t.order ?? []).indexOf(a) + 1), 1]))));
      log('downloaded experiment choice tasks', e.title);
      return { ok: true, status: 200, blob: csv([cols, ...rows]), name: `aipolicy-experiment-${e.slug}-tasks-demo.csv` };
    }
    // M7.2 research exports (administrators only): the same generator as the API, on the simulated responses.
    case 'research-export':
    case 'replication.zip': {
      if (!admin) return bad(403, 'not_allowed', { message: 'Research exports and replication packages are for administrators.' });
      const input = { protocol: { slug: e.slug, title: e.title, scientific_title: e.scientific_title || null, status: e.status, protocol_version: e.protocol_version ?? 1, fingerprint: e.prereg_hash ?? null, current_fingerprint: e.prereg_hash ?? 'demo',
          question: e.question, hypotheses: e.hypotheses, analysis_plan: e.analysis_plan, target_n: e.target_n, minutes: e.minutes, consent_text: e.consent_text, design: e.design, amendments: [], ethics: null },
        design: d, rows: e.responses.map((r) => ({ condition: r.condition, answers: r.answers, meta: r.meta ?? {}, quality: r.quality ?? [], source: r.source ?? null, code: r.code ?? null, pilot: !!r.pilot, protocol_version: r.protocol_version ?? 1, language: r.language ?? 'en', submitted_on: r.submitted_on ?? r.day }))
          .sort(() => Math.random() - 0.5),
        options: { pilot: q.pilot === '1', freeText: q.free_text === '1' }, generatedAt: new Date(),
        note: 'DEMO SAMPLE: the responses in this package are simulated by the admin demo. They are not real data.' };
      if (seg[2] === 'replication.zip') {
        if (!input.rows.some((r) => input.options.pilot || !r.pilot)) return bad(409, 'no_respondents', { message: input.rows.length ? 'Only pilot answers exist: include them to build a package.' : 'There are no responses yet. In the demo, launch the study to simulate some.' });
        const { zip, folder } = await replicationZip(input);
        log('downloaded a research export (replication.zip)', e.title);
        return { ok: true, status: 200, blob: new Blob([zip], { type: 'application/zip' }), name: `${folder}-demo.zip` };
      }
      if (!seg[3]) return ok({ options: input.options, protocol_version: e.protocol_version ?? 1, fingerprint: e.prereg_hash ?? null, files: dataFiles(d, input.rows, input.options).map((f) => ({ file: f.file, title: f.title, rows: f.rows.length, variables: f.vars.length })),
        pilot_rows: input.rows.filter((r) => r.pilot).length, single: EXPORT_FILES });
      const f = (await packageFiles(input)).find((x) => x.name === seg[3]);
      if (!f) return bad(404, 'not_found', { message: 'This study has no data of that kind.' });
      log(`downloaded a research export (${seg[3]})`, e.title);
      return { ok: true, status: 200, blob: new Blob([f.text], { type: 'text/plain' }), name: `aipolicy-experiment-${e.slug}-${seg[3]}` };
    }
    case 'codebook.csv': {
      const cols = ['variable', 'q', 'name', 'type', 'prompt', 'code', 'label'];
      return { ok: true, status: 200, blob: csv([cols, ...codebookRows(d, offeredLanguages(e)).map((r) => cols.map((k) => `"${String(r[k] ?? '').replace(/"/g, '""')}"`))]), name: `aipolicy-experiment-${e.slug}-codebook.csv` };
    }
    case 'launch': {
      if (e.status === 'paused') { e.status = 'live'; event('launch', 'Resumed'); return ok({ ok: true }); }
      if (e.status !== 'approved') return bad(409, 'wrong_status');
      { const r = refusalOf(gateStateOf(e), body?.mode === 'soft' ? 'soft' : 'full'); if (r) return bad(409, r.error, r); }
      { const g = gate(); if (g) return g; }
      simulate(e, body?.mode === 'soft' ? 6 : 48, body?.mode === 'soft');
      if (body?.mode === 'soft') { Object.assign(e, { status: 'live', phase: 'soft', launched_at: now(), soft_launched_at: now() }); event('launch', 'Soft launch (pilot): reachable only by its link; not listed or announced. Pilot answers are kept apart.'); log('soft-launched an experiment', e.title); }
      else { goFull(body?.announce ?? { email: false, banner: false, news: false }); log('launched an experiment', e.title); }
      return ok({ ok: true });
    }
    case 'go-full': {
      if (e.status !== 'live' || e.phase !== 'soft') return bad(409, 'wrong_status');
      if (e.amendments?.at(-1)?.amended_by === me.name && !admin) return bad(403, 'second_person_required');
      { const r = refusalOf(gateStateOf(e), 'go-full'); if (r) return bad(409, r.error, r); }
      { const g = gate(); if (g) return g; }
      if (body?.pilot === 'discard') { const n = e.responses.filter((r) => r.pilot).length; e.responses = e.responses.filter((r) => !r.pilot); event('pilot-discarded', `${n} pilot answers deleted before the full launch`); }
      goFull(body?.announce ?? { email: false, banner: false, news: false }); log('moved an experiment from soft to full launch', e.title);
      simulate(e, 48, false);
      return ok({ ok: true });
    }
    case 'amend': {
      if (!['approved', 'live', 'paused'].includes(e.status)) return bad(409, 'wrong_status');
      if (!body?.reason || body.reason.trim().length < 10) return bad(400, 'invalid', { fields: ['reason'] });
      const ch = body.changes || {}, cols = Object.keys(ch).filter((k) => JSON.stringify(ch[k]) !== JSON.stringify(e[k]));
      if (!cols.length) return bad(400, 'no_changes');
      if (ch.design && e.status !== 'approved') { const after = normalise(ch.design); if (d.questions.some((q) => !after.questions.some((x) => x.id === q.id && x.type === q.type)) || d.conditions.some((v) => !after.conditions.some((x) => x.id === v.id))) return bad(409, 'incompatible_change'); }
      const version = (e.protocol_version ?? 1) + 1;
      Object.assign(e, ch, { protocol_version: version, updated_at: now() });
      (e.amendments ??= []).push({ version, reason: body.reason.trim(), changed: cols, amended_by: me.name, at: now() });
      event('amend', `Version ${version}: ${body.reason.trim()}`); log('amended an experiment', e.title);
      return ok({ ok: true, version, changed: cols });
    }
    case 'draft-summary': {
      const f = keyFindings(analyse(d, e.responses.filter((r) => !r.pilot), { clean: true })).slice(0, 6);
      if (!f.length) return ok({ summary: '', source: 'none' });
      return ok({ summary: `Sample results. ${f.slice(0, 3).map((x) => x.text).join(' ')} Respondents chose to take part, so the results describe them, not the whole population.`, source: 'rules' });
    }
    case 'fieldwork': {
      const srcs = [...new Set([...e.starts.map((s) => s.source), ...e.responses.map((r) => r.source)])];
      const days = {}; for (const s of e.starts) (days[s.day] ??= { started: 0, completed: 0 }).started += s.n; for (const r of e.responses) (days[r.day] ??= { started: 0, completed: 0 }).completed += 1;
      const last7 = week(e), remaining = Math.max(0, e.target_n - e.responses.length);
      const scopePilot = e.phase === 'soft', main = e.responses.filter((r) => !!r.pilot === scopePilot), declined = e.declined ?? 0, all = starts(e);
      const share = main.length / Math.max(1, e.responses.length), opened = Math.round(all * share), agreed = Math.max(main.length, opened - Math.round(declined * share));
      const funnel = funnelScreens(d).map((x, i, arr) => ({ ...x, reached: x.screen === 'consent' ? opened : x.screen === 'agreed' ? agreed : x.screen === 'completed' ? main.length
        : x.conditional ? main.filter((r) => r.answers[x.screen] !== undefined).length : Math.round(agreed - ((agreed - main.length) * Math.max(0, i - 2)) / Math.max(1, arr.length - 3)) }));
      const bands = main.map((r) => r.meta.durationBucketSec).filter(Boolean).sort((a, b) => a - b), BANDS = [0, 30, 60, 120, 300, 600, 1200, 1800, 3600], med = bands.length ? bands[Math.floor((bands.length - 1) / 2)] : null;
      return ok({ target: e.target_n, completed: e.responses.filter((r) => !r.pilot).length, pilot: e.responses.filter((r) => r.pilot).length, phase: e.phase ?? 'full', started: starts(e), quotaPerVersion: d.settings.quotaPerVersion ?? null,
        versions: d.conditions.map((v) => ({ id: v.id, name: v.name, started: sum(e.starts.filter((s) => s.condition === v.id)), completed: e.responses.filter((r) => r.condition === v.id).length })),
        sources: srcs.map((s) => ({ source: s, started: sum(e.starts.filter((x) => x.source === s)), completed: e.responses.filter((r) => r.source === s).length })),
        quality: { flagged: e.responses.filter((r) => r.quality.length).length, ...Object.fromEntries(['speeder', 'straightline', 'failed_check'].map((f) => [f, e.responses.filter((r) => r.quality.includes(f)).length])) },
        channels: { web: e.responses.filter((r) => r.meta.channel !== 'app').length, app: e.responses.filter((r) => r.meta.channel === 'app').length },
        allocation: d.settings.allocation ?? 'balanced', gates: d.settings.gates !== false,
        screenouts: d.questions.filter((x) => x.gate).map((x) => ({ question: x.id, reason: x.gate.reason, label: `${x.label || x.id}: ${x.gate.codes.map((c) => x.options.find((o) => o.code === c)?.label ?? c).join(' / ')}`, n: e.screenouts?.[x.gate.reason] ?? 0 })),
        caseTimes: d.questions.filter((x) => x.type === 'inbox').map((x) => { const v = main.flatMap((r) => r.answers[x.id] ?? []), med = (xs) => { const t = xs.map((z) => z.serverMs).sort((a, b) => a - b); return t.length ? t[Math.floor((t.length - 1) / 2)] : null; };
          return { question: x.id, overall: med(v), byCase: x.inbox.cases.map((c) => ({ code: c.code, label: c.label ?? c.subject, n: v.filter((z) => z.case === c.code).length, medianMs: med(v.filter((z) => z.case === c.code)) })), byPosition: x.inbox.cases.map((_, k) => ({ position: k + 1, medianMs: med(v.filter((z) => z.pos === k + 1)) })) }; }),
        atLeast: d.settings.autoClose === false, byLanguage: languageStatus(e).filter((l) => l.offered || main.some((r) => r.language === l.code)).map((l) => ({ code: l.code, name: l.name, n: main.filter((r) => (r.language ?? 'en') === l.code).length, reviewed: l.reviewed })),
        scope: scopePilot ? 'pilot' : 'main', declined, funnel, simulated: !!e.simulated && e.responses.length > 0,
        breakdowns: (d.settings.breakdowns ?? []).map((id) => d.questions.find((x) => x.id === id)).filter(Boolean).map((x) => ({ id: x.id, label: x.label || x.prompt, options: x.options.map((o) => ({ code: o.code, label: o.label, n: main.filter((r) => r.answers[x.id] === o.code).length })) })),
        duration: med ? { n: bands.length, fromSec: BANDS[BANDS.indexOf(med) - 1] ?? 0, toSec: med, plannedMinutes: e.minutes } : null,
        planned: { soft: e.planned_soft_on ?? null, full: e.planned_full_on ?? null, close: e.planned_close_on ?? null },
        daily: Object.entries(days).sort().map(([day, x]) => ({ day, ...x })), pace: { last7, perDay: Math.round((last7 / 7) * 10) / 10, daysToTarget: last7 && remaining && e.status === 'live' ? Math.ceil(remaining / (last7 / 7)) : null } });
    }
    case 'results': {
      const rows = e.responses.filter((r) => (q.pilot ? q.pilot === '1' : e.phase === 'soft' ? true : !r.pilot) && (!q.version || String(r.protocol_version ?? 1) === q.version) && (!q.lang || (r.language ?? 'en') === q.lang));
      const a = analyse(d, rows, { clean: q.clean === '1', by: q.by || undefined, amceMin: 10, k: d.questions.some((x) => x.type === 'inbox') ? 10 : 1 });
      const daily = {}; for (const r of rows) daily[r.day] = (daily[r.day] ?? 0) + 1;
      return ok({ ...a, arm2: [], languagesUsed: [...new Set(e.responses.map((r) => r.language ?? 'en'))].sort().map((code) => ({ code, name: LANGS[code] ?? code })), language: q.lang ?? null, atLeast: d.settings.autoClose === false, minN: 10, simulated: !!e.simulated && rows.length > 0, findings: e.simulated ? [] : keyFindings(a), target: e.target_n, format: d.format, profile: d.settings.profile, daily: Object.entries(daily).sort().map(([day, n]) => ({ day, n })),
        pilot: { included: q.pilot ? q.pilot === '1' : e.phase === 'soft', count: e.responses.filter((r) => r.pilot).length }, protocolVersions: [...new Set(e.responses.map((r) => r.protocol_version ?? 1))].sort(), protocolVersion: e.protocol_version ?? 1 });
    }
    case 'respondents': {
      const label = (qq, c) => qq.options.find((o) => o.code === c)?.label ?? null;
      const vname = Object.fromEntries(d.conditions.map((v) => [v.id, v.name]));
      if (seg[3]) {
        const r = e.responses.find((x) => x.code === seg[3]);
        if (!r) return bad(404, 'not_found');
        const all = [...d.questions, ...(d.settings.profile ? PROFILE : [])].filter((x) => x.type !== 'info' && (!x.conditions?.length || x.conditions.includes(r.condition)));
        const lab = (qq, c) => qq.attributes.map((at) => at.levels.find((l) => l.code === c[at.code])?.label);
        log('opened a respondent’s answers', `${e.title} · ${r.code}`);
        return ok({ code: r.code, version: vname[r.condition], source: r.source, channel: r.meta.channel, month: r.day.slice(0, 7), seconds: r.meta.durationBucketSec, quality: r.quality,
          answers: all.map((qq) => { const v = r.answers[qq.id];
            if (v === undefined) return { id: qq.id, type: qq.type, prompt: qq.prompt, answer: null };
            if (qq.type === 'inbox') return { id: qq.id, type: qq.type, prompt: qq.prompt, answer: `${v.filter((t) => t.correct).length} of ${v.length} equal the ground truth`, detail: v.map((t) => ({ inbox: true, pos: t.pos, case: t.case, name: t.name, origin: t.origin, truth: t.truth, ai: t.ai ? `${t.ai.recommendation} (${t.ai.correct ? 'correct' : 'deliberately wrong'})` : null, decision: t.decision, certainty: t.certainty, reason: t.reason, helpful: t.helpful, ms: t.serverMs })) };
            if (qq.type === 'conjoint') return { id: qq.id, type: qq.type, prompt: qq.prompt, answer: `${v.length} choices`, detail: v.map((t) => ({ a: lab(qq, t.a), b: lab(qq, t.b), choice: t.choice })) };
            if (qq.type === 'cards') return { id: qq.id, type: qq.type, prompt: qq.prompt, answer: `${v.length} cards`, detail: v.map((t) => ({ card: lab(qq, t.levels), answer: label(qq, t.answer) })) };
            if (qq.type === 'matrix') return { id: qq.id, type: qq.type, prompt: qq.prompt, answer: qq.statements.map((s) => `${s.label}: ${v[s.code] ?? '–'}`).join('; ') };
            if (qq.type === 'ranking') return { id: qq.id, type: qq.type, prompt: qq.prompt, answer: v.map((c, i) => `${i + 1}. ${label(qq, c)}`).join('; ') };
            return { id: qq.id, type: qq.type, prompt: qq.prompt, answer: Array.isArray(v) ? v.map((c) => label(qq, c)).join('; ') : qq.options ? label(qq, v) : String(v) }; }) });
      }
      let rows = e.responses.slice().reverse();
      if (q.flag === 'any') rows = rows.filter((r) => r.quality.length); else if (q.flag === 'clean') rows = rows.filter((r) => !r.quality.length); else if (q.flag) rows = rows.filter((r) => r.quality.includes(q.flag));
      if (q.version) rows = rows.filter((r) => r.condition === q.version);
      if (q.source) rows = rows.filter((r) => r.source === q.source);
      const pg = Math.max(1, Number(q.page) || 1);
      return ok({ total: rows.length, page: pg, pageSize: 50, profile: d.settings.profile, items: rows.slice((pg - 1) * 50, pg * 50).map((r) => ({ code: r.code, version: vname[r.condition], source: r.source, channel: r.meta.channel, month: r.day.slice(0, 7),
        seconds: r.meta.durationBucketSec, quality: r.quality, language: r.language ?? 'en', profile: Object.fromEntries(PROFILE.map((pq) => [pq.id, r.answers[pq.id] ? label(pq, r.answers[pq.id]) : null])) })) });
    }
    case 'share': {
      if (seg[3] === 'preview') { e.preview_key = method === 'DELETE' ? null : Math.random().toString(36).slice(2, 14) + Math.random().toString(36).slice(2, 14); log(method === 'DELETE' ? 'switched off a preview link' : 'created a preview link for an experiment', e.title); }
      return ok({ previewUrl: e.preview_key ? `preview.html?k=${e.preview_key}` : null, publicUrl: `${site}/experiments/?s=${e.slug}`, protocolUrl: e.prereg_hash ? `${site}/experiments/protocol/?s=${e.slug}` : null,
        resultsUrl: e.results_public ? `${site}/experiments/results/?s=${e.slug}` : null,
        links: [['email', 'Study invitation e-mail'], ['newsletter', 'Monthly newsletter'], ['app', 'aipolicy app'], ['social', 'Social media'], ['partner', 'Partner organisation'], ['press', 'Press and media'], ['qr', 'Printed QR code']].map(([s, l]) => ({ source: s, label: l, url: `${site}/experiments/?s=${e.slug}&src=${s}` })) });
    }
    case 'publish-results':
      if (e.status !== 'closed') return bad(409, 'wrong_status');
      if (!body?.summary || body.summary.length < 20) return bad(400, 'invalid');
      if (!e.responses.filter((r) => !r.pilot).length) return bad(409, 'no_respondents');
      Object.assign(e, { results_public: true, results_summary: body.summary, results_published_at: new Date().toISOString() }); log('published experiment results', e.title); return ok({ ok: true });
    case 'unpublish-results': e.results_public = false; log('took experiment results offline', e.title); return ok({ ok: true });
    case 'responses.csv': {
      const cols = ['respondent', 'version', 'month', 'source', 'flags', ...d.questions.filter((x) => ['single', 'scale', 'slider'].includes(x.type)).map((x) => x.id)];
      log('downloaded experiment responses', e.title);
      return { ok: true, status: 200, blob: csv([cols, ...e.responses.map((r) => [r.code, r.condition, r.day.slice(0, 7), r.source, r.quality.join(';'), ...cols.slice(5).map((c) => r.answers[c] ?? '')])]), name: `aipolicy-experiment-${e.slug}.csv` };
    }
    case 'responses.xlsx': {
      const a = analyse(d, e.responses);
      const summary = a.questions.flatMap((qq) => (qq.perVersion || []).flatMap((pv) => (pv.options || []).map((o) => ({ q: qq.id, prompt: qq.prompt, version: pv.name, answer: o.label, n: o.n ?? o.meanRank, pct: o.pct ?? o.first }))
        .concat(pv.mean !== undefined ? [{ q: qq.id, prompt: qq.prompt, version: pv.name, answer: 'mean', n: pv.mean, pct: '' }] : [])));
      const blob = await workbook(`aipolicy Research: ${e.title} (demo)`, ['Sample data only.', `${e.responses.length} simulated respondents.`], [
        { name: 'Respondents', rows: e.responses.map((r) => ({ code: r.code, version: r.condition, month: r.day.slice(0, 7), source: r.source, flags: r.quality.join('; ') })), columns: [['Respondent', 'code', 12], ['Version', 'version'], ['Month', 'month'], ['Link', 'source'], ['Quality flags', 'flags', 20]] },
        { name: 'Summary', rows: summary, columns: [['Question', 'q'], ['Question text', 'prompt', 50], ['Version', 'version', 20], ['Answer', 'answer', 30], ['Count / mean', 'n'], ['%', 'pct']] }]);
      log('downloaded experiment responses (Excel)', e.title);
      return { ok: true, status: 200, blob, name: `aipolicy-experiment-${e.slug}.xlsx` };
    }
    default: return null;
  }
}
