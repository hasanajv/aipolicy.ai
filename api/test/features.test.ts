// GET /v1/features (routes/features.ts): which hidden features have their prerequisites on this server. Booleans only.
import fs from 'node:fs';
import { describe, it, expect } from 'vitest';
import { setup } from './helpers.js';
import { FEATURE_NEEDS } from '../src/routes/features.js';

describe('feature availability', () => {
  it('reports every feature of the site config as not ready on a server without AI, payments, e-mail or declared operators', async () => {
    const ctx = await setup();
    const res = await ctx.callAnon('GET', '/v1/features');
    expect(res.status).toBe(200);
    const body = await res.json() as any;
    expect(body.prerequisites.payments).toBe(false);
    expect(body.prerequisites.registryOperator).toBe(false);
    expect(Object.keys(body.features).sort()).toEqual(Object.keys(FEATURE_NEEDS).sort());
    for (const k of ['ask', 'subscriptions', 'biasReporting', 'advisoryReviews', 'researchLab']) expect(body.features[k].ready, k).toBe(false);
    expect(JSON.stringify(body)).not.toMatch(/sk_|whsec_|smtp:\/\//i);
  });

  it('names the same features as the site build config', () => {
    const site = JSON.parse(fs.readFileSync(new URL('../../site/src/content/features.json', import.meta.url), 'utf8')).features;
    expect(Object.keys(site).sort()).toEqual(Object.keys(FEATURE_NEEDS).sort());
  });
});
