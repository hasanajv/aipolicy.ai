// The Weekly Briefing: about three pages, e-mailed to confirmed newsletter subscribers after an admin approves it.
//
//   data pack   only published material from the week: news stories editors accepted (N), approved changes and
//               upcoming milestones in the country database (P), studies open to the public (R), published Registry
//               statistics (G). Nothing unpublished — the firewall applies to the briefing too.
//   draft       the briefing-writer prompt writes it; every factual sentence cites pack ids
//   check       unknown citations, numbers that are not in the pack, and length outside 1,000–1,900 words are flagged
//   approve     an admin reads, edits and approves it in the panel
//   send        to every confirmed subscriber, one at a time, resumable, with a one-click unsubscribe link
import { z } from 'zod';
import type { Db } from '../db.js';
import type { Ai } from '../ai/llm.js';
import { loadPrompt } from '../ai/llm.js';
import { unknownNumbers, unknownCitations } from '../ai/grounding.js';
import type { Mailer } from '../mailer.js';
import type { Config } from '../config.js';
import { unsubscribeToken } from '../routes/subscriptions.js';

const cited = z.object({ text: z.string().min(1).max(900), cites: z.array(z.string().regex(/^[NPRGTH]\d+$/)).max(8) });
export const briefingSchema = z.object({
  title: z.string().max(140),
  summary: z.array(cited).min(1).max(6),
  sections: z.array(z.object({ heading: z.string().max(80), intro: z.string().max(240).nullable(), paragraphs: z.array(cited).max(12) })).max(6),
  watch: z.array(z.object({ date: z.string().regex(/^\d{4}-\d{2}(-\d{2})?$/), text: z.string().max(300), cites: z.array(z.string().regex(/^[NPRGTH]\d+$/)).max(4) })).max(12),
});
export type BriefingContent = z.infer<typeof briefingSchema>;

const ymd = (d: Date) => d.toISOString().slice(0, 10);
/** The Monday-to-Sunday week before `now` (UTC). */
export function lastWeek(now = new Date()) {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const dow = (d.getUTCDay() + 6) % 7;                       // Monday = 0
  const end = new Date(d); end.setUTCDate(d.getUTCDate() - dow - 1);
  const start = new Date(end); start.setUTCDate(end.getUTCDate() - 6);
  return { start: ymd(start), end: ymd(end) };
}

export async function buildDataPack(db: Db, start: string, end: string) {
  const N = (await db.query<any>(`SELECT s.headline, s.dek, s.why_it_matters, s.jurisdictions, s.kind, s.published_at, p.url,
      (SELECT array_agg(DISTINCT x.name) FROM news_items i JOIN news_sources x ON x.id = i.source_id WHERE i.story_id = s.id) AS sources
    FROM news_stories s LEFT JOIN news_items p ON p.id = s.primary_item
    WHERE s.status = 'published' AND s.published_at >= $1::date AND s.published_at < $2::date + 1 ORDER BY s.significance DESC NULLS LAST, s.published_at LIMIT 30`, [start, end])).rows
    .map((r, i) => ({ id: `N${i + 1}`, headline: r.headline, summary: r.dek, why_it_matters: r.why_it_matters, jurisdictions: r.jurisdictions, kind: r.kind, date: ymd(new Date(r.published_at)), sources: r.sources ?? [], url: r.url }));
  const changes = (await db.query<any>(`SELECT d.title, c.name AS country, e.action, e.from_stage, e.to_stage, e.note, e.at, d.source_url
    FROM hub_document_events e JOIN hub_documents d ON d.id = e.document_id JOIN countries c ON c.code = d.country
    WHERE d.published AND e.action IN ('created','stage') AND e.at >= $1::date AND e.at < $2::date + 1 ORDER BY e.at LIMIT 40`, [start, end])).rows;
  const upcoming = (await db.query<any>(`SELECT d.title, c.name AS country, d.next_milestone, d.next_milestone_on, d.source_url
    FROM hub_documents d JOIN countries c ON c.code = d.country
    WHERE d.published AND d.next_milestone_on IS NOT NULL AND d.next_milestone_on > $1 AND d.next_milestone_on <= to_char($1::date + 30, 'YYYY-MM-DD') ORDER BY d.next_milestone_on LIMIT 20`, [end])).rows;
  const P = [
    ...changes.map((r) => ({ instrument: r.title, country: r.country, change: r.action === 'created' ? `added to the database at stage ${r.to_stage}` : `moved from ${r.from_stage} to ${r.to_stage}`, note: r.note, date: ymd(new Date(r.at)), url: r.source_url })),
    ...upcoming.map((r) => ({ instrument: r.title, country: r.country, upcoming: r.next_milestone, date: r.next_milestone_on, url: r.source_url })),
  ].map((x, i) => ({ id: `P${i + 1}`, ...x }));
  const R = (await db.query<any>(`SELECT x.title, x.summary, x.minutes, (SELECT count(*)::int FROM experiment_responses r WHERE r.experiment_id = x.id) AS responses_so_far FROM experiments x WHERE x.status = 'live' ORDER BY x.launched_at`)).rows
    .map((r, i) => ({ id: `R${i + 1}`, study_open_to_public: r.title, description: r.summary, minutes: r.minutes, responses_so_far: r.responses_so_far }));
  const reg = (await db.query<{ total: number; week: number }>(`SELECT count(*)::int AS total, count(*) FILTER (WHERE submitted_on BETWEEN $1::date AND $2::date)::int AS week FROM reports WHERE status = 'published'`, [start, end])).rows[0]!;
  const G: any[] = reg.total ? [{ id: 'G1', published_registry_reports_total: reg.total, published_this_week: reg.week }] : [];
  const sectors = (await db.query<{ sector: string; n: number }>(`SELECT sector, count(*)::int AS n FROM reports WHERE status = 'published' AND submitted_on BETWEEN $1::date AND $2::date GROUP BY 1 ORDER BY 2 DESC LIMIT 6`, [start, end])).rows;
  if (sectors.length) G.push({ id: `G${G.length + 1}`, published_reports_this_week_by_sector: Object.fromEntries(sectors.map((x) => [x.sector, x.n])) });

  // Trends: what we published this week against the week before, and what the crawler saw most.
  const by = async (expr: string, from: string, to: string) => Object.fromEntries((await db.query<{ k: string; n: number }>(
    `SELECT k, count(*)::int AS n FROM (SELECT ${expr} AS k FROM news_stories s WHERE s.status = 'published' AND s.published_at >= $1::date AND s.published_at < $2::date + 1) x
     WHERE k IS NOT NULL GROUP BY 1 ORDER BY 2 DESC LIMIT 8`, [from, to])).rows.map((r) => [r.k, r.n]));
  const prevStart = ymd(new Date(new Date(start + 'T00:00:00Z').getTime() - 7 * 86400_000)), prevEnd = ymd(new Date(new Date(start + 'T00:00:00Z').getTime() - 86400_000));
  const T: any[] = [];
  const kindNow = await by('s.kind', start, end), kindPrev = await by('s.kind', prevStart, prevEnd);
  if (Object.keys(kindNow).length) T.push({ id: 'T1', measure: 'stories we published, by type of development', this_week: kindNow, previous_week: kindPrev });
  const jurNow = await by('unnest(s.jurisdictions)', start, end), jurPrev = await by('unnest(s.jurisdictions)', prevStart, prevEnd);
  if (Object.keys(jurNow).length) T.push({ id: `T${T.length + 1}`, measure: 'stories we published, by jurisdiction', this_week: jurNow, previous_week: jurPrev });
  const crawl = (await db.query<{ n: number; sources: number }>(`SELECT count(*)::int AS n, count(DISTINCT source_id)::int AS sources FROM news_items WHERE fetched_at >= $1::date AND fetched_at < $2::date + 1`, [start, end])).rows[0]!;
  if (crawl.n) T.push({ id: `T${T.length + 1}`, measure: 'headlines our crawler collected', this_week: crawl.n, from_sources: crawl.sources });

  // Intelligence Hub coverage.
  const hub = (await db.query<{ countries: number; instruments: number; added: number }>(`SELECT count(DISTINCT country)::int AS countries, count(*)::int AS instruments,
      count(*) FILTER (WHERE created_at >= $1::date AND created_at < $2::date + 1)::int AS added FROM hub_documents WHERE published`, [start, end])).rows[0]!;
  const H = hub.instruments ? [{ id: 'H1', countries_with_published_instruments: hub.countries, published_instruments: hub.instruments, added_this_week: hub.added }] : [];
  return { week: { start, end }, N, P, R, G, T, H };
}

export function checkBriefing(c: BriefingContent, pack: Awaited<ReturnType<typeof buildDataPack>>) {
  const ids = new Set([...pack.N, ...pack.P, ...pack.R, ...pack.G, ...pack.T, ...pack.H].map((x) => x.id));
  const paras = [...c.summary, ...c.sections.flatMap((s) => s.paragraphs), ...c.watch];
  const issues: string[] = [];
  const unknown = [...new Set(paras.flatMap((p) => unknownCitations(p.cites, ids)))];
  if (unknown.length) issues.push(`Citations to items not in the data pack: ${unknown.join(', ')}`);
  const uncited = paras.filter((p) => !p.cites.length).length;
  if (uncited) issues.push(`${uncited} paragraph${uncited === 1 ? '' : 's'} without a citation`);
  const text = [c.title, ...paras.map((p) => p.text), ...c.sections.map((s) => s.intro ?? '')].join(' ');
  const nums = unknownNumbers(text, [JSON.stringify(pack)]);
  if (nums.length) issues.push(`Numbers not in the data pack: ${nums.join(', ')}`);
  const words = text.split(/\s+/).filter(Boolean).length;
  if (words < 800 && pack.N.length + pack.P.length >= 8) issues.push(`Short for a full week: ${words} words (two pages is about 900)`);
  if (words > 1700) issues.push(`Longer than three pages: ${words} words`);
  return { ok: !issues.length, issues, words };
}

export async function generateBriefing(db: Db, ai: Ai, by: string, week = lastWeek()) {
  const pack = await buildDataPack(db, week.start, week.end);
  const r = await ai.json({ task: 'briefing.draft', prompt: loadPrompt('briefing-writer'), schema: briefingSchema, input: pack, maxTokens: 12000 });
  const grounding = checkBriefing(r.data, pack);
  const { rows } = await db.query<{ id: string }>(`INSERT INTO briefings (week_start, week_end, title, content, data_pack, grounding, ai_provider, ai_model, prompt_version, created_by)
    VALUES ($1,$2,$3,$4::jsonb,$5::jsonb,$6::jsonb,$7,$8,$9,$10) RETURNING id`,
    [week.start, week.end, r.data.title, JSON.stringify(r.data), JSON.stringify(pack), JSON.stringify(grounding), r.provider, r.model, r.promptVersion, by]);
  return { id: rows[0]!.id, grounding };
}

// ------------------------------------------------------------------ rendering
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const fmt = (d: string) => new Date(d + (d.length === 7 ? '-01' : '') + 'T12:00:00Z').toLocaleDateString('en-GB', { day: d.length === 7 ? undefined : 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

/** Numbered sources at the end; [n] markers in the text. Works in plain text and HTML. */
export function render(c: BriefingContent, pack: any, links: { site: string; unsubscribe: string }) {
  const byId = new Map<string, any>([...pack.N, ...pack.P, ...pack.R, ...(pack.G ?? []), ...(pack.T ?? []), ...(pack.H ?? [])].map((x: any) => [x.id, x]));
  const order: string[] = [];
  const mark = (cites: string[]) => cites.map((id) => { if (!order.includes(id)) order.push(id); return `[${order.indexOf(id) + 1}]`; }).join('');
  const t: string[] = [c.title, '', 'This week in brief'];
  const h: string[] = [`<div style="max-width:640px;margin:0 auto;font-family:Georgia,'Times New Roman',serif;color:#161A22;line-height:1.6">`,
    `<p style="font:700 12px Arial,sans-serif;letter-spacing:.12em;text-transform:uppercase;color:#B23B2E;margin:0 0 6px">aipolicy · Weekly Briefing</p>`,
    `<h1 style="font:700 26px Arial,sans-serif;margin:0 0 18px">${esc(c.title)}</h1>`, `<h2 style="font:700 16px Arial,sans-serif;margin:0 0 8px">This week in brief</h2><ul style="padding-left:20px;margin:0 0 20px">`];
  for (const s of c.summary) { const m = mark(s.cites); t.push(`• ${s.text} ${m}`); h.push(`<li>${esc(s.text)} <sup>${m}</sup></li>`); }
  h.push('</ul>');
  for (const sec of c.sections) {
    t.push('', sec.heading.toUpperCase()); h.push(`<h2 style="font:700 16px Arial,sans-serif;margin:24px 0 8px;border-top:1px solid #DCD6C8;padding-top:16px">${esc(sec.heading)}</h2>`);
    if (sec.intro) { t.push(sec.intro); h.push(`<p style="color:#4A4F5C;margin:0 0 10px">${esc(sec.intro)}</p>`); }
    for (const p of sec.paragraphs) { const m = mark(p.cites); t.push('', `${p.text} ${m}`); h.push(`<p style="margin:0 0 12px">${esc(p.text)} <sup>${m}</sup></p>`); }
  }
  if (c.watch.length) {
    t.push('', 'COMING UP'); h.push(`<h2 style="font:700 16px Arial,sans-serif;margin:24px 0 8px;border-top:1px solid #DCD6C8;padding-top:16px">Coming up</h2><ul style="padding-left:20px">`);
    for (const w of c.watch) { const m = mark(w.cites); t.push(`• ${fmt(w.date)} — ${w.text} ${m}`); h.push(`<li><strong>${esc(fmt(w.date))}</strong> — ${esc(w.text)} <sup>${m}</sup></li>`); }
    h.push('</ul>');
  }
  t.push('', 'Sources'); h.push(`<h2 style="font:700 14px Arial,sans-serif;margin:24px 0 8px;border-top:1px solid #DCD6C8;padding-top:16px">Sources</h2><ol style="font:13px Arial,sans-serif;color:#4A4F5C;padding-left:20px">`);
  order.forEach((id, i) => {
    const x = byId.get(id) ?? {};
    const label = x.headline ?? x.instrument ?? x.study_open_to_public ?? (x.id?.[0] === 'T' ? `aipolicy figures: ${x.measure}` : x.id?.[0] === 'H' ? 'aipolicy Intelligence Hub: country database' : 'aipolicy Registry: published statistics');
    const url = x.url ?? links.site;
    t.push(`${i + 1}. ${label} — ${url}`);
    h.push(`<li><a href="${esc(url)}" style="color:#B23B2E">${esc(label)}</a></li>`);
  });
  h.push('</ol>');
  const foot = `Read more at ${links.site}. You receive this because you subscribed to the aipolicy briefing. Unsubscribe: ${links.unsubscribe}`;
  t.push('', '—', foot);
  h.push(`<p style="font:12px Arial,sans-serif;color:#6B7080;border-top:1px solid #DCD6C8;padding-top:14px;margin-top:24px">Read more at <a href="${esc(links.site)}" style="color:#B23B2E">${esc(links.site.replace(/^https?:\/\//, ''))}</a>. You receive this because you subscribed to the aipolicy briefing. <a href="${esc(links.unsubscribe)}" style="color:#6B7080">Unsubscribe</a>.</p></div>`);
  return { text: t.join('\n'), html: h.join('\n') };
}

/** Sends an approved briefing. Resumable: subscribers already sent to are skipped. */
export async function sendBriefing(db: Db, mail: Mailer, cfg: Config, id: string) {
  const b = (await db.query<any>('SELECT * FROM briefings WHERE id = $1', [id])).rows[0];
  if (!b) throw new Error('not_found');
  if (!['approved', 'sending'].includes(b.status)) throw new Error('not_approved');
  await db.query(`UPDATE briefings SET status = 'sending' WHERE id = $1`, [id]);
  const subs = (await db.query<{ id: number; email: string }>(`SELECT s.id, s.email FROM subscriptions s WHERE s.status = 'confirmed'
    AND NOT EXISTS (SELECT 1 FROM briefing_deliveries d WHERE d.briefing_id = $1 AND d.subscription_id = s.id AND d.status = 'sent') ORDER BY s.id`, [id])).rows;
  let sent = 0, failed = 0;
  for (const s of subs) {
    const token = unsubscribeToken(cfg.hashSecret, s.email);
    const pageLink = `${cfg.publicSiteUrl.replace(/\/$/, '')}/newsletter/unsubscribe/?token=${encodeURIComponent(token)}`;
    const oneClick = `${cfg.publicApiUrl}/v1/subscriptions/unsubscribe?token=${encodeURIComponent(token)}`;
    const body = render(b.content, b.data_pack, { site: cfg.publicSiteUrl, unsubscribe: pageLink });
    try {
      await mail({ to: s.email, subject: b.title, text: body.text, html: body.html, headers: { 'List-Unsubscribe': `<${oneClick}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } });
      await db.query(`INSERT INTO briefing_deliveries (briefing_id, subscription_id, status) VALUES ($1,$2,'sent') ON CONFLICT (briefing_id, subscription_id) DO UPDATE SET status = 'sent', error = NULL, at = now()`, [id, s.id]);
      sent++;
    } catch (e) {
      await db.query(`INSERT INTO briefing_deliveries (briefing_id, subscription_id, status, error) VALUES ($1,$2,'failed',$3) ON CONFLICT (briefing_id, subscription_id) DO UPDATE SET status = 'failed', error = EXCLUDED.error, at = now()`, [id, s.id, (e as Error).message.slice(0, 200)]);
      failed++;
    }
  }
  const totals = (await db.query<{ ok: number; bad: number }>(`SELECT count(*) FILTER (WHERE status = 'sent')::int AS ok, count(*) FILTER (WHERE status = 'failed')::int AS bad FROM briefing_deliveries WHERE briefing_id = $1`, [id])).rows[0]!;
  await db.query(`UPDATE briefings SET status = $2, sent_at = CASE WHEN $2 = 'sent' THEN now() ELSE sent_at END, recipients = $3, failures = $4 WHERE id = $1`, [id, totals.bad ? 'sending' : 'sent', totals.ok, totals.bad]);
  return { sent, failed, total: totals.ok };
}
