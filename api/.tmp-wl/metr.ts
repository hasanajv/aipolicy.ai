// Evaluation & Audit wording call (P3.DS.7, owner decision 3 of 8 Dec 2026): the two METR records whose stored quote does not
// state independence, and whose text the developer could review, read "Independence not stated". Applied through the
// platform's correction path (record version, history and public change log); nothing deleted. Waits for the DB lock.
import { openDb } from '../src/open-db.js';
import '../src/modules/datasets/index.js';
import { observatory } from '../src/modules/observatory/registry.js';
import { applyCheckCorrections, loadRecord } from '../src/modules/observatory/store.js';
const DIR = '/tmp/claude-0/-home-user-aipolicy-ai/f7e7793b-d6d6-5cd2-b4c4-a4a8f9e3c5f6/scratchpad/phase1-pg-after';
let db: any;
for (let i = 0; i < 240; i++) {
  try { db = await openDb('pglite://' + DIR); break; } catch (e: any) { if (e.code !== 'pglite_locked') throw e; console.log('locked, waiting'); await new Promise((r) => setTimeout(r, 15000)); }
}
if (!db) throw new Error('lock never free');
const d = observatory('evaluations') as any;
const note = 'Wording call of 8 Dec 2026 (owner decision 3, P3.DS.7): independence set to "not stated". The quoted passage ("conducted under an unpaid agreement") does not state independence, and METR states that the developer could review the text before publication. Changelog v1.22.0.';
try {
  for (const id of ['EV-15451C9A', 'EV-CB3FA37B']) {
    const cur = await loadRecord(db, d, id);
    if (!cur) { console.log(id, 'not found'); continue; }
    console.log(id, 'before', cur.independence, cur.state);
    if (cur.independence !== 'independent_stated') { console.log(id, 'already changed'); continue; }
    const r = await applyCheckCorrections(db, d, id, { fields: { independence: 'not_stated', independence_text: null, independence_source: null } }, 'wording decision (8 Dec 2026, owner decision 3)', note, { allowPublished: true });
    const after = await loadRecord(db, d, id);
    console.log(id, JSON.stringify(r), 'after', after?.independence, after?.state);
  }
} finally { await db.close(); }
