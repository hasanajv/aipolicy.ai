// npm run lab:arm2 -- <study slug> [--models openai:<model id>,anthropic:<model id>] [--temps 0,0.7] [--lang en] [--limit n] [--dry-run]
// Runs the AI-only benchmark of a study's inbox task and stores every call. --dry-run prints what would be sent and calls nothing.
import { loadConfig } from '../config.js';
import { openDb } from '../open-db.js';
import { migrate } from '../migrate.js';
import { createAi } from '../ai/llm.js';
import { arm2Settings, runArm2, summariseArm2, arm2Rows, Arm2Refused, type Arm2Model } from './arm2.js';

const args = process.argv.slice(2);
const opt = (name: string) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : undefined; };
const slug = args.find((a, i) => !a.startsWith('--') && !(i > 0 && ['--models', '--temps', '--lang', '--limit'].includes(args[i - 1]!)));
if (!slug) { console.error('Usage: npm run lab:arm2 -- <study slug> [--models openai:<id>,anthropic:<id>] [--temps 0,0.7] [--lang en] [--limit n] [--dry-run]'); process.exit(1); }
const cfg = loadConfig();
const db = await openDb(cfg.databaseUrl);
await migrate(db);
const ai = createAi(cfg.ai, db);
try {
  const e = (await db.query<any>('SELECT * FROM experiments WHERE slug = $1', [slug])).rows[0];
  if (!e) throw new Arm2Refused(`No study with the slug “${slug}”.`);
  const s = await arm2Settings(db, ai);
  const models: Arm2Model[] = opt('models') ? opt('models')!.split(',').map((m) => { const [provider, ...rest] = m.split(':'); return { provider: provider as Arm2Model['provider'], model: rest.join(':') }; }) : s.models;
  const temps = opt('temps') ? opt('temps')!.split(',').map(Number) : s.temperatures;
  const dry = args.includes('--dry-run');
  const r = await runArm2({ db, ai }, e, { models, temps, by: 'command line', dryRun: dry, lang: opt('lang') ?? 'en', limit: opt('limit') ? Number(opt('limit')) : undefined, settings: s });
  if (dry) {
    console.log(`\nDry run — nothing was sent. ${r.prompts.length} combinations × ${models.length} model(s) × ${temps.length} temperature(s) = ${r.prompts.length * models.length * temps.length} calls.`);
    console.log(`Models: ${models.map((m) => `${m.provider}:${m.model}`).join(', ') || '(none set)'} · temperatures: ${temps.join(', ')}\n\n--- SYSTEM ---\n${r.prompts[0]!.system}\n--- USER (first of ${r.prompts.length}: case ${r.prompts[0]!.case}, profile ${r.prompts[0]!.profile}) ---\n${r.prompts[0]!.user}`);
  } else {
    console.log(`\nRun ${r.runId}: ${r.called} calls, ${r.parsed} readable, ${r.failed} failed${r.stopped ? ` (${r.stopped})` : ''}.`);
    for (const g of summariseArm2((await arm2Rows(db, e.id)).filter((x) => x.run_id === r.runId), e.design)) console.log(`  ${g.provider}:${g.modelAsked} (reported: ${g.model ?? '—'}) @ ${g.temperature}: accuracy ${g.accuracy.pct ?? '—'}% of ${g.parsed} readable`);
  }
} catch (err) { console.error(err instanceof Arm2Refused ? err.message : String((err as Error).stack ?? err)); process.exitCode = 1; }
await db.close();
