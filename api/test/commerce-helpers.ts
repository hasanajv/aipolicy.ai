// Shared helpers of the commerce tests (aipolicy 2.0 Phase 6): a fake payment provider, locally signed Stripe webhook
// deliveries (no network), event builders, and a reader made directly in the database.
import crypto from 'node:crypto';
import Stripe from 'stripe';
import type { setup } from './helpers.js';
import { encrypt, hmac } from '../src/crypto.js';
import { readerEmailAad } from '../src/account/alerts.js';
import { readerSessionHash } from '../src/account/downloads.js';
import type { PaymentProvider } from '../src/commerce/stripe.js';

export const KEY = `sk_test_${'a1B2c3D4'.repeat(3)}`;
export const WHSEC = 'whsec_testsecret0123456789';
export const signer = new Stripe(KEY);
export const now = () => Math.floor(Date.now() / 1000);
export const DAY = 86400;

export type Ctx = Awaited<ReturnType<typeof setup>>;
/** A signed-in reader made directly in the database (the sign-in flow is rate-limited per address and tested elsewhere). */
export async function reader(ctx: Pick<Ctx, 'db' | 'cfg'>, email = `reader-${crypto.randomBytes(4).toString('hex')}@example.org`, _subscribe = false) {
  const id = crypto.randomUUID();
  await ctx.db.query('INSERT INTO reader_users (id, email_hash, email_enc) VALUES ($1,$2,$3)', [id, hmac(ctx.cfg.hashSecret, `email|${email.toLowerCase()}`), encrypt(ctx.cfg.reportKeys, email.toLowerCase(), readerEmailAad(id))]);
  const token = crypto.randomBytes(32).toString('base64url');
  await ctx.db.query('INSERT INTO reader_sessions (token_hash, user_id) VALUES ($1,$2)', [readerSessionHash(ctx.cfg.hashSecret, token), id]);
  return { id, token, auth: { authorization: `Bearer ${token}` } };
}
export function fakeProvider() {
  const calls: { kind: string; args: any }[] = [];
  const p: PaymentProvider = {
    async createCheckoutSession(args) { calls.push({ kind: 'checkout', args }); return { id: `cs_test_${crypto.randomBytes(6).toString('hex')}`, url: 'https://checkout.stripe.test/session' }; },
    async createPortalSession(args) { calls.push({ kind: 'portal', args }); return { url: 'https://billing.stripe.test/portal' }; },
    async setCancelAtPeriodEnd(ref, cancel) { calls.push({ kind: 'cancel', args: { ref, cancel } }); },
  };
  return { p, calls };
}
let n = 0;
export const evt = (type: string, object: Record<string, unknown>, created = now()) => ({ id: `evt_test_${++n}_${crypto.randomBytes(4).toString('hex')}`, object: 'event', type, created, livemode: false, api_version: '2025-01-01', data: { object } });
export async function deliver(ctx: Ctx, event: object, secret = WHSEC) {
  const payload = JSON.stringify(event);
  const header = signer.webhooks.generateTestHeaderString({ payload, secret });
  return ctx.app.request('/v1/commerce/webhooks/stripe', { method: 'POST', headers: { 'content-type': 'application/json', 'stripe-signature': header }, body: payload });
}
export const invoice = (id: string, sub: string, cents: number, o: { meta?: Record<string, string>; price?: string; from?: number; to?: number } = {}) => ({
  id, object: 'invoice', currency: 'usd', amount_paid: cents, amount_due: cents, subscription: sub, charge: `ch_${id.slice(3)}`, payment_intent: `pi_${id.slice(3)}`,
  ...(o.meta ? { subscription_details: { metadata: o.meta } } : {}),
  lines: { data: [{ period: { start: o.from ?? now() - DAY, end: o.to ?? now() + 29 * DAY }, ...(o.price ? { price: { id: o.price } } : {}) }] },
});
export const subscription = (id: string, status: string, o: { meta?: Record<string, string>; cape?: boolean; from?: number; to?: number; price?: string; trialEnd?: number } = {}) => ({
  id, object: 'subscription', status, cancel_at_period_end: !!o.cape, metadata: o.meta ?? {}, ...(o.trialEnd ? { trial_end: o.trialEnd } : {}),
  items: { data: [{ current_period_start: o.from ?? now() - DAY, current_period_end: o.to ?? now() + 29 * DAY, ...(o.price ? { price: { id: o.price } } : {}) }] },
});
