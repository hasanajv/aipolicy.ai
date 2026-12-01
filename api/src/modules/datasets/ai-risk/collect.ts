// Collection of the AI Risk Intelligence Observatory's trackers (docs/OBSERVATORIES.md §29.4). Candidates only; a person
// publishes; no AI; nothing inferred beyond the written rules below.
//   * int-ai-risk-curated-sources: every official page of the curated lists (curated.ts) is fetched; an assessment, a register
//     statement or an advisory is proposed only while its quoted words are still on the page (quote-check.ts). A page that
//     changed is noted for a person, never guessed.
//   * int-mitre-atlas-data: the current ATLAS release; every case study of type "Incident" becomes a candidate with the case
//     study's own first paragraph, its references and techniques (atlas.ts). Exercises and research are left out.
//   * newsrooms (OpenAI, Anthropic, Microsoft) and the Google Threat Intelligence Group blog: a post becomes a candidate only
//     when its TITLE matches MISUSE_RULE (and, for the GTIG blog, names AI); a monthly roll-up is left out when the same
//     issuer published separate case pages that month; a report already covered by an ATLAS case study or used as a source
//     of an Incident Map case is never created again (owner rule "do not repeat ourselves").
// Window: the first collection of a source reads its feed back to BACKFILL_FROM (the documented backfill); afterwards 45 days.
// SCHEDULE: only inside the monthly cycle (mode B); queued by jobs/observatories-collect.ts.
import { z } from 'zod';
import type { Db } from '../../../db.js';
import { createHttpClient, type Fetcher } from '../../../core/http.js';
import { collectSource, NotCollectableError, registerConnector } from '../../connectors/registry.js';
import type { CollectedItem, Connector, ConnectorSource } from '../../connectors/types.js';
import { defineJob } from '../../jobs/registry.js';
import { PermanentJobError } from '../../jobs/queue.js';
import { collectable } from '../../sources/vocab.js';
import { createRecord } from '../../observatory/store.js';
import { listingTitle } from '../../observatory/listing-title.js';
import { quoteFound, sourceText } from '../../observatory/quote-check.js';
import { feedDate } from '../../observatories/trackers/dates.js';
import { AI_RISK_ASSESSMENTS, AI_RISK_REGISTER, AI_SECURITY_INCIDENTS, RISK_REGISTER_CATEGORIES } from './definition.js';
import { ADVISORIES, ASSESSMENTS, STATEMENTS, risksOf, definedOf } from './curated.js';
import { actorTypeOf, atPrecision, categoriesOf, firstParagraph, readAtlas, STATE_ATTRIBUTION, techniquesOf } from './atlas.js';
import { ATLAS_DIST, ATLAS_POINTER, ATLAS_SOURCE, GTIG_SOURCE, RISK_CURATED_SOURCE, RISK_DATASETS } from './sources.js';

const by = (sourceId: string) => ({ name: `ai-risk collection (${sourceId})`, kind: 'system' as const });
export const WINDOW_DAYS = 45;
export const BACKFILL_FROM = '2024-01-01';
/** A newsroom title that reports misuse of AI or an operation the developer disrupted (written rule; a person decides). */
export const MISUSE_RULE = /\b(disrupt(ing|ed|s)?\b.{0,80}\b(operations?|campaigns?|uses?|networks?|actors?)|malicious uses?|misuse of (AI|Claude|Gemini|ChatGPT|our models?)|threat actors?|influence (operations?|campaigns?)|scam operations?|AI Threat Tracker|adversarial misuse|countering malicious|AI-(assisted|enabled)\b.{0,60}\b(scams?|fraud|intrusion|influence|operations?|workflows?)|scams?:|Operation “[^”]+”:)/i;
/** The GTIG blog covers every threat: a title must also name AI. */
const NAMES_AI = /\b(AI|Gemini|LLMs?|generative|agentic)\b/;
/** A periodic roll-up of several operations (kept only when no case page of that month exists). */
const ROLLUP = /^disrupting malicious uses? of AI(\s*[:|]|$)/i;
const ISSUER: Record<string, { name: string; country: string }> = {
  openai: { name: 'OpenAI', country: 'US' }, anthropic: { name: 'Anthropic', country: 'US' }, 'microsoft-ai': { name: 'Microsoft', country: 'US' }, [GTIG_SOURCE]: { name: 'Google Threat Intelligence Group', country: 'US' },
};
export const normUrl = (u: string) => { try { const x = new URL(u); return `${x.host.replace(/^www\./, '').toLowerCase()}${x.pathname.replace(/\/+$/, '').toLowerCase()}`; } catch { return u.toLowerCase(); } };

export function codeFromTitle(title: string) {
  const techniques = new Set<string>(), categories = new Set<string>();
  if (/influence (operation|campaign)|covert|false front|propaganda|election/i.test(title)) { techniques.add('influence_operation'); categories.add('misinformation_manipulation'); }
  if (/\bscams?\b|fraud|romance|pig butchering|date bait/i.test(title)) { techniques.add('fraud_scam'); categories.add('harmful_content_fraud'); }
  if (/distillation|extraction/i.test(title)) { techniques.add('model_extraction'); categories.add('cyber_risk'); }
  if (/cyber|intrusion|malware|espionage|hack|threat actors?/i.test(title)) categories.add('cyber_risk');
  if (/malware/i.test(title)) techniques.add('malware_development');
  if (/agentic|autonomous|AI-orchestrated/i.test(title)) techniques.add('automated_intrusion');
  const state = STATE_ATTRIBUTION.test(title);
  const actor_type = state ? 'state_linked' : /\b(criminal|scams?|fraud)\b/i.test(title) ? 'criminal' : 'not_stated';   // a scam or fraud operation is criminal as the title states it
  return { techniques: [...techniques], categories: [...categories], actor_type, actor_stated: null as string | null };
}

/** The actor and the origin as the report's PAGE states them (written rules, after the re-check of 1 Dec 2026):
 *  * origin — only a sentence that says where the activity originated or was operated from ("originated in", "appeared to
 *    originate from/in", "operated from", "operating from"), its place words as written; "a … company in <place>" also states
 *    an origin. Never a content language, a subject or a target, and never "with offices in";
 *  * actor — "connected to / linked to / run by <name>, a … company|firm|entity" (a commercial actor, as stated) or an explicit
 *    state attribution (STATE_ATTRIBUTION). Nothing stated → nothing recorded. */
export function actorFromPage(text: string): { actor_type: 'state_linked' | 'commercial' | null; actor: string | null; origin: string | null } {
  const t = text.replace(/\s+/g, ' ');
  const origins: string[] = [];
  // the place names only: capitalised words, joined by commas or "and" (so "… Russia and used AI to …" stops at Russia)
  const PLACES = String.raw`((?:the )?[A-Z][\w-]*(?:\s+[A-Z][\w-]*)*(?:\s*(?:,\s*(?:and\s+)?|\s+and\s+)(?:the )?[A-Z][\w-]*(?:\s+[A-Z][\w-]*)*)*)`;
  for (const m of t.matchAll(new RegExp(String.raw`\b(?:originated|appeared to originate|operated|operating)\s+(?:in|from)\s+` + PLACES, 'g'))) origins.push(m[1]!.replace(/^the /i, '').trim());
  const co = /\b(?:connected to|linked to|run by|operated by)\s+((?:an? |the )?[^.]*?\b(?:compan(?:y|ies)|firm|entity)\b[^.]*)\./i.exec(t);
  let actor: string | null = null, type: 'state_linked' | 'commercial' | null = null;
  if (co) {
    actor = co[1]!.trim();
    type = 'commercial';
    const inPlace = /\b(?:compan(?:y|ies)|firm)\s+in\s+((?:the )?[A-Z][\w-]*(?:\s+[A-Z][\w-]*)*)/.exec(actor);
    if (inPlace) origins.push(inPlace[1]!);
  }
  if (STATE_ATTRIBUTION.test(t)) type = 'state_linked';
  const uniq = [...new Set(origins.map((o) => o.replace(/\s+/g, ' ')))];
  return { actor_type: type, actor, origin: uniq.length ? uniq.join('; ') : null };
}
/** The actor as recorded: the stated actor, else "not stated", with the stated origin in brackets. */
export const actorStated = (p: { actor: string | null; origin: string | null }) =>
  !p.actor && !p.origin ? null : `${p.actor ?? 'not stated'}${p.origin && !(p.actor ?? '').includes(p.origin.replace(/^the /i, '')) ? ` (origin as the page states it: ${p.origin})` : p.origin ? ` (origin: ${p.origin})` : ''}`;
// ------------------------------------------------------------------ connectors
export const riskCuratedConnector: Connector = {
  id: 'ai-risk-curated-pages', label: 'Official pages of the curated AI risk assessments and advisories (quoted words checked word for word)', family: 'html', methods: ['html_listing'], rowGuard: false,
  appliesTo: (s: ConnectorSource) => s.id === RISK_CURATED_SOURCE,
  async collect(_src, ctx) {
    const items: CollectedItem[] = [], notes: string[] = [];
    const entries = [
      ...ASSESSMENTS.map((a) => ({ kind: 'assessment', key: a.key, url: a.url, quote: a.quote })),
      ...STATEMENTS.map((s) => ({ kind: 'statement', key: s.key, url: s.url, quote: s.quote })),
      ...ADVISORIES.map((a) => ({ kind: 'advisory', key: a.key, url: a.url, quote: a.quote })),
    ];
    for (const url of [...new Set(entries.map((e) => e.url))]) {
      const t = await sourceText(ctx.http, url);
      if (!t.ok) { notes.push(`${url}: ${t.error} — every entry of this page waits for a person`); continue; }
      for (const e of entries.filter((x) => x.url === url)) {
        const found = quoteFound(t.text, e.quote);
        if (found) items.push({ url, title: e.key, published: null, key: `${e.kind}:${e.key}`, fields: { kind: e.kind, key: e.key, match: found } });
        else notes.push(`${e.kind} ${e.key}: the quoted words are NOT on ${url} any more (the page changed: a person checks it)`);
      }
    }
    return { items, documents: [], notes };
  },
};
registerConnector(riskCuratedConnector);

export const atlasConnector: Connector = {
  id: 'mitre-atlas-release', label: 'MITRE ATLAS data release: case studies of real-world incidents', family: 'html', methods: ['html_listing'], rowGuard: false,
  appliesTo: (s: ConnectorSource) => s.id === ATLAS_SOURCE,
  async collect(_src, ctx) {
    const notes: string[] = [];
    const ptr = await ctx.http.request(ATLAS_POINTER, { accept: 'text/plain,*/*' });
    if (!ptr.ok) throw Object.assign(new Error(`ATLAS release pointer: HTTP ${ptr.status}`), { errorClass: ptr.status >= 500 ? 'http_5xx' : 'http_4xx' });
    const file = ptr.body.toString('utf8').trim();
    if (!/^ATLAS-[\w.-]+\.yaml$/.test(file)) throw Object.assign(new Error(`ATLAS release pointer reads "${file.slice(0, 80)}"`), { errorClass: 'validation' });
    const res = await ctx.http.request(ATLAS_DIST + file, { accept: 'text/plain,*/*', maxBytes: 20_000_000 });
    if (!res.ok) throw Object.assign(new Error(`ATLAS release ${file}: HTTP ${res.status}`), { errorClass: res.status >= 500 ? 'http_5xx' : 'http_4xx' });
    const rel = readAtlas(res.body.toString('utf8'));
    const incidents = rel.caseStudies.filter((c) => c.type === 'Incident');
    notes.push(`ATLAS release ${rel.version ?? file} (${rel.modified ?? 'date not given'}): ${rel.caseStudies.length} case studies, ${incidents.length} of type "Incident" kept, ${rel.caseStudies.length - incidents.length} exercises or research left out`);
    const items: CollectedItem[] = incidents.map((c) => {
      const names = (rel.employs.get(c.id) ?? []).map((t) => rel.techniqueNames.get(t) ?? t);
      return { url: ATLAS_DIST + file, title: c.name, published: c.created, key: `atlas:${c.id}`,
        fields: { atlas: { ...c, release: rel.version, techniques_employed: names } } };
    });
    return { items, documents: [], notes };
  },
};
registerConnector(atlasConnector);

// ------------------------------------------------------------------ candidates
export type RiskStats = { source_id: string; ok: boolean; error: string | null; error_class: string | null; items: number; matched: number; created: number; existing: number;
  skipped: Record<string, number>; refused: number; notes: string[] };
const skip = (s: RiskStats, why: string) => { s.skipped[why] = (s.skipped[why] ?? 0) + 1; };

/** Addresses already used elsewhere on the platform for an incident: the sources of Incident Map cases and the references of
 *  ATLAS case studies held as candidates or published here. */
async function usedElsewhere(db: Db): Promise<Set<string>> {
  const im = (await db.query<{ url: string }>(`SELECT url FROM im_sources WHERE url IS NOT NULL`).catch(() => ({ rows: [] as { url: string }[] }))).rows.map((r) => r.url);
  const atlas = (await db.query<{ url: string }>(`SELECT s.url FROM obs_sources s JOIN obs_records o ON o.id = s.record_id JOIN asi_incidents t ON t.id = o.id
    WHERE o.dataset = 'ai-security-incidents' AND t.atlas_id IS NOT NULL AND o.state IN ('candidate','in_review','published')`)).rows.map((r) => r.url);
  return new Set([...im, ...atlas].map(normUrl));
}

async function create(db: Db, def: any, input: any, sourceId: string, stats: RiskStats) {
  try {
    const r = await createRecord(db, def, input, by(sourceId));
    if (r.created) stats.created++; else stats.existing++;
    return r;
  } catch (e) { stats.refused++; stats.notes.push(`refused ${input.key}: ${(e as Error).message.slice(0, 200)}`); return null; }
}
const recordIdOf = async (db: Db, dataset: string, key: string) => (await db.query<{ id: string }>(`SELECT id FROM obs_records WHERE dataset = $1 AND key = $2`, [dataset, key])).rows[0]?.id ?? null;

/** Turn collected items into candidates (also used by the tests with items in hand). */
export async function riskCandidatesFromItems(db: Db, sourceId: string, items: CollectedItem[], stats: RiskStats, now = new Date(), pageText?: (url: string) => Promise<string | null>) {
  const today = now.toISOString().slice(0, 10);
  if (sourceId === RISK_CURATED_SOURCE) {
    const got = new Set(items.map((i) => i.key));
    // assessments first, so statements can point to them
    for (const a of ASSESSMENTS) {
      if (!got.has(`assessment:${a.key}`)) continue;
      stats.matched++;
      await create(db, AI_RISK_ASSESSMENTS, { key: `curated:${a.key}`, origin: `collector:${sourceId}`, origin_ref: a.url,
        fields: { title: a.title, country: a.country, issuer: a.issuer, issuer_type: a.issuer_type, document_type: a.document_type, published_on: a.published_on, risks_covered: risksOf(a.key), risks_defined: definedOf(a.key), date_basis: a.date_basis ?? null,
          source_url: a.url, source_publisher: a.publisher, source_quote: a.quote, licence_stated: a.licence ?? null, selection_basis: `curated list (ai-risk/curated.ts ${a.key}); quoted words found on the official page`,
          review_note: `${a.flag ? `PERSON TO CONFIRM: ${a.flag} ` : ''}Open ${a.url}: check the issuer, the date and that the quoted words are there; the risks covered are the categories of its register statements.` },
        sources: [{ url: a.url, title: a.title, publisher: a.publisher, source_type: 'official_report', role: 'establishes_status', date: a.published_on, source_id: sourceId, origin: `collector:${sourceId}`, quote: a.quote, supports: 'what the document assesses' }] }, sourceId, stats);
    }
    for (const s of STATEMENTS) {
      if (!got.has(`statement:${s.key}`)) continue;
      stats.matched++;
      const assessmentId = s.assessment ? await recordIdOf(db, 'ai-risk-assessments', `curated:${s.assessment}`) : null;
      const cat = RISK_REGISTER_CATEGORIES[s.category]?.label ?? s.category;
      await create(db, AI_RISK_REGISTER, { key: `curated:${s.key}`, origin: `collector:${sourceId}`, origin_ref: s.url,
        fields: { title: `${s.role === 'definition' ? 'Definition' : 'Assessment'} — ${cat} — ${s.source_title}`.slice(0, 300), country: ASSESSMENTS.find((a) => a.key === s.assessment)?.country ?? null,
          category: s.category, role: s.role, evidence_level: s.level ?? null, quote: s.quote, source_url: s.url, source_title: s.source_title, source_publisher: s.publisher, source_date: s.date,
          locator: s.locator ?? null, source_licence: s.licence ?? null, assessment_id: assessmentId, source_date_basis: ASSESSMENTS.find((a) => a.key === s.assessment)?.date_basis ?? null, selection_basis: `curated list (ai-risk/curated.ts ${s.key}); quoted words found on the source`,
          review_note: (s.flag ? `PERSON TO CONFIRM: ${s.flag} ` : '') + (s.role === 'assessment' ? `Check the words on ${s.url}${s.locator ? ` (${s.locator})` : ''} and the evidence level proposed by the written rule: ${s.level}.` : `Check the definition on ${s.url}${s.locator ? ` (${s.locator})` : ''}.`) },
        sources: [{ url: s.url, title: s.source_title, publisher: s.publisher, source_type: 'official_report', role: 'establishes_status', date: s.date, source_id: sourceId, origin: `collector:${sourceId}`, quote: s.quote, supports: s.role === 'definition' ? 'the definition' : `what the source says about ${cat}` }] }, sourceId, stats);
    }
    for (const a of ADVISORIES) {
      if (!got.has(`advisory:${a.key}`)) continue;
      stats.matched++;
      await create(db, AI_SECURITY_INCIDENTS, { key: `curated:${a.key}`, origin: `collector:${sourceId}`, origin_ref: a.url,
        fields: { title: `${a.issuer.split(' (')[0]} — public service announcement (${a.reported_on})`, country: a.country, source_kind: 'government_advisory', issuer: a.issuer, activity_date: a.activity_date ?? null,
          reported_on: a.reported_on, actor_stated: a.actor_stated, actor_type: a.actor_type, techniques: a.techniques, affected_system: a.affected_system, categories: a.categories, status: 'confirmed_by_source', date_basis: 'date of the announcement as the page states it',
          source_url: a.url, source_publisher: a.issuer, source_quote: a.quote, selection_basis: `curated list (ai-risk/curated.ts ${a.key}); quoted words found on the page`,
          review_note: `Check the announcement "${a.title}" on ${a.url}.` },
        sources: [{ url: a.url, title: a.title, publisher: a.issuer, source_type: 'official_page', role: 'establishes_status', date: a.reported_on, source_id: sourceId, origin: `collector:${sourceId}`, quote: a.quote, supports: 'the advisory' }] }, sourceId, stats);
    }
    return;
  }
  if (sourceId === ATLAS_SOURCE) {
    const imUsed = new Set(((await db.query<{ url: string }>(`SELECT url FROM im_sources WHERE url IS NOT NULL`).catch(() => ({ rows: [] as { url: string }[] }))).rows).map((r) => normUrl(r.url)));
    for (const it of items) {
      const c = (it.fields as any)?.atlas;
      if (!c) continue;
      const refs: { title: string | null; url: string | null }[] = c.references ?? [];
      if (refs.some((r) => r.url && imUsed.has(normUrl(r.url)))) { skip(stats, 'already an Incident Map source'); continue; }
      const quote = firstParagraph(c.description);
      if (quote.length < 10) { skip(stats, 'no description'); continue; }
      stats.matched++;
      const techniques = techniquesOf(c.techniques_employed ?? []);
      const atlasPage = `https://atlas.mitre.org/studies/${c.id}`;
      await create(db, AI_SECURITY_INCIDENTS, { key: `atlas:${c.id}`, origin: `collector:${sourceId}`, origin_ref: atlasPage,
        fields: { title: `MITRE ATLAS ${c.id} — ${c.name}`.slice(0, 300), country: null, source_kind: 'atlas_case_study', issuer: 'MITRE ATLAS', activity_date: atPrecision(c.start, c.startGranularity), reported_on: c.created ?? null,
          date_basis: `reported: the date ATLAS added the case study (created-date); activity: ATLAS start-date at its stated precision (${String(c.startGranularity ?? 'day').toLowerCase()})`,
          actor_stated: c.actor ?? null, actor_type: actorTypeOf(c.actor, c.description), techniques, affected_system: c.target ?? null, categories: categoriesOf(techniques), status: 'confirmed_by_source',
          source_url: atlasPage, source_publisher: 'MITRE ATLAS', source_quote: quote, atlas_id: c.id,
          selection_basis: `ATLAS release ${c.release}: case study of type "Incident"; techniques by written rule from ${(c.techniques_employed ?? []).length} ATLAS techniques; actor type by written rule`,
          review_note: `ATLAS ${c.id} "${c.name}". Check the actor (${c.actor ?? 'not given'}), the kind of actor and the techniques proposed by rule (${techniques.join(', ') || 'none'}) against the case study and its references.` },
        sources: [
          { url: atlasPage, title: `${c.id}: ${c.name}`, publisher: 'MITRE ATLAS', source_type: 'knowledge_base', role: 'establishes_status', date: c.modified ?? c.created, source_id: sourceId, origin: `collector:${sourceId}`, quote, supports: 'the case study (ATLAS data, Apache License 2.0)' },
          ...refs.filter((r) => r.url && /^https?:\/\//.test(r.url)).slice(0, 6).map((r) => ({ url: r.url!, title: r.title, source_type: 'other', role: 'supporting', origin: `collector:${sourceId}`, supports: 'a reference of the case study' })),
        ] }, sourceId, stats);
    }
    return;
  }
  // newsrooms and the GTIG blog
  const used = await usedElsewhere(db);
  const issuer = ISSUER[sourceId] ?? { name: sourceId, country: null as unknown as string };
  const first = !(await db.query(`SELECT 1 FROM obs_records WHERE dataset = 'ai-security-incidents' AND origin = $1 LIMIT 1`, [`collector:${sourceId}`])).rows.length;
  const since = first ? BACKFILL_FROM : new Date(now.getTime() - WINDOW_DAYS * 864e5).toISOString().slice(0, 10);
  const posts = items.map((raw) => { const lt = raw.title ? listingTitle(raw.title) : null; return lt?.date ? { ...raw, title: lt.title, published: lt.date } : raw; })
    .filter((p): p is CollectedItem & { url: string; title: string } => !!p.url && !!p.title);
  const kept = posts.filter((p) => {
    const day = p.published ? new Date(p.published).toISOString().slice(0, 10) : null;
    if (!day || day < since || day > today) { skip(stats, 'outside the window'); return false; }
    if (!MISUSE_RULE.test(p.title)) { skip(stats, 'title rule not matched'); return false; }
    if (sourceId === GTIG_SOURCE && !NAMES_AI.test(p.title)) { skip(stats, 'title does not name AI'); return false; }
    return true;
  });
  const seen = new Set<string>();
  for (const p of kept) {
    const fd = feedDate(p.published!);
    const day = fd.date;
    if (seen.has(normUrl(p.url))) continue;
    seen.add(normUrl(p.url));
    if (ROLLUP.test(p.title) && kept.some((q) => q !== p && !ROLLUP.test(q.title) && new Date(q.published!).toISOString().slice(0, 7) === day.slice(0, 7))) { skip(stats, 'monthly roll-up of case pages of the same month'); continue; }
    if (used.has(normUrl(p.url))) { skip(stats, 'already covered (ATLAS case study or Incident Map source)'); continue; }
    stats.matched++;
    const code = codeFromTitle(p.title);
    const page = pageText ? await pageText(p.url) : null;
    const stated = page ? actorFromPage(page) : { actor_type: null, actor: null, origin: null };
    if (stated.actor_type) code.actor_type = stated.actor_type;
    code.actor_stated = actorStated(stated);
    const quote = p.title.replace(/\s+/g, ' ').trim();
    await create(db, AI_SECURITY_INCIDENTS, { key: `collected:${p.url}`, origin: `collector:${sourceId}`, origin_ref: p.url,
      fields: { title: `${issuer.name} — report on misuse of AI (${day})`, country: issuer.country, source_kind: 'developer_threat_report', issuer: issuer.name, reported_on: day, date_basis: fd.basis,
        actor_stated: code.actor_stated, actor_type: code.actor_type, techniques: code.techniques, affected_system: null, categories: code.categories, status: 'confirmed_by_source',
        source_url: p.url, source_publisher: issuer.name, source_quote: quote,
        selection_basis: `${first ? `first collection (backfill from ${BACKFILL_FROM})` : `${WINDOW_DAYS}-day window`}; title matched the written misuse rule (${(MISUSE_RULE.exec(p.title) ?? [''])[0]})`,
        review_note: `Post "${quote.slice(0, 200)}" of ${issuer.name} (${day}). Open it: record the actor as stated, the affected system and the techniques; mark an attribution the report does not establish as "alleged"; reject it if it is not a report of misuse.` },
      sources: [{ url: p.url, title: quote.slice(0, 500), publisher: issuer.name, source_type: 'developer_report', role: 'establishes_status', date: day, source_id: sourceId, origin: `collector:${sourceId}`, quote, supports: 'the report' }] }, sourceId, stats);
  }
}

export async function collectRisk(db: Db, sourceId: string, o: { fetcher?: Fetcher; jobId?: number | null; now?: Date } = {}): Promise<RiskStats> {
  const link = (await db.query<any>(`SELECT bool_or(l.collect) AS collect, min(s.access) AS access FROM obs_dataset_sources l JOIN src_sources s ON s.id = l.source_id
    WHERE l.dataset = ANY($2::text[]) AND l.source_id = $1`, [sourceId, [...RISK_DATASETS]])).rows[0];
  if (!link || link.collect == null) throw new NotCollectableError(`${sourceId} is not a source of the AI Risk trackers`);
  if (!link.collect) throw new NotCollectableError(`${sourceId} is read by a person for the AI Risk trackers (collection is off)`);
  if (!collectable(link.access)) throw new NotCollectableError(`${sourceId}: only free public sources are collected`);
  const r = await collectSource(db, sourceId, { fetcher: o.fetcher, jobId: o.jobId ?? null, actor: 'ai-risk collection', keepItems: true });
  const stats: RiskStats = { source_id: sourceId, ok: r.ok, error: r.error ?? null, error_class: r.error_class ?? null, items: r.items, matched: 0, created: 0, existing: 0, skipped: {}, refused: 0, notes: r.notes };
  if (!r.ok) return stats;
  // newsroom reports: the actor and the origin are read from each report's own page (never from its title)
  const http = createHttpClient({ purpose: 'collector', fetcher: o.fetcher, gapMs: Number(process.env.CRAWL_HOST_GAP_MS ?? 1500) });
  const pageText = async (url: string) => { const t = await sourceText(http, url); return t.ok ? t.text : null; };
  await riskCandidatesFromItems(db, sourceId, r.all ?? [], stats, o.now, [RISK_CURATED_SOURCE, ATLAS_SOURCE].includes(sourceId) ? undefined : pageText);
  return stats;
}

export const RISK_COLLECT = defineJob<z.ZodObject<{ source_id: z.ZodString }>, { fetcher?: Fetcher }>({
  type: 'ai_risk_collect_source', label: 'AI Risk Intelligence trackers: collect one source into the review queue (candidates only; monthly cycle)', queue: 'collect', dataset: 'ai-security-incidents', area: 'observatories', class: 'A',
  payload: z.object({ source_id: z.string().min(1).max(200) }), leaseMinutes: 30, maxAttempts: 3, priority: 7,
  idempotencyKey: (p) => `ai-risk-collect:${p.source_id}:${new Date().toISOString().slice(0, 7)}`,
  concurrencyKey: (p) => `source:${p.source_id}`,
  run: async (ctx, p) => {
    let r;
    try { r = await collectRisk(ctx.db, p.source_id, { fetcher: ctx.deps?.fetcher, jobId: ctx.job.id }); }
    catch (e) { if (e instanceof NotCollectableError) throw new PermanentJobError(e.message, 'validation'); throw e; }
    await ctx.log(r.ok ? 'info' : 'warn', r.ok ? `${r.items} items, ${r.matched} matched, ${r.created} new candidates` : `${r.error_class}: ${r.error}`);
    if (!r.ok && ['network', 'http_5xx'].includes(r.error_class ?? '')) throw Object.assign(new Error(r.error ?? 'collection failed'), { errorClass: r.error_class });
    return r;
  },
});
export { RISK_DATASETS };
