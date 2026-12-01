// WP7.2: the backup container's status file on the System health page and in the alert checks (backup-status.ts).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { backupChecks, backupHealth, BACKUP_MAX_AGE_HOURS } from '../src/modules/health/backup-status.js';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aip-backup-status-'));
const file = path.join(dir, 'backup-status.json');
const env = { BACKUP_STATUS_FILE: file } as NodeJS.ProcessEnv;
const now = Date.parse('2026-12-01T12:00:00Z');
const write = (o: object) => fs.writeFileSync(file, JSON.stringify(o));
const ok = { version: 1, last_status: 'ok', last_attempt_at: '2026-12-01T01:30:00Z', last_success_at: '2026-12-01T01:30:00Z', last_success_kind: 'daily',
  last_success_file: 'aipolicy-20261201T013000Z-daily.tar.age', last_success_bytes: 46_000_000, encrypted: true, offsite: 'ok', offsite_kept: 9, warning: null };

describe('WP7.2 backup status', () => {
  it('says "not known" and raises nothing without BACKUP_STATUS_FILE (development, tests)', () => {
    expect(backupHealth({}).status).toBe('not_known');
    expect(backupChecks({})).toEqual([]);
  });
  it('a missing file is critical: no backup recorded', () => {
    fs.rmSync(file, { force: true });
    expect(backupHealth(env, now).status).toBe('none');
    expect(backupChecks(env, now).map((c) => [c.key, c.severity])).toEqual([['backup:none', 'critical']]);
  });
  it('a recent encrypted off-site backup passes every check', () => {
    write(ok);
    expect(backupHealth(env, now)).toMatchObject({ status: 'ok', age_h: 10.5, offsite: 'ok' });
    expect(backupChecks(env, now)).toEqual([]);
  });
  it(`older than ${BACKUP_MAX_AGE_HOURS} hours is critical`, () => {
    write(ok);
    const later = Date.parse('2026-12-02T04:00:00Z');
    expect(backupChecks(env, later).map((c) => c.key)).toEqual(['backup:stale']);
  });
  it('a failed attempt is critical and names the reason; the last success is kept', () => {
    write({ ...ok, last_status: 'failed', last_attempt_at: '2026-12-01T11:00:00Z', last_error: 'failed during database dump: connection refused' });
    const c = backupChecks(env, now);
    expect(c.map((x) => [x.key, x.severity])).toEqual([['backup:failed', 'critical']]);
    expect(c[0]!.detail).toContain('connection refused');
    expect(c[0]!.detail).toContain('2026-12-01T01:30:00Z');
  });
  it('a backup kept on the server only is a warning; a backup warning is passed on', () => {
    write({ ...ok, offsite: 'not_configured', encrypted: false, warning: 'some stored files changed while they were archived' });
    expect(backupChecks(env, now).map((c) => [c.key, c.severity])).toEqual([['backup:not_offsite', 'warning'], ['backup:warning', 'warning']]);
  });
});
