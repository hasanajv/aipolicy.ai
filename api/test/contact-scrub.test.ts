// Personal contact data in public answers (lead decision of 1 Dec 2026; owner decision "personal data never appears in
// exports"): e-mail addresses and telephone numbers are replaced by "[contact removed]" at import (Algorithm Register) and
// on the way out of every public GET under /v1 (app.ts), whatever the stored text says. No anonymous download or public
// API answer carries an e-mail pattern.
import { describe, it, expect } from 'vitest';
import { setup } from './helpers.js';
import { scrubContactText, hasEmail, CONTACT_REMOVED } from '../src/core/contact-scrub.js';
import { validateEntry } from '../src/algorithms/merge.js';
import { withPublicCoding, publicChangeFields } from '../src/algorithms/public-coding.js';
import { publicExportScan } from '../src/jobs/data-release.js';

describe('contact scrub', () => {
  it('removes e-mail addresses and telephone numbers, never amounts, dates, years or ids', () => {
    expect(scrubContactText('Write to ganesh.senthi@digital.cabinet-office.co.uk or info@rvig.nl.')).toBe(`Write to ${CONTACT_REMOVED} or ${CONTACT_REMOVED}.`);
    expect(scrubContactText('Call +44 20 7946 0958 or tel: 020 7946 0958 (weekdays)')).toBe(`Call ${CONTACT_REMOVED} or tel: ${CONTACT_REMOVED} (weekdays)`);
    expect(scrubContactText('Phone: (030) 1234-5678')).toBe(`Phone: ${CONTACT_REMOVED}`);
    for (const keep of ['EUR 35 000 000 or 7 % of turnover', '2026-12-01T09:58:10+00:00', 'Regulation (EU) 2024/1689', '10^25 FLOP', 'AR-6DD3A7CF40', 'Order No. 15 of 2023',
      'W10tr in 2027', '9,821 systems from 36 sources', 'press@aipolicy.ai'])
      expect(scrubContactText(keep)).toBe(keep);
    expect(hasEmail('x first.last@example.org y press@aipolicy.ai')).toEqual(['first.last@example.org']);
  });

  it('Algorithm Register: scrubbed at import (every text field) and in every public row and change', () => {
    const e = validateEntry({ source_id: 'uk-atrs', source_record_id: 'r1', entry_url: 'https://www.gov.uk/x', retrieved_at: '2026-11-01', jurisdiction: 'GB', public_body: 'GDS',
      name_original: 'Related Links', description_original: 'Questions to ganesh.senthi@digital.cabinet-office.co.uk, +44 20 7946 0958.', contact_original: 'info@gds.gov.uk' })!;
    expect(e.description_original).toBe(`Questions to ${CONTACT_REMOVED}, ${CONTACT_REMOVED}.`);
    expect(e.contact_original).toBe(CONTACT_REMOVED);
    expect(e.source_record_id).toBe('r1');
    const row = withPublicCoding({ id: 'AR-1', description_original: 'mail a.b@c.org', notes: 'tel. 0612345678', entry_url: 'https://x.org/?u=a@b.org' } as any);
    expect(row).toMatchObject({ description_original: `mail ${CONTACT_REMOVED}`, notes: `tel. ${CONTACT_REMOVED}`, entry_url: 'https://x.org/?u=a@b.org' });
    expect(publicChangeFields([{ field: 'contact_original', from: 'x.y@z.org', to: 'info@z.org' }])).toEqual([{ field: 'contact_original', from: CONTACT_REMOVED, to: CONTACT_REMOVED }]);
  });

  it('no anonymous download or public API answer carries an e-mail pattern, even when a stored text holds one', async () => {
    const { db, cfg, callAnon } = await setup();
    // a published Law & Standards record whose stored summary quotes a personal address (the stored text is not rewritten)
    const rec = (await db.query<{ id: string }>(`INSERT INTO intel_records (kind, subtype, country, title, status, binding, state, published_at, official_url, summary)
      VALUES ('legal','law','NL','Test Act on AI','in_force',true,'published',now(),'https://law.example.org/act','Questions to anna.de.vries@example.nl or +31 70 123 4567.') RETURNING id`)).rows[0]!.id;
    const one = await (await callAnon('GET', `/v1/intel/records/${rec}`)).text();
    expect(one).toContain('Test Act on AI');
    expect(hasEmail(one)).toEqual([]);
    expect(one).not.toContain('123 4567');
    expect((await db.query<{ summary: string }>(`SELECT summary FROM intel_records WHERE id = $1`, [rec])).rows[0]!.summary).toContain('anna.de.vries@example.nl');   // stored unchanged
    // every public download and data endpoint the data-release check knows
    const scan = await publicExportScan(db, cfg);
    expect(scan.read_200).toBeGreaterThan(10);
    expect(scan.problems.filter((p) => /e-mail/.test(p.problem))).toEqual([]);
  });
});
