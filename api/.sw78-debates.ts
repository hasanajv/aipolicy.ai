import { openDb } from './src/open-db.js';
import { migrate } from './src/migrate.js';
import { recordBalance, liveFromDb } from './src/modules/debates/index.js';
import { runImport, writeLive } from './src/jobs/debates-import.js';
const db = await openDb(process.env.DATABASE_URL!);
await migrate(db);
const imp = await runImport(db, { file: null });
console.log('import', JSON.stringify(imp.counts));
const by = 'Claude Opus 5.5 (balance check, 8 Dec 2026; owner decision 17)';
const notes: Record<string, string> = {
  'p10-debate-us-preemption': 'Both sides on record in their own words (White House and Justice Department for national rules; state attorneys general against broad preemption; Anthropic for a federal floor). Events in date order, neutral verbs; the Colorado case marked unproven. No loaded words in aipolicy text.',
  'p10-debate-liability': 'Liability side (AI LEAD Act sponsor), regulation-plus-liability side (Anthropic) and the White House caution against open-ended liability, in date order; the White House quote keeps its context (section on children). Neutral wording.',
  'p10-debate-eu-simplification': 'The legislators\' stated reason for the delay and the EDPB/EDPS call to keep the original timeline where possible, in date order; procedure events from the Legislative Observatory only. Neutral wording.',
  'p10-debate-international': 'Government of China (multilateral dialogue) and Anthropic (support for the US-China channel; conditions for agreements), in date order; endorsers counted as the official release states. Neutral wording.',
};
for (const [key, note] of Object.entries(notes)) await recordBalance(db, key, { by, status: 'passed', note, complete: true });
const live = await liveFromDb(db);
writeLive(live);
console.log(JSON.stringify(live.debatesStatus), live.debates.map((d: any) => d.slug));
await db.close();
