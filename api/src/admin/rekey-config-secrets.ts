// CLI: npm run config:rekey-secrets
// Re-encrypts every secret stored in the configuration centre (cfg_secrets, M6.7) with the newest key version of
// CONFIG_SECRETS_KEY. Rotation: add a new version to CONFIG_SECRETS_KEY ("1:<old>,2:<new>"), restart, run this (or
// Settings → Configuration → "Re-encrypt with the current key"), then remove the old version. Prints counts only,
// never a value. Recorded in the activity log as "command line".
import { loadConfig } from '../config.js';
import { openDb } from '../open-db.js';
import { migrate } from '../migrate.js';
import { rotateSecrets } from '../modules/config/store.js';

const cfg = loadConfig();
if (!cfg.configSecretsKeys) { console.error('CONFIG_SECRETS_KEY is not set: nothing to re-encrypt to.'); process.exit(1); }
const db = await openDb(cfg.databaseUrl);
await migrate(db);
const r = await rotateSecrets(db, cfg, { id: null, name: 'command line' });
console.log(`Stored secrets: ${r.secrets}; re-encrypted with key version ${r.keyVersion}: ${r.rotated}.${r.unreadable.length ? ` Not readable with the configured keys: ${r.unreadable.join(', ')}.` : ''}`);
await db.close();
