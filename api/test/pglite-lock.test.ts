// Technical backbone review of 1 Dec 2026, §2.7 / §8 "pglite-lock": a PGlite folder has one owner. A second open of a
// locked folder throws; a lock left behind by a dead process is recovered; closing releases the lock. PGlite only (the
// lock belongs to the embedded engine; PostgreSQL has its own).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { describe, it, expect } from 'vitest';
import { openPglite, acquireFolderLock, LOCK_FILE, PgliteLockedError, UNREADABLE_LOCK_STALE_MS } from '../src/db-pglite.js';

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'aipolicy-lock-'));

describe('PGlite folder lock', () => {
  it('a second open of the same folder throws; close releases the lock', async () => {
    const dir = tmp();
    try {
      const a = await openPglite(dir);
      const lock = JSON.parse(fs.readFileSync(path.join(dir, LOCK_FILE), 'utf8'));
      expect(lock.pid).toBe(process.pid);
      expect(lock.host).toBe(os.hostname());
      expect(typeof lock.started_at).toBe('string');
      await expect(openPglite(dir)).rejects.toBeInstanceOf(PgliteLockedError);
      await a.close();
      expect(fs.existsSync(path.join(dir, LOCK_FILE))).toBe(false);
      const b = await openPglite(dir);   // free again
      await b.close();
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  });

  it('refuses a lock held by a live process, recovers one whose process is dead', () => {
    const dir = tmp();
    try {
      const file = path.join(dir, LOCK_FILE);
      // a live holder: this test runner's parent (alive for the whole test)
      fs.writeFileSync(file, JSON.stringify({ pid: process.ppid, host: os.hostname(), started_at: new Date().toISOString() }));
      expect(() => acquireFolderLock(dir)).toThrow(PgliteLockedError);
      // a dead holder: a process that has exited
      const dead = spawnSync(process.execPath, ['-e', 'process.stdout.write(String(process.pid))'], { encoding: 'utf8' }).stdout.trim();
      fs.writeFileSync(file, JSON.stringify({ pid: Number(dead), host: os.hostname(), started_at: '2026-01-01T00:00:00Z' }));
      const release = acquireFolderLock(dir);
      expect(JSON.parse(fs.readFileSync(file, 'utf8')).pid).toBe(process.pid);
      release();
      expect(fs.existsSync(file)).toBe(false);
      // a holder on another host cannot be checked: refused
      fs.writeFileSync(file, JSON.stringify({ pid: 1, host: `${os.hostname()}-elsewhere`, started_at: new Date().toISOString() }));
      expect(() => acquireFolderLock(dir)).toThrow(/in use by another process/);
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  });

  it('an unreadable lock is read again, not refused at once; recovered only once old and unused, never while fresh', () => {
    const dir = tmp();
    try {
      const file = path.join(dir, LOCK_FILE);
      fs.writeFileSync(file, '');   // e.g. left when the disk was full, or a writer between create and write
      const t0 = Date.now();
      let err: unknown;
      try { acquireFolderLock(dir); } catch (e) { err = e; }
      // A fresh empty lock: looked at again for a while, then refused, and not deleted (it may belong to a live writer).
      expect(err).toBeInstanceOf(PgliteLockedError);
      expect(Date.now() - t0).toBeGreaterThanOrEqual(1_000);
      expect(fs.existsSync(file)).toBe(true);
      // The same empty lock, older than the safe timeout, no process using the folder: recovered.
      const old = (Date.now() - UNREADABLE_LOCK_STALE_MS - 60_000) / 1000;
      fs.utimesSync(file, old, old);
      const release = acquireFolderLock(dir);
      expect(JSON.parse(fs.readFileSync(file, 'utf8')).pid).toBe(process.pid);
      release();
      expect(fs.existsSync(file)).toBe(false);
      expect(fs.readdirSync(dir)).toEqual([]);   // no draft or stale files left behind
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  }, 20_000);

  it('an empty lock that a writer fills while we look again is honoured: a live holder is refused, its lock kept', async () => {
    const dir = tmp();
    try {
      const file = path.join(dir, LOCK_FILE);
      fs.writeFileSync(file, '');
      // another process fills it 300 ms later, while acquireFolderLock (synchronous) is re-reading it
      const child = spawn(process.execPath, ['-e', `setTimeout(() => require('fs').writeFileSync(${JSON.stringify(file)}, JSON.stringify({ pid: ${process.ppid}, host: ${JSON.stringify(os.hostname())}, started_at: 'now' })), 300)`]);
      await new Promise((r) => setTimeout(r, 50));
      let err: unknown;
      try { acquireFolderLock(dir); } catch (e) { err = e; }
      expect(err).toBeInstanceOf(PgliteLockedError);
      expect((err as PgliteLockedError).holder?.pid).toBe(process.ppid);   // it saw the filled lock, not "unreadable"
      await new Promise((r) => child.on('exit', r));
      expect(JSON.parse(fs.readFileSync(file, 'utf8')).pid).toBe(process.ppid);   // the live lock is left in place
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  }, 20_000);

  it('in-memory databases take no lock', async () => {
    const a = await openPglite();
    const b = await openPglite();
    await a.close(); await b.close();
  });
});
