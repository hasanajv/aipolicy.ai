// Demo backend for the Experiments Lab, in the browser: the five ready-made studies with simulated respondents,
// analysed by the same statistics code as the real API (api/src/experiments/stats.ts). All data is invented.
import { TEMPLATES } from '../../api/src/experiments/templates.ts';
import { analyse, keyFindings } from '../../api/src/experiments/stats.ts';
import { normalise, PROFILE } from '../../api/src/experiments/profile.ts';

const SRC = ['direct', 'newsletter', 'newsletter', 'app', 'app', 'social', 'partner', 'qr'];
const PROFILE_CODES = Object.fromEntries(PROFILE.map((q) => [q.id, q.options.map((o) => o.code)]));

export function seedLab(experiments, { uuid, day, daysAgo, rnd, pick }) {
  const code = () => 'R-' + Array.from({ length: 6 }, () => '23456789ABCDEFGHJKMNPQRSTVWXYZ'[Math.floor(rnd() * 30)]).join('');
  const logit = (u) => 1 / (1 + Math.exp(-u));
  const prof = () => Object.fromEntries(Object.entries(PROFILE_CODES).map(([k, c]) => [k, rnd() < 0.08 ? 'pnts' : c[Math.floor(rnd() * (c.length - 1))]]));
  const draw = (q) => Object.fromEntries(q.attributes.map((a) => [a.code, a.levels[Math.floor(rnd() * a.levels.length)].code]));
  const T = Object.fromEntries(TEMPLATES.map((t) => [t.key, t]));
  const study = (key, o) => {
    const t = T[key], f = t.fields;
    return { id: uuid(), slug: key, title: t.name.replace(/ \(.*\)$/, ''), status: 'draft', summary: f.summary, question: f.question, hypotheses: f.hypotheses, analysis_plan: f.analysis_plan,
      target_n: f.target_n, minutes: f.minutes, jurisdictions: [], consent_text: f.consent_text, thanks_text: f.thanks_text, design: JSON.parse(JSON.stringify(f.design)),
      created_by: 'Mara Keller', created_at: daysAgo(45).toISOString(), updated_at: daysAgo(2).toISOString(), submitted_by: 'Mara Keller', approved_by: 'Demo Director', approved_at: daysAgo(30).toISOString(),
      prereg_hash: Array.from({ length: 64 }, () => '0123456789abcdef'[Math.floor(rnd() * 16)]).join(''), launched_at: daysAgo(28).toISOString(), closed_at: null,
      results_public: false, results_summary: '', results_published_at: null, preview_key: null, responses: [], starts: [], events: [], ...o };
  };
  const respond = (e, n, make, { days = 20, src = SRC, pilot = () => false, version = () => e.protocol_version ?? 1 } = {}) => {
    const d = normalise(e.design);
    for (let i = 0; i < n; i++) {
      const v = d.conditions[i % d.conditions.length];
      const source = pick(src), when = Math.floor(rnd() * days);
      const quality = [];
      const answers = make(v.id, i);
      if (d.settings.profile) Object.assign(answers, prof());
      if (rnd() < 0.05) quality.push('speeder');
      if (answers.check && answers.check !== 'often') quality.push('failed_check');
      e.responses.push({ condition: v.id, answers, quality, source, code: code(), pilot: pilot(i), protocol_version: version(i), meta: { channel: source === 'app' ? 'app' : 'web', durationBucketSec: quality.includes('speeder') ? 30 : pick([60, 120, 300]) }, day: day(when), submitted_on: day(when) });
    }
    // Roughly one in six who start do not finish.
    for (const r of e.responses) e.starts.push({ condition: r.condition, source: r.source, day: r.day, n: 1 });
    for (let i = 0; i < Math.round(n * 0.18); i++) e.starts.push({ condition: pick(d.conditions).id, source: pick(SRC), day: day(Math.floor(rnd() * days)), n: 1 });
  };

  const cards = study('fair-or-not', { title: 'Fair or not? Automated decisions', status: 'live' });
  const deckQ = cards.design.questions[0];
  respond(cards, 412, () => ({ deck: Array.from({ length: deckQ.tasks }, () => {
    const levels = draw(deckQ);
    const u = (levels.who === 'ai' ? 1.3 : levels.who === 'human_ai' ? 0.4 : 0) + (levels.reasons === 'no' ? 0.9 : 0) + (levels.appeal === 'none' ? 1.1 : 0) + (levels.area === 'triage' ? 0.4 : 0) - 1.4;
    return { levels, answer: rnd() < 0.08 ? 'unsure' : rnd() < logit(u) ? 'unfair' : 'fair' };
  }) }));

  const choice = study('who-should-ai-approve', { title: 'Who should the AI approve?', status: 'live', launched_at: daysAgo(18).toISOString() });
  const cq = choice.design.questions[0];
  const util = (p) => (p.history === 'none' ? 1.2 : 0) + ({ low: 0, middle: 0.4, high: 0.7 })[p.income] + ({ permanent: 0.5, freelance: 0.2, seeking: 0 })[p.work] + (p.age === '63' ? -0.25 : 0) + (p.postcode === 'rural' ? -0.1 : 0);
  respond(choice, 318, (_v, i) => ({ choice: Array.from({ length: cq.tasks }, () => { const a = draw(cq), b = draw(cq); return { a, b, choice: rnd() < logit(util(a) - util(b)) ? 'a' : 'b' }; }), comfort: 1 + Math.floor(rnd() * (i % 3 ? 4 : 7)) }), { days: 18 });

  const ab = study('human-in-the-loop', { title: 'Does a human in the loop change trust?', status: 'closed', launched_at: daysAgo(40).toISOString(), closed_at: daysAgo(6).toISOString(),
    results_public: true, results_summary: 'Sample results. People judged the same refusal fairer, and trusted the landlord more, when a person had reviewed the AI’s recommendation. Self-selected sample.', results_published_at: daysAgo(5).toISOString() });
  const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, Math.round(x)));
  const abMake = (v) => {
    const ai = v === 'ai', fair = clamp((ai ? 3.1 : 4.4) + (rnd() - 0.5) * 3.4, 1, 7), appeal = rnd() < (ai ? 0.52 : 0.31) ? 'yes' : rnd() < 0.5 ? 'maybe' : 'no';
    return { fair, trust: clamp((ai ? 38 : 57) + (rnd() - 0.5) * 50, 0, 100), check: rnd() < 0.04 ? 'never' : 'often', appeal, ...(appeal !== 'no' && rnd() < 0.4 ? { why: pick(['Sample text: nobody explained why.', 'Sample text: a machine cannot know my situation.', 'Sample text: I would want a person to look at it.']) } : {}) };
  };
  respond(ab, 400, abMake, { days: 34 });

  // Lab v2: a mixed study (chat story, faces, points, most/least, piles, quick-reaction cards) that went from a soft launch
  // to a full launch with all three announcements, and was amended once during the pilot.
  const wm = study('what-matters', { title: 'What matters when AI decides about you?', status: 'live', phase: 'full', protocol_version: 2, launched_at: daysAgo(14).toISOString(),
    soft_launched_at: daysAgo(14).toISOString(), full_launched_at: daysAgo(11).toISOString(), announce: { email: true, banner: true, news: true },
    amendments: [{ version: 2, reason: 'The pilot showed the points question was unclear; its instruction was reworded.', changed: ['design'], amended_by: 'Mara Keller', at: daysAgo(12).toISOString() }],
    invitation: { status: 'sent', recipients: 1912, failures: 3, created_by: 'Demo Director', created_at: daysAgo(11).toISOString(), finished_at: daysAgo(11).toISOString() } });
  const W = { budget: { review: 31, reasons: 24, appeal: 21, tested: 16, told: 8 }, bw: { equal: 1.3, accuracy: 1.1, explain: 1, human: 0.8, privacy: 0.5, consistency: 0.2, speed: -0.7, cost: -1.1 },
    piles: { shopping: [0.68, 0.24], travel: [0.52, 0.33], jobs: [0.18, 0.42], credit: [0.22, 0.45], welfare: [0.11, 0.33], policing: [0.08, 0.27], health: [0.27, 0.48] } };
  const bwItems = Object.keys(W.bw), shown = Object.fromEntries(bwItems.map((k) => [k, 0]));
  respond(wm, 286, () => {
    const raw = Object.entries(W.budget).map(([k, w]) => [k, Math.max(0, w + (rnd() - 0.5) * 22)]), tot = raw.reduce((a, [, x]) => a + x, 0);
    const budget = Object.fromEntries(raw.map(([k, x]) => [k, Math.round((x / tot) * 20) * 5])); const diff = 100 - Object.values(budget).reduce((a, b) => a + b, 0); budget.review += diff;
    const bw = Array.from({ length: 5 }, () => {
      const set = bwItems.slice().sort((a, b) => shown[a] - shown[b] || rnd() - 0.5).slice(0, 4); set.forEach((k) => shown[k]++);
      const u = set.map((k) => [k, W.bw[k] + (rnd() - 0.5) * 2.2]).sort((a, b) => b[1] - a[1]); return { set, best: u[0][0], worst: u[u.length - 1][0] };
    });
    const piles = Object.fromEntries(Object.entries(W.piles).map(([k, [ok, dep]]) => { const x = rnd(); return [k, x < ok ? 'ok' : x < ok + dep ? 'depends' : 'not_ok']; }));
    const snap = Array.from({ length: 8 }, () => { const levels = { who: pick(['ai', 'human_ai', 'human']), what: pick(['loan', 'job', 'benefit']) };
      const u = (levels.who === 'ai' ? 1.4 : levels.who === 'human_ai' ? 0.3 : -0.4) + (levels.what === 'benefit' ? 0.4 : 0) - 0.3, answer = rnd() < logit(u) ? 'unfair' : 'fair';
      return { levels, answer, ms: Math.round(650 + rnd() * 1500 + (answer === 'unfair' && levels.who === 'ai' ? -150 : levels.who === 'human_ai' ? 500 : 0)) }; });
    return { feel: clamp(1.8 + rnd() * 2.6, 1, 5), budget, bw, piles, snap };
  }, { days: 14, src: ['email', 'email', 'email', 'popup', 'popup', 'news', 'research', 'newsletter', 'app', 'social', 'direct'], pilot: (i) => i < 18, version: (i) => (i < 18 ? 1 : 2) });

  // A study in soft launch: open only by its link, pilot answers kept apart.
  const pilotStudy = study('human-in-the-loop', { title: 'Does an explanation change trust? (pilot round)', slug: 'explanation-pilot', status: 'live', phase: 'soft', created_by: 'Jonas Weber', submitted_by: 'Jonas Weber',
    launched_at: daysAgo(2).toISOString(), soft_launched_at: daysAgo(2).toISOString(), protocol_version: 1 });
  respond(pilotStudy, 12, abMake, { days: 2, src: ['direct'], pilot: () => true });

  const poll = study('quick-poll', { title: 'Should AI screen job applications?', status: 'live', launched_at: daysAgo(9).toISOString() });
  respond(poll, 641, () => ({ vote: rnd() < 0.18 ? 'yes' : rnd() < 0.55 ? 'only_review' : rnd() < 0.82 ? 'no' : 'unsure' }), { days: 9 });

  const survey = study('attitudes-survey', { title: 'Attitudes to automated decisions 2026', status: 'review', approved_by: null, approved_at: null, prereg_hash: null, launched_at: null });
  const draft = study('human-in-the-loop', { title: 'Explanation or not? (draft)', slug: 'explanation-or-not', status: 'draft', created_by: 'Jonas Weber', submitted_by: null, approved_by: null, approved_at: null, prereg_hash: null, launched_at: null });

  const list = [wm, pilotStudy, cards, choice, poll, ab, survey, draft];
  for (const e of list) e.events = [
    { actor: e.created_by, action: 'created', note: null, at: e.created_at },
    ...(e.submitted_by ? [{ actor: e.submitted_by, action: 'submit', note: null, at: daysAgo(32).toISOString() }] : []),
    ...(e.approved_by ? [{ actor: e.approved_by, action: 'approve', note: null, at: e.approved_at }] : []),
    ...(e.soft_launched_at ? [{ actor: e.approved_by, action: 'launch', note: 'Soft launch (pilot): reachable only by its link; not listed or announced. Pilot answers are kept apart.', at: e.soft_launched_at }] : e.launched_at ? [{ actor: e.approved_by, action: 'launch', note: null, at: e.launched_at }] : []),
    ...(e.amendments || []).map((a) => ({ actor: a.amended_by, action: 'amend', note: `Version ${a.version}: ${a.reason}`, at: a.at })),
    ...(e.full_launched_at ? [{ actor: 'Demo Director', action: 'launch', note: 'Full launch. Listed on the Research page; announced by e-mail invitation, pop-up on the website and in the app, item in AI Policy News.', at: e.full_launched_at }] : []),
    ...(e.closed_at ? [{ actor: 'system', action: 'close', note: `Target of ${e.target_n} responses reached`, at: e.closed_at }] : []),
    ...(e.results_public ? [{ actor: 'Mara Keller', action: 'publish-results', note: null, at: e.results_published_at }] : []),
  ].reverse();
  experiments.splice(0, experiments.length, ...list);
}

export const AUDIENCE = 2318;
export async function demoLab({ method, p, seg, q, body, ok, bad, log, experiments, me, uuid, can, workbook, csv }) {
  if (seg[0] !== 'experiments') return null;
  if (!can('experiments')) return bad(403, 'not_allowed');
  const site = 'https://aipolicy.ai';
  if (p === '/experiments/templates') return ok({ items: TEMPLATES.map((t) => ({ key: t.key, name: t.name, format: t.format, blurb: t.blurb, minutes: t.fields.minutes, target_n: t.fields.target_n, questions: t.fields.design.questions.length, versions: t.fields.design.conditions.length })) });
  const week = (e) => e.responses.filter((r) => Date.now() - new Date(r.submitted_on).getTime() < 7 * 864e5).length;
  const starts = (e) => e.starts.reduce((a, s) => a + s.n, 0);
  if (p === '/experiments' && method === 'GET') {
    const order = ['live', 'paused', 'review', 'approved', 'draft', 'closed'];
    return ok({ items: experiments.slice().sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status)).map((e) => ({ id: e.id, slug: e.slug, title: e.title, status: e.status, target_n: e.target_n, minutes: e.minutes, created_by: e.created_by,
      updated_at: e.updated_at, launched_at: e.launched_at, closed_at: e.closed_at, phase: e.phase ?? 'full', protocol_version: e.protocol_version ?? 1, format: normalise(e.design).format, results_public: e.results_public, questions: e.design.questions.length, versions: e.design.conditions.length,
      responses: e.responses.filter((r) => !r.pilot).length, pilot: e.responses.filter((r) => r.pilot).length, flagged: e.responses.filter((r) => r.quality.length && !r.pilot).length, starts: starts(e), last7: week(e) })) });
  }
  if (p === '/experiments' && method === 'POST') {
    const t = TEMPLATES.find((x) => x.key === body.template), f = t?.fields;
    const e = { id: uuid(), slug: body.title.toLowerCase().replace(/[^a-z0-9]+/g, '-'), title: body.title, status: 'draft', summary: f?.summary ?? '', question: f?.question ?? '', hypotheses: f?.hypotheses ?? '', analysis_plan: f?.analysis_plan ?? '',
      target_n: f?.target_n ?? 300, minutes: f?.minutes ?? 5, jurisdictions: [], consent_text: f?.consent_text ?? '', thanks_text: f?.thanks_text ?? '',
      design: f ? JSON.parse(JSON.stringify(f.design)) : { format: body.format ?? 'survey', settings: { profile: false, showResults: true }, conditions: [{ id: 'a', name: 'Version A', intro: '' }], questions: [] },
      created_by: me.name, created_at: new Date().toISOString(), updated_at: new Date().toISOString(), submitted_by: null, approved_by: null, approved_at: null, prereg_hash: null, launched_at: null, closed_at: null,
      results_public: false, results_summary: '', results_published_at: null, preview_key: null, responses: [], starts: [], events: [{ actor: me.name, action: 'created', note: null, at: new Date().toISOString() }] };
    experiments.unshift(e); log('created an experiment', e.title);
    return ok({ id: e.id }, 201);
  }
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
  if (method === 'GET' && !seg[2]) return null; // handled by the generic demo (with the extras below added there)
  switch (seg[2]) {
    case 'launch': {
      if (e.status === 'paused') { e.status = 'live'; event('launch', 'Resumed'); return ok({ ok: true }); }
      if (e.status !== 'approved') return bad(409, 'wrong_status');
      if (body?.mode === 'soft') { Object.assign(e, { status: 'live', phase: 'soft', launched_at: now(), soft_launched_at: now() }); event('launch', 'Soft launch (pilot): reachable only by its link; not listed or announced. Pilot answers are kept apart.'); log('soft-launched an experiment', e.title); }
      else { goFull(body?.announce ?? { email: false, banner: false, news: false }); log('launched an experiment', e.title); }
      return ok({ ok: true });
    }
    case 'go-full': {
      if (e.status !== 'live' || e.phase !== 'soft') return bad(409, 'wrong_status');
      if (e.amendments?.at(-1)?.amended_by === me.name) return bad(403, 'second_person_required');
      if (body?.pilot === 'discard') { const n = e.responses.filter((r) => r.pilot).length; e.responses = e.responses.filter((r) => !r.pilot); event('pilot-discarded', `${n} pilot answers deleted before the full launch`); }
      goFull(body?.announce ?? { email: false, banner: false, news: false }); log('moved an experiment from soft to full launch', e.title);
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
      return ok({ target: e.target_n, completed: e.responses.filter((r) => !r.pilot).length, pilot: e.responses.filter((r) => r.pilot).length, phase: e.phase ?? 'full', started: starts(e), quotaPerVersion: d.settings.quotaPerVersion ?? null,
        versions: d.conditions.map((v) => ({ id: v.id, name: v.name, started: sum(e.starts.filter((s) => s.condition === v.id)), completed: e.responses.filter((r) => r.condition === v.id).length })),
        sources: srcs.map((s) => ({ source: s, started: sum(e.starts.filter((x) => x.source === s)), completed: e.responses.filter((r) => r.source === s).length })),
        quality: { flagged: e.responses.filter((r) => r.quality.length).length, ...Object.fromEntries(['speeder', 'straightline', 'failed_check'].map((f) => [f, e.responses.filter((r) => r.quality.includes(f)).length])) },
        channels: { web: e.responses.filter((r) => r.meta.channel !== 'app').length, app: e.responses.filter((r) => r.meta.channel === 'app').length },
        daily: Object.entries(days).sort().map(([day, x]) => ({ day, ...x })), pace: { last7, perDay: Math.round((last7 / 7) * 10) / 10, daysToTarget: last7 && remaining && e.status === 'live' ? Math.ceil(remaining / (last7 / 7)) : null } });
    }
    case 'results': {
      const rows = e.responses.filter((r) => (q.pilot === '1' || !r.pilot) && (!q.version || String(r.protocol_version ?? 1) === q.version));
      const a = analyse(d, rows, { clean: q.clean === '1', by: q.by || undefined });
      const daily = {}; for (const r of rows) daily[r.day] = (daily[r.day] ?? 0) + 1;
      return ok({ ...a, findings: keyFindings(a), target: e.target_n, format: d.format, profile: d.settings.profile, daily: Object.entries(daily).sort().map(([day, n]) => ({ day, n })),
        pilot: { included: q.pilot === '1', count: e.responses.filter((r) => r.pilot).length }, protocolVersions: [...new Set(e.responses.map((r) => r.protocol_version ?? 1))].sort(), protocolVersion: e.protocol_version ?? 1 });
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
        seconds: r.meta.durationBucketSec, quality: r.quality, profile: Object.fromEntries(PROFILE.map((pq) => [pq.id, r.answers[pq.id] ? label(pq, r.answers[pq.id]) : null])) })) });
    }
    case 'share': {
      if (seg[3] === 'preview') { e.preview_key = method === 'DELETE' ? null : Math.random().toString(36).slice(2, 14) + Math.random().toString(36).slice(2, 14); log(method === 'DELETE' ? 'switched off a preview link' : 'created a preview link for an experiment', e.title); }
      return ok({ previewUrl: e.preview_key ? `${site}/experiments/preview/?k=${e.preview_key}` : null, publicUrl: `${site}/experiments/?s=${e.slug}`, protocolUrl: e.prereg_hash ? `${site}/experiments/protocol/?s=${e.slug}` : null,
        resultsUrl: e.results_public ? `${site}/experiments/results/?s=${e.slug}` : null,
        links: [['email', 'Study invitation e-mail'], ['newsletter', 'Weekly Newsletter'], ['app', 'aipolicy app'], ['social', 'Social media'], ['partner', 'Partner organisation'], ['press', 'Press and media'], ['qr', 'Printed QR code']].map(([s, l]) => ({ source: s, label: l, url: `${site}/experiments/?s=${e.slug}&src=${s}` })) });
    }
    case 'publish-results':
      if (e.status !== 'closed') return bad(409, 'wrong_status');
      if (!body?.summary || body.summary.length < 20) return bad(400, 'invalid');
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
