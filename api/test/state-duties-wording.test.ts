// Duties on the state (S3), package P10: the wording rule of design §3.11 and §7. The words that judge a government —
// missed, failed, late, non-compliant, breach, and the stem "violat" — appear nowhere in the site's components and content
// for the duties on the state, nor in the API's own text (codebook, limits, notes). "No official notice found" is always
// followed by its date ("as of …"). Quotations of a law or of an official source are the source's words and are not checked.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect } from 'vitest';
import { setup } from './helpers.js';
import { codedLaw, publishAll } from './state-duties-fixture.js';
import { DELIVERY_STATUSES, DUTY_TYPES, INCLUSION_RULE } from '../src/modules/datasets/state-duties/codebook.js';
import { LIMITS } from '../src/routes/state-duties.js';

const SITE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../site/src');
const BANNED = /\b(missed|failed|late|non-?compliant|breach(es|ed)?)\b|violat/i;
/** Every occurrence of "No official notice found" that is not followed by "as of". */
const undated = (text: string) => [...text.matchAll(/no official notice found(?!\s+as of\b)/gi)].map((m) => text.slice(Math.max(0, m.index! - 60), m.index! + 80));
const files = () => [
  ...fs.readdirSync(path.join(SITE, 'components/state-duties')).map((f) => path.join(SITE, 'components/state-duties', f)),
  ...['state-duties.json', 'state-duties-method.json'].map((f) => path.join(SITE, 'content', f)),
  ...fs.readdirSync(path.join(SITE, 'pages/ai-law-provisions/state-duties')).map((f) => path.join(SITE, 'pages/ai-law-provisions/state-duties', f)),
];

describe('S3 wording (P10)', () => {
  it('the site\'s components, pages and content never use a word that judges a government, and date every absence', () => {
    const fl = files();
    expect(fl.length).toBeGreaterThanOrEqual(8);
    for (const f of fl) {
      const text = fs.readFileSync(f, 'utf8');
      expect(text.match(BANNED)?.[0] ?? null, path.relative(SITE, f)).toBeNull();
      expect(undated(text), path.relative(SITE, f)).toEqual([]);
    }
  });

  it('the API\'s own text says the same', async () => {
    const own = JSON.stringify({ DELIVERY_STATUSES, DUTY_TYPES, INCLUSION_RULE, LIMITS });
    expect(own.match(BANNED)?.[0] ?? null).toBeNull();
    expect(undated(own)).toEqual([]);
    const ctx = await setup();
    const f = await codedLaw(ctx);
    await publishAll(ctx, f);
    for (const p of ['/codebook', '/meta', '/deadlines']) {
      const body = await (await ctx.app.request(`/v1/state-duties${p}`)).json();
      // the API's words: everything except the rows' data (the law's and the sources' own words, and aipolicy's coded sentences, are checked by the codebook)
      const words = JSON.stringify({ ...body, rows: undefined, laws: undefined });
      expect(words.match(BANNED)?.[0] ?? null, p).toBeNull();
      expect(undated(words), p).toEqual([]);
    }
  });
});
