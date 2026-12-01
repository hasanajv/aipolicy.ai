// WP7.2 — backups on the System health page and in the alert e-mails (docs/OPERATIONS.md §9). Backups are made outside
// the application (deploy/backup/backup.sh in the `backup` container); after every attempt it writes a small JSON status
// file into a volume the API mounts read-only. Its path is BACKUP_STATUS_FILE. Without that setting (development, tests)
// the report says "not known", as before. Nothing here is public: only the admin health page and the alert job read it.
import fs from 'node:fs';
import type { Check } from './report.js';

/** A backup is due every night; with no successful one for this long, the health page and the alert e-mail say so. */
export const BACKUP_MAX_AGE_HOURS = 26;

const NOTE_UNKNOWN = 'Backups are made outside the application (deploy/backup) and BACKUP_STATUS_FILE is not set here, so this panel cannot tell whether the last one succeeded. On the server, see docs/OPERATIONS.md §9.';

export function backupHealth(env: NodeJS.ProcessEnv = process.env, now = Date.now()) {
  const file = env.BACKUP_STATUS_FILE?.trim();
  if (!file) return { status: 'not_known' as const, note: NOTE_UNKNOWN };
  let s: any;
  try { s = JSON.parse(fs.readFileSync(file, 'utf8')); } catch {
    return { status: 'none' as const, note: 'No backup has been recorded yet (the status file does not exist or cannot be read). The first nightly backup writes it; or run one by hand (docs/OPERATIONS.md §9).' };
  }
  const last = s?.last_success_at ? Date.parse(s.last_success_at) : NaN;
  const age_h = Number.isFinite(last) ? Math.round(((now - last) / 3_600_000) * 10) / 10 : null;
  const status = s?.last_status === 'failed' ? 'failed' : age_h == null || age_h > BACKUP_MAX_AGE_HOURS ? 'stale' : 'ok';
  return {
    status, age_h, max_age_h: BACKUP_MAX_AGE_HOURS,
    last_attempt_at: s.last_attempt_at ?? null, last_attempt_kind: s.last_attempt_kind ?? null, last_error: s.last_error ?? null,
    last_success_at: s.last_success_at ?? null, last_success_kind: s.last_success_kind ?? null, last_success_file: s.last_success_file ?? null,
    last_success_bytes: s.last_success_bytes ?? null, encrypted: s.encrypted ?? null, offsite: s.offsite ?? null, offsite_kept: s.offsite_kept ?? null,
    target: s.target ?? null, retention: s.retention ?? null, warning: s.warning ?? null,
  };
}

/** Checks for the health page and the alert e-mails (job system-health). None without BACKUP_STATUS_FILE. */
export function backupChecks(env: NodeJS.ProcessEnv = process.env, now = Date.now()): Check[] {
  const b = backupHealth(env, now);
  const base = { category: 'platform' as const, link: '#/system-health', capability: 'health:view' };
  if (b.status === 'not_known') return [];
  if (b.status === 'none') return [{ ...base, key: 'backup:none', severity: 'critical', title: 'No backup has been recorded', detail: ('note' in b ? b.note : null) ?? null }];
  const out: Check[] = [];
  if (b.status === 'failed') out.push({ ...base, key: 'backup:failed', severity: 'critical', title: 'The last backup failed',
    detail: `${b.last_error ?? 'No reason recorded.'} Last successful backup: ${b.last_success_at ?? 'none'}.` });
  else if (b.status === 'stale') out.push({ ...base, key: 'backup:stale', severity: 'critical', title: `No successful backup for more than ${BACKUP_MAX_AGE_HOURS} hours`,
    detail: `Last successful backup: ${b.last_success_at ?? 'none'}. Is the backup container running? (docs/OPERATIONS.md §9)` });
  if (b.status !== 'failed' && b.offsite !== 'ok') out.push({ ...base, key: 'backup:not_offsite', severity: 'warning', title: 'Backups are not copied off the server',
    detail: 'BACKUP_REMOTE and BACKUP_AGE_RECIPIENTS are not set: a backup that stays on the server is lost with the server (docs/OPERATIONS.md §9.2).' });
  if (b.warning) out.push({ ...base, key: 'backup:warning', severity: 'warning', title: 'The last backup has a warning', detail: b.warning });
  return out;
}
