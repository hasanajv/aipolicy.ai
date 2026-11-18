// M6.7 — configuration centre storage: typed settings with history, and write-only secrets (AES-256-GCM).
//
//   * Every change runs in one transaction that writes the value, a cfg_history row (with the previous value) and an
//     admin_audit entry (hash-chained by the database), so a change is never recorded half.
//   * Secrets: encrypted with CONFIG_SECRETS_KEY (Config.configSecretsKeys), AAD "cfg-secret|<name>" so a ciphertext
//     cannot be moved to another name. Without the key every write is refused (`secrets_key_missing`). Nothing in this
//     file returns a secret's value except resolveSecret(), which is for server-side consumers only and never reaches
//     a route. History and audit entries of a secret never contain the value, its length or any part of it.
import type { Config } from '../../config.js';
import type { Db } from '../../db.js';
import { toBuffer } from '../../db.js';
import { encrypt, decrypt } from '../../crypto.js';
import { SETTINGS, SECRETS, settingDef, secretDef, validateSetting, type SettingDef } from './registry.js';

export class ConfigError extends Error {
  constructor(public readonly code: string, public readonly status: 400 | 403 | 404 | 409 = 400, message?: string) { super(message ?? code); }
}
export interface Actor { id: string | null; name: string }

const iso = (d: unknown) => (d == null ? null : new Date(d as string).toISOString());
const auditRow = (tx: Db, actor: Actor, action: string, target: string, detail: Record<string, unknown>) =>
  tx.query('INSERT INTO admin_audit (actor_id, actor_name, action, target, detail) VALUES ($1,$2,$3,$4,$5::jsonb)', [actor.id, actor.name, action, target, JSON.stringify(detail)]);
const history = (tx: Db, kind: 'setting' | 'secret', key: string, action: string, previous: unknown, next: unknown, actor: Actor, reason?: string | null) =>
  tx.query('INSERT INTO cfg_history (kind, key, action, previous, next, actor_id, actor_name, reason) VALUES ($1,$2,$3,$4::jsonb,$5::jsonb,$6,$7,$8)',
    [kind, key, action, previous === undefined ? null : JSON.stringify(previous), next === undefined ? null : JSON.stringify(next), actor.id, actor.name, reason ?? null]);

// ------------------------------------------------------------------ settings
type ValueRow = { key: string; value: unknown; updated_by: string; updated_at: unknown };

/** A setting's current value (its default when nothing is stored). For server-side consumers. */
export async function getSetting<T = unknown>(db: Db, key: string): Promise<T> {
  const def = settingDef(key);
  if (!def) throw new ConfigError('unknown_setting', 404);
  const row = (await db.query<{ value: unknown }>('SELECT value FROM cfg_values WHERE key = $1', [key])).rows[0];
  const ok = row ? validateSetting(def, row.value) : null;
  return (ok && ok.ok ? ok.value : def.default) as T;
}

export async function listSettings(db: Db, env: NodeJS.ProcessEnv = process.env) {
  const rows = new Map((await db.query<ValueRow>('SELECT key, value, updated_by, updated_at FROM cfg_values')).rows.map((r) => [r.key, r]));
  return SETTINGS.map((d) => {
    const r = rows.get(d.key);
    // A text setting's pattern goes out as its source; envOverride: the environment sets this value and wins (never the value itself).
    return { ...d, pattern: d.pattern?.source, envOverride: d.envVar ? !!env[d.envVar]?.trim() : undefined,
      value: r ? r.value : d.default, isDefault: !r, updatedBy: r?.updated_by ?? null, updatedAt: iso(r?.updated_at) };
  });
}

const current = async (tx: Db, def: SettingDef) => {
  const r = (await tx.query<{ value: unknown }>('SELECT value FROM cfg_values WHERE key = $1 FOR UPDATE', [def.key])).rows[0];
  return { stored: !!r, value: r ? r.value : def.default };
};

/** Sets a setting (validated against its definition). The caller checks who may change it (def.editBy). */
export async function setSetting(db: Db, key: string, raw: unknown, actor: Actor, reason?: string | null) {
  const def = settingDef(key);
  if (!def) throw new ConfigError('unknown_setting', 404);
  const v = validateSetting(def, raw);
  if (!v.ok) throw new ConfigError('invalid', 400, v.error);
  return db.transaction(async (tx) => {
    const prev = await current(tx, def);
    if (JSON.stringify(prev.value) === JSON.stringify(v.value) && prev.stored) return { changed: false, previous: prev.value, value: v.value };
    await tx.query(`INSERT INTO cfg_values (key, value, updated_by_id, updated_by, updated_at) VALUES ($1,$2::jsonb,$3,$4,now())
      ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_by_id = EXCLUDED.updated_by_id, updated_by = EXCLUDED.updated_by, updated_at = now()`,
      [key, JSON.stringify(v.value), actor.id, actor.name]);
    await history(tx, 'setting', key, 'set', prev.value, v.value, actor, reason);
    await auditRow(tx, actor, `changed setting ${key}`, key, { previous: prev.value, value: v.value, ...(reason ? { reason } : {}) });
    return { changed: true, previous: prev.value, value: v.value };
  });
}

/** Back to the default (the stored row is removed; the history keeps both values). */
export async function resetSetting(db: Db, key: string, actor: Actor, reason?: string | null) {
  const def = settingDef(key);
  if (!def) throw new ConfigError('unknown_setting', 404);
  return db.transaction(async (tx) => {
    const prev = await current(tx, def);
    if (!prev.stored) return { changed: false, value: def.default };
    await tx.query('DELETE FROM cfg_values WHERE key = $1', [key]);
    await history(tx, 'setting', key, 'reset', prev.value, def.default, actor, reason);
    await auditRow(tx, actor, `reset setting ${key} to its default`, key, { previous: prev.value, value: def.default, ...(reason ? { reason } : {}) });
    return { changed: true, previous: prev.value, value: def.default };
  });
}

/** Change history of one setting or secret (newest first). Secrets' rows never hold a value. */
export async function changeHistory(db: Db, kind: 'setting' | 'secret', key: string, limit = 50) {
  const { rows } = await db.query<any>('SELECT id, action, previous, next, actor_name, reason, at FROM cfg_history WHERE kind = $1 AND key = $2 ORDER BY at DESC, id DESC LIMIT $3',
    [kind, key, Math.max(1, Math.min(200, limit))]);
  return rows.map((r) => ({ id: Number(r.id), action: r.action, previous: r.previous, next: r.next, by: r.actor_name, reason: r.reason, at: iso(r.at) }));
}

// ------------------------------------------------------------------ secrets
const aad = (name: string) => `cfg-secret|${name}`;
const currentVersion = (keys: Map<number, Buffer>) => Math.max(...keys.keys());
const needKeys = (cfg: Pick<Config, 'configSecretsKeys'>) => {
  if (!cfg.configSecretsKeys) throw new ConfigError('secrets_key_missing', 409, 'CONFIG_SECRETS_KEY is not set on the server: secrets cannot be stored. Add it to deploy/.env (docs/ROLES-AND-CONFIG.md).');
  return cfg.configSecretsKeys;
};

/** What the browser may know about each secret: set or not, by whom and when, where the effective value comes from. */
export async function secretStatus(db: Db, cfg: Config, env: NodeJS.ProcessEnv = process.env) {
  const rows = new Map((await db.query<{ name: string; key_version: number; set_by: string; set_at: unknown; rotated_at: unknown }>(
    'SELECT name, key_version, set_by, set_at, rotated_at FROM cfg_secrets')).rows.map((r) => [r.name, r]));
  const cur = cfg.configSecretsKeys ? currentVersion(cfg.configSecretsKeys) : null;
  return {
    keyConfigured: !!cfg.configSecretsKeys, currentKeyVersion: cur,
    items: SECRETS.map((d) => {
      const r = rows.get(d.name);
      const envSet = d.envSet(cfg, env);
      return { name: d.name, group: d.group, label: d.label, envVar: d.envVar, usedBy: d.usedBy,
        stored: !!r, setBy: r?.set_by ?? null, setAt: iso(r?.set_at), rotatedAt: iso(r?.rotated_at),
        keyVersion: r ? Number(r.key_version) : null, needsRotation: !!r && cur != null && Number(r.key_version) !== cur,
        envSet, effective: envSet ? 'environment' : r ? 'stored' : 'none' };
    }),
  };
}

/** Stores (or replaces) a secret. Refused without CONFIG_SECRETS_KEY. */
export async function setSecret(db: Db, cfg: Pick<Config, 'configSecretsKeys'>, name: string, value: unknown, actor: Actor) {
  const def = secretDef(name);
  if (!def) throw new ConfigError('unknown_secret', 404);
  const keys = needKeys(cfg);
  if (typeof value !== 'string') throw new ConfigError('invalid', 400, 'expected text');
  const v = value.trim();
  if (v.length < def.minLength || v.length > 4096 || /[\r\n\0]/.test(v) || (def.pattern && !def.pattern.test(v))) throw new ConfigError('invalid', 400, 'this does not look like a valid value');
  const blob = encrypt(keys, v, aad(name));
  const version = currentVersion(keys);
  return db.transaction(async (tx) => {
    const had = (await tx.query('SELECT 1 FROM cfg_secrets WHERE name = $1 FOR UPDATE', [name])).rows.length > 0;
    await tx.query(`INSERT INTO cfg_secrets (name, ciphertext, key_version, set_by_id, set_by, set_at, rotated_at) VALUES ($1,$2,$3,$4,$5,now(),NULL)
      ON CONFLICT (name) DO UPDATE SET ciphertext = EXCLUDED.ciphertext, key_version = EXCLUDED.key_version, set_by_id = EXCLUDED.set_by_id, set_by = EXCLUDED.set_by, set_at = now(), rotated_at = NULL`,
      [name, blob, version, actor.id, actor.name]);
    await history(tx, 'secret', name, 'set', { stored: had }, { stored: true, keyVersion: version }, actor);
    await auditRow(tx, actor, had ? `replaced secret ${name}` : `set secret ${name}`, name, { keyVersion: version });
    return { ok: true, replaced: had };
  });
}

/** Removes a stored secret (an environment value, if any, is unaffected). Allowed without the key. */
export async function clearSecret(db: Db, name: string, actor: Actor) {
  if (!secretDef(name)) throw new ConfigError('unknown_secret', 404);
  return db.transaction(async (tx) => {
    const gone = (await tx.query('DELETE FROM cfg_secrets WHERE name = $1 RETURNING name', [name])).rows.length > 0;
    if (!gone) return { ok: true, cleared: false };
    await history(tx, 'secret', name, 'cleared', { stored: true }, { stored: false }, actor);
    await auditRow(tx, actor, `cleared secret ${name}`, name, {});
    return { ok: true, cleared: true };
  });
}

/** Re-encrypts every stored secret with the current key version (after adding a new key to CONFIG_SECRETS_KEY). */
export async function rotateSecrets(db: Db, cfg: Pick<Config, 'configSecretsKeys'>, actor: Actor) {
  const keys = needKeys(cfg);
  const version = currentVersion(keys);
  return db.transaction(async (tx) => {
    const rows = (await tx.query<{ name: string; ciphertext: unknown; key_version: number }>('SELECT name, ciphertext, key_version FROM cfg_secrets ORDER BY name FOR UPDATE')).rows;
    const rotated: string[] = [], unreadable: string[] = [];
    for (const r of rows) {
      if (Number(r.key_version) === version) continue;
      let plain: string;
      try { plain = decrypt(keys, toBuffer(r.ciphertext)!, aad(r.name)); } catch { unreadable.push(r.name); continue; }
      await tx.query('UPDATE cfg_secrets SET ciphertext = $2, key_version = $3, rotated_at = now() WHERE name = $1', [r.name, encrypt(keys, plain, aad(r.name)), version]);
      await history(tx, 'secret', r.name, 'rotated', { keyVersion: Number(r.key_version) }, { keyVersion: version }, actor);
      rotated.push(r.name);
    }
    await auditRow(tx, actor, 're-encrypted the stored secrets with the current key', 'cfg_secrets', { keyVersion: version, rotated, unreadable });
    return { secrets: rows.length, rotated: rotated.length, unreadable, keyVersion: version };
  });
}

/**
 * The effective value of a secret for SERVER-SIDE use only (never returned by a route): the environment value when the
 * environment provides one, else the stored value, else undefined. A stored value that cannot be decrypted (key
 * missing or rotated away) is treated as absent.
 */
export async function resolveSecret(db: Db, cfg: Config, name: string, env: NodeJS.ProcessEnv = process.env): Promise<string | undefined> {
  const def = secretDef(name);
  if (!def) throw new ConfigError('unknown_secret', 404);
  const fromEnv = env[def.envVar];
  if (fromEnv && fromEnv.trim()) return fromEnv.trim();
  if (!cfg.configSecretsKeys) return undefined;
  const r = (await db.query<{ ciphertext: unknown }>('SELECT ciphertext FROM cfg_secrets WHERE name = $1', [name])).rows[0];
  if (!r) return undefined;
  try { return decrypt(cfg.configSecretsKeys, toBuffer(r.ciphertext)!, aad(name)); } catch { return undefined; }
}
