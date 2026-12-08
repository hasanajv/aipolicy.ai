// The verified backfill of the Frontier AI & Models observatory (24 months of model releases, 12 months of compute &
// infrastructure, the Model Disclosure facts of the latest frontier releases) and the re-application of the written
// inclusion rules after a rule change (docs/OBSERVATORIES.md §31). An ENGINEER'S TOOL, run by hand once (never scheduled):
// the monthly collectors keep the trackers current afterwards.
//
//   npm run observatories:backfill -- verify                         fetch every address, check every quote and date (no writes)
//   npm run observatories:backfill -- run --confirm                  the same, then create CANDIDATES for the entries still verified
//   npm run observatories:backfill -- reapply --staff <email> --confirm
//        re-apply the inclusion rules to the candidates collected before them: the significant-release rule (AI Models,
//        repositories of official organisations) and the AI-policy relevance rule v2 + taxonomy v2 topics (Research
//        Publications). A candidate that no longer passes is REJECTED in the name of the staff account given (an active
//        admin user, who decides to apply the rule), with the rule as the reason
//        (the same as the admin's batch reject); nothing published is touched.
//
// Every entry is fetched again through the platform's collector HTTP client (robots.txt honoured) and compared with the
// shared quote rule (modules/observatories/quoted.ts); an entry whose words or date are no longer found is reported and
// skipped. Everything created is a CANDIDATE: a person approves it. No AI.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Db } from '../db.js';
import { createHttpClient, type HttpClient } from '../core/http.js';
import { createRecord, applyCheckCorrections, moveRecord } from '../modules/observatory/store.js';
import { fetchText, quoteForm, type FetchedText } from '../modules/observatories/quoted.js';
import { AI_MODELS } from '../modules/datasets/ai-models/definition.js';
import { HF_TASKS } from '../modules/datasets/ai-models/collect.js';
import { DEVELOPER_ORGS, significantRepository } from '../modules/datasets/ai-models/sources.js';
import { readmeText } from '../modules/observatories/source-text.js';
import { BACKFILL_MODELS, BACKFILL_DISCLOSURES, BACKFILL_CHECKED_ON, type BackfillModel } from '../modules/datasets/ai-models/backfill-data.js';
import { OBSERVATORY_DEVELOPMENTS } from '../modules/datasets/observatory-developments/definition.js';
import { BACKFILL_COMPUTE } from '../modules/datasets/observatory-developments/compute-backfill-data.js';
import { RESEARCH_PUBLICATIONS } from '../modules/datasets/research-publications/definition.js';
import { policyRelevant, RELEVANCE_VERSION } from '../modules/datasets/research-publications/relevance.js';
import { classifyText, TAXONOMY_VERSION } from '../modules/observatories/taxonomy.js';

const BY = { name: 'verified backfill (observatories-backfill)', kind: 'system' as const };

/** One address fetched once (an announcement can serve several entries); Markdown model cards read as readable text. */
function fetcher(http: HttpClient) {
  const cache = new Map<string, Promise<FetchedText>>();
  return (url: string, readme = false) => {
    const k = `${readme ? 'md:' : ''}${url}`;
    if (!cache.has(k)) cache.set(k, fetchText(http, url).then((f) => (readme && f.ok && f.retrieval ? { ...f, text: readmeText(f.retrieval.body.toString("utf8")), form: quoteForm(readmeText(f.retrieval.body.toString("utf8"))) } : f)));
    return cache.get(k)!;
  };
}
const found = (f: FetchedText, quote: string) => f.ok && f.form.includes(quoteForm(quote));

export interface VerifyReport { models: { ok: number; failed: { model: string; url: string; why: string }[] }; compute: { ok: number; failed: { url: string; why: string }[] }; disclosures: { ok: number; failed: { model: string; why: string }[] } }

async function verifyModel(get: ReturnType<typeof fetcher>, http: HttpClient, m: BackfillModel): Promise<string | null> {
  if (m.kind === 'repository') {
    const card = await get(`https://huggingface.co/${m.repo}/raw/main/README.md`, true);
    if (!card.ok) return `model card: ${card.error ?? card.status}`;
    if (!found(card, m.quote)) return 'quote no longer in the model card';
  } else {
    const page = await get(m.url);
    if (!page.ok) return `page: ${page.error ?? page.status}`;
    if (!found(page, m.quote)) return 'quote no longer on the page';
    if (m.weightsQuote && !found(page, m.weightsQuote)) return 'weights statement no longer on the page';
    if (m.licenceQuote && !found(page, m.licenceQuote)) return 'licence statement no longer on the page';
  }
  for (const x of m.extra ?? []) { const p = await get(x.url); if (!found(p, x.quote)) return `supporting source changed: ${x.url}`; }
  // The date: the repository's creation time (fallback basis), or the exact date string on the announcement's page.
  if (m.dateBasis === 'repository_created') {
    const api = await http.request(`https://huggingface.co/api/models/${m.repo}`, { accept: 'application/json' }).catch(() => null);
    const created = api?.ok ? String(JSON.parse(api.body.toString('utf8')).createdAt ?? '') : '';
    return created.slice(0, 10) === m.date ? null : `repository date ${created.slice(0, 10) || 'not given'} ≠ ${m.date}`;
  }
  let src = await get(m.dateSource ?? (m.kind === 'repository' ? `https://huggingface.co/${m.repo}/raw/main/README.md` : m.url), !m.dateSource && m.kind === 'repository');
  // A GitHub repository page can refuse a non-browser client (HTTP 403, Fable re-check of 1 Dec 2026): its README is the same
  // text, read from raw.githubusercontent.com (the default branch).
  const gh = !src.ok && m.dateSource ? /^https:\/\/github\.com\/([^/]+\/[^/]+)\/?$/.exec(m.dateSource) : null;
  if (gh) src = await get(`https://raw.githubusercontent.com/${gh[1]}/HEAD/README.md`);
  if (!src.ok) return `date source: ${src.error ?? src.status}`;
  const raw = src.retrieval?.body.toString('utf8') ?? '';
  return raw.includes(m.dateText) || src.form.includes(quoteForm(m.dateText)) ? null : `date "${m.dateText}" no longer on ${m.dateSource ?? m.url}`;
}

export async function verifyAll(o: { http?: HttpClient } = {}) {
  const http = o.http ?? createHttpClient({ purpose: 'collector' });
  const get = fetcher(http);
  const rep: VerifyReport = { models: { ok: 0, failed: [] }, compute: { ok: 0, failed: [] }, disclosures: { ok: 0, failed: [] } };
  const okModels = new Set<string>();
  for (const m of BACKFILL_MODELS) {
    const why = await verifyModel(get, http, m);
    if (why) rep.models.failed.push({ model: m.model, url: m.url, why }); else { rep.models.ok++; okModels.add(keyOf(m)); }
  }
  const okCompute = new Set<string>();
  for (const c of BACKFILL_COMPUTE) {
    const p = await get(c.url);
    const why = !p.ok ? `page: ${p.error ?? p.status}` : !found(p, c.quote) ? 'headline no longer on the page' : !p.retrieval?.body.toString("utf8").includes(c.dateText) ? `date "${c.dateText}" no longer on the page` : null;
    if (why) rep.compute.failed.push({ url: c.url, why }); else { rep.compute.ok++; okCompute.add(c.url); }
  }
  const okDisclosures = new Set<string>();
  for (const d of BACKFILL_DISCLOSURES) {
    const misses: string[] = [];
    for (const [k, v] of Object.entries({ compute: d.compute, evals: d.evals, external: d.external, framework: d.framework, legal: d.legal })) {
      if (!v) continue;
      const f = await get(v.url, v.url.endsWith('/raw/main/README.md'));
      if (!found(f, v.quote)) misses.push(`${k}: ${f.ok ? 'quote not found' : f.error ?? f.status}`);
    }
    if (misses.length) rep.disclosures.failed.push({ model: d.model, why: misses.join('; ') }); else { rep.disclosures.ok++; okDisclosures.add(d.model); }
  }
  return { report: rep, okModels, okCompute, okDisclosures };
}

const keyOf = (m: BackfillModel) => m.key ?? (m.kind === 'repository' ? `collected:hf:${m.repo}` : `collected:${m.url}`);
const COUNTRY: Record<string, string> = Object.fromEntries([...DEVELOPER_ORGS.map((o) => [o.developer, o.country ?? '']),
  ['Anthropic', 'US'], ['OpenAI', 'US'], ['Google', 'US'], ['xAI', 'US'], ['Meta', 'US'], ['Microsoft', 'US'], ['Mistral AI', 'FR'], ['DeepSeek', 'CN'], ['Alibaba (Qwen)', 'CN'],
  ['Cohere', 'CA'], ['Amazon', 'US'], ['AI21 Labs', 'IL'], ['Aleph Alpha', 'DE']]);

/** The AI Models fields of a verified entry (and its disclosure facts, when checked). */
function modelFields(m: BackfillModel, withDisclosure = true) {
  const repoUrl = m.repo ? `https://huggingface.co/${m.repo}` : null;
  const d = withDisclosure ? BACKFILL_DISCLOSURES.find((x) => x.model === m.model) : undefined;
  const mods = m.task ? HF_TASKS[m.task] ?? [] : [];
  const open = m.kind === 'repository' || !!m.weightsQuote;
  return {
    title: `${m.model} (${m.developer})`, country: COUNTRY[m.developer] || null, model_name: m.model, developer_name: m.developer, announced_on: m.date, announced_basis: m.dateBasis,
    announcement_url: m.kind === 'page' ? m.url : null, model_card_url: d?.card ?? repoUrl,
    weights_access: open ? 'open_weights' : 'not_stated', weights_source_url: open ? (repoUrl ?? m.url) : null, licence_stated: m.licence ? (m.licenceQuote ? `${m.licence} — “${m.licenceQuote}”` : m.licence) : null,
    needs_person: [m.needsPerson, BACKFILL_DISCLOSURES.find((x) => x.model === m.model)?.needsPerson].filter(Boolean).join(' · ') || null,
    modalities: mods, modalities_source_url: mods.length ? repoUrl : null, status_as_of: BACKFILL_CHECKED_ON,
    selection_basis: `verified backfill of the 24 months before ${BACKFILL_CHECKED_ON} (${m.kind === 'repository' ? `official Hugging Face organisation; release ${m.repo}` : 'developer\'s own announcement'}; significant-release rule v3)`,
    review_note: `Verified backfill: the words "${m.quote.slice(0, 200)}" and the date were found on ${m.kind === 'repository' ? 'the model card of the official repository' : 'the developer\'s own page'} on ${BACKFILL_CHECKED_ON} and again when this candidate was created. Check the model, its date and the disclosure facts against the sources, then approve or reject.`,
    ...(d ? {
      disclosure_checked_on: d.checkedOn, disclosure_materials: d.materials, disclosure_unread: d.unread ?? [],
      compute_stated: d.compute?.quote ?? null, compute_source_url: d.compute?.url ?? null, compute_detail: d.compute ? d.compute.detail ?? 'training_compute' : null,
      evals_stated: d.evals?.quote ?? null, evals_source_url: d.evals?.url ?? null, evals_domains: d.evals ? d.evalDomains ?? [] : [],
      external_testing_stated: d.external?.quote ?? null, external_testing_source_url: d.external?.url ?? null,
      framework_stated: d.framework?.quote ?? null, framework_source_url: d.framework?.url ?? null,
      legal_regimes_stated: d.legal?.quote ?? null, legal_regimes_source_url: d.legal?.url ?? null,
    } : {}),
  };
}
function modelSources(m: BackfillModel, withDisclosure = true) {
  const out: any[] = [{ url: m.kind === 'repository' ? `https://huggingface.co/${m.repo}` : m.url, title: m.model, publisher: m.developer, source_type: m.kind === 'repository' ? 'model_card' : 'developer_announcement',
    role: 'establishes_status', date: m.date, quote: m.quote, supports: m.dateSource ? 'the release' : 'the release, its date', origin: 'collector:observatories-backfill' }];
  if (m.dateSource && !(m.extra ?? []).some((x) => x.url === m.dateSource)) out.push({ url: m.dateSource, title: `${m.model}: release date`, publisher: m.developer, source_type: 'developer_announcement', role: 'supporting', date: m.date,
    quote: m.dateText, supports: `release date (${m.dateBasis === 'announcement' ? 'the developer\'s first public announcement' : 'repository created'})`, origin: 'collector:observatories-backfill' });
  for (const x of m.extra ?? []) out.push({ url: x.url, title: `${m.model}: ${x.supports}`.slice(0, 300), publisher: m.developer, source_type: 'developer_announcement', role: 'supporting', date: m.date, quote: x.quote, supports: x.supports, origin: 'collector:observatories-backfill' });
  if (m.licenceQuote) out.push({ url: m.url, title: `${m.model}: licence`, publisher: m.developer, source_type: 'developer_announcement', role: 'supporting', date: m.date, quote: m.licenceQuote, supports: `licence (${m.licence})`, origin: 'collector:observatories-backfill' });
  const d = withDisclosure ? BACKFILL_DISCLOSURES.find((x) => x.model === m.model) : undefined;
  for (const [k, v] of Object.entries({ compute: d?.compute, evals: d?.evals, external: d?.external, framework: d?.framework, legal: d?.legal })) {
    if (v) out.push({ url: v.url.replace(/\/raw\/main\/README\.md$/, ''), title: `${m.model}: ${k}`, publisher: m.developer, source_type: 'model_card', role: 'supporting', date: d!.checkedOn, quote: v.quote, supports: `disclosure: ${k}`, origin: 'collector:observatories-backfill' });
  }
  return out;
}

export async function runBackfill(db: Db, o: { http?: HttpClient } = {}) {
  const v = await verifyAll(o);
  const out = { verify: v.report, models: { created: 0, updated: 0, skipped: 0 }, compute: { created: 0, existing: 0 }, errors: [] as string[] };
  for (const m of BACKFILL_MODELS) {
    if (!v.okModels.has(keyOf(m))) { out.models.skipped++; continue; }
    const withD = v.okDisclosures.has(m.model);   // disclosure facts only when every one of their quotes was found again
    const fields = modelFields(m, withD);
    try {
      // The same release held under another address (e.g. collected from the repository, backfilled from the announcement):
      // completed, never duplicated — the developer and the model name compared without spaces, dashes or dots ("Command A+" is not "Command A").
      const same = (await db.query<{ id: string; state: string }>(`SELECT o.id, o.state FROM obs_records o JOIN aim_models t ON t.id = o.id WHERE o.dataset = 'ai-models' AND o.key <> $3
          AND t.developer_name = $1 AND regexp_replace(lower(t.model_name), '[^a-z0-9+]', '', 'g') = $2 AND o.state <> 'rejected' LIMIT 1`, [m.developer, m.model.toLowerCase().replace(/[^a-z0-9+]/g, ''), keyOf(m)])).rows[0];
      if (same) {
        if (same.state === 'candidate' || same.state === 'in_review') { await applyCheckCorrections(db, AI_MODELS, same.id, { fields }, BY.name, `Verified backfill (${BACKFILL_CHECKED_ON}): the same release, its date and words found on ${m.url}.`); out.models.updated++; }
        else out.models.skipped++;
        continue;
      }
      const r = await createRecord(db, AI_MODELS, { key: keyOf(m), origin: 'collector:observatories-backfill', origin_ref: m.url, fields, sources: modelSources(m, withD) }, BY);
      if (r.created) { out.models.created++; continue; }
      // A candidate collected before (same address or repository): the verified facts complete it (never a published record).
      const st = (await db.query<{ state: string }>(`SELECT state FROM obs_records WHERE id = $1`, [r.id])).rows[0]?.state;
      if (st === 'candidate' || st === 'in_review') {
        const own = (await db.query<{ origin: string }>(`SELECT origin FROM obs_records WHERE id = $1`, [r.id])).rows[0]?.origin === 'collector:observatories-backfill';
        await applyCheckCorrections(db, AI_MODELS, r.id, own ? { fields, sources: modelSources(m, withD) } : { fields }, BY.name, `Verified backfill (${BACKFILL_CHECKED_ON}): model, date and words found on the developer's own page.`);
        out.models.updated++;
      } else out.models.skipped++;
    } catch (e) { out.errors.push(`${m.model}: ${(e as Error).message.slice(0, 200)}`); }
  }
  for (const c of BACKFILL_COMPUTE) {
    if (!v.okCompute.has(c.url)) continue;
    try {
      // the same announcement collected earlier under its address with or without a trailing slash: not added again
      const held = (await db.query(`SELECT 1 FROM obs_records o JOIN obd_developments t ON t.id = o.id WHERE o.dataset = 'observatory-developments' AND rtrim(t.source_url, '/') = rtrim($1, '/') LIMIT 1`, [c.url])).rows.length;
      if (held) { out.compute.existing++; continue; }
      const r = await createRecord(db, OBSERVATORY_DEVELOPMENTS, {
        key: `collected:${c.url}`, origin: 'collector:observatories-backfill', origin_ref: c.url,
        fields: { title: `${c.actor} — compute and infrastructure announcement (${c.date})`, country: COUNTRY[c.actor] || null, observatory: 'frontier-ai', kind: 'compute_infrastructure', actors: [c.actor], event_date: c.date,
          source_url: c.url, source_publisher: c.actor, source_quote: c.quote, evidence_status: 'announced_by_actor',
          selection_basis: `verified backfill of the 12 months before ${BACKFILL_CHECKED_ON} (the company's own newsroom; headline and date found on the page)`,
          review_note: `Verified backfill: the headline "${c.quote}" and the date were found on the company's own page. Decide whether it announces compute or infrastructure (chips, data centres, capacity) — reject it otherwise.` },
        sources: [{ url: c.url, title: c.quote, publisher: c.actor, source_type: 'actor_announcement', role: 'establishes_status', date: c.date, quote: c.quote, supports: 'the announcement', origin: 'collector:observatories-backfill' }],
      }, BY);
      if (r.created) out.compute.created++; else out.compute.existing++;
    } catch (e) { out.errors.push(`${c.url}: ${(e as Error).message.slice(0, 200)}`); }
  }
  return out;
}

/** Re-apply the written inclusion rules to earlier candidates (a named person rejects what no longer passes). */
export async function reapplyRules(db: Db, staff: { id: string; name: string }) {
  const person = { name: staff.name, kind: 'person' as const, staffId: staff.id };
  const out = { models_rejected: 0, publications_rejected: 0, publications_reclassified: 0, kept_publications: 0 };
  // AI Models: repositories of official organisations that are not a significant release (rule v2).
  const repos = (await db.query<{ id: string; sel: string | null; url: string }>(`SELECT o.id, t.selection_basis AS sel, o.origin_ref AS url FROM obs_records o JOIN aim_models t ON t.id = o.id
      WHERE o.dataset = 'ai-models' AND o.state IN ('candidate','in_review') AND o.origin = 'collector:int-huggingface-hub-models'`)).rows;
  for (const r of repos) {
    const repo = String(r.url ?? '').replace('https://huggingface.co/', '');
    const org = DEVELOPER_ORGS.find((x) => repo.startsWith(`${x.org}/`));
    if (org && significantRepository(org, repo)) continue;
    await moveRecord(db, AI_MODELS, r.id, 'rejected', person, `Significant-release rule v2 (sources.ts): ${repo} is not a release of one of the developer's model families, or is a variant (size, base, draft, reranker, embedding, fine-tune).`);
    out.models_rejected++;
  }
  // AI Models: newsroom posts whose title names no model family (rule v2).
  const posts = (await db.query<{ id: string; title: string }>(`SELECT o.id, coalesce(x.quote, x.title) AS title FROM obs_records o JOIN aim_models t ON t.id = o.id
      JOIN LATERAL (SELECT s.title, s.quote FROM obs_sources s WHERE s.record_id = o.id ORDER BY s.position LIMIT 1) x ON true
      WHERE o.dataset = 'ai-models' AND o.state IN ('candidate','in_review') AND t.model_name IS NULL`)).rows;
  const { MODEL_FAMILY } = await import('../modules/datasets/ai-models/sources.js');
  for (const r of posts) {
    if (MODEL_FAMILY.test(r.title ?? '')) continue;
    await moveRecord(db, AI_MODELS, r.id, 'rejected', person, 'Significant-release rule v2 (sources.ts): the post\'s title names no model family; not a model release.');
    out.models_rejected++;
  }
  // Research Publications: taxonomy v2 topics, and the AI-policy relevance rule v2.
  const pubs = (await db.query<any>(`SELECT o.id, o.title, t.abstract, t.language, t.topics, t.topics_basis FROM obs_records o JOIN rp_publications t ON t.id = o.id
      WHERE o.dataset = 'research-publications' AND o.state IN ('candidate','in_review')`)).rows;
  for (const p of pubs) {
    const topics = classifyText(`${p.title} ${p.abstract ?? ''}`);
    const verdict = policyRelevant({ title: p.title, abstract: p.abstract, language: p.language, topics: topics.map((x) => x.code) });
    if (!verdict.keep) {
      await moveRecord(db, RESEARCH_PUBLICATIONS, p.id, 'rejected', person, `AI-policy relevance rule v${RELEVANCE_VERSION} (relevance.ts): ${verdict.reason}.`);
      out.publications_rejected++; continue;
    }
    out.kept_publications++;
    const codes = topics.map((x) => x.code);
    if (p.topics_basis !== 'person' && p.topics_basis !== 'independent_judges' && JSON.stringify(codes) !== JSON.stringify(p.topics ?? [])) {
      await applyCheckCorrections(db, RESEARCH_PUBLICATIONS, p.id, { fields: { topics: codes, topics_basis: codes.length ? 'keyword_rule' : null } }, BY.name,
        `Topics re-assigned by the taxonomy v${TAXONOMY_VERSION} keyword rules (${verdict.reason}).`);
      out.publications_reclassified++;
    }
  }
  return out;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { loadConfig } = await import('../config.js');
  const { openDb } = await import('../open-db.js');
  const [cmd = 'verify', ...rest] = process.argv.slice(2);
  const arg = (k: string) => { const i = rest.indexOf(k); return i >= 0 ? rest[i + 1] : undefined; };
  let out: unknown;
  if (cmd === 'verify') out = (await verifyAll()).report;
  else {
    if (!rest.includes('--confirm')) { console.error('Writes candidates (or rejects by a named person). Add --confirm.'); process.exit(2); }
    const db = await openDb(loadConfig().databaseUrl);
    await import('../modules/datasets/index.js');
    if (cmd === 'run') out = await runBackfill(db);
    else if (cmd === 'reapply') {
      const email = arg('--staff');
      const staff = email ? (await db.query<{ id: string; name: string }>(`SELECT id, name FROM staff_users WHERE lower(email) = lower($1) AND active`, [email])).rows[0] : undefined;
      if (!staff) { console.error('reapply rejects candidates in a person\'s name: --staff <email of an active admin user> is required.'); process.exit(2); }
      out = await reapplyRules(db, staff);
    } else { console.error(`unknown command ${cmd}`); process.exit(2); }
    await db.close?.();
  }
  console.log(JSON.stringify(out, null, 2));
  process.exit(0);
}
