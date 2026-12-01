// Changes over time (S2): no word of direction anywhere the history speaks (docs/architecture/DESIGN-OVER-TIME-AND-STATE-DUTIES.md
// §2.12, §6, §7). Greps the site components, the wording file, the method section and the API's notes and labels for
// weaken|strengthen|water(ed) down|tighten|loosen|stricter|softer|roll(ed) back|dilute, and the comparison's classes for
// any class that names a direction. The site build runs the same list (site/scripts/check-direction-words.mjs).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect } from 'vitest';
import { DIFF_CLASSES, CHANGE_KINDS } from '../src/modules/datasets/law-provisions/versions.js';
import { HISTORY_NOTE } from '../src/routes/law-provisions-history.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DIRECTION = /\b(weaken\w*|strengthen\w*|water(ed|ing|s)?[\s-]+down|tighten\w*|loosen\w*|stricter|strictest|softer|softest|roll(ed|s|ing)?[\s-]+back|dilut\w*)\b/i;

describe('no word of direction in the history of the matrix', () => {
  it('the components, the wording, the method section and the API say what differs, never which way', () => {
    const files = ['site/src/components/provisions/HistoryStrip.jsx', 'site/src/components/provisions/TextChanges.jsx', 'site/src/pages/ai-law-provisions/changes.astro',
      'site/src/content/law-provisions-changes.json', 'api/src/routes/law-provisions-history.ts', 'api/src/modules/datasets/law-provisions/versions.ts', 'api/src/admin/law-provisions-versions.ts',
      'admin/src/pages/core/ProvisionHistory.jsx'];
    const hits: string[] = [];
    for (const f of files) {
      const text = fs.readFileSync(path.join(root, f), 'utf8');
      for (const [i, line] of text.split('\n').entries()) { const m = DIRECTION.exec(line); if (m) hits.push(`${f}:${i + 1} ${m[0]}`); }
    }
    const method = JSON.parse(fs.readFileSync(path.join(root, 'site/src/content/law-provisions-method.json'), 'utf8'));
    const sec = method.sections.find((s: any) => s.id === 'changes-over-time');
    expect(sec, 'the method section "Changes over time"').toBeTruthy();
    if (DIRECTION.test(JSON.stringify(sec))) hits.push(`method section: ${DIRECTION.exec(JSON.stringify(sec))![0]}`);
    expect(hits).toEqual([]);
    // the classes and kinds are names of what differs
    for (const x of [...DIFF_CLASSES, ...CHANGE_KINDS]) expect(x).not.toMatch(/up|down|more|less|better|worse|weak|strong|strict|loose/);
    expect(HISTORY_NOTE).toBe('aipolicy shows what each text says. It does not rate a change.');
    // the test catches the words it is meant to catch
    for (const w of ['weakened', 'strengthens', 'watered down', 'tightened', 'stricter', 'softer', 'rolled back', 'diluted']) expect(w).toMatch(DIRECTION);
  });
});
