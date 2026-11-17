// The screens of a study in order, for the drop-off table on the fieldwork page. Kept free of server-only imports
// so the admin demo can use it too.
import { normalise } from './profile.js';
import type { Design } from './design.js';

export interface FunnelScreen { screen: string; label: string; conditional?: boolean }

/** Consent → agreed → every question screen (each task of a choice game is its own screen) → submitted. */
export function funnelScreens(raw: Design): FunnelScreen[] {
  const d = normalise(raw);
  const out: FunnelScreen[] = [{ screen: 'consent', label: 'Opened the consent screen' }, { screen: 'agreed', label: 'Agreed to take part' }];
  for (const q of d.questions) {
    const name = q.label || (q.prompt.length > 70 ? `${q.prompt.slice(0, 68)}…` : q.prompt);
    if (q.type === 'conjoint') for (let t = 1; t <= (q.tasks ?? 1); t++) out.push({ screen: `${q.id}#${t}`, label: `${name} — choice ${t} of ${q.tasks}` });
    else if (q.type === 'inbox') for (let t = 1; t <= (q.inbox?.cases.length ?? 1); t++) out.push({ screen: `${q.id}#${t}`, label: `${name} — case in position ${t} of ${q.inbox!.cases.length}` });
    else out.push({ screen: q.id, label: name, ...(q.showIf ? { conditional: true } : {}) });
  }
  out.push({ screen: 'completed', label: 'Submitted the answers' });
  return out;
}

/** Is this a screen of the study a respondent's browser may report having reached? */
export const isScreen = (raw: Design, screen: string) => screen !== 'consent' && screen !== 'completed' && funnelScreens(raw).some((x) => x.screen === screen);
