// Research → Experiments: open-ended study languages (owner request, 18 Nov 2026). Mounted inside experimentsAdmin
// (area: experiments). Nothing here translates anything automatically: every text is written by a person.
//
//   POST /:id/languages {code}             add an ISO 639-1 language to a study (not offered until complete)
//   GET  /interface                        the runner's interface translations (languages without built-in strings)
//   GET  /interface/:lang                  every interface string: English, the translation, required or not
//   PUT  /interface/:lang {texts}          save strings (only the keys sent); an edit after review clears the review
//   POST /interface/:lang/review {reviewed}  mark reviewed (name and date recorded) or withdraw the mark
import { Hono } from 'hono';
import { z } from 'zod';
import type { Deps } from '../app.js';
import { readJson } from '../app.js';
import { audit, type AdminEnv } from './auth.js';
import { NOT_REVIEWED, builtInInterface, isLang, langName, languageStatus, type Translations } from '../experiments/i18n.js';
import { textDirection } from '../experiments/languages.js';
import { RUNNER_INTERFACE } from '../experiments/runner-interface.js';
import { interfaceRows, stateOf, type InterfaceRow } from '../experiments/interface-store.js';

const iso = (d: unknown) => (d == null ? null : new Date(d as string).toISOString());

export function labLanguagesAdmin(deps: Deps, load: (id: string) => Promise<any>, log: (id: string, actor: string, action: string, note?: string | null) => Promise<unknown>) {
  const { db } = deps;
  const app = new Hono<AdminEnv>();
  const row = async (lang: string) => (await db.query<InterfaceRow>('SELECT lang, texts, review, reviewed_by, reviewed_at, updated_by, updated_at FROM lab_interface_translations WHERE lang = $1', [lang])).rows[0] ?? null;
  const view = (r: InterfaceRow) => ({ lang: r.lang, name: langName(r.lang), dir: textDirection(r.lang), ...stateOf(r), translated: Object.keys(RUNNER_INTERFACE.en).filter((k) => (r.texts?.[k] ?? '').trim()).length,
    total: Object.keys(RUNNER_INTERFACE.en).length, required: RUNNER_INTERFACE.required.length, updated_by: r.updated_by, updated_at: iso(r.updated_at) });

  app.get('/interface', async (c) => c.json({ builtIn: RUNNER_INTERFACE.builtIn, required: RUNNER_INTERFACE.required.length, total: Object.keys(RUNNER_INTERFACE.en).length, items: (await interfaceRows(db)).map(view) }));

  app.get('/interface/:lang', async (c) => {
    const lang = c.req.param('lang');
    if (!isLang(lang)) return c.json({ error: 'not_found' }, 404);
    if (builtInInterface(lang)) return c.json({ error: 'built_in', message: 'This language has built-in interface strings on the website; they are edited there.' }, 409);
    const r = await row(lang), req = new Set(RUNNER_INTERFACE.required);
    return c.json({ lang, name: langName(lang), dir: textDirection(lang), state: r ? view(r) : null,
      items: Object.entries(RUNNER_INTERFACE.en).map(([key, english]) => ({ key, english, text: r?.texts?.[key] ?? '', required: req.has(key) })) });
  });

  app.put('/interface/:lang', async (c) => {
    const lang = c.req.param('lang');
    if (!isLang(lang)) return c.json({ error: 'not_found' }, 404);
    if (builtInInterface(lang)) return c.json({ error: 'built_in' }, 409);
    const body = z.object({ texts: z.record(z.string().max(80), z.string().max(1000)) }).strict().safeParse(await readJson(c));
    if (!body.success) return c.json({ error: 'invalid' }, 400);
    const unknown = Object.keys(body.data.texts).filter((k) => !(k in RUNNER_INTERFACE.en));
    if (unknown.length) return c.json({ error: 'invalid', fields: unknown.slice(0, 10), message: 'Unknown interface keys' }, 400);
    const s = c.get('staff'), cur = await row(lang);
    const texts: Record<string, string> = { ...(cur?.texts ?? {}) };
    const changed = Object.keys(body.data.texts).filter((k) => (texts[k] ?? '') !== body.data.texts[k]!.trim());
    for (const [k, v] of Object.entries(body.data.texts)) { if (v.trim()) texts[k] = v.trim(); else delete texts[k]; }
    const reviewCleared = !!cur && cur.review === 'reviewed' && changed.length > 0;
    await db.query(`INSERT INTO lab_interface_translations (lang, texts, updated_by) VALUES ($1, $2::jsonb, $3)
      ON CONFLICT (lang) DO UPDATE SET texts = EXCLUDED.texts, updated_by = EXCLUDED.updated_by, updated_at = now()`, [lang, JSON.stringify(texts), s.name]);
    if (reviewCleared) await db.query(`UPDATE lab_interface_translations SET review = $2, reviewed_by = NULL, reviewed_at = NULL WHERE lang = $1`, [lang, `edited after review by ${cur!.reviewed_by ?? 'a reviewer'}; not re-reviewed`]);
    if (changed.length) await audit(deps, s, 'edited a study interface translation', `${langName(lang)} (${lang})`, { changed: changed.length });
    return c.json({ ok: true, changed, state: view((await row(lang))!) });
  });

  app.post('/interface/:lang/review', async (c) => {
    const lang = c.req.param('lang');
    const body = z.object({ reviewed: z.boolean() }).strict().safeParse(await readJson(c));
    if (!isLang(lang) || !body.success) return c.json({ error: 'invalid' }, 400);
    const r = await row(lang);
    if (!r) return c.json({ error: 'not_found' }, 404);
    if (body.data.reviewed && stateOf(r).missing.length) return c.json({ error: 'incomplete', missing: stateOf(r).missing }, 409);
    const s = c.get('staff');
    await db.query('UPDATE lab_interface_translations SET review = $2, reviewed_by = $3, reviewed_at = $4 WHERE lang = $1',
      [lang, body.data.reviewed ? 'reviewed' : NOT_REVIEWED, body.data.reviewed ? s.name : null, body.data.reviewed ? new Date().toISOString() : null]);
    await audit(deps, s, body.data.reviewed ? 'marked a study interface translation as reviewed' : 'withdrew the review of a study interface translation', `${langName(lang)} (${lang})`);
    return c.json({ ok: true, state: view((await row(lang))!) });
  });

  /** Adds a language to a study. It starts empty and switched off; it is offered once its texts and interface strings are complete and it is switched on. */
  app.post('/:id/languages', async (c) => {
    const e = await load(c.req.param('id'));
    if (!e) return c.json({ error: 'not_found' }, 404);
    if (e.status === 'closed' && c.get('staff').role !== 'admin') return c.json({ error: 'wrong_status', status: e.status }, 409);
    const body = z.object({ code: z.string().trim().toLowerCase().max(3) }).strict().safeParse(await readJson(c));
    if (!body.success || !isLang(body.data.code)) return c.json({ error: 'invalid', fields: ['code'], message: 'Not an ISO 639-1 language code (two letters, e.g. "es", "ar").' }, 400);
    const code = body.data.code;
    if (code === e.language) return c.json({ error: 'invalid', fields: ['code'], message: 'That is the study’s source language.' }, 400);
    const all = (e.translations ?? {}) as Translations;
    if (all[code]) return c.json({ error: 'exists' }, 409);
    all[code] = { review: NOT_REVIEWED, offer: false, texts: {}, stale: [] };
    await db.query('UPDATE experiments SET translations = $2::jsonb, updated_at = now() WHERE id = $1', [e.id, JSON.stringify(all)]);
    const s = c.get('staff');
    await log(e.id, s.name, 'language', `${langName(code)} (${code}) added; not offered until every text${builtInInterface(code) ? '' : ' and the interface strings'} are translated and it is switched on`);
    await audit(deps, s, 'added a study language', `${e.title} · ${langName(code)}`);
    return c.json({ ok: true, languages: languageStatus({ ...e, translations: all }) }, 201);
  });
  return app;
}
