// Re-encryption of everything sealed with REPORT_ENCRYPTION_KEYS (docs/OPERATIONS.md §6), the counterpart of
// admin:rekey-totp and config:rekey-secrets. Rotation: add a new version ("1:<old>,2:<new>"), restart, run this command,
// verify, then remove the old version.
//
//   npm run registry:rekey-reports -- --dry-run   read-only: what would be re-encrypted, and whether every value reads
//   npm run registry:rekey-reports                re-encrypt every value not under the newest version
//   npm run registry:rekey-reports -- --verify    read-only: every value decrypted; "old versions in use: none" means
//                                                 the older key versions may be removed from the environment
//   (in the api container: node dist/registry/rekey-reports.js [--dry-run | --verify] [--batch N])
//
// Columns covered (each with its own authenticated data, AAD, which binds a value to its row and field):
//   reports.{story,notes,org,system,link,contact}_enc   "<ref>|<field>"
//   report_messages.body_enc                           "<ref of its report>|message"
//   report_coding.summary_enc                          "<ref>|summary"
//   report_events.rationale_enc                        "<ref>|event"
//   reader_users.email_enc / phone_enc                 "reader|<user id>|email" / "…|phone"
//   reader_login_tokens.email_enc                      "reader-login|<email hash>|email"
//   staff_users.totp_secret_enc where totp_key is 'report' or empty (secrets from before STAFF_TOTP_KEYS): moved to the
//     newest report key, or to STAFF_TOTP_KEYS when that is set (as admin:rekey-totp does).
//
// Idempotent: a value already under the newest version is not touched, so a second run changes nothing. Resumable:
// rows are processed in batches (default 200) of one transaction each, in key order; an interrupted run keeps every
// finished batch and the next run continues with what is left. A row changed by the application meanwhile is not
// overwritten (the update only applies while the stored value is still the one that was read). A value that cannot be
// decrypted with the configured keys is left as it is and counted as unreadable (exit code 1): never deleted.
// Output and the activity-log entry hold counts only, never a value, a reference or an address.
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import type { Config } from '../config.js';
import type { Db } from '../db.js';
import { toBuffer } from '../db.js';
import { decrypt, encrypt } from '../crypto.js';
import { openTotp, sealTotp, type TotpKey } from '../admin/auth.js';

interface Target {
  /** table.column, as shown in the output */
  name: string;
  /** SELECT pk (text), blob, aad, and for staff secrets totp_key; $1 = last pk of the previous batch, $2 = batch size, $3 = newest version */
  select: (onlyStale: boolean) => string;
  update: string;   // $1 pk, $2 new blob, $3 old blob [, $4 totp key]
  staff?: boolean;
}

const REPORT_FIELDS = ['story', 'notes', 'org', 'system', 'link', 'contact'] as const;
const stale = (col: string, on: boolean) => (on ? ` AND get_byte(${col}, 0) <> $3` : ' AND $3::int IS NOT NULL');
export const TARGETS: Target[] = [
  ...REPORT_FIELDS.map((f): Target => ({
    name: `reports.${f}_enc`,
    select: (s) => `SELECT id::text AS pk, ${f}_enc AS blob, ref || '|${f}' AS aad FROM reports WHERE ${f}_enc IS NOT NULL AND id::text > $1${stale(`${f}_enc`, s)} ORDER BY id::text LIMIT $2`,
    update: `UPDATE reports SET ${f}_enc = $2 WHERE id::text = $1 AND ${f}_enc = $3`,
  })),
  { name: 'report_messages.body_enc',
    select: (s) => `SELECT m.id::text AS pk, m.body_enc AS blob, r.ref || '|message' AS aad FROM report_messages m JOIN reports r ON r.id = m.report_id WHERE m.id::text > $1${stale('m.body_enc', s)} ORDER BY m.id::text LIMIT $2`,
    update: `UPDATE report_messages SET body_enc = $2 WHERE id::text = $1 AND body_enc = $3` },
  { name: 'report_coding.summary_enc',
    select: (s) => `SELECT c.report_id::text AS pk, c.summary_enc AS blob, r.ref || '|summary' AS aad FROM report_coding c JOIN reports r ON r.id = c.report_id WHERE c.summary_enc IS NOT NULL AND c.report_id::text > $1${stale('c.summary_enc', s)} ORDER BY c.report_id::text LIMIT $2`,
    update: `UPDATE report_coding SET summary_enc = $2 WHERE report_id::text = $1 AND summary_enc = $3` },
  { name: 'report_events.rationale_enc',
    select: (s) => `SELECT e.id::text AS pk, e.rationale_enc AS blob, r.ref || '|event' AS aad FROM report_events e JOIN reports r ON r.id = e.report_id WHERE e.rationale_enc IS NOT NULL AND e.id::text > $1${stale('e.rationale_enc', s)} ORDER BY e.id::text LIMIT $2`,
    update: `UPDATE report_events SET rationale_enc = $2 WHERE id::text = $1 AND rationale_enc = $3` },
  { name: 'reader_users.email_enc',
    select: (s) => `SELECT id::text AS pk, email_enc AS blob, 'reader|' || id::text || '|email' AS aad FROM reader_users WHERE email_enc IS NOT NULL AND id::text > $1${stale('email_enc', s)} ORDER BY id::text LIMIT $2`,
    update: `UPDATE reader_users SET email_enc = $2 WHERE id::text = $1 AND email_enc = $3` },
  { name: 'reader_users.phone_enc',
    select: (s) => `SELECT id::text AS pk, phone_enc AS blob, 'reader|' || id::text || '|phone' AS aad FROM reader_users WHERE phone_enc IS NOT NULL AND id::text > $1${stale('phone_enc', s)} ORDER BY id::text LIMIT $2`,
    update: `UPDATE reader_users SET phone_enc = $2 WHERE id::text = $1 AND phone_enc = $3` },
  { name: 'reader_login_tokens.email_enc',
    select: (s) => `SELECT token_hash AS pk, email_enc AS blob, 'reader-login|' || email_hash || '|email' AS aad FROM reader_login_tokens WHERE email_enc IS NOT NULL AND token_hash > $1${stale('email_enc', s)} ORDER BY token_hash LIMIT $2`,
    update: `UPDATE reader_login_tokens SET email_enc = $2 WHERE token_hash = $1 AND email_enc = $3` },
  // Staff two-step secrets still under the report keys. All of them are "stale" here: the target is STAFF_TOTP_KEYS when
  // set; otherwise only those not under the newest report version.
  { name: 'staff_users.totp_secret_enc (report key)', staff: true,
    select: (s) => `SELECT id::text AS pk, totp_secret_enc AS blob, totp_key FROM staff_users WHERE totp_secret_enc IS NOT NULL AND coalesce(totp_key, 'report') = 'report' AND id::text > $1${stale('totp_secret_enc', s)} ORDER BY id::text LIMIT $2`,
    update: `UPDATE staff_users SET totp_secret_enc = $2, totp_key = $4 WHERE id::text = $1 AND totp_secret_enc = $3` },
];

export interface ColumnResult { column: string; values: number; by_version: Record<string, number>; unreadable: number; stale: number; reencrypted: number }
export interface RekeyResult { mode: 'dry-run' | 'verify' | 'rekey'; newest_version: number; columns: ColumnResult[]; values: number; stale: number; reencrypted: number; unreadable: number;
  /** Key versions other than the newest that values still use (after a run: none, unless a value is unreadable). */
  old_versions_in_use: number[] }

type Keys = Pick<Config, 'reportKeys' | 'staffTotpKeys'>;

/**
 * Scans (dry-run, verify) or re-encrypts (rekey) every report-key column. dry-run and verify never write.
 * `batch` rows per transaction; `onBatch` is called after each committed batch (progress, tests).
 */
export async function rekeyReports(db: Db, cfg: Keys, mode: RekeyResult['mode'], o: { batch?: number; onBatch?: (column: string, done: number) => void | Promise<void> } = {}): Promise<RekeyResult> {
  const newest = Math.max(...cfg.reportKeys.keys());
  const batch = Math.max(1, Math.min(5000, o.batch ?? 200));
  const columns: ColumnResult[] = [];
  for (const t of TARGETS) {
    const res: ColumnResult = { column: t.name, values: 0, by_version: {}, unreadable: 0, stale: 0, reencrypted: 0 };
    // Counting pass (read-only): every value, by key version, and whether it reads.
    let last = '';
    for (;;) {
      const rows = (await db.query<{ pk: string; blob: unknown; aad?: string; totp_key?: TotpKey | null }>(t.select(false), [last, batch, newest])).rows;
      if (!rows.length) break;
      for (const r of rows) {
        const blob = toBuffer(r.blob)!;
        res.values++;
        res.by_version[String(blob[0])] = (res.by_version[String(blob[0])] ?? 0) + 1;
        let ok = true;
        try { if (t.staff) openTotp(cfg, blob, r.totp_key ?? null, r.pk); else decrypt(cfg.reportKeys, blob, r.aad!); } catch { ok = false; }
        if (!ok) res.unreadable++;
        else if (t.staff ? !!cfg.staffTotpKeys || blob[0] !== newest : blob[0] !== newest) res.stale++;
      }
      last = rows.at(-1)!.pk;
    }
    if (mode === 'rekey' && res.stale) {
      // Writing pass: only rows not under the newest version (all report-key staff secrets when STAFF_TOTP_KEYS is set).
      last = '';
      for (;;) {
        const rows = (await db.query<{ pk: string; blob: unknown; aad?: string; totp_key?: TotpKey | null }>(t.select(!(t.staff && cfg.staffTotpKeys)), [last, batch, newest])).rows;
        if (!rows.length) break;
        await db.transaction(async (tx) => {
          for (const r of rows) {
            const blob = toBuffer(r.blob)!;
            let sealed: { blob: Buffer; key?: TotpKey };
            try {
              sealed = t.staff ? sealTotp(cfg, openTotp(cfg, blob, r.totp_key ?? null, r.pk), r.pk) : { blob: encrypt(cfg.reportKeys, decrypt(cfg.reportKeys, blob, r.aad!), r.aad!) };
            } catch { continue; }   // unreadable: counted above, left as it is
            const n = (await tx.query<{ n: number }>(`WITH u AS (${t.update} RETURNING 1) SELECT count(*)::int AS n FROM u`, t.staff ? [r.pk, sealed.blob, blob, sealed.key] : [r.pk, sealed.blob, blob])).rows[0]!.n;
            res.reencrypted += n;
          }
        });
        last = rows.at(-1)!.pk;
        await o.onBatch?.(t.name, res.reencrypted);
      }
    }
    columns.push(res);
  }
  // Versions still in use after this run: for dry-run / verify as found; for a run, recounted from the database.
  const inUse = new Set<number>();
  if (mode === 'rekey') {
    for (const t of TARGETS) {
      let last = '';
      for (;;) {
        const rows = (await db.query<{ pk: string; blob: unknown }>(t.select(true), [last, batch, newest])).rows;
        if (!rows.length) break;
        for (const r of rows) inUse.add(toBuffer(r.blob)![0]!);
        last = rows.at(-1)!.pk;
      }
    }
  } else for (const c of columns) for (const v of Object.keys(c.by_version)) if (Number(v) !== newest) inUse.add(Number(v));
  const sum = (k: 'values' | 'stale' | 'reencrypted' | 'unreadable') => columns.reduce((a, c) => a + c[k], 0);
  return { mode, newest_version: newest, columns, values: sum('values'), stale: sum('stale'), reencrypted: sum('reencrypted'), unreadable: sum('unreadable'), old_versions_in_use: [...inUse].sort((a, b) => a - b) };
}

// CLI
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const { loadConfig } = await import('../config.js');
  const { openDb } = await import('../open-db.js');
  const { migrate } = await import('../migrate.js');
  const args = process.argv.slice(2);
  const mode: RekeyResult['mode'] = args.includes('--verify') ? 'verify' : args.includes('--dry-run') ? 'dry-run' : 'rekey';
  const bi = args.indexOf('--batch');
  const cfg = loadConfig();
  const db = await openDb(cfg.databaseUrl);
  if (mode === 'rekey') await migrate(db);   // dry-run and verify write nothing, not even a migration
  const r = await rekeyReports(db, cfg, mode, { batch: bi >= 0 ? Number(args[bi + 1]) : undefined,
    onBatch: (col, n) => { if (n && n % 1000 < 200) console.log(`  … ${col}: ${n} re-encrypted so far`); } });
  console.log(`Report key versions configured: ${[...cfg.reportKeys.keys()].sort((a, b) => a - b).join(', ')}; newest: ${r.newest_version}.${mode === 'dry-run' ? ' (dry run: nothing is written)' : mode === 'verify' ? ' (verification: nothing is written)' : ''}`);
  for (const c of r.columns) if (c.values) console.log(`  ${c.column}: ${c.values} values (${mode === 'rekey' ? 'before: ' : ''}${Object.entries(c.by_version).map(([v, n]) => `v${v} ${n}`).join(', ')}); ${mode === 'rekey' ? `re-encrypted ${c.reencrypted}` : `to re-encrypt ${c.stale}`}${c.unreadable ? `; UNREADABLE ${c.unreadable}` : ''}`);
  console.log(`Total: ${r.values} values; ${mode === 'rekey' ? `re-encrypted now: ${r.reencrypted}` : `to re-encrypt: ${r.stale}`}; unreadable with the configured keys: ${r.unreadable}.`);
  console.log(r.old_versions_in_use.length ? `Older key versions still in use: ${r.old_versions_in_use.join(', ')} — keep them in REPORT_ENCRYPTION_KEYS.` : 'Older key versions in use: none — older versions may be removed from REPORT_ENCRYPTION_KEYS.');
  if (mode === 'rekey' && r.reencrypted) await db.query(`INSERT INTO admin_audit (actor_name, action, detail) VALUES ('command line', 're-encrypted the report-key columns with the newest REPORT_ENCRYPTION_KEYS version', $1::jsonb)`,
    [JSON.stringify({ newest_version: r.newest_version, reencrypted: r.reencrypted, unreadable: r.unreadable, columns: Object.fromEntries(r.columns.filter((c) => c.reencrypted).map((c) => [c.column, c.reencrypted])) })]);
  await db.close();
  process.exitCode = r.unreadable ? 1 : 0;
}
