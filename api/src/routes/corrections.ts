// Public corrections and organisation responses (M7.5; docs/CORRECTIONS.md). Mounted at /v1/corrections.
//
//   GET  /meta                        what can be asked, about which datasets, the limits, and the wording status (approved by the owner on 24 Nov 2026)
//   POST /requests                    a correction request or an organisation's response about a PUBLIC record
//   GET  /records/:dataset/:id        the record's public correction history and published organisation responses
//   GET  /recent                      published corrections across the datasets, newest first (since, until, dataset, limit)
//
// Anti-spam: the shared rate limit (5 per hour per hashed address) and the captcha check of the contact form — Cloudflare
// Turnstile when the owner has configured it, otherwise none, so the form works without it; a hidden honeypot field;
// at most 5 links in a message; a repeat of the same message within 24 hours is not stored twice. Minimal data: name,
// e-mail and role are optional; nothing about the requester is ever public. The answer for a record that is not public
// is the same as for one that does not exist.
import { Hono } from 'hono';
import { z } from 'zod';
import { guard, readJson, type Deps, type Env } from '../app.js';
import { log } from '../core/log.js';
import { CorrectionError, createRequest, publicHistory, recentPublic, REQUEST_KINDS } from '../modules/corrections/store.js';
import { openDatasets } from '../modules/corrections/subjects.js';

const requestSchema = z.object({
  kind: z.enum(['correction', 'organisation_response']),
  dataset: z.string().regex(/^[a-z][a-z-]{1,40}$/),
  record_id: z.string().trim().min(1).max(120),
  part: z.string().trim().max(200).optional(),
  message: z.string().trim().min(10).max(5000),
  source_url: z.url({ protocol: /^https?$/ }).max(1000).optional(),
  organisation: z.string().trim().max(200).optional(),
  name: z.string().trim().max(200).optional(),
  email: z.email().max(254).optional(),
  role: z.string().trim().max(200).optional(),
  consent_publish: z.boolean().optional(),
  captchaToken: z.string().max(4096).optional(),
  website: z.string().max(200).optional(),   // honeypot: people never see or fill it
}).strict();

export const CORRECTION_LIMITS = { per_hour: 5, message_max: 5000, links_max: 5, repeat_window_hours: 24 } as const;

export function correctionRoutes(deps: Deps) {
  const { db, cfg, mail } = deps;
  const app = new Hono<Env>();
  const intakeOpen = async () => ((await db.query<{ value: any }>(`SELECT value FROM settings WHERE key = 'corrections.intake'`)).rows[0]?.value?.open ?? true) === true;

  app.get('/meta', async (c) => {
    c.header('Cache-Control', 'public, max-age=300');
    return c.json({ intake_open: await intakeOpen(), kinds: REQUEST_KINDS, datasets: await openDatasets(db), limits: CORRECTION_LIMITS,
      personal_data: { optional: ['name', 'email', 'role'], public: [], contact_erased_after_decision_days: 90, contact_erased_if_undecided_months: 36 },
      consent: 'An organisation response is published next to the record only if consent_publish is true, and only after a person has reviewed it.',
      wording: 'approved' });
  });

  app.post('/requests', async (c) => {
    const body = requestSchema.safeParse(await readJson(c));
    if (!body.success) return c.json({ error: 'invalid', fields: body.error.issues.map((i) => i.path.join('.')) }, 400);
    if (!(await intakeOpen())) return c.json({ error: 'intake_closed' }, 503);
    const blocked = await guard(c, deps, 'corrections', CORRECTION_LIMITS.per_hour, 60, body.data.captchaToken);
    if (blocked) return blocked;
    const d = body.data;
    if (d.website) return c.json({ status: 'received' }, 201);   // honeypot filled: answered as usual, nothing stored
    if ((d.message.match(/https?:\/\//gi) ?? []).length > CORRECTION_LIMITS.links_max) return c.json({ error: 'invalid', fields: ['message'], reason: 'too_many_links' }, 400);
    if (d.kind === 'organisation_response' && !d.organisation) return c.json({ error: 'invalid', fields: ['organisation'] }, 400);
    try {
      const r = await createRequest(db, cfg.hashSecret, { ...d, record_id: d.record_id }, { kind: 'public' });
      if (!r) return c.json({ error: 'not_found' }, 404);
      if (!r.repeat) {
        // The inbox is told that something is waiting — never what it says or who sent it (that stays in the admin).
        try {
          await mail({ to: cfg.mail.contactInbox, subject: `[aipolicy ${d.kind === 'correction' ? 'correction request' : 'organisation response'}] ${r.id} (${r.subject.dataset})`,
            text: `A ${d.kind === 'correction' ? 'correction request' : 'response of an organisation'} about a published record is waiting in the admin panel (Review, Corrections): ${r.id}.\nDataset: ${r.subject.dataset}\nRecord: ${r.subject.subject_id}` });
        } catch (e) { log('error', 'correction notification not sent', { component: 'corrections', error: (e as Error).name }); }
      }
      return c.json({ status: 'received', reference: r.id }, 201);
    } catch (e) {
      if (e instanceof CorrectionError) return c.json({ error: e.code }, e.status as 400);
      throw e;
    }
  });

  app.get('/records/:dataset/:id', async (c) => {
    const h = await publicHistory(db, c.req.param('dataset'), c.req.param('id'));
    if (!h) return c.json({ error: 'not_found' }, 404);
    c.header('Cache-Control', 'public, max-age=60');
    return c.json({ ...h, wording: 'approved' });
  });

  app.get('/recent', async (c) => {
    const q = c.req.query();
    const date = /^\d{4}-\d{2}-\d{2}$/;
    if ((q.since && !date.test(q.since)) || (q.until && !date.test(q.until))) return c.json({ error: 'invalid', field: q.since && !date.test(q.since) ? 'since' : 'until' }, 400);
    if (q.dataset && !/^[a-z][a-z-]{1,40}$/.test(q.dataset)) return c.json({ error: 'invalid', field: 'dataset' }, 400);
    const limit = q.limit ? Number(q.limit) : 50;
    if (!Number.isInteger(limit) || limit < 1 || limit > 200) return c.json({ error: 'invalid', field: 'limit' }, 400);
    c.header('Cache-Control', 'public, max-age=120');
    return c.json({ items: await recentPublic(db, { since: q.since ?? null, until: q.until ?? null, dataset: q.dataset ?? null, limit }), wording: 'approved' });
  });

  return app;
}
