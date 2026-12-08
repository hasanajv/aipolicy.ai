// Command line for the "aipolicy update" articles (Monday prompt of 7 Dec 2026, Phase 4 item 6). Used by Claude Code in the
// monthly research session (docs/prompts/MONTHLY-RESEARCH.md); the platform's AI is not involved. Every article is built
// from its fixed template and checked against the facts before it is saved; held kinds wait for the owner.
//
//   npm run news:update-article -- roundup [YYYY-MM]                    the monthly round-up (after an approved update)
//   npm run news:update-article -- <kind> <subject_key> <facts.json> [<publish-at>]
//                                                   launch | index_edition | promise_status | bill_stage | correction;
//                                                   with a future ISO date-time the article is scheduled for then
//   npm run news:update-article -- list                                 every update article and its state
//   npm run news:update-article -- templates                            the templates and the facts each needs
import { readFileSync } from 'node:fs';
import { loadConfig } from '../config.js';
import { openDb } from '../open-db.js';
import { migrate } from '../migrate.js';
import { listUpdateArticles, writeRoundup, writeUpdateArticle, UPDATE_KINDS, TEMPLATES, type UpdateKind } from './update-articles.js';

const [cmd, a1, a2, a3] = process.argv.slice(2);
const by = 'monthly research session';
if (cmd === 'templates') {
  for (const k of UPDATE_KINDS) console.log(`${k}: ${TEMPLATES[k].label}`);
  process.exit(0);
}
const db = await openDb(process.env.DATABASE_URL || loadConfig().databaseUrl);   // the database only: no other server setting is needed here
await migrate(db);
try {
  if (cmd === 'roundup') console.log(JSON.stringify(await writeRoundup(db, { by, month: a1 }), null, 2));
  else if (cmd === 'list') { const l = await listUpdateArticles(db); for (const x of l.items) console.log(`#${x.id} ${x.state.padEnd(11)} ${x.kind.padEnd(14)} ${x.headline}`); console.log(JSON.stringify(l.limits)); }
  else if (UPDATE_KINDS.includes(cmd as UpdateKind) && cmd !== 'roundup' && a1 && a2) console.log(JSON.stringify(await writeUpdateArticle(db, cmd as UpdateKind, a1, JSON.parse(readFileSync(a2, 'utf8')), { by, scheduledFor: a3 ? new Date(a3) : null }), null, 2));
  else { console.error('Usage: roundup [YYYY-MM] | <kind> <subject_key> <facts.json> [<publish-at>] | list | templates'); process.exitCode = 2; }
} catch (e) { console.error((e as Error).message); process.exitCode = 1; }
finally { await db.close(); }
