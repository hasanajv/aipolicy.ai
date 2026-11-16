// Hosted database settings (Supabase on Hetzner): certificate check, pool size, and the public-API lock-down.
import { describe, it, expect } from 'vitest';
import tls from 'node:tls';
import { poolOptions } from '../src/db.js';
import { lockPublicApi } from '../src/migrate.js';
import { setup } from './helpers.js';

const SUPA = 'postgresql://postgres.abcdefghij:secret@aws-0-eu-central-1.pooler.supabase.com:5432/postgres?sslmode=require';

describe('database connection options', () => {
  it('Supabase: verified TLS with the bundled Supabase root plus public roots, small pool, no sslmode override', () => {
    const o = poolOptions(SUPA, {});
    const ssl = o.ssl as { ca: string[]; rejectUnauthorized: boolean };
    expect(ssl.rejectUnauthorized).toBe(true);
    expect(ssl.ca[0]).toContain('BEGIN CERTIFICATE');
    expect(ssl.ca.length).toBe(1 + tls.rootCertificates.length);
    expect(o.max).toBe(5);
    expect(o.connectionString).not.toContain('sslmode');
    expect(o.connectionString).toContain('pooler.supabase.com:5432/postgres');
  });
  it('direct Supabase host is recognised too', () => {
    expect(poolOptions('postgresql://postgres:x@db.abcdefghij.supabase.co:5432/postgres', {}).ssl).toBeTruthy();
  });
  it('a certificate given in DATABASE_SSL_CA is used for any host; DATABASE_POOL_MAX overrides the pool size', () => {
    const pem = '-----BEGIN CERTIFICATE-----\nMIIB\n-----END CERTIFICATE-----';
    const o = poolOptions('postgres://u:p@db.example.org:5432/x?sslmode=require', { DATABASE_SSL_CA: pem, DATABASE_POOL_MAX: '3' });
    expect((o.ssl as { ca: string[] }).ca[0]).toBe(pem);
    expect(o.max).toBe(3);
  });
  it('plain local PostgreSQL is left as it was', () => {
    expect(poolOptions('postgres://aipolicy:aipolicy@db:5432/aipolicy', {})).toEqual({ connectionString: 'postgres://aipolicy:aipolicy@db:5432/aipolicy', max: 10 });
  });
});

describe('public API lock-down', () => {
  it('does nothing where Supabase roles do not exist', async () => {
    const { db } = await setup();
    expect(await lockPublicApi(db)).toBe(0);
  });
});

describe('fetching from the web', () => {
  it('follows redirects itself and refuses any step to a private address', async () => {
    const { safeFetch } = await import('../src/news/web.js');
    const hops: string[] = [];
    const fetcher = (async (url: string) => {
      hops.push(url);
      if (url.startsWith('https://93.184.215.14/a')) return new Response('', { status: 302, headers: { location: '/b' } });
      if (url.startsWith('https://93.184.215.14/b')) return new Response('', { status: 301, headers: { location: 'http://169.254.169.254/latest/meta-data/' } });
      return new Response('ok');
    }) as any;
    await expect(safeFetch('https://93.184.215.14/a', fetcher)).rejects.toThrow(/refused/);
    expect(hops).toEqual(['https://93.184.215.14/a', 'https://93.184.215.14/b']); // the private address was never requested
    expect(await (await safeFetch('https://93.184.215.14/c', fetcher)).text()).toBe('ok');
    await expect(safeFetch('http://10.0.0.5/', fetcher)).rejects.toThrow(/refused/);
  });
});

describe('news photos in the phone app', () => {
  it('may be embedded cross-site; everything else stays same-site', async () => {
    const { app } = await setup();
    expect((await app.request('/v1/news/images/1/missing.jpg')).headers.get('cross-origin-resource-policy')).toBe('cross-origin');
    expect((await app.request('/v1/health')).headers.get('cross-origin-resource-policy')).toBe('same-site');
  });
});
