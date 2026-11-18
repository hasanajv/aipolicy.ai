import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import type { Db } from '../src/db.js';
import { migrate } from '../src/migrate.js';
import { loadConfig } from '../src/config.js';
import { createApp, type Deps } from '../src/app.js';
import type { Mail } from '../src/mailer.js';

// Nothing a test stores may land in the real api/storage: every test process gets its own storage folder, unless the
// test file (or the caller) has already chosen one.
if (!process.env.HUB_STORAGE_DIR) process.env.HUB_STORAGE_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'aipolicy-test-storage-'));

function pgliteDb(pg: PGlite): Db {
  const db: Db = {
    query: async (sql, params) => ({ rows: (await pg.query(sql, params as unknown[])).rows as never[] }),
    exec: async (sql) => { await pg.exec(sql); },
    transaction: async (fn) => fn(db),
    close: async () => { await pg.close(); },
  };
  return db;
}

export async function setup(overrides: Record<string, string> = {}, extra: Partial<Deps> = {}) {
  const pg = new PGlite();
  const db = pgliteDb(pg);
  await migrate(db);
  const cfg = loadConfig({
    NODE_ENV: 'test',
    DATABASE_URL: 'pglite://memory',
    HASH_SECRET: crypto.randomBytes(32).toString('base64'),
    REPORT_ENCRYPTION_KEYS: `1:${crypto.randomBytes(32).toString('base64')}`,
    SITE_ORIGINS: 'https://aipolicy.ai',
    PUBLIC_SITE_URL: 'https://aipolicy.ai',
    ...overrides,
  });
  const sent: Mail[] = [];
  const app = createApp({ cfg, db, mail: async (m) => { sent.push(m); }, captcha: async () => true, ...extra });
  const call = (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) =>
    app.request(path, {
      method,
      headers: { 'content-type': 'application/json', origin: 'https://aipolicy.ai', ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  return { pg, db, cfg, app, call, sent };
}

export const validReport = () => ({
  sector: 'Hiring & HR / Recruitment',
  decisionOutcome: 'Rejected or denied (application, claim, benefit)',
  country: 'Austria',
  timing: 'Within the last month',
  aiInvolvement: 'I was told a system / algorithm made or supported the decision',
  confidence: 'Fairly confident',
  role: 'I was personally affected',
  age: '45–54',
  gender: 'Female',
  org: 'Example Employer GmbH',
  system: 'CV screener',
  biasBasis: ['Age', 'Disability'],
  severity: 4,
  evidence: ['Emails / letters'],
  desiredOutcomes: ['Correction of the decision'],
  story: 'I applied for 40 roles and was rejected within minutes every time.',
  consentResearch: true,
});
