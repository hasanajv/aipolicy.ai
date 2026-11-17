// The codebook of a study's data files. Kept free of server-only imports so the admin demo can use it too.
import { normalise, PROFILE } from './profile.js';
import type { Design } from './design.js';
import { LANGS } from './i18n.js';

/** One row per code of every variable in the data files (respondent-level CSV and task-level CSV). */
export function codebookRows(raw: Design, languages: string[] = []) {
  const d = normalise(raw);
  const qs = (d.settings.profile ? [...d.questions, ...PROFILE] : d.questions).filter((q) => q.type !== 'info' && q.type !== 'story');
  const row = (q: (typeof qs)[number], variable: string, code: string | number, label: string, prompt = q.prompt) => ({ variable, q: q.id, name: q.label ?? '', type: q.type, prompt, code, label });
  const out: ReturnType<typeof row>[] = [];
  // The language a respondent answered in. Codes and labels below are the source language's; they mean the same in every language.
  for (const l of languages) out.push({ variable: 'language', q: '', name: 'Language the respondent answered in', type: 'meta' as never, prompt: 'Chosen by the respondent on the first screen, before consent', code: l, label: LANGS[l as keyof typeof LANGS] ?? l });
  for (const q of qs) {
    const sc = q.scale ? `${q.scale.min} = ${q.scale.minLabel || 'lowest'} … ${q.scale.max} = ${q.scale.maxLabel || 'highest'}` : '';
    if (q.type === 'single') for (const o of q.options ?? []) out.push(row(q, q.id, o.code, o.label));
    else if (q.type === 'multi') for (const o of q.options ?? []) out.push(row(q, `${q.id}__${o.code}`, '0 / 1', `${o.label} (1 = selected, 0 = not selected, empty = question not shown or nothing selected)`));
    else if (q.type === 'matrix') for (const st of q.statements ?? []) out.push(row(q, `${q.id}__${st.code}`, `${q.scale!.min}–${q.scale!.max}`, `${st.label} (${sc})`));
    else if (q.type === 'scale' || q.type === 'slider') out.push(row(q, q.id, `${q.scale!.min}–${q.scale!.max}`, sc));
    else if (q.type === 'ranking') for (const o of q.options ?? []) out.push(row(q, `${q.id}__rank_${o.code}`, `1–${q.options!.length}`, `Rank of: ${o.label}`));
    else if (q.type === 'conjoint') {
      out.push(row(q, 'task', `1–${q.tasks}`, 'Choice task number (tasks file)'), row(q, 'profile', 'A / B', `${q.profileLabels?.a ?? 'Profile A'} / ${q.profileLabels?.b ?? 'Profile B'} (tasks file)`), row(q, 'chosen', '0 / 1', '1 = this profile was chosen (tasks file)'),
        row(q, 'attribute_order', '', `Order in which the features were shown to this respondent (${q.randomizeAttributes ? 'drawn once per respondent' : 'fixed'}); <feature>__position gives each feature's row`), row(q, 'task_ms', 'milliseconds', 'Time from the task appearing to the choice'));
      for (const a of q.attributes ?? []) for (const l of a.levels) out.push(row(q, a.code, l.code, l.label, `${q.prompt} · ${a.label}`));
    } else if (q.type === 'cards') for (const a of q.attributes ?? []) for (const l of a.levels) out.push(row(q, a.code, l.code, l.label, `${q.prompt} · ${a.label}`));
    else if (q.options?.length) for (const o of q.options) out.push(row(q, `${q.id}__${o.code}`, '', o.label));
    else out.push(row(q, q.id, '', 'free text'));
  }
  return out;
}
