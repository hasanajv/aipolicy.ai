// Candidates from OFFICIAL LEGAL TEXTS (M3.22): the provisions of the written list (sources.ts LEGAL_PROVISIONS) are read
// from the official text of each act, as the EU Publications Office (Cellar) serves it by CELEX number (XHTML, free, EU
// reuse policy — Commission Decision 2011/833/EU). Each provision becomes one candidate whose legal basis is QUOTED from
// that text: the article's own heading and the paragraphs of the list, verbatim. Nothing else is filled: the institution is
// only the kind of body the text designates (e.g. "a supervisory authority"), never a named one; the practical availability
// is "not assessed" (a right in law is not evidence that it is available in practice); whether and from when the article
// applies, eligibility, time limits, costs and outcomes are left for a person, who reads them in the text. A provision whose
// article or paragraph cannot be found in the text gives no candidate. No AI; one request per act through the platform's
// HTTP client (robots, SSRF and politeness rules), recorded in src_attempts.
import crypto from 'node:crypto';
import type { Db } from '../../../db.js';
import { createHttpClient, asHttpError, type Fetcher } from '../../../core/http.js';
import { createRecord, type Actor } from '../../observatory/store.js';
import type { ObsSource } from '../../observatory/types.js';
import { ACCOUNTABILITY, TYPE } from './definition.js';
import { LEGAL_PROVISIONS, cellarUrl, type LegalProvision } from './sources.js';

export const LEGAL_ACTOR: Actor = { name: 'accountability seed (official legal texts)', kind: 'system' };
export const CELLAR_SOURCE = 'eu-publications-cellar-legal-texts';

const unescape = (s: string) => s.replace(/&nbsp;|&#160;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)));
const textOf = (html: string) => unescape(html.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();

export interface Article { number: number; heading: string; paragraphs: Map<number, string>; text: string }
/**
 * The articles of an act in the Publications Office's XHTML (pure; exported for the tests): each `<div … id="art_N">` up
 * to the next article, its heading (`oj-sti-art`) and its numbered paragraphs (`<div id="NNN.PPP">`).
 */
export function parseArticles(html: string): Map<number, Article> {
  const out = new Map<number, Article>();
  const starts = [...html.matchAll(/<div[^>]*\bid="art_(\d+)"[^>]*>/g)];
  for (const [i, m] of starts.entries()) {
    const n = Number(m[1]);
    const body = html.slice(m.index!, i + 1 < starts.length ? starts[i + 1]!.index : undefined);
    const heading = textOf(/<p[^>]*class="oj-sti-art"[^>]*>([\s\S]*?)<\/p>/.exec(body)?.[1] ?? '');
    const paragraphs = new Map<number, string>();
    const ps = [...body.matchAll(/<div id="(\d{3})\.(\d{3})">/g)].filter((p) => Number(p[1]) === n);
    for (const [j, p] of ps.entries()) paragraphs.set(Number(p[2]), textOf(body.slice(p.index!, j + 1 < ps.length ? ps[j + 1]!.index : undefined)));
    const rest = body.replace(/<p[^>]*class="oj-ti-art"[^>]*>[\s\S]*?<\/p>/, '').replace(/<div class="eli-title"[\s\S]*?<\/div>/, '');
    if (!out.has(n)) out.set(n, { number: n, heading, paragraphs, text: textOf(rest) });
  }
  return out;
}

/** The provision's text as published (the listed paragraphs, or the whole article), with its reference; null when not found. */
export function provisionText(a: Article | undefined, p: Pick<LegalProvision, 'article' | 'paragraphs'>) {
  if (!a || !a.heading) return null;
  if (p.paragraphs?.length) {
    const parts = p.paragraphs.map((n) => a.paragraphs.get(n));
    if (parts.some((x) => !x)) return null;
    const ref = p.paragraphs.length === 1 ? `Article ${p.article}(${p.paragraphs[0]})` : `Article ${p.article}(${p.paragraphs.slice(0, -1).join('), (')}) and (${p.paragraphs.at(-1)})`;
    return { provision: ref, text: parts.join('\n') };
  }
  return a.text ? { provision: `Article ${p.article}`, text: a.text } : null;
}

const hash8 = (s: string) => crypto.createHash('md5').update(s).digest('hex').slice(0, 8);

/** Read each act once, create one candidate per listed provision (idempotent). `fetcher` is injected in tests. */
export async function seedFromLegalTexts(db: Db, o: { fetcher?: Fetcher; now?: Date } = {}) {
  const stats = { acts: 0, read: 0, created: 0, existing: 0, not_found: [] as string[], refused: [] as { celex: string; error: string }[], failed: [] as { ref: string; error: string }[] };
  const src = (await db.query<any>(`SELECT id, enabled, access FROM src_sources WHERE id = $1`, [CELLAR_SOURCE])).rows[0];
  if (!src || !src.enabled || !['public', 'free_registration'].includes(src.access)) return { ...stats, skipped: 'source not registered, switched off or not free' };
  const client = createHttpClient({ purpose: 'collector', fetcher: o.fetcher, timeoutMs: 60_000, maxBytes: 8_000_000 });
  const acts = [...new Set(LEGAL_PROVISIONS.map((p) => p.celex))];
  stats.acts = acts.length;
  for (const celex of acts) {
    const url = cellarUrl(celex);
    const list = LEGAL_PROVISIONS.filter((p) => p.celex === celex);
    const keys = list.map((p) => `legal-text:${celex}:art${p.article}${p.paragraphs?.length ? `:${p.paragraphs.join('-')}` : ''}`);
    const have = (await db.query<{ key: string }>(`SELECT key FROM obs_records WHERE key = ANY($1::text[])`, [keys])).rows.map((r) => r.key);
    if (have.length === keys.length) { stats.existing += keys.length; continue; }   // nothing new to read: no request
    const t0 = Date.now();
    let html: string;
    try {
      const r = await client.request(url, { accept: 'application/xhtml+xml, text/html;q=0.9', headers: { 'Accept-Language': 'eng' } });
      await db.query(`INSERT INTO src_attempts (source_id, kind, finished_at, ok, url, http_status, content_type, bytes, ms, actor) VALUES ($1,'collection',now(),$2,$3,$4,$5,$6,$7,$8)`,
        [CELLAR_SOURCE, r.status === 200 && r.bytes > 0, url, r.status, r.contentType, r.bytes, Date.now() - t0, LEGAL_ACTOR.name]);
      // only a full answer counts: a challenge page answers 202 with no body (EUR-Lex does), which is a refusal
      if (r.status !== 200 || !r.bytes) { stats.refused.push({ celex, error: `HTTP ${r.status}${r.bytes ? '' : ', empty answer'}` }); continue; }
      html = r.body.toString('utf8');
    } catch (e) {
      const h = asHttpError(e);
      await db.query(`INSERT INTO src_attempts (source_id, kind, finished_at, ok, url, http_status, error_class, message, ms, actor) VALUES ($1,'collection',now(),false,$2,$3,$4,$5,$6,$7)`,
        [CELLAR_SOURCE, url, h.status, h.errorClass, h.message.slice(0, 500), Date.now() - t0, LEGAL_ACTOR.name]);
      stats.refused.push({ celex, error: h.message.slice(0, 200) });
      continue;
    }
    const arts = parseArticles(html);
    if (!arts.size) { stats.refused.push({ celex, error: 'no articles found in the answer' }); continue; }
    stats.read++;
    const asOf = (o.now ?? new Date()).toISOString().slice(0, 10);
    for (const [i, p] of list.entries()) {
      const key = keys[i]!;
      if (have.includes(key)) { stats.existing++; continue; }
      const a = arts.get(p.article);
      const q = provisionText(a, p);
      if (!q || !a) { stats.not_found.push(`${celex} art. ${p.article}`); continue; }
      const kindOnly = p.institutionKind !== 'not_named';
      const sources: ObsSource[] = [
        { url, title: `${p.instrument} — official text (EU Publications Office)`, publisher: 'Publications Office of the European Union', source_type: 'official_legal_text', role: 'establishes_status',
          date: asOf, quote: q.text.slice(0, 1000), supports: `${q.provision}: the legal basis, quoted`, source_id: CELLAR_SOURCE, origin: 'seed:legal-text' },
        { url: p.eli, title: `${p.instrument} (EUR-Lex, ELI)`, publisher: 'Official Journal of the European Union', source_type: 'official_gazette', role: 'supporting', origin: 'seed:legal-text' },
      ];
      const note = [
        `Candidate from the official text of ${p.instrument}, ${q.provision} (“${a.heading}”), read from the EU Publications Office on ${asOf}. The provision is quoted verbatim as the legal basis.`,
        'A right in law is not evidence that it is available or effective in practice: the practical availability stays "not assessed" until a source other than the law (a guidance page of the competent authority, an annual report with its period) shows how it is used.',
        'Read the text and record, each quoted with its source or marked not stated: who may use it, the procedure, time limits, costs, human review, appeal rights and possible outcomes. Record whether and from when the article applies (with its source); it is not inferred.',
        kindOnly ? 'The text designates a kind of body, not a named institution.' : 'The text names no institution.',
        'The kind of mechanism was set by the written list: confirm it. Confirm or reject the proposed link to the Law & Standards record.',
      ].join(' ');
      try {
        const r = await createRecord(db, ACCOUNTABILITY, {
          key, origin: 'seed:legal-text', origin_ref: `${celex}:${p.article}`,
          methodNote: `quoted from the official text of ${p.instrument} (${q.provision}), EU Publications Office; not yet reviewed for the observatory`,
          fields: {
            title: `${p.instrument}, ${q.provision} — ${a.heading}`.slice(0, 300), country: p.country,
            mechanism_type: p.type, type_basis: 'keyword_rule',
            institution_status: kindOnly ? 'kind_only' : 'not_stated', institution_kind: p.institutionKind,
            legal_basis_status: 'quoted', legal_basis_instrument: p.instrument, legal_basis_provision: q.provision, legal_basis_text: q.text.slice(0, 6000), legal_basis_source: url,
            status_as_of: asOf, review_note: note,
            selection_basis: `official legal text: written list of provisions (${TYPE[p.type]?.label ?? p.type})`,
          },
          sources,
        }, LEGAL_ACTOR);
        if (r.created) stats.created++; else stats.existing++;
      } catch (e) { stats.failed.push({ ref: `${celex}:${p.article}:${hash8(key)}`, error: (e as Error).message.slice(0, 200) }); }
    }
  }
  return stats;
}
