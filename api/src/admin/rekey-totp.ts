// CLI: npm run admin:rekey-totp
// Re-encrypts every stored staff two-step secret with the current STAFF_TOTP_KEYS key (M1.3). Run once after
// STAFF_TOTP_KEYS is added to deploy/.env (secrets written before used REPORT_ENCRYPTION_KEYS), and after adding a
// new STAFF_TOTP_KEYS version. Sign-in does the same for each person at their next sign-in, so this is optional; it
// makes the move complete at once. Keep the old keys in the environment until this has run.
import { loadConfig } from '../config.js';
import { openDb } from '../open-db.js';
import { migrate } from '../migrate.js';
import { rekeyAllTotp } from './auth.js';

const cfg = loadConfig();
if (!cfg.staffTotpKeys) { console.error('STAFF_TOTP_KEYS is not set. Add it to the environment first (see api/.env.example).'); process.exit(1); }
const db = await openDb(cfg.databaseUrl);
await migrate(db);
const r = await rekeyAllTotp(db, cfg);
if (r.rekeyed) await db.query(`INSERT INTO admin_audit (actor_name, action, detail) VALUES ('command line', 're-encrypted the two-step secrets with STAFF_TOTP_KEYS', $1::jsonb)`, [JSON.stringify(r)]);
console.log(`Two-step secrets: ${r.secrets}; re-encrypted now: ${r.rekeyed}.`);
await db.close();
