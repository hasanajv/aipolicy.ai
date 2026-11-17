// Languages of a study. A study is written in one source language; every respondent-facing text can be translated.
// Translations are keyed to the same question, option, statement, attribute and level codes as the source, so the
// stored answers, the codes, the exports and the analysis are identical whatever language a respondent saw.
// Kept free of server-only imports so the admin demo can use it too.
import { normalise, PROFILE } from './profile.js';
import type { Design, Question } from './design.js';

/** Languages the respondent runner has its own interface strings for; each name is written in its own language. */
export const LANGS = { en: 'English', de: 'Deutsch', fr: 'Français', it: 'Italiano', sv: 'Svenska', et: 'Eesti' } as const;
export type Lang = keyof typeof LANGS;
export const isLang = (x: unknown): x is Lang => typeof x === 'string' && x in LANGS;
export const UNREVIEWED = 'machine-translated, not yet reviewed by a native-speaking researcher';

export interface Translation {
  review: string;                      // UNREVIEWED, or "reviewed"
  reviewed_by?: string | null; reviewed_at?: string | null;
  offer: boolean;                      // the owner's switch: offer this language to respondents
  stale?: string[];                    // keys whose source text changed after they were translated
  texts: Record<string, string>;       // key → translated text
}
export type Translations = Partial<Record<Lang, Translation>>;
export interface StudyTexts { language?: string; title: string; summary: string; eligibility?: string; duration_text?: string; consent_text: string; thanks_text: string; design: unknown; translations?: Translations | null }

export interface TextItem { key: string; group: string; what: string; source: string }

/** Every respondent-facing text of a study, with a stable key. Empty texts are left out (nothing to translate). */
export function textItems(s: StudyTexts): TextItem[] {
  const d = normalise(s.design), out: TextItem[] = [];
  const add = (key: string, group: string, what: string, source: unknown) => { if (typeof source === 'string' && source.trim()) out.push({ key, group, what, source }); };
  add('title', 'study', 'Title', s.title); add('summary', 'study', 'Description', s.summary); add('eligibility', 'study', 'Who can take part', s.eligibility);
  add('duration_text', 'study', 'Duration shown', s.duration_text); add('consent_text', 'study', 'Consent text', s.consent_text);
  add('consent.agreeLabel', 'study', 'Button: agree', d.settings.consent?.agreeLabel); add('consent.declineLabel', 'study', 'Button: do not agree', d.settings.consent?.declineLabel);
  add('consent.declineMessage', 'study', 'Message after “do not agree”', d.settings.consent?.declineMessage); add('thanks_text', 'study', 'Thank-you message / debriefing', s.thanks_text);
  for (const c of d.conditions) add(`version.${c.id}.intro`, 'study', `Introduction of version “${c.name}”`, c.intro);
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
  }
  return out;
}

export interface LanguageStatus { code: Lang; name: string; source: boolean; complete: boolean; total: number; translated: number; missing: string[]; stale: string[]; review: string; reviewed: boolean; reviewed_by: string | null; reviewed_at: string | null; offer: boolean; offered: boolean }

/** Per language: is it complete, reviewed, switched on — and therefore offered to respondents? The source language always is. */
export function languageStatus(s: StudyTexts): LanguageStatus[] {
  const src = (isLang(s.language) ? s.language : 'en') as Lang, items = textItems(s), tr = s.translations ?? {};
  const out: LanguageStatus[] = [{ code: src, name: LANGS[src], source: true, complete: true, total: items.length, translated: items.length, missing: [], stale: [], review: 'source language', reviewed: true, reviewed_by: null, reviewed_at: null, offer: true, offered: true }];
  for (const code of Object.keys(LANGS) as Lang[]) {
    const t = tr[code];
    if (code === src || !t) continue;
    const missing = items.filter((i) => !(t.texts?.[i.key] ?? '').trim()).map((i) => i.key);
    const keys = new Set(items.map((i) => i.key)), stale = (t.stale ?? []).filter((k) => keys.has(k));
    const complete = missing.length === 0, reviewed = t.review === 'reviewed';
    out.push({ code, name: LANGS[code], source: false, complete, total: items.length, translated: items.length - missing.length, missing, stale, review: t.review || UNREVIEWED, reviewed, reviewed_by: t.reviewed_by ?? null, reviewed_at: t.reviewed_at ?? null, offer: t.offer !== false, offered: complete && t.offer !== false });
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
      ...(q.messages ? { messages: q.messages.map((m, i) => ({ ...m, text: tx(`${g}.msg.${i}`, m.text) })) } : {}) } as Question;
  };
  const c = d.settings.consent;
  const design: Design = { ...d, settings: { ...d.settings, ...(c ? { consent: { agreeLabel: tx('consent.agreeLabel', c.agreeLabel), declineLabel: tx('consent.declineLabel', c.declineLabel), declineMessage: tx('consent.declineMessage', c.declineMessage) } } : {}) },
    conditions: d.conditions.map((v) => ({ ...v, intro: v.intro ? tx(`version.${v.id}.intro`, v.intro) : v.intro })), questions: d.questions.map(q1) };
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
