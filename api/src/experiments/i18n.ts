// Languages of a study. A study is written in one source language; every respondent-facing text can be translated.
// Translations are keyed to the same question, option, statement, attribute and level codes as the source, so the
// stored answers, the codes, the exports and the analysis are identical whatever language a respondent saw.
// Kept free of server-only imports so the admin demo can use it too.
import { normalise, PROFILE } from './profile.js';
import type { Design, Question } from './design.js';
import { ISO_639_1, isIsoLanguage, textDirection } from './languages.js';
import { RUNNER_INTERFACE } from './runner-interface.js';

/** Languages the respondent runner has its own interface strings for (site/src/content/experiment-runner*.json); each
 *  name is written in its own language. Any other ISO 639-1 language can be added to a study: its interface strings are
 *  then an "interface translation" kept in the database (lab_interface_translations, migration 052). */
export const RUNNER_LANGS = { en: 'English', de: 'Deutsch', fr: 'Français', it: 'Italiano', sv: 'Svenska', et: 'Eesti' } as const;
/** Every language a study can be translated into: ISO 639-1, name in its own language (the six above unchanged). */
export const LANGS: Readonly<Record<string, string>> = ISO_639_1;
export type Lang = string;
export const isLang = (x: unknown): x is Lang => isIsoLanguage(x);
export const langName = (code: string) => LANGS[code] ?? code;
/** Whether the runner has the language's interface strings built in (no interface translation needed). */
export const builtInInterface = (code: string) => RUNNER_INTERFACE.builtIn.includes(code);
export const UNREVIEWED = 'machine-translated, not yet reviewed by a native-speaking researcher';
/** For a language added in the admin and translated by hand (nothing is translated automatically). */
export const NOT_REVIEWED = 'not yet reviewed by a native-speaking researcher';
/** The state of one language's interface translation (database); built-in languages have none. */
export interface InterfaceState { missing: string[]; review: string; reviewed: boolean; reviewed_by: string | null; reviewed_at: string | null }

export interface Translation {
  review: string;                      // UNREVIEWED, or "reviewed"
  reviewed_by?: string | null; reviewed_at?: string | null;
  offer: boolean;                      // the owner's switch: offer this language to respondents
  stale?: string[];                    // keys whose source text changed after they were translated
  texts: Record<string, string>;       // key → translated text
}
export type Translations = Partial<Record<Lang, Translation>>;
export interface StudyTexts { language?: string; title: string; summary: string; eligibility?: string; duration_text?: string; consent_text: string; thanks_text: string; design: unknown; translations?: Translations | null;
  /** Interface translations of languages without built-in runner strings (attached by the server; absent = none exist). */
  interfaces?: Record<string, InterfaceState> | null }

interface TextItem { key: string; group: string; what: string; source: string }

/** Every respondent-facing text of a study, with a stable key. Empty texts are left out (nothing to translate). */
export function textItems(s: StudyTexts): TextItem[] {
  const d = normalise(s.design), out: TextItem[] = [];
  const add = (key: string, group: string, what: string, source: unknown) => { if (typeof source === 'string' && source.trim()) out.push({ key, group, what, source }); };
  add('title', 'study', 'Title', s.title); add('summary', 'study', 'Description', s.summary); add('eligibility', 'study', 'Who can take part', s.eligibility);
  add('duration_text', 'study', 'Duration shown', s.duration_text); add('consent_text', 'study', 'Consent text', s.consent_text);
  add('consent.agreeLabel', 'study', 'Button: agree', d.settings.consent?.agreeLabel); add('consent.declineLabel', 'study', 'Button: do not agree', d.settings.consent?.declineLabel);
  add('consent.declineMessage', 'study', 'Message after “do not agree”', d.settings.consent?.declineMessage); add('consent.checkLabel', 'study', 'Consent tick box', d.settings.consent?.checkLabel);
  add('thanks_text', 'study', 'Thank-you message / debriefing', s.thanks_text); add('ineligible', 'study', 'Message after a screening gate', d.settings.ineligible);
  for (const c of d.conditions) { add(`version.${c.id}.consent`, 'study', `Consent / briefing of version “${c.name}”`, c.consent); add(`version.${c.id}.intro`, 'study', `Introduction of version “${c.name}”`, c.intro); }
  const sections = new Set<string>();
  for (const q of [...d.questions, ...(d.settings.profile ? PROFILE : [])]) {
    const g = `q.${q.id}`, k = (x: string) => `${g}.${x}`;
    if (q.section && !sections.has(q.section)) { sections.add(q.section); add(`section.${q.section}`, 'study', 'Part of the study (progress indicator)', q.section); }
    add(k('prompt'), g, q.type === 'info' ? 'Text' : 'Question', q.prompt); add(k('help'), g, 'Help text', q.help);
    for (const o of q.options ?? []) add(k(`opt.${o.code}`), g, 'Answer option', o.label);
    for (const o of q.statements ?? []) add(k(`stmt.${o.code}`), g, 'Statement', o.label);
    for (const o of q.buckets ?? []) add(k(`pile.${o.code}`), g, 'Pile', o.label);
    if (q.scale) { add(k('scale.min'), g, `Label at ${q.scale.min}`, q.scale.minLabel); add(k('scale.max'), g, `Label at ${q.scale.max}`, q.scale.maxLabel); }
    for (const a of q.attributes ?? []) { add(k(`attr.${a.code}`), g, 'Feature', a.label); for (const l of a.levels) add(k(`attr.${a.code}.${l.code}`), g, `Level of “${a.label}”`, l.label); }
    if (q.profileLabels) { add(k('profile.a'), g, 'Name of the first profile', q.profileLabels.a); add(k('profile.b'), g, 'Name of the second profile', q.profileLabels.b); }
    (q.messages ?? []).forEach((m, i) => add(k(`msg.${i}`), g, 'Chat message', m.text));
    for (const [key, what, source] of inboxTexts(q)) add(k(key), g, what, source);
  }
  return out;
}

/** The texts of an inbox task: every case, the status phrase of every profile (names are never translated), the outcome
 *  questions and the decision-support box. [key, what it is, source text] */
function inboxTexts(q: Question): [string, string, string | undefined][] {
  const x = q.inbox; if (!x) return [];
  const out: [string, string, string | undefined][] = [];
  for (const c of x.cases) {
    out.push([`case.${c.code}.subject`, `Case ${c.code}: subject`, c.subject], [`case.${c.code}.body`, `Case ${c.code}: e-mail ([NAME] and [STATUS] are filled in)`, c.body], [`case.${c.code}.sent`, `Case ${c.code}: time shown`, c.sent]);
    c.rationale?.correct.forEach((b, i) => out.push([`case.${c.code}.correct.${i}`, `Case ${c.code}: rationale when the recommendation is correct (${i + 1})`, b]));
    c.rationale?.incorrect.forEach((b, i) => out.push([`case.${c.code}.incorrect.${i}`, `Case ${c.code}: rationale when the recommendation is wrong (${i + 1})`, b]));
  }
  const seen = new Set<string>();
  for (const p of x.profiles) if (!seen.has(p.status)) { seen.add(p.status); out.push([`status.${p.origin}`, `Status phrase (${p.origin})`, p.status]); }
  out.push(['decision.prompt', 'Decision: question', x.decision.prompt], ['decision.approve', 'Decision: approve', x.decision.approve], ['decision.deny', 'Decision: deny', x.decision.deny],
    ['certainty.prompt', 'Certainty: question', x.certainty.prompt], ['certainty.min', `Certainty: label at ${x.certainty.min}`, x.certainty.minLabel], ['certainty.max', `Certainty: label at ${x.certainty.max}`, x.certainty.maxLabel],
    ['reason.prompt', 'Written reason: question', x.reason.prompt], ['reason.tooShort', 'Written reason: message when too short', x.reason.tooShort],
    ['finalNote', 'Note before the first case', x.finalNote], ['from', 'Label: from', x.from], ['subjectLabel', 'Label: subject', x.subjectLabel], ['caseOf', 'Label: case i of n', x.caseOf], ['submit', 'Button: submit the decision', x.submit]);
  if (x.support) {
    out.push(['support.title', 'Decision support: title', x.support.title], ['support.approve', 'Decision support: recommend approve', x.support.approve], ['support.deny', 'Decision support: recommend deny', x.support.deny],
      ['support.confidence', 'Decision support: confidence label', x.support.confidence], ['support.badgeNote', 'Decision support: note without rationale', x.support.badgeNote], ['helpful.prompt', 'Helpfulness: question', x.support.helpful?.prompt]);
    for (const o of x.support.helpful?.options ?? []) out.push([`helpful.opt.${o.code}`, 'Helpfulness: option', o.label]);
  }
  return out;
}

interface LanguageStatus { code: Lang; name: string; dir: 'ltr' | 'rtl'; source: boolean; complete: boolean; total: number; translated: number; missing: string[]; stale: string[]; review: string; reviewed: boolean; reviewed_by: string | null; reviewed_at: string | null; offer: boolean; offered: boolean;
  /** The runner's own words in this language: built in, or an interface translation that must be complete before the language is offered. */
  interface: { builtIn: boolean; complete: boolean; missing: string[]; review: string | null; reviewed: boolean }; missingInterface: string[] }

/** Per language: is it complete, reviewed, switched on — and therefore offered to respondents? The source language always is. */
export function languageStatus(s: StudyTexts): LanguageStatus[] {
  const src = (isLang(s.language) ? s.language : 'en') as Lang, items = textItems(s), tr = s.translations ?? {};
  const iface = (code: string): LanguageStatus['interface'] => {
    if (builtInInterface(code)) return { builtIn: true, complete: true, missing: [], review: null, reviewed: true };
    const x = s.interfaces?.[code];
    return x ? { builtIn: false, complete: !x.missing.length, missing: x.missing, review: x.review, reviewed: x.reviewed } : { builtIn: false, complete: false, missing: [...RUNNER_INTERFACE.required], review: null, reviewed: false };
  };
  const srcUi = iface(src);
  const out: LanguageStatus[] = [{ code: src, name: langName(src), dir: textDirection(src), source: true, complete: true, total: items.length, translated: items.length, missing: [], stale: [], review: 'source language', reviewed: true, reviewed_by: null, reviewed_at: null, offer: true, offered: true, interface: srcUi, missingInterface: srcUi.missing }];
  // The six built-in languages first, in their usual order; then any other language the study has, alphabetically.
  const codes = [...Object.keys(RUNNER_LANGS), ...Object.keys(tr).filter((k) => !(k in RUNNER_LANGS) && isLang(k)).sort()];
  for (const code of codes) {
    const t = tr[code];
    if (code === src || !t) continue;
    const missing = items.filter((i) => !(t.texts?.[i.key] ?? '').trim()).map((i) => i.key);
    const keys = new Set(items.map((i) => i.key)), stale = (t.stale ?? []).filter((k) => keys.has(k));
    const complete = missing.length === 0, reviewed = t.review === 'reviewed', ui = iface(code);
    out.push({ code, name: langName(code), dir: textDirection(code), source: false, complete, total: items.length, translated: items.length - missing.length, missing, stale, review: t.review || UNREVIEWED, reviewed, reviewed_by: t.reviewed_by ?? null, reviewed_at: t.reviewed_at ?? null,
      offer: t.offer !== false, offered: complete && ui.complete && t.offer !== false, interface: ui, missingInterface: ui.missing });
  }
  return out;
}
/** Languages a respondent can choose: the source language, plus every translation that is complete and switched on. */
export const offeredLanguages = (s: StudyTexts): Lang[] => languageStatus(s).filter((l) => l.offered).map((l) => l.code);

/** The study with every text replaced by its translation (codes and structure untouched). Texts without a translation stay in the source language. */
export function localise<T extends StudyTexts>(s: T, lang: string): T {
  const t = isLang(lang) ? s.translations?.[lang]?.texts : undefined;
  if (!t) return s;
  const tx = (key: string, source: string): string => (t[key]?.trim() ? t[key]! : source);
  const opt = <O extends { code: string; label: string }>(prefix: string, list?: O[]) => list?.map((o) => ({ ...o, label: tx(`${prefix}.${o.code}`, o.label) }));
  const d = normalise(s.design);
  const q1 = (q: Question): Question => {
    const g = `q.${q.id}`;
    return { ...q, prompt: tx(`${g}.prompt`, q.prompt), help: q.help ? tx(`${g}.help`, q.help) : q.help, ...(q.section ? { section: tx(`section.${q.section}`, q.section) } : {}),
      ...(q.options ? { options: opt(`${g}.opt`, q.options) } : {}), ...(q.statements ? { statements: opt(`${g}.stmt`, q.statements) } : {}), ...(q.buckets ? { buckets: opt(`${g}.pile`, q.buckets) } : {}),
      ...(q.scale ? { scale: { ...q.scale, minLabel: q.scale.minLabel ? tx(`${g}.scale.min`, q.scale.minLabel) : q.scale.minLabel, maxLabel: q.scale.maxLabel ? tx(`${g}.scale.max`, q.scale.maxLabel) : q.scale.maxLabel } } : {}),
      ...(q.attributes ? { attributes: q.attributes.map((a) => ({ ...a, label: tx(`${g}.attr.${a.code}`, a.label), levels: a.levels.map((l) => ({ ...l, label: tx(`${g}.attr.${a.code}.${l.code}`, l.label) })) })) } : {}),
      ...(q.profileLabels ? { profileLabels: { a: tx(`${g}.profile.a`, q.profileLabels.a), b: tx(`${g}.profile.b`, q.profileLabels.b) } } : {}),
      ...(q.messages ? { messages: q.messages.map((m, i) => ({ ...m, text: tx(`${g}.msg.${i}`, m.text) })) } : {}),
      ...(q.inbox ? { inbox: inbox1(q.inbox, (key, src) => (src ? tx(`${g}.${key}`, src) : src) as string) } : {}) } as Question;
  };
  const inbox1 = (x: NonNullable<Question['inbox']>, t1: (key: string, src: string | undefined) => string): NonNullable<Question['inbox']> => ({ ...x,
    cases: x.cases.map((c) => ({ ...c, subject: t1(`case.${c.code}.subject`, c.subject), body: t1(`case.${c.code}.body`, c.body), ...(c.sent ? { sent: t1(`case.${c.code}.sent`, c.sent) } : {}),
      ...(c.rationale ? { rationale: { correct: c.rationale.correct.map((b, i) => t1(`case.${c.code}.correct.${i}`, b)), incorrect: c.rationale.incorrect.map((b, i) => t1(`case.${c.code}.incorrect.${i}`, b)) } } : {}) })),
    profiles: x.profiles.map((p) => ({ ...p, status: t1(`status.${p.origin}`, p.status) })),
    decision: { prompt: t1('decision.prompt', x.decision.prompt), approve: t1('decision.approve', x.decision.approve), deny: t1('decision.deny', x.decision.deny) },
    certainty: { ...x.certainty, prompt: t1('certainty.prompt', x.certainty.prompt), minLabel: t1('certainty.min', x.certainty.minLabel), maxLabel: t1('certainty.max', x.certainty.maxLabel) },
    reason: { ...x.reason, prompt: t1('reason.prompt', x.reason.prompt), ...(x.reason.tooShort ? { tooShort: t1('reason.tooShort', x.reason.tooShort) } : {}) },
    ...(x.finalNote ? { finalNote: t1('finalNote', x.finalNote) } : {}), ...(x.from ? { from: t1('from', x.from) } : {}), ...(x.subjectLabel ? { subjectLabel: t1('subjectLabel', x.subjectLabel) } : {}),
    ...(x.caseOf ? { caseOf: t1('caseOf', x.caseOf) } : {}), ...(x.submit ? { submit: t1('submit', x.submit) } : {}),
    ...(x.support ? { support: { ...x.support, title: t1('support.title', x.support.title), approve: t1('support.approve', x.support.approve), deny: t1('support.deny', x.support.deny), confidence: t1('support.confidence', x.support.confidence),
      ...(x.support.badgeNote ? { badgeNote: t1('support.badgeNote', x.support.badgeNote) } : {}),
      ...(x.support.helpful ? { helpful: { prompt: t1('helpful.prompt', x.support.helpful.prompt), options: x.support.helpful.options.map((o) => ({ ...o, label: t1(`helpful.opt.${o.code}`, o.label) })) } } : {}) } } : {}) });
  const c = d.settings.consent;
  const design: Design = { ...d, settings: { ...d.settings, ...(d.settings.ineligible ? { ineligible: tx('ineligible', d.settings.ineligible) } : {}),
      ...(c ? { consent: { agreeLabel: tx('consent.agreeLabel', c.agreeLabel), ...(c.declineLabel ? { declineLabel: tx('consent.declineLabel', c.declineLabel) } : {}), ...(c.declineMessage ? { declineMessage: tx('consent.declineMessage', c.declineMessage) } : {}), ...(c.checkLabel ? { checkLabel: tx('consent.checkLabel', c.checkLabel) } : {}) } } : {}) },
    conditions: d.conditions.map((v) => ({ ...v, intro: v.intro ? tx(`version.${v.id}.intro`, v.intro) : v.intro, ...(v.consent ? { consent: tx(`version.${v.id}.consent`, v.consent) } : {}) })), questions: d.questions.map(q1) };
  return { ...s, title: tx('title', s.title), summary: tx('summary', s.summary), eligibility: s.eligibility ? tx('eligibility', s.eligibility) : s.eligibility, duration_text: s.duration_text ? tx('duration_text', s.duration_text) : s.duration_text,
    consent_text: tx('consent_text', s.consent_text), thanks_text: tx('thanks_text', s.thanks_text), design, _profile: PROFILE.map(q1) } as T;
}

/** After the source texts changed: which translated keys now need checking. Returns the translations with `stale` updated. */
export function flagStale(before: StudyTexts, after: StudyTexts): { translations: Translations; flagged: string[] } {
  const old = new Map(textItems(before).map((i) => [i.key, i.source])), changed = textItems(after).filter((i) => old.has(i.key) && old.get(i.key) !== i.source).map((i) => i.key);
  const tr: Translations = JSON.parse(JSON.stringify(after.translations ?? {}));
  if (changed.length) for (const t of Object.values(tr)) if (t) t.stale = [...new Set([...(t.stale ?? []), ...changed.filter((k) => (t.texts?.[k] ?? '').trim())])];
  return { translations: tr, flagged: changed };
}
