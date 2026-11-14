// The report survey codebook (synced from the site with `npm run sync-instrument`).
// Validation, storage and the research export are all derived from it, so the form, the database
// and the data dictionary can never drift apart.
import fs from 'node:fs';
import crypto from 'node:crypto';
import { z } from 'zod';

export interface Option { code: string; label: string; value?: number; region?: string | null; annexIII?: string | null; draft?: boolean }
export interface Item {
  id: string; step: number; type: 'single' | 'multi' | 'text' | 'longtext'; widget?: string; label: string;
  required?: boolean; optional?: boolean; options?: Option[]; exclusive?: string[]; maxLength?: number; minLength?: number;
  sensitive?: boolean; specialCategory?: boolean; scale?: boolean; randomize?: boolean; default?: string; draft?: boolean;
}
export interface Consent { id: string; label: string; requires?: string[]; minorBlocked?: boolean; needsContact?: boolean; draft?: boolean }
export interface Instrument { instrument: string; version: string; steps: string[]; items: Item[]; consents: Consent[]; missingCodes: Record<string, string> }

export const instrument: Instrument = JSON.parse(
  fs.readFileSync(new URL('../instrument/report-instrument.v2.json', import.meta.url), 'utf8'));

export const items = instrument.items;
export const byId = new Map(items.map((i) => [i.id, i]));
export const coded = items.filter((i) => i.type === 'single' || i.type === 'multi');
export const textItems = items.filter((i) => i.type === 'text' || i.type === 'longtext');

/** Hash of the exact consent wording shown, stored with each report (proof of what was agreed to). */
export const consentTextHash = crypto.createHash('sha256')
  .update(JSON.stringify(instrument.consents.map((c) => [c.id, c.label]))).digest('hex').slice(0, 16);

export const label = (itemId: string, code: string) => byId.get(itemId)?.options?.find((o) => o.code === code)?.label ?? code;

function answerSchema(it: Item) {
  const codes = (it.options ?? []).map((o) => o.code) as [string, ...string[]];
  const one = z.enum(codes);
  if (it.type === 'multi') {
    const arr = z.array(one).max(codes.length)
      .refine((a) => new Set(a).size === a.length, 'duplicate codes')
      .refine((a) => !(it.exclusive ?? []).some((x) => a.includes(x)) || a.length === 1, 'exclusive option combined with others');
    return it.required ? arr.min(1) : arr.optional();
  }
  return it.required ? one : one.optional();
}

const answersShape = Object.fromEntries(coded.map((it) => [it.id, answerSchema(it)]));
const textShape = Object.fromEntries(textItems.map((it) => {
  let s = z.string().trim().max(it.maxLength ?? 5000);
  if (it.minLength) s = s.min(it.minLength);
  return [it.id, it.required ? s : s.optional()];
}));
const consentShape = Object.fromEntries(instrument.consents.map((c) => [c.id, z.boolean().default(false)]));

export const reportV2Schema = z.object({
  instrument: z.literal(instrument.instrument),
  instrumentVersion: z.literal(instrument.version),
  answers: z.object(answersShape).strict(),
  text: z.object(textShape).strict(),
  consents: z.object(consentShape).strict(),
  anonymous: z.boolean(),
  wantHelp: z.boolean().default(false),
  contactEmail: z.string().trim().toLowerCase().max(254).email().optional(),
  meta: z.object({
    channel: z.enum(['web', 'app']).default('web'),
    durationBucketSec: z.number().int().min(0).max(7200).optional(),
    revisits: z.number().int().min(0).max(50).optional(),
    presentationOrder: z.record(z.string().max(40), z.array(z.string().max(40)).max(40)).optional(),
    locale: z.string().regex(/^[a-z]{2}$/).optional(),
  }).strict().default({ channel: 'web' }),
  captchaToken: z.string().max(4096).optional(),
}).strict().superRefine((r, ctx) => {
  const minor = r.answers.age === 'u18';
  for (const c of instrument.consents) {
    if (r.consents[c.id] && c.requires) for (const req of c.requires) {
      if (!r.consents[req]) ctx.addIssue({ code: 'custom', path: ['consents', c.id], message: `requires ${req}` });
    }
    if (minor && c.minorBlocked && r.consents[c.id]) ctx.addIssue({ code: 'custom', path: ['consents', c.id], message: 'not available to under-18s' });
  }
  if (minor && (r.contactEmail || r.wantHelp || !r.anonymous)) ctx.addIssue({ code: 'custom', path: ['contactEmail'], message: 'no contact for under-18s' });
  const needsContact = !r.anonymous || r.wantHelp || instrument.consents.some((c) => c.needsContact && r.consents[c.id]);
  if (needsContact && !minor && !r.contactEmail) ctx.addIssue({ code: 'custom', path: ['contactEmail'], message: 'required' });
  if (!needsContact && r.contactEmail) ctx.addIssue({ code: 'custom', path: ['contactEmail'], message: 'not requested' });
  if (r.meta.presentationOrder) for (const [id, order] of Object.entries(r.meta.presentationOrder)) {
    const it = byId.get(id);
    const codes = new Set((it?.options ?? []).map((o) => o.code));
    if (!it || order.length !== codes.size || !order.every((c) => codes.has(c))) ctx.addIssue({ code: 'custom', path: ['meta', 'presentationOrder', id], message: 'invalid order' });
  }
});
export type ReportV2 = z.infer<typeof reportV2Schema>;

/** Normalised text fingerprint for duplicate detection (keyed, so it reveals nothing without the server secret). */
export const normaliseStory = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
