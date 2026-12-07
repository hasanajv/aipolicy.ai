import { Hono } from 'hono';
import { z } from 'zod';
import { guard, readJson, type Deps, type Env } from '../app.js';
import { log } from '../core/log.js';
import { logChallenge } from '../modules/accountability-index/edition.js';

const contactSchema = z.object({
  name: z.string().trim().min(1).max(200),
  email: z.email().max(254),
  organisation: z.string().trim().max(200).optional(),
  country: z.string().trim().max(80).optional(),
  interest: z.string().trim().max(80).optional(),
  message: z.string().trim().max(10_000).optional(),
  captchaToken: z.string().max(4096).optional(),
}).strict();

export function contactRoutes(deps: Deps) {
  const { db, cfg, mail } = deps;
  const app = new Hono<Env>();

  // POST /v1/contact — stored first, then forwarded to the aipolicy inbox. Retention: 36 months.
  app.post('/', async (c) => {
    const body = contactSchema.safeParse(await readJson(c));
    if (!body.success) return c.json({ error: 'invalid', fields: body.error.issues.map((i) => i.path.join('.')) }, 400);
    const blocked = await guard(c, deps, 'contact', 5, 60, body.data.captchaToken);
    if (blocked) return blocked;
    const d = body.data;
    const { rows } = await db.query<{ id: string }>(
      `INSERT INTO contact_enquiries (name, email, organisation, country, interest, message)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
      [d.name, d.email, d.organisation || null, d.country || null, d.interest || null, d.message || '']);
    // Phase 6: "Challenge a score" of the Accountability Index is a contact category, logged for Research → Index
    // (the sender's details stay in the enquiry only).
    if (/^challenge a score/i.test(d.interest ?? '')) {
      await logChallenge(db, { enquiryId: Number(rows[0]!.id), unit: d.country || null, message: d.message || '' })
        .catch((e) => log('error', 'index challenge not logged', { component: 'contact', error: (e as Error).name }));
    }
    try {
      await mail({
        to: cfg.mail.contactInbox,
        subject: `[aipolicy contact] ${d.interest || 'General enquiry'} — ${d.organisation || d.name}`,
        text: `Enquiry #${rows[0]!.id}\nName: ${d.name}\nE-mail: ${d.email}\nOrganisation: ${d.organisation || '—'}\nCountry: ${d.country || '—'}\nInterest: ${d.interest || '—'}\n\n${d.message || ''}`,
        headers: { 'Reply-To': d.email },
      });
    } catch (e) {
      // The enquiry is already stored, so a mail outage does not lose it.
      log('error', 'contact notification not sent', { component: 'contact', error: (e as Error).name });   // the provider's error text can quote addresses
    }
    return c.json({ status: 'received' }, 201);
  });

  return app;
}
