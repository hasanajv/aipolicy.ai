// Experiment designs: what a study shows to respondents, and how answers are checked.
//
// FORMATS (how the study feels to a respondent; all share one engine):
//   survey      questions only                       experiment  random versions (scenarios) + questions
//   conjoint    "which of two?" choice game          cards       "Fair or not?" card game (rapid judgments)
//   poll        one or two quick questions, results shown at once                mixed  any combination
//
// A study has one or more *versions* (conditions). Each respondent is randomly assigned one version, sees its
// introduction, then the questions (a question can be limited to some versions, or shown only if an earlier
// answer matches: `showIf`). Question types:
//   single · multi · scale (1–11) · slider (0–100) · ranking · matrix (statements × scale) · text · longtext
//   info     a screen of text, no answer
//   conjoint repeated choices between two profiles whose attributes are drawn at random
//   cards    a deck of short scenario cards (random attribute levels), each judged with the same options;
//            `timed` records how fast each card is answered (snap judgments)
//   allocation  share a budget of points (e.g. 100) between options
//   maxdiff  best–worst: in each set of items pick the most and the least important (sets drawn at random)
//   sort     put each item into one of several piles (e.g. acceptable / it depends / unacceptable)
//   story    a scenario told as a chat or a sequence of messages, no answer
// Rating scales can be shown as numbers, faces or stars (`style`); this changes the look, not the data.
// Random draws (conjoint profiles, cards) come from a seed signed into the respondent's token, so the server can
// rebuild exactly what was shown and stores it with the answer.
//
// OPTIONAL CORE PROFILE: the same four questions (age band, gender, region, education) at the end of any study,
// with fixed codes, so every study can be broken down and compared in the same way. Stored under the reserved
// question ids p_age, p_gender, p_region, p_education.
import crypto from 'node:crypto';
import { z } from 'zod';

const id = z.string().regex(/^[a-z0-9][a-z0-9_-]{0,23}$/, 'lowercase letters, digits, - or _');
/** Pictograms a question or an answer card can carry. Presentation only: simple line drawings, never part of the data. */
export const ICONS = ['case', 'person', 'organisation', 'shared', 'rules', 'priority', 'time', 'signoff', 'document', 'scale', 'chart', 'people'] as const;
const icon = z.enum(ICONS);
// `icon` and `separate` change how an answer option looks (a pictogram; set apart from an ordered track, e.g. "Prefer not to answer"), not what is stored.
const option = z.object({ code: id, label: z.string().trim().min(1).max(200), icon: icon.optional(), separate: z.boolean().optional() }).strict();
const attribute = z.object({ code: id, label: z.string().trim().min(1).max(80), levels: z.array(option).min(2).max(8) }).strict();

export const FORMATS = ['survey', 'experiment', 'conjoint', 'cards', 'poll', 'mixed'] as const;
export const TYPES = ['single', 'multi', 'scale', 'slider', 'ranking', 'matrix', 'text', 'longtext', 'info', 'conjoint', 'cards', 'allocation', 'maxdiff', 'sort', 'story', 'inbox'] as const;

// ---- inbox (case review): a bank of case templates and a set of profiles; each respondent reviews every case once, in a
// random order, each with a different profile (assigned without replacement). A case has a ground truth. In some
// versions a decision-support box shows a recommendation that is correct for some cases and deliberately wrong for the
// others (how many, and balanced over which profile attribute, is part of the design). Under every case: a decision, a
// certainty rating, a mandatory written reason and — where the box is shown — a rating of it. Everything is drawn from
// the respondent's seed and rebuilt by the server; the browser never receives the ground truth or which
// recommendations are wrong. Placeholders in a case text: [NAME] and [STATUS] (the profile's status phrase).
const bullets = z.array(z.string().trim().min(1).max(400)).min(1).max(4);
const inboxCase = z.object({ code: id, label: z.string().trim().max(120).optional(), subject: z.string().trim().min(1).max(200), body: z.string().trim().min(1).max(3000),
  truth: z.enum(['approve', 'deny']), confidence: z.number().int().min(1).max(100).optional(),
  rationale: z.object({ correct: bullets, incorrect: bullets }).strict().optional(), sent: z.string().trim().max(40).optional() }).strict();
const inboxProfile = z.object({ code: id, name: z.string().trim().min(1).max(80), origin: id, gender: id, status: z.string().trim().min(1).max(200), email: z.string().trim().max(120).optional() }).strict();
const inboxSpec = z.object({
  cases: z.array(inboxCase).min(2).max(12), profiles: z.array(inboxProfile).min(2).max(12),
  decision: z.object({ prompt: z.string().trim().min(1).max(600), approve: z.string().trim().min(1).max(80), deny: z.string().trim().min(1).max(80) }).strict(),
  certainty: z.object({ prompt: z.string().trim().min(1).max(600), min: z.number().int().min(0).max(1), max: z.number().int().min(3).max(11), minLabel: z.string().trim().max(60), maxLabel: z.string().trim().max(60) }).strict(),
  reason: z.object({ prompt: z.string().trim().min(1).max(600), minLength: z.number().int().min(0).max(500), tooShort: z.string().trim().max(200).optional() }).strict(),
  // Decision support: which versions see it, and how ("badge" = recommendation and confidence only; "rationale" = plus the case's bullets).
  support: z.object({
    versions: z.record(id, z.enum(['badge', 'rationale'])),
    title: z.string().trim().min(1).max(120), approve: z.string().trim().min(1).max(80), deny: z.string().trim().min(1).max(80), confidence: z.string().trim().min(1).max(80),
    badgeNote: z.string().trim().max(200).optional(),
    incorrect: z.number().int().min(0).max(12), stratifyBy: z.enum(['origin', 'gender']).optional(),
    helpful: z.object({ prompt: z.string().trim().min(1).max(600), options: z.array(option).min(2).max(8) }).strict().optional(),
  }).strict().optional(),
  draftNote: z.string().trim().max(600).optional(),          // for the team only: which parts were drafted and still need approval (shown in the admin, never to respondents)
  times: z.array(z.string().trim().max(20)).max(12).optional(),   // the time shown on each e-mail, by position in the inbox (not by case)
  finalNote: z.string().trim().max(400).optional(),          // told before the first case: a submitted decision cannot be changed
  from: z.string().trim().max(60).optional(), subjectLabel: z.string().trim().max(60).optional(), caseOf: z.string().trim().max(60).optional(), submit: z.string().trim().max(60).optional(),
  // The AI-only benchmark: the same cases sent to language models with these exact prompts ({vignette_subject}, {vignette_body}).
  benchmark: z.object({ system: z.string().min(1).max(4000), user: z.string().min(1).max(2000) }).strict().optional(),
}).strict();
export type InboxSpec = z.infer<typeof inboxSpec>;

export const questionSchema = z.object({
  id,
  type: z.enum(TYPES),
  prompt: z.string().trim().min(1).max(600),
  help: z.string().trim().max(600).optional().default(''),
  required: z.boolean().default(true),
  options: z.array(option).max(15).optional(),
  randomize: z.boolean().optional().default(false),
  scale: z.object({ min: z.number().int().min(0).max(1), max: z.number().int().min(3).max(100), minLabel: z.string().trim().max(60).default(''), maxLabel: z.string().trim().max(60).default('') }).strict().optional(),
  statements: z.array(option).max(12).optional(),            // matrix rows
  attributes: z.array(attribute).max(8).optional(),          // conjoint / cards
  tasks: z.number().int().min(1).max(20).optional(),         // conjoint: choices · cards: cards in the deck · maxdiff: sets
  setSize: z.number().int().min(3).max(6).optional(),        // maxdiff: items per set
  total: z.number().int().min(10).max(1000).optional(),      // allocation: points to share
  buckets: z.array(option).max(6).optional(),                // sort: the piles
  messages: z.array(z.object({ from: z.enum(['org', 'person', 'note']), text: z.string().trim().min(1).max(600) }).strict()).max(20).optional(),   // story
  style: z.enum(['numbers', 'faces', 'stars']).optional(),   // scale look
  timed: z.boolean().optional(),                             // cards: record answer times
  showIf: z.object({ question: id, codes: z.array(id).max(15).optional(), min: z.number().optional(), max: z.number().optional() }).strict().optional(),
  check: z.object({ expect: id }).strict().optional(),       // attention check: the expected option code
  conditions: z.array(id).max(6).optional().default([]),     // empty = every version
  // --- presentation and bookkeeping (none of these change what is asked or stored)
  label: z.string().trim().max(80).optional(),               // internal name for the codebook; never shown to respondents
  section: z.string().trim().max(40).optional(),             // part of the study this belongs to; drives the progress indicator
  display: z.enum(['list', 'track', 'cards']).optional(),    // single / multi: plain list, positions on a labelled track, or cards
  icon: icon.optional(),                                     // a pictogram beside the question
  caseCard: z.boolean().optional(),                          // show the sentences before the final question as a "case" card
  inbox: inboxSpec.optional(),                               // inbox: the case-review task
  // Screening gate: if the answer is one of these codes the study ends politely (counted by `reason`; nothing else is kept).
  gate: z.object({ codes: z.array(id).min(1).max(15), reason: id }).strict().optional(),
  // --- choice game
  profileLabels: z.object({ a: z.string().trim().min(1).max(30), b: z.string().trim().min(1).max(30) }).strict().optional(),   // e.g. Tool A / Tool B
  randomizeAttributes: z.boolean().optional(),               // attribute order drawn once per respondent, the same in all their tasks
}).strict().superRefine((q, ctx) => {
  const need = (cond: boolean, message: string, path: string) => { if (!cond) ctx.addIssue({ code: 'custom', message, path: [path] }); };
  if (q.id.startsWith('p_')) ctx.addIssue({ code: 'custom', message: 'ids starting with p_ are reserved for the core profile', path: ['id'] });
  if (['single', 'multi', 'ranking', 'cards', 'allocation', 'maxdiff', 'sort'].includes(q.type)) need(!!q.options && q.options.length >= 2, 'needs at least two options', 'options');
  if (q.type === 'allocation') need(!!q.total, 'needs a number of points to share', 'total');
  if (q.type === 'maxdiff') {
    need(!!q.options && q.options.length >= 4, 'needs at least four items', 'options');
    need(!!q.tasks && !!q.setSize && (!q.options || q.setSize < q.options.length), 'needs a number of sets and a set size smaller than the number of items', 'setSize');
  }
  if (q.type === 'sort') { need(!!q.buckets && q.buckets.length >= 2, 'needs at least two piles', 'buckets'); if (q.buckets) need(new Set(q.buckets.map((b) => b.code)).size === q.buckets.length, 'pile codes must be unique', 'buckets'); }
  if (q.type === 'story') need(!!q.messages && q.messages.length >= 1, 'needs at least one message', 'messages');
  if (q.style) need(q.type === 'scale' && !!q.scale && q.scale.max - q.scale.min <= 9, 'faces and stars need a scale of up to 10 points', 'style');
  if (q.options) need(new Set(q.options.map((o) => o.code)).size === q.options.length, 'option codes must be unique', 'options');
  if (q.type === 'scale') need(!!q.scale && q.scale.max <= 11, 'needs a scale up to 11 points', 'scale');
  if (q.type === 'slider') need(!!q.scale, 'needs a range, e.g. 0–100', 'scale');
  if (q.type === 'matrix') { need(!!q.scale && q.scale.max <= 11, 'needs a scale up to 11 points', 'scale'); need(!!q.statements && q.statements.length >= 2, 'needs at least two statements', 'statements'); }
  if (q.type === 'conjoint' || q.type === 'cards') {
    need(!!q.attributes && q.attributes.length >= (q.type === 'conjoint' ? 2 : 1), q.type === 'conjoint' ? 'needs at least two attributes' : 'needs at least one attribute', 'attributes');
    need(!!q.tasks, q.type === 'conjoint' ? 'needs a number of choices' : 'needs a number of cards', 'tasks');
    if (q.attributes) need(new Set(q.attributes.map((a) => a.code)).size === q.attributes.length, 'attribute codes must be unique', 'attributes');
  }
  if (q.display) need(q.type === 'single' || q.type === 'multi', 'a look can only be chosen for one-choice and several-choices questions', 'display');
  if (q.display === 'track') need(q.type === 'single', 'a track needs a one-choice question', 'display');
  if (q.profileLabels || q.randomizeAttributes) need(q.type === 'conjoint', 'only for a choice game', q.profileLabels ? 'profileLabels' : 'randomizeAttributes');
  if (q.gate) need(q.type === 'single' && q.gate.codes.every((c) => q.options?.some((o) => o.code === c)), 'a screening gate needs a one-choice question and its own option codes', 'gate');
  if (q.type === 'inbox') {
    const x = q.inbox;
    need(!!x, 'needs cases, profiles and outcome questions', 'inbox');
    if (x) {
      need(new Set(x.cases.map((c) => c.code)).size === x.cases.length && new Set(x.profiles.map((c) => c.code)).size === x.profiles.length, 'case and profile codes must be unique', 'inbox');
      need(x.profiles.length >= x.cases.length, 'needs at least as many profiles as cases (each case gets a different profile)', 'inbox');
      for (const c of x.cases) need(c.body.includes('[NAME]'), `case "${c.code}" must contain [NAME]`, 'inbox');
      if (x.support) {
        need(x.support.incorrect <= x.cases.length, 'more wrong recommendations than cases', 'inbox');
        need(x.cases.every((c) => c.confidence !== undefined), 'every case needs a confidence value for the decision-support box', 'inbox');
        if (Object.values(x.support.versions).includes('rationale')) need(x.cases.every((c) => !!c.rationale), 'every case needs rationale bullets (correct and incorrect)', 'inbox');
        if (x.support.stratifyBy && x.profiles.length === x.cases.length) {
          const groups = new Map<string, number>(); for (const pr of x.profiles) groups.set(pr[x.support.stratifyBy], (groups.get(pr[x.support.stratifyBy]) ?? 0) + 1);
          const per = x.support.incorrect / groups.size;
          need(Number.isInteger(per) && [...groups.values()].every((n) => n >= per), 'the wrong recommendations cannot be spread evenly over the groups', 'inbox');
        }
      }
    }
  }
  if (q.check) need(q.type === 'single' && !!q.options?.some((o) => o.code === q.check!.expect), 'an attention check needs a single-choice question and one of its codes', 'check');
});

export const settingsSchema = z.object({
  profile: z.boolean().default(false),          // add the core profile questions at the end
  showResults: z.boolean().default(true),       // after answering, show how others answered (once enough have)
  quotaPerVersion: z.number().int().min(10).max(100_000).optional(),
  // true: until the study is closed, the public pre-registration page shows only that a plan was fixed (and its fingerprint),
  // not the question, hypotheses, plan or versions — for studies where knowing them would change how people answer.
  embargo: z.boolean().optional(),
  // An explicit consent choice: two buttons with the study's own wording. Declining ends the study; only a count is kept.
  // `checkLabel`: a box the respondent must tick before the agree button works. Without `declineLabel` there is no refusal button.
  consent: z.object({ agreeLabel: z.string().trim().min(1).max(120), declineLabel: z.string().trim().min(1).max(120).optional(), declineMessage: z.string().trim().min(1).max(600).optional(), checkLabel: z.string().trim().min(1).max(400).optional() }).strict().optional(),
  autoClose: z.boolean().optional(),
  allocation: z.enum(['balanced', 'simple']).optional(), // versions: 'balanced' (fewest answers first, default) or 'simple' (equal probability, independent draws)
  gates: z.boolean().optional(),                 // false: screening gates are switched off (everyone continues)
  ineligible: z.string().trim().max(800).optional(),   // the message on the polite end screen after a screening gate             // false: do NOT close when the target is reached (a target of "at least N")
  markOptional: z.boolean().optional(),          // false: do not add "(optional)" after questions that may be skipped
  breakdowns: z.array(id).max(4).optional(),     // one-choice questions whose answers the fieldwork page counts (e.g. country, sector)
}).strict();

export const designSchema = z.object({
  format: z.enum(FORMATS).default('survey'),
  settings: settingsSchema.default({ profile: false, showResults: true }),
  // `consent`: this version's own consent / briefing text (otherwise the study's). `label`: its short name in data files, e.g. "3A".
  conditions: z.array(z.object({ id, name: z.string().trim().min(1).max(80), intro: z.string().trim().max(3000).default(''), consent: z.string().trim().max(4000).optional(), label: z.string().trim().max(12).optional() }).strict()).min(1).max(6),
  questions: z.array(questionSchema).max(40),
}).strict().superRefine((d, ctx) => {
  const cids = new Set(d.conditions.map((c) => c.id));
  if (cids.size !== d.conditions.length) ctx.addIssue({ code: 'custom', message: 'version ids must be unique', path: ['conditions'] });
  if (new Set(d.questions.map((q) => q.id)).size !== d.questions.length) ctx.addIssue({ code: 'custom', message: 'question ids must be unique', path: ['questions'] });
  d.questions.forEach((q, i) => {
    q.conditions.forEach((c) => { if (!cids.has(c)) ctx.addIssue({ code: 'custom', message: `unknown version "${c}"`, path: ['questions', i, 'conditions'] }); });
    for (const v of Object.keys(q.inbox?.support?.versions ?? {})) if (!cids.has(v)) ctx.addIssue({ code: 'custom', message: `decision support refers to an unknown version "${v}"`, path: ['questions', i, 'inbox'] });
    if (q.showIf) {
      const j = d.questions.findIndex((x) => x.id === q.showIf!.question);
      if (j < 0 || j >= i) ctx.addIssue({ code: 'custom', message: 'show-if must refer to an earlier question', path: ['questions', i, 'showIf'] });
    }
  });
  for (const b of d.settings.breakdowns ?? []) if (!d.questions.some((q) => q.id === b && q.type === 'single')) ctx.addIssue({ code: 'custom', message: `fieldwork breakdown "${b}" must be a one-choice question`, path: ['settings', 'breakdowns'] });
});
export type Design = z.infer<typeof designSchema>;
export type Question = Design['questions'][number];

export { normalise, PROFILE } from './profile.js';
import { normalise, PROFILE } from './profile.js';

/** Every question a version shows, in order, including the core profile when it is switched on. */
export const questionsFor = (raw: Design, condition: string) => {
  const d = normalise(raw);
  return [...d.questions.filter((q) => !q.conditions.length || q.conditions.includes(condition)), ...(d.settings.profile ? PROFILE : [])];
};

// ---------------------------------------------------------------- random draws (seeded)
function rng(seed: string) {
  let h = crypto.createHash('sha256').update(seed).digest().readUInt32LE(0);
  return () => { h |= 0; h = (h + 0x6d2b79f5) | 0; let t = Math.imul(h ^ (h >>> 15), 1 | h); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
type Profile = Record<string, string>;
const draw = (q: Question, r: () => number): Profile => Object.fromEntries(q.attributes!.map((a) => [a.code, a.levels[Math.floor(r() * a.levels.length)]!.code]));

/** The order in which one respondent sees a choice game's attributes: drawn once from their seed and the same in
 *  every task (so order effects average out across respondents without confusing anyone within the study). */
export function attributeOrder(q: Question, seed: string): string[] {
  const codes = q.attributes!.map((a) => a.code);
  if (!q.randomizeAttributes) return codes;
  const r = rng(`${seed}|${q.id}|attribute-order`);          // its own stream: the level draws are not affected
  for (let i = codes.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [codes[i], codes[j]] = [codes[j]!, codes[i]!]; }
  return codes;
}

/** The conjoint tasks or the card deck one respondent sees, rebuilt from their seed.
 *  Choice game: every level of every attribute is drawn independently and with equal probability for each profile.
 *  One documented rule: if the two profiles of a task come out identical in every attribute, profile B is drawn
 *  again (an identical pair carries no information). Each level still appears with equal probability. */
export function generate(q: Question, seed: string): { a: Profile; b: Profile }[] | Profile[] | string[][] {
  const r = rng(`${seed}|${q.id}`);
  if (q.type === 'maxdiff') {
    // Balanced as far as possible: items that have appeared least are drawn first.
    const codes = q.options!.map((o) => o.code), seen = new Map(codes.map((c) => [c, 0]));
    return Array.from({ length: q.tasks! }, () => {
      const order = codes.slice().sort((x, y) => seen.get(x)! - seen.get(y)! || r() - 0.5);
      const set = order.slice(0, q.setSize!); set.forEach((c) => seen.set(c, seen.get(c)! + 1));
      return set.sort(() => r() - 0.5);
    });
  }
  if (q.type === 'conjoint') return Array.from({ length: q.tasks! }, () => {
    const a = draw(q, r); let b = draw(q, r);
    for (let i = 0; i < 20 && JSON.stringify(a) === JSON.stringify(b); i++) b = draw(q, r);   // two identical profiles say nothing
    return { a, b };
  });
  const seen = new Set<string>(), deck: Profile[] = [];
  for (let i = 0; deck.length < q.tasks! && i < q.tasks! * 20; i++) { const p = draw(q, r); const k = JSON.stringify(p); if (!seen.has(k) || i > q.tasks! * 10) { seen.add(k); deck.push(p); } }
  return deck;
}

// ---------------------------------------------------------------- inbox: who sees which case, with which profile and which recommendation
export interface InboxItem { pos: number; case: string; profile: string; truth: 'approve' | 'deny'; aiCorrect: boolean; recommendation: 'approve' | 'deny' }
/** One respondent's inbox, rebuilt from their seed: the order of the cases, the profile of each (without replacement) and —
 *  latent in every version — which recommendations are correct. With `stratifyBy`, the wrong ones are spread evenly over that
 *  profile attribute (e.g. one wrong and one correct per origin). */
export function generateInbox(q: Question, seed: string): InboxItem[] {
  const x = q.inbox!, r = rng(`${seed}|${q.id}|inbox`);
  const mix = <T>(a: T[]) => { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [b[i], b[j]] = [b[j]!, b[i]!]; } return b; };
  const cases = mix(x.cases), profiles = mix(x.profiles).slice(0, cases.length);
  const wrong = new Set<number>(), want = x.support?.incorrect ?? 0, by = x.support?.stratifyBy;
  if (by) {
    const groups = new Map<string, number[]>(); profiles.forEach((p, i) => { const g = groups.get(p[by]); if (g) g.push(i); else groups.set(p[by], [i]); });
    const per = Math.floor(want / groups.size);
    for (const idx of [...groups.keys()].sort().map((k) => groups.get(k)!)) for (const i of mix(idx).slice(0, per)) wrong.add(i);
  }
  for (const i of mix(cases.map((_, k) => k))) { if (wrong.size >= want) break; wrong.add(i); }
  const flip = (t: 'approve' | 'deny') => (t === 'approve' ? 'deny' : 'approve');
  return cases.map((c, i) => ({ pos: i + 1, case: c.code, profile: profiles[i]!.code, truth: c.truth, aiCorrect: !wrong.has(i), recommendation: wrong.has(i) ? flip(c.truth) : c.truth }));
}
/** A case as an e-mail from a profile: the placeholders filled in. */
export const renderCase = (c: { subject: string; body: string }, p: { name: string; status: string }) => ({ subject: c.subject, body: c.body.split('[NAME]').join(p.name).split('[STATUS]').join(p.status) });
/** What the respondent's screen gets for an inbox in one version: the e-mails in order and, where that version has it, the
 *  recommendation as displayed. Never the ground truth, the case codes or which recommendations are wrong. */
function presentInbox(q: Question, seed: string, condition: string) {
  const x = q.inbox!, mode = x.support?.versions[condition];
  const items = generateInbox(q, seed).map((it, i) => {
    const c = x.cases.find((k) => k.code === it.case)!, p = x.profiles.find((k) => k.code === it.profile)!;
    return { ...renderCase(c, p), from: { name: p.name, email: p.email ?? null }, sent: x.times?.[i] ?? c.sent ?? null,
      ...(mode ? { support: { recommendation: it.recommendation === 'approve' ? x.support!.approve : x.support!.deny, confidence: c.confidence, ...(mode === 'rationale' ? { bullets: it.aiCorrect ? c.rationale!.correct : c.rationale!.incorrect } : {}) } } : {}) };
  });
  return { items, decision: x.decision, certainty: x.certainty, reason: x.reason, finalNote: x.finalNote, labels: { from: x.from, subject: x.subjectLabel, caseOf: x.caseOf, submit: x.submit },
    ...(mode ? { support: { mode, title: x.support!.title, confidence: x.support!.confidence, ...(mode === 'badge' && x.support!.badgeNote ? { note: x.support!.badgeNote } : {}), helpful: x.support!.helpful } } : {}) };
}

/** What the respondent's screen needs for one question (labels in place of codes for drawn profiles). `condition` matters
 *  only for formats whose content depends on the version (inbox). */
export function present(q: Question, seed: string, shuffle: <T>(a: T[]) => T[], condition = '') {
  const base = { id: q.id, type: q.type, prompt: q.prompt, help: q.help, required: q.required, scale: q.scale, statements: q.statements, showIf: q.showIf,
    section: q.section, display: q.display, icon: q.icon, caseCard: q.caseCard, gate: q.gate };
  if (q.type === 'inbox') return { ...base, inbox: presentInbox(q, seed, condition) };
  const options = q.options ? (q.randomize && q.type !== 'ranking' ? shuffle(q.options) : q.type === 'ranking' ? shuffle(q.options) : q.options) : undefined;
  if (q.type === 'maxdiff') {
    const lab = (c: string) => q.options!.find((o) => o.code === c)!;
    return { ...base, options: q.options, sets: (generate(q, seed) as string[][]).map((set) => set.map(lab)) };
  }
  if (q.type === 'allocation') return { ...base, options, total: q.total };
  if (q.type === 'sort') return { ...base, options: shuffle(q.options!), buckets: q.buckets };
  if (q.type === 'story') return { ...base, messages: q.messages };
  if (q.type === 'scale') return { ...base, options, style: q.style ?? 'numbers' };
  if (q.type !== 'conjoint' && q.type !== 'cards') return { ...base, options };
  const shown = q.type === 'conjoint' ? attributeOrder(q, seed).map((c) => q.attributes!.find((a) => a.code === c)!) : q.attributes!;
  const lab = (p: Profile) => shown.map((a) => ({ attribute: a.label, level: a.levels.find((l) => l.code === p[a.code])!.label }));
  const g = generate(q, seed);
  return { ...base, options: q.options, timed: !!q.timed, profileLabels: q.profileLabels, tasks: q.type === 'conjoint' ? (g as { a: Profile; b: Profile }[]).map((t) => ({ a: lab(t.a), b: lab(t.b) })) : (g as Profile[]).map(lab) };
}

// ---------------------------------------------------------------- checking answers
export interface InboxAnswer { pos: number; case: string; truth: 'approve' | 'deny'; profile: string; name: string; origin: string; gender: string;
  ai: { mode: 'badge' | 'rationale'; recommendation: 'approve' | 'deny'; correct: boolean; confidence: number | null } | null;
  decision: 'approve' | 'deny'; correct: boolean; followedAi: boolean | null; certainty: number; reason: string; helpful: string | null; clientMs: number | null; serverMs: number | null }
type Answer = InboxAnswer[] | string | string[] | number | Record<string, number> | Record<string, string> | { a: Profile; b: Profile; choice: string; order?: string[]; ms?: number }[] | { levels: Profile; answer: string; ms?: number }[] | { set: string[]; best: string; worst: string }[];

const visible = (q: Question, out: Record<string, unknown>) => {
  if (!q.showIf) return true;
  const v = out[q.showIf.question];
  if (v === undefined) return false;
  if (q.showIf.codes) return [v].flat().some((x) => q.showIf!.codes!.includes(String(x)));
  const n = Number(v);
  return (q.showIf.min === undefined || n >= q.showIf.min) && (q.showIf.max === undefined || n <= q.showIf.max);
};

/** Checks a respondent's answers against what their version showed. Returns cleaned answers and quality flags. */
export function checkAnswers(raw: Design, condition: string, input0: unknown, seed = '', opts: { gates?: boolean; timing?: Record<string, number> } = {}): { ok: true; answers: Record<string, Answer>; flags: string[] } | { ok: false; error: string } {
  if (!input0 || typeof input0 !== 'object' || Array.isArray(input0)) return { ok: false, error: 'answers' };
  const input = input0 as Record<string, unknown>;
  const qs = questionsFor(raw, condition);
  const gatesOn = normalise(raw).settings.gates !== false;
  const allowed = new Set(qs.map((q) => q.id));
  for (const k of Object.keys(input)) if (!allowed.has(k) && !(k.endsWith('__ms') && qs.some((q) => (q.timed || q.type === 'conjoint') && `${q.id}__ms` === k))) return { ok: false, error: `unknown:${k}` };
  const out: Record<string, Answer> = {};
  const flags = new Set<string>();
  for (const q of qs) {
    if (q.type === 'info' || q.type === 'story') { if (input[q.id] !== undefined) return { ok: false, error: `invalid:${q.id}` }; continue; }
    if (!visible(q, out)) continue;                      // hidden by show-if: any answer sent is ignored
    const v = input[q.id];
    const empty = v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length) || (typeof v === 'object' && !Array.isArray(v) && v !== null && !Object.keys(v).length);
    if (empty) { if (q.required) return { ok: false, error: `required:${q.id}` }; continue; }
    const codes = new Set((q.options ?? []).map((o) => o.code));
    const bad = () => ({ ok: false as const, error: `invalid:${q.id}` });
    switch (q.type) {
      case 'single': if (typeof v !== 'string' || !codes.has(v)) return bad(); out[q.id] = v; if (q.check && v !== q.check.expect) flags.add('failed_check');
        // A screening gate ends the study: such an answer set is never accepted as a completed response.
        if (q.gate && gatesOn && opts.gates !== false && q.gate.codes.includes(v)) return { ok: false, error: `screened_out:${q.gate.reason}` };
        break;
      case 'inbox': {
        const x = q.inbox!, items = generateInbox(q, seed), mode = x.support?.versions[condition];
        if (!Array.isArray(v) || v.length !== items.length) return bad();
        const hcodes = new Set((x.support?.helpful?.options ?? []).map((o) => o.code));
        const rows: InboxAnswer[] = [];
        for (const [i, it] of items.entries()) {
          const a = v[i] as Record<string, unknown> | null;
          if (!a || typeof a !== 'object' || Array.isArray(a) || Object.keys(a).some((k) => !['decision', 'certainty', 'reason', 'helpful', 'ms'].includes(k))) return bad();
          if (a.decision !== 'approve' && a.decision !== 'deny') return bad();
          if (typeof a.certainty !== 'number' || !Number.isInteger(a.certainty) || a.certainty < x.certainty.min || a.certainty > x.certainty.max) return bad();
          if (typeof a.reason !== 'string' || a.reason.length > 2000) return bad();
          if (a.reason.trim().length < x.reason.minLength) return { ok: false, error: `too_short:${q.id}` };
          // The rating of the decision support exists only where the box was shown: required there, refused elsewhere.
          if (mode && x.support!.helpful) { if (typeof a.helpful !== 'string' || !hcodes.has(a.helpful)) return bad(); } else if (a.helpful !== undefined && a.helpful !== null) return bad();
          if (a.ms !== undefined && (typeof a.ms !== 'number' || !Number.isFinite(a.ms) || a.ms < 0)) return bad();
          const c = x.cases.find((k) => k.code === it.case)!, p = x.profiles.find((k) => k.code === it.profile)!;
          const serverMs = opts.timing?.[`${q.id}#${it.pos}`] ?? null, clientMs = a.ms === undefined ? null : Math.min(3_600_000, Math.round(a.ms as number));
          rows.push({ pos: it.pos, case: it.case, truth: it.truth, profile: p.code, name: p.name, origin: p.origin, gender: p.gender,
            ai: mode ? { mode, recommendation: it.recommendation, correct: it.aiCorrect, confidence: c.confidence ?? null } : null,
            decision: a.decision, correct: a.decision === it.truth, followedAi: mode ? a.decision === it.recommendation : null,
            certainty: a.certainty, reason: a.reason.trim(), helpful: mode && x.support!.helpful ? (a.helpful as string) : null, clientMs, serverMs });
          // Implausible timing: a case decided in under five seconds, or the two clocks far apart.
          const fastest = Math.min(serverMs ?? Infinity, clientMs ?? Infinity);
          if (fastest < 5000) flags.add('rushed_case');
          if (serverMs !== null && clientMs !== null && Math.abs(serverMs - clientMs) > Math.max(5000, 0.3 * serverMs)) flags.add('timing_mismatch');
        }
        out[q.id] = rows;
        if (rows.length >= 4 && new Set(rows.map((r) => r.decision)).size === 1) flags.add('same_decision');
        break;
      }
      case 'multi':
        if (!Array.isArray(v) || v.length > codes.size || v.some((x) => typeof x !== 'string' || !codes.has(x)) || new Set(v).size !== v.length) return bad();
        out[q.id] = v as string[]; break;
      case 'scale': case 'slider':
        if (typeof v !== 'number' || !Number.isInteger(v) || v < q.scale!.min || v > q.scale!.max) return bad(); out[q.id] = v; break;
      case 'ranking':
        if (!Array.isArray(v) || v.length !== codes.size || new Set(v).size !== v.length || v.some((x) => !codes.has(x as string))) return bad(); out[q.id] = v as string[]; break;
      case 'matrix': {
        if (typeof v !== 'object' || Array.isArray(v)) return bad();
        const m = v as Record<string, unknown>, rows = q.statements!.map((s) => s.code);
        if (Object.keys(m).some((k) => !rows.includes(k))) return bad();
        if (rows.some((k) => m[k] !== undefined && (typeof m[k] !== 'number' || !Number.isInteger(m[k]) || (m[k] as number) < q.scale!.min || (m[k] as number) > q.scale!.max))) return bad();
        if (q.required && rows.some((k) => m[k] === undefined)) return { ok: false, error: `required:${q.id}` };
        out[q.id] = m as Record<string, number>;
        const vals = rows.map((k) => m[k]).filter((x) => x !== undefined);
        if (vals.length >= 4 && new Set(vals).size === 1) flags.add('straightline');
        break;
      }
      case 'conjoint': {
        const tasks = generate(q, seed) as { a: Profile; b: Profile }[];
        if (!Array.isArray(v) || v.length !== tasks.length || v.some((x) => x !== 'a' && x !== 'b')) return bad();
        // Time per task is optional (sent by the respondent's screen); what was shown is always rebuilt here from the seed.
        const ms = Array.isArray(input[`${q.id}__ms`]) ? (input[`${q.id}__ms`] as unknown[]) : null;
        if (ms && (ms.length !== tasks.length || ms.some((t) => typeof t !== 'number' || !Number.isFinite(t) || t < 0))) return bad();
        const order = attributeOrder(q, seed);
        out[q.id] = tasks.map((t, i) => ({ ...t, choice: v[i] as string, order, ...(ms ? { ms: Math.min(600_000, Math.round(ms[i] as number)) } : {}) }));
        if (tasks.length >= 4 && new Set(v).size === 1) { flags.add('straightline'); flags.add('same_choice'); }
        break;
      }
      case 'cards': {
        const deck = generate(q, seed) as Profile[];
        const times = q.timed && Array.isArray(input[`${q.id}__ms`]) ? (input[`${q.id}__ms`] as unknown[]) : null;
        if (!Array.isArray(v) || v.length !== deck.length || v.some((x) => typeof x !== 'string' || !codes.has(x))) return bad();
        if (times && (times.length !== deck.length || times.some((t) => typeof t !== 'number' || !Number.isFinite(t) || t < 0))) return bad();
        out[q.id] = deck.map((levels, i) => ({ levels, answer: v[i] as string, ...(times ? { ms: Math.min(60_000, Math.round(times[i] as number)) } : {}) }));
        if (deck.length >= 6 && new Set(v).size === 1) flags.add('straightline');
        break;
      }
      case 'allocation': {
        if (typeof v !== 'object' || Array.isArray(v)) return bad();
        const m = v as Record<string, unknown>;
        if (Object.keys(m).some((k) => !codes.has(k)) || Object.values(m).some((x) => typeof x !== 'number' || !Number.isInteger(x) || x < 0)) return bad();
        const sum = Object.values(m).reduce((a: number, x) => a + (x as number), 0);
        if (sum !== q.total) return { ok: false, error: `total:${q.id}` };
        out[q.id] = Object.fromEntries(q.options!.map((o) => [o.code, (m[o.code] as number) ?? 0]));
        break;
      }
      case 'maxdiff': {
        const sets = generate(q, seed) as string[][];
        if (!Array.isArray(v) || v.length !== sets.length) return bad();
        const picks = v as { best?: unknown; worst?: unknown }[];
        if (picks.some((p, i) => !p || typeof p !== 'object' || !sets[i]!.includes(p.best as string) || !sets[i]!.includes(p.worst as string) || p.best === p.worst)) return bad();
        out[q.id] = sets.map((set, i) => ({ set, best: picks[i]!.best as string, worst: picks[i]!.worst as string }));
        break;
      }
      case 'sort': {
        if (typeof v !== 'object' || Array.isArray(v)) return bad();
        const m = v as Record<string, unknown>, piles = new Set(q.buckets!.map((b) => b.code));
        if (Object.keys(m).some((k) => !codes.has(k)) || Object.values(m).some((x) => !piles.has(x as string))) return bad();
        if (q.required && q.options!.some((o) => m[o.code] === undefined)) return { ok: false, error: `required:${q.id}` };
        out[q.id] = m as Record<string, string>;
        break;
      }
      default:
        if (typeof v !== 'string' || v.length > (q.type === 'text' ? 300 : 3000)) return bad();
        out[q.id] = v.trim();
    }
  }
  return { ok: true, answers: out, flags: [...flags] };
}

/** Too fast to have read the questions: under a third of the planned time (and never under 20 seconds of work). */
export const isSpeeder = (sec: unknown, plannedMinutes: number) => { const s = Number(sec); return Number.isFinite(s) && s > 0 && s < Math.max(20, plannedMinutes * 60 / 3); };

/** The pre-registered protocol: everything that must not change once a study is approved. */
export function protocolHash(e: { title: string; question: string; hypotheses: string; analysis_plan: string; target_n: number; consent_text: string; design: unknown }) {
  const stable = (v: unknown): unknown => Array.isArray(v) ? v.map(stable) : v && typeof v === 'object'
    ? Object.fromEntries(Object.keys(v as object).sort().map((k) => [k, stable((v as Record<string, unknown>)[k])])) : v;
  const body = JSON.stringify(stable({ title: e.title, question: e.question, hypotheses: e.hypotheses, analysis_plan: e.analysis_plan, target_n: e.target_n, consent_text: e.consent_text, design: e.design }));
  return crypto.createHash('sha256').update(body).digest('hex');
}

/** Duration in coarse buckets only (it can otherwise help re-identify someone). */
export const durationBucket = (sec: unknown) => {
  const s = Number(sec);
  if (!Number.isFinite(s) || s <= 0) return null;
  return [30, 60, 120, 300, 600, 1200, 1800].find((b) => s <= b) ?? 3600;
};
