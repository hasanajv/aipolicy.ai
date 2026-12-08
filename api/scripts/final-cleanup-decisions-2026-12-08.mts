// Final clean-up of 8 Dec 2026: the items that still waited for a person, settled by owner decisions 15 and 17
// (docs/prompts/OWNER-DECISIONS-2026-12-08.md). Nothing is deleted.
//
//   DATABASE_URL=pglite://<preview folder> npx tsx scripts/final-cleanup-decisions-2026-12-08.mts [--dry]
//
// 1. The held aipolicy update article "The new grouping of aipolicy's databases is now live" (launch:regrouping-2026-12):
//    decided by two independent judges (separate sessions, model opus; verdicts in
//    data/research-2026-12/adjudication/final-cleanup-judges.jsonl): both reject. Kept unpublished with their reason.
// 2. The launch articles of Bills step by step and Compare proposals (scheduled, not yet shown): the parts were removed under
//    owner decision 15, so the articles are unpublished with the reason "section removed (owner decision 15)".
// 3. The proposed cross-link EN-FE5BA698 (P4-ENF-BR-002, ANPD World ID measure) RELATES_TO IM-0A115D: both judges confirm
//    (both opened the two ANPD decisions: same process 00261.006742/2024-53). Confirmed by recorded decision.
// 4. The held development OD-9CF96C24 (Treasury outbound investment rule, FR Doc. 2024-25422; its note said "a person
//    decides" whether it duplicates the published OD-92676AC1): both judges opened the rule and reject it as the same
//    official act. Rejected by recorded decision (kept, with the reason).
// 6. Both judges of item 4 found the rule's notification tier (31 CFR 850.217(d), 10^23 operations) missing from the published
//    OD-92676AC1 and proposed the same sentence, checked word for word in the rule: it is added to that record's summary as a
//    correction in place (new record version, public change log line).
// 5. EV-3E9EBCB9 and EV-8EE0AF16 already carried "Rejected under owner decision 17" as their reason but were still in
//    the candidate state: the state is brought in line (rejected, by recorded decision).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDb } from '../src/open-db.js';
import { audit } from '../src/admin/auth.js';
import '../src/modules/datasets/index.js';
import { observatory } from '../src/modules/observatory/registry.js';
import { applyCheckCorrections, decideLinkByDecision, loadRecord, rejectByDecision } from '../src/modules/observatory/store.js';
import { decideUpdateArticleByPanel, unpublishUpdateArticle } from '../src/news/update-articles.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REL = 'data/research-2026-12/adjudication/final-cleanup-judges.jsonl';
const verdicts = fs.readFileSync(path.resolve(HERE, '..', REL), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
const PANEL = 'Independent judges A and B (separate sessions, model opus; final-cleanup-judges.jsonl)';
const BY = 'Final clean-up 2026-12-08 (owner decisions 15 and 17; system step, not a person\'s review)';
const STAFF = { id: null as unknown as string, name: BY };
const dry = process.argv.includes('--dry');
const agree = (item: string) => {
  const v = verdicts.filter((x) => x.item === item);
  if (v.length !== 2 || v[0].decision !== v[1].decision) throw new Error(`${item}: two agreeing verdicts needed (a third judge breaks a tie)`);
  return { decision: v[0].decision as string, reason: v.map((x) => `Judge ${x.judge}: ${x.reason}`).join(' ') };
};

const url = process.env.DATABASE_URL;
if (!url || url === 'pglite://memory') { console.error('set DATABASE_URL'); process.exit(2); }
const db = await openDb(url);
const report: Record<string, unknown> = { date: '2026-12-08', dry };
try {
  // 1
  const art = (await db.query<{ id: number; state: string }>(`SELECT id::int AS id, state FROM news_update_articles WHERE subject_key = 'launch:regrouping-2026-12'`)).rows[0];
  const v1 = agree('news_update_articles#1');
  if (art && art.state === 'held' && !dry) await decideUpdateArticleByPanel(db, art.id, { decision: v1.decision === 'reject' ? 'reject' : 'publish', reason: v1.reason, panel: PANEL });
  report.regrouping_article = { id: art?.id, before: art?.state, decision: v1.decision };
  // 2
  const launches = (await db.query<{ id: number; subject_key: string; state: string }>(`SELECT id::int AS id, subject_key, state FROM news_update_articles WHERE subject_key IN ('launch:bills-step-by-step','launch:compare-proposals','launch:debate-pages','launch:public-procurement') ORDER BY id`)).rows;
  for (const a of launches) if (a.state !== 'unpublished' && !dry) await unpublishUpdateArticle(db, a.id, BY, 'section removed (owner decision 15)');
  report.launch_articles_unpublished = launches.map((a) => ({ id: a.id, subject: a.subject_key, before: a.state }));
  // 3
  const def = observatory('enforcement')!;
  const rec = (await db.query<{ id: string }>(`SELECT id FROM obs_records WHERE key = 'research:enforcement:P4-ENF-BR-002'`)).rows[0]!;
  const link = (await db.query<{ id: number; state: string }>(`SELECT id::int AS id, state FROM obs_links WHERE record_id = $1 AND target_type = 'im_cases' AND target_id = 'IM-0A115D'`, [rec.id])).rows[0]!;
  const v2 = agree('obs_links#577');
  let r3: unknown = null;
  if (!dry) r3 = await decideLinkByDecision(db, def, rec.id, link.id, v2.decision === 'confirm' ? 'confirmed' : 'rejected', { by: PANEL, reason: v2.reason, reference: `owner decision 17 of 8 Dec 2026; ${REL}` });
  report.br002_link = { record: rec.id, link: link.id, before: link.state, decision: v2.decision, result: r3 };
  // 4
  const v4 = agree('obs_records#OD-9CF96C24');
  const od = (await db.query<{ state: string }>(`SELECT state FROM obs_records WHERE id = 'OD-9CF96C24'`)).rows[0];
  let r4: unknown = null;
  if (v4.decision === 'reject' && od && !dry) r4 = await rejectByDecision(db, observatory('observatory-developments')!, 'OD-9CF96C24', { by: PANEL, reason: `Duplicate of the published OD-92676AC1 (the same Treasury final rule, FR Doc. 2024-25422). ${v4.reason}`, reference: `owner decision 17 of 8 Dec 2026; ${REL}` });
  report.od_9cf96c24 = { before: od?.state, decision: v4.decision, result: r4 };
  // 5
  const evs = (await db.query<{ id: string; state: string; state_reason: string }>(`SELECT id, state, state_reason FROM obs_records WHERE id IN ('EV-3E9EBCB9','EV-8EE0AF16') ORDER BY id`)).rows;
  const r5: unknown[] = [];
  for (const e of evs) {
    if (!dry && /owner decision 17/.test(e.state_reason ?? '')) r5.push(await rejectByDecision(db, observatory('evaluations')!, e.id, { by: BY, reason: e.state_reason, reference: 'owner decision 17 of 8 Dec 2026 (state brought in line with the recorded rejection)' }));
  }
  report.evaluation_states = { before: evs.map((e) => ({ id: e.id, state: e.state })), result: r5 };
  // 6
  const odDef = observatory('observatory-developments')!;
  const pub = (await loadRecord(db, odDef, 'OD-92676AC1'))!;
  const NOTE = 'Covered transactions that are not prohibited must be notified to Treasury where the AI system is trained with more than 10^23 operations, or is designed for any military, government intelligence or mass-surveillance end use, or is intended for cybersecurity applications, digital forensics tools, penetration testing tools or the control of robotic systems (31 CFR 850.217(d)).';
  let r6: unknown = 'already present';
  if (!String(pub.summary ?? '').includes('850.217')) {
    const at = String(pub.summary).indexOf(' Instrument: ');
    const summary = at > 0 ? `${String(pub.summary).slice(0, at)} ${NOTE}${String(pub.summary).slice(at)}` : `${pub.summary} ${NOTE}`;
    if (!dry) r6 = await applyCheckCorrections(db, odDef, 'OD-92676AC1', { fields: { summary } }, PANEL, `Notification tier added (31 CFR 850.217(d)), checked in FR Doc. 2024-25422 by both judges (owner decision 17; ${REL})`, { allowPublished: true });
  }
  report.od_92676ac1_notification_tier = { result: r6 };
  if (!dry) await audit({ db }, STAFF, 'settled the last items waiting for a person (owner decisions 15 and 17; kept, not deleted)', 'final-cleanup-2026-12-08', report);
} finally { await db.close(); }
const out = path.resolve(HERE, '..', 'data/research-2026-12/adjudication', dry ? 'final-cleanup-decisions-dry-run.json' : 'final-cleanup-decisions-applied.json');
fs.writeFileSync(out, JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify(report, null, 2));
