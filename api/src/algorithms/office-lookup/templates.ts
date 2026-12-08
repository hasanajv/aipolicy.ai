// Letter templates of the office lookup (Monday prompt of 7 Dec 2026, Phase 9 A.3; docs/LETTER-TEMPLATES-REVIEW.md).
//   * loadTemplates: reads api/data/office-lookup/letter-templates.json into ofl_letter_templates. A template whose
//     sentences changed loses its check results and goes offline; nothing is ever set live here.
//   * recordCheck: records one of the two independent checks (law / translation). A template goes live only when both
//     passed with no open doubt (also enforced by the database, migration 382); any failed check takes it offline.
//   * monthlyRecheck: if the law behind a live template changed (a text signal of the AI Law Provision Matrix, or the
//     official text page reads differently from when the checks ran), the template is taken offline at once and marked
//     "being re-checked"; the monthly research run updates it and runs both checks again.
//   * JUDGING_WORDS / judgingWords: the honesty scan (no ratings or judging adjectives in any template sentence).
import crypto from 'node:crypto';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Db } from '../../db.js';

export const TEMPLATES_FILE = fileURLToPath(new URL('../../../data/office-lookup/letter-templates.json', import.meta.url));

/** Words that judge an office or rate it. Never in a template sentence or in the tool's own wording. */
export const JUDGING_WORDS = ['risky', 'risk score', 'dangerous', 'transparent', 'opaque', 'good', 'bad', 'best', 'worst', 'trustworthy', 'untrustworthy', 'rating', 'rated', 'score', 'ranking', 'ranked',
  'unlawful', 'illegal', 'discriminatory', 'biased', 'secretive', 'compliant', 'non-compliant', 'excellent', 'poor', 'shameful', 'exemplary', 'leader', 'laggard'];
export function judgingWords(text: string): string[] {
  const t = ` ${String(text).toLowerCase().replace(/[^\p{L}\p{N}-]+/gu, ' ')} `;
  return JUDGING_WORDS.filter((w) => t.includes(` ${w} `));
}

const hashOf = (languages: unknown) => crypto.createHash('sha256').update(JSON.stringify(languages)).digest('hex');

export async function loadTemplates(db: Db, file = TEMPLATES_FILE) {
  const data = JSON.parse(fs.readFileSync(file, 'utf8')) as { templates: any[] };
  let added = 0, changed = 0, unchanged = 0;
  for (const t of data.templates) {
    for (const l of t.languages ?? []) for (const s of l.sentences ?? []) {
      const bad = judgingWords(s.text);
      if (bad.length) throw new Error(`template ${t.id} (${l.lang}) sentence ${s.id} uses judging words: ${bad.join(', ')}`);
    }
    const prev = (await db.query<{ languages: unknown; law_url: string; articles: string; version_date: string }>(`SELECT languages, law_url, articles, version_date FROM ofl_letter_templates WHERE id = $1`, [t.id])).rows[0];
    const same = prev && hashOf(prev.languages) === hashOf(t.languages) && prev.law_url === t.law_url && prev.articles === t.articles && prev.version_date === t.version_date;
    if (!prev) {
      await db.query(`INSERT INTO ofl_letter_templates (id, jurisdictions, levels, regions, law, articles, law_url, version_date, languages, lpm_law_id, status, status_reason)
        VALUES ($1,$2::text[],$3::text[],$4::text[],$5,$6,$7,$8,$9::jsonb,$10,'offline','awaiting the two independent checks (every sentence against the law; the translations)')`,
        [t.id, t.jurisdictions, t.levels ?? [], t.regions ?? [], t.law, t.articles, t.law_url, t.version_date, JSON.stringify(t.languages), t.lpm_law_id ?? null]);
      added++;
    } else if (!same) {
      await db.query(`UPDATE ofl_letter_templates SET jurisdictions = $2::text[], levels = $3::text[], regions = $4::text[], law = $5, articles = $6, law_url = $7, version_date = $8, languages = $9::jsonb,
          lpm_law_id = $10, check_law = '{"status":"not_checked"}', check_translation = '{"status":"not_checked"}', status = 'offline',
          status_reason = 'the text changed: both checks run again', updated_at = now() WHERE id = $1`,
        [t.id, t.jurisdictions, t.levels ?? [], t.regions ?? [], t.law, t.articles, t.law_url, t.version_date, JSON.stringify(t.languages), t.lpm_law_id ?? null]);
      changed++;
    } else unchanged++;
  }
  return { added, changed, unchanged, total: data.templates.length };
}

export type CheckKind = 'law' | 'translation';
export interface CheckResult { status: 'passed' | 'failed' | 'doubt'; by: string; date: string; notes?: string; removed?: string[] }

/** Records one check; goes live only when both passed (no doubt); otherwise offline with the reason. */
export async function recordCheck(db: Db, id: string, kind: CheckKind, r: CheckResult, o: { lawHash?: string | null } = {}) {
  const col = kind === 'law' ? 'check_law' : 'check_translation';
  const t = (await db.query<{ check_law: any; check_translation: any }>(`UPDATE ofl_letter_templates SET ${col} = $2::jsonb, updated_at = now() WHERE id = $1 RETURNING check_law, check_translation`, [id, JSON.stringify(r)])).rows[0];
  if (!t) return null;
  const both = t.check_law?.status === 'passed' && t.check_translation?.status === 'passed';
  const reason = both ? null : [t.check_law?.status !== 'passed' ? `law check: ${t.check_law?.status ?? 'not_checked'}` : null, t.check_translation?.status !== 'passed' ? `translation check: ${t.check_translation?.status ?? 'not_checked'}` : null].filter(Boolean).join('; ');
  await db.query(`UPDATE ofl_letter_templates SET status = $2, status_reason = $3, law_hash = coalesce($4, law_hash), law_read_at = CASE WHEN $4 IS NULL THEN law_read_at ELSE now() END, updated_at = now() WHERE id = $1`,
    [id, both ? 'live' : 'offline', reason, o.lawHash ?? null]);
  return { id, status: both ? 'live' : 'offline', reason };
}

export type Fetcher = (url: string) => Promise<{ ok: boolean; status: number; text: () => Promise<string> }>;
const pageHash = (html: string) => crypto.createHash('sha256').update(html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()).digest('hex');

/** Monthly: takes a live template offline ("being re-checked") when its law changed. */
export async function monthlyRecheck(db: Db, fetcher: Fetcher | null) {
  const rows = (await db.query<{ id: string; law_url: string; law_hash: string | null; lpm_law_id: string | null; checked: string | null }>(
    `SELECT id, law_url, law_hash, lpm_law_id, check_law->>'date' AS checked FROM ofl_letter_templates WHERE status = 'live'`)).rows;
  const flagged: { id: string; why: string }[] = [];
  for (const t of rows) {
    let why: string | null = null;
    if (t.lpm_law_id) {
      const s = (await db.query(`SELECT 1 FROM lpm_text_signals WHERE law_id = $1 AND detected_at > coalesce($2::date, '1970-01-01'::date) LIMIT 1`, [t.lpm_law_id, t.checked]).catch(() => ({ rows: [] }))).rows;
      if (s.length) why = 'a new text signal for the law (AI Law Provision Matrix)';
    }
    if (!why && fetcher && t.law_hash) {
      try { const r = await fetcher(t.law_url); if (r.ok) { const h = pageHash(await r.text()); if (h !== t.law_hash) why = 'the official text page reads differently from when the checks ran'; } } catch { /* unreachable: compared next month */ }
    }
    if (why) {
      await db.query(`UPDATE ofl_letter_templates SET status = 'rechecking', status_reason = $2, updated_at = now() WHERE id = $1`, [t.id, `being re-checked: ${why}`]);
      flagged.push({ id: t.id, why });
    }
  }
  return { live: rows.length, flagged };
}

/** Monthly: re-checks the official links a person recorded for offices (website, contact page). */
export async function linkCheck(db: Db, fetcher: Fetcher | null) {
  const rows = (await db.query<{ id: string; website: string | null; contact_page: string | null }>(`SELECT id, website, contact_page FROM ofl_bodies WHERE gone_at IS NULL AND (website IS NOT NULL OR contact_page IS NOT NULL)`)).rows;
  let broken = 0, ok = 0;
  for (const b of rows) {
    let status: 'ok' | 'broken' | 'not_checked' = 'not_checked';
    if (fetcher) {
      status = 'ok';
      for (const u of [b.website, b.contact_page].filter(Boolean) as string[]) {
        try { const r = await fetcher(u); if (!r.ok && r.status !== 403 && r.status !== 429) status = 'broken'; } catch { status = 'broken'; }
      }
    }
    if (status === 'broken') broken++; else if (status === 'ok') ok++;
    await db.query(`UPDATE ofl_bodies SET link_status = $2, link_checked_at = now() WHERE id = $1`, [b.id, status]);
  }
  return { checked: rows.length, ok, broken };
}
