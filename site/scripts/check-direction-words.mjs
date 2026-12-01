#!/usr/bin/env node
// Changes over time (S2): no word of direction in what the history shows (docs/architecture/DESIGN-OVER-TIME-AND-STATE-DUTIES.md
// §6–7: "Not to be written anywhere: weakened, strengthened, watered down, tightened, stricter, softer"). aipolicy records what
// each text says; it does not rate a change. Fails the build when one of these words (any form) is in the history's
// components, its wording file, the "Changes over time" section of the method page, or the built pages of the history.
// The API side is checked by api/test/law-no-direction-words.test.ts (the same list).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const DIRECTION = /\b(weaken\w*|strengthen\w*|water(ed|ing|s)?[\s-]+down|tighten\w*|loosen\w*|stricter|strictest|softer|softest|roll(ed|s|ing)?[\s-]+back|dilut\w*)\b/i;
const site = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const files = ['src/components/provisions/HistoryStrip.jsx', 'src/components/provisions/TextChanges.jsx', 'src/pages/ai-law-provisions/changes.astro', 'src/content/law-provisions-changes.json'];
const found = [];
const scan = (name, text) => { for (const [i, line] of text.split('\n').entries()) { const m = DIRECTION.exec(line); if (m) found.push(`${name}:${i + 1}: "${m[0]}"`); } };
for (const f of files) { const p = path.join(site, f); if (fs.existsSync(p)) scan(f, fs.readFileSync(p, 'utf8')); }
const method = JSON.parse(fs.readFileSync(path.join(site, 'src/content/law-provisions-method.json'), 'utf8'));
for (const s of method.sections.filter((x) => x.id === 'changes-over-time')) scan('law-provisions-method.json#changes-over-time', JSON.stringify(s, null, 1));
const built = path.join(path.resolve(site, process.argv[2] ?? 'dist'), 'ai-law-provisions/changes/index.html');
if (fs.existsSync(built)) scan('dist/ai-law-provisions/changes/index.html', fs.readFileSync(built, 'utf8').replace(/<script[\s\S]*?<\/script>/g, ''));
if (found.length) { console.error(`check-direction-words: ${found.length} word(s) of direction in the history of the matrix (aipolicy does not rate a change):\n  ${found.join('\n  ')}`); process.exit(1); }
console.log(`check-direction-words: ${files.length + 1} sources and the built page checked, no word of direction.`);
