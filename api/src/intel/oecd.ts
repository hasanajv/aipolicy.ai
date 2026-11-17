// EC-OECD STIP Compass: the international database of science, technology and innovation policies, whose AI-related
// initiatives are the national AI policies shown on OECD.AI. The OECD publishes the whole database as one file
// (STIP_Survey.csv, '|'-separated, ~37 MB); we read that official download — no scraping of the OECD.AI web app.
//
// Use: a discovery index. Each AI initiative is stored as an admin-only reference (id, jurisdiction, type, years,
// responsible body, official links). Its official links (government, parliament, agency pages) go into the normal
// pipeline, so every Hub record is built and quoted from the primary source itself, then verified by a person.
// The OECD's own descriptions are not republished until its reuse terms are confirmed.
import { createRequire } from 'node:module';
import type { Db } from '../db.js';
import type { Fetcher } from '../news/ingest.js';
import { fetchDoc, canonical, domainOf } from './fetch.js';
import { enqueue, log, type Job } from './queue.js';

export const STIP_URL = 'https://stip.oecd.org/assets/downloads/STIP_Survey.csv';
const require = createRequire(import.meta.url);
const iso: { alpha3ToAlpha2(c: string): string | undefined } = require('i18n-iso-countries');
const OFFICIAL = /(\.gov(\.[a-z]{2})?$|\.gouv\.[a-z]{2}$|\.gob\.[a-z]{2}$|\.go\.[a-z]{2}$|\.gc\.ca$|\.admin\.ch$|\.europa\.eu$|\.bund\.de$|\.gv\.at$|\.govt\.nz$|\.gov\.uk$|\.public\.lu$|\.overheid\.nl$|\.belgium\.be$|\.fgov\.be$|\.vlaanderen\.be$|\.wallonie\.be$|\.brussels$|\.gv\.[a-z]{2}$|\.gub\.uy$|\.gob$|parlament|parliament|\.int$)/i;

/** Jurisdiction codes in STIP (ISO alpha-3, EU, Belgian regions) → our country codes. */
export function stipCountry(code: string): string | null {
  const c = code.trim().toUpperCase();
  if (c === 'EU' || c === 'EUR') return 'EU';
  if (/^BE[A-Z]{3}$/.test(c)) return 'BE';                  // BEFED, BEVLG, BEBRU, BEWAL
  if (c === 'XKX' || c === 'KSV') return 'XK';
  return iso.alpha3ToAlpha2(c) ?? null;
}

/** Minimal RFC 4180 parser for one delimiter (quoted fields, doubled quotes, newlines inside quotes). */
export function parseDelimited(text: string, delim = '|'): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], field = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (q) {
      if (ch === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else q = false; }
      else field += ch;
    } else if (ch === '"' && field === '') q = true;
    else if (ch === delim) { row.push(field); field = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(field); rows.push(row); row = []; field = ''; }
    else field += ch;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  return rows;
}

const AI_TAGS = new Set(['artificial intelligence', 'artificial intelligence policy', 'ai strategy', 'machine learning', 'generative ai', 'trustworthy ai', 'ai ethics', 'algorithms']);
export function isAiInitiative(r: Record<string, string>) {
  const tags = (r.Tags ?? '').split('¬').map((t) => t.trim().toLowerCase());
  if (tags.some((t) => AI_TAGS.has(t))) return true;
  const text = `${r.NameEnglish ?? ''} ${r.ShortDescription ?? ''}`.toLowerCase();
  return text.includes('artificial intelligence') || / ai /.test(` ${(r.NameEnglish ?? '').toLowerCase()} `);
}

/** Group STIP rows (one per initiative × instrument) into AI initiatives. */
export function aiInitiatives(text: string) {
  const rows = parseDelimited(text.replace(/^﻿/, ''));
  const head = rows[0] ?? [];
  const out = new Map<string, any>();
  for (const cells of rows.slice(1)) {
    const r: Record<string, string> = Object.fromEntries(head.map((h, i) => [h, cells[i] ?? '']));
    if (!r.InitiativeID || !/^https?:\/\//.test(r.InitiativeID) || !isAiInitiative(r)) continue;   // skips the label row
    const cur = out.get(r.InitiativeID) ?? {
      external_id: r.InitiativeID, jurisdiction: r.CountryCode, country: stipCountry(r.CountryCode ?? ""), name_en: r.NameEnglish || null, name_original: r.NameOriginalLanguage || null,
      instrument_types: new Set<string>(), start_year: r.StartDateYear || null, end_year: r.EndDateYear || null, responsible: (r.NameResponsibleOrganisation || '').split('¬').map((x) => x.trim()).filter(Boolean).join('; ') || null,
      links: new Set<string>(), tags: (r.Tags ?? '').split('¬').map((t) => t.trim()).filter(Boolean), source_modified: r.LastModifiedInSurvey || null, survey_year: r.SurveyYear || null,
    };
    if (r.InstrumentTypeLabel) cur.instrument_types.add(r.InstrumentTypeLabel);
    for (let i = 1; i <= 9; i++) { const l = r[`InternetLinks${i}`]?.trim(); if (l && /^https?:\/\//.test(l)) cur.links.add(l); }
    out.set(r.InitiativeID, cur);
  }
  return [...out.values()].map((x) => ({ ...x, instrument_types: [...x.instrument_types], links: [...x.links] }));
}

/** Job "import_external": download STIP, store AI initiatives as references, queue their official pages. */
export async function importStip(db: Db, job: Job, fetcher: Fetcher = fetch, opts: { maxDocuments?: number } = {}) {
  const f = await fetchDoc(STIP_URL, fetcher, { accept: 'text/csv,application/octet-stream,*/*', maxBytes: 120 * 1024 * 1024, timeoutMs: 180_000 });
  if (!f.body) throw new Error(`STIP download: ${f.blocked ?? `HTTP ${f.status}`}`);
  const items = aiInitiatives(f.body.toString('utf8'));
  const stats = { initiatives: items.length, jurisdictions: new Set(items.map((i) => i.jurisdiction)).size, unmapped: 0, newRefs: 0, documentsQueued: 0 };
  let budget = opts.maxDocuments ?? 2000;
  for (const it of items) {
    if (!it.country) { stats.unmapped++; continue; }
    const r = (await db.query<{ id: number; inserted: boolean }>(`INSERT INTO intel_external_refs (source, external_id, country, jurisdiction, name_en, name_original, instrument_types, start_year, end_year, responsible, links, tags, source_modified, survey_year)
      VALUES ('oecd_stip',$1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
      ON CONFLICT (source, external_id) DO UPDATE SET country = EXCLUDED.country, name_en = EXCLUDED.name_en, name_original = EXCLUDED.name_original, instrument_types = EXCLUDED.instrument_types,
        start_year = EXCLUDED.start_year, end_year = EXCLUDED.end_year, responsible = EXCLUDED.responsible, links = EXCLUDED.links, tags = EXCLUDED.tags, source_modified = EXCLUDED.source_modified, survey_year = EXCLUDED.survey_year, imported_at = now()
      RETURNING id, (xmax = 0) AS inserted`,
      [it.external_id, it.country, it.jurisdiction, it.name_en, it.name_original, it.instrument_types, it.start_year, it.end_year, it.responsible, it.links, it.tags, it.source_modified, it.survey_year])).rows[0]!;
    if (r.inserted) stats.newRefs++;
    stats.documentsQueued += await queueLinks(db, r.id, it.country, it.name_en, it.links, 'oecd_stip', Math.min(3, budget));
    budget = (opts.maxDocuments ?? 2000) - stats.documentsQueued;
  }
  await log(db, job.id, 'info', `STIP Compass: ${stats.initiatives} AI initiatives in ${stats.jurisdictions} jurisdictions; ${stats.newRefs} new; ${stats.documentsQueued} official pages queued for reading${stats.unmapped ? `; ${stats.unmapped} with an unknown jurisdiction code` : ''}`);
  return { ...stats, jurisdictions: stats.jurisdictions };
}

/** A for official domains, B for files an international organisation hosts (OECD), otherwise E until a person grades the source. */
const INTL = /(^|\.)(oecd\.ai|oecd\.org|unesco\.org|un\.org|coe\.int)$/i;
export const gradeOfLink = (l: string) => (OFFICIAL.test(domainOf(l)) && !INTL.test(domainOf(l)) ? 'A' : INTL.test(domainOf(l)) ? 'B' : 'E');

// ------------------------------------------------------------------ source tiers for verification (intel/verify.ts)
// The tier of a source comes from its host, never from what a dataset calls it:
//   1  official primary: government, parliament, official gazette, regulator, court, and the legal-instrument databases
//      of international organisations (EUR-Lex, the Council of Europe treaty office, OECD Legal Instruments, UN treaties);
//   2  other pages of international and regional organisations;
//   3  reputable secondary: law firms, universities and research institutes, established policy trackers, reputable press;
//   4  everything else (Wikipedia, blogs, aggregators). A host that is not recognisably official is never tier 1.
const OFFICIAL_MORE = /(\.gov\.[a-z]{2,3}$|\.gov$|\.gouv\.[a-z]{2,3}$|\.gob\.[a-z]{2,3}$|\.go\.[a-z]{2}$|\.govt\.[a-z]{2}$|\.gub\.[a-z]{2}$|\.gc\.ca$|\.canada\.ca$|\.mil$|\.fed\.us$|\.legislature\.[a-z.]+$|\.state\.[a-z]{2}\.us$|\.bundesregierung\.de$|\.bundestag\.de$|\.gesetze-im-internet\.de$|\.legifrance\.gouv\.fr$|\.boe\.es$|\.normattiva\.it$|\.gazzettaufficiale\.it$|\.riigiteataja\.ee$|\.overheid\.nl$|\.rijksoverheid\.nl$|\.regeringen\.se$|\.regjeringen\.no$|\.retsinformation\.dk$|\.finlex\.fi$|\.admin\.ch$|\.ris\.bka\.gv\.at$|\.sejm\.gov\.pl$|\.senat\.fr$|\.assemblee-nationale\.fr$|\.camara\.leg\.br$|\.senado\.leg\.br$|\.leg\.br$|\.planalto\.gov\.br$|\.diputados\.gob\.mx$|\.senado\.cl$|\.bcn\.cl$|\.congreso\.gob\.pe$|\.asambleanacional\.gob\.ec$|\.kremlin\.ru$|\.pravo\.gov\.ru$|\.duma\.gov\.ru$|\.majlis\.ir$|\.rrk\.ir$|\.dotic\.ir$|\.knesset\.gov\.il$|\.e-gov\.go\.jp$|\.kantei\.go\.jp$|\.law\.go\.kr$|\.moleg\.go\.kr$|\.msit\.go\.kr$|\.cac\.gov\.cn$|\.npc\.gov\.cn$|\.gov\.cn$|\.legislation\.gov\.[a-z]{2}$|\.kenyalaw\.org$|\.nass\.gov\.ng$|\.adilet\.zan\.kz$|\.lex\.uz$|\.cbd\.minjust\.gov\.kg$|\.mevzuat\.gov\.tr$|\.resmigazete\.gov\.tr$|\.tbmm\.gov\.tr$|\.e-qanun\.az$|\.arlis\.am$|\.rada\.gov\.ua$|\.moj\.gov\.[a-z]{2}$|\.qanoon\.om$|\.uaelegislation\.gov\.ae$|\.parl\.ca$|\.gouv\.qc\.ca$|\.ola\.org$|\.camara\.cl$|\.congreso\.es$|\.chd\.lu$|\.ft\.dk$|\.tse\.jus\.br$|\.jus\.br$|\.elperuano\.pe$|\.impo\.com\.uy$|\.irishstatutebook\.ie$|\.raadvanstate\.nl$|\.government\.nl$|\.rtr\.at$|\.finma\.ch$|\.vatican\.va$|\.vaticanstate\.va$|\.elysee\.fr$|\.rbi\.org\.in$|\.etda\.or\.th$|\.pcpd\.org\.hk$|\.privacy\.org\.nz$|\.ki-strategie-deutschland\.de$|\.tc260\.org\.cn$|\.baochinhphu\.vn$)/i;
const LEGAL_IGO = /(^|\.)(eur-lex\.europa\.eu|legalinstruments\.oecd\.org|treaties\.un\.org|rm\.coe\.int|unesdoc\.unesco\.org|documents\.un\.org|undocs\.org|docs\.un\.org)$/i;
const IGO = /(^|\.)(oecd\.ai|oecd\.org|unesco\.org|un\.org|coe\.int|au\.int|asean\.org|itu\.int|worldbank\.org|undp\.org|unctad\.org|imf\.org|wto\.org|wipo\.int|who\.int|ilo\.org|osce\.org|apec\.org|nato\.int|g7\w*\.\w+|g20\.org|cepal\.org|iadb\.org|oas\.org|caricom\.org|ctu\.int|ecowas\.int|sadc\.int|eac\.int|comesa\.int|thecommonwealth\.org|gpai\.ai|fao\.org|ungm\.org|brics\.br|efta\.int|iso\.org|iec\.ch|ieee\.org|bis\.org|fsb\.org|weforum\.org|unicef\.org|ohchr\.org|uneca\.org|unescwa\.org|unescap\.org|afdb\.org|adb\.org|sela\.org|pacificaidigital\.org|forumsec\.org|spc\.int)$/i;
const REPUTABLE = /(\.edu$|\.edu\.[a-z]{2}$|\.ac\.[a-z]{2}$|(^|\.)(cms\.law|ropesgray\.com|bakermckenzie\.com|cooley\.com|morganlewis\.com|gowlingwlg\.com|whitecase\.com|dlapiper\.com|dentons\.com|hoganlovells\.com|lw\.com|cliffordchance\.com|linklaters\.com|freshfields\.com|allenovery\.com|aoshearman\.com|nortonrosefulbright\.com|twobirds\.com|taylorwessing\.com|osborneclarke\.com|bclplaw\.com|mayerbrown\.com|sidley\.com|skadden\.com|cov\.com|wilmerhale\.com|orrick\.com|gibsondunn\.com|jonesday\.com|hklaw\.com|klgates\.com|reedsmith\.com|pillsburylaw\.com|debevoise\.com|akingump\.com|alston\.com|perkinscoie\.com|dwt\.com|wsgr\.com|goodwinlaw\.com|bowmanslaw\.com|ensafrica\.com|webberwentzel\.com|cliffedekkerhofmeyr\.com|tilleke\.com|rajahtannasia\.com|kimchang\.com|shinkim\.com|nishimura\.com|amt-law\.com|consortiumlegal\.com|legal500\.com|mondaq\.com|lexology\.com|jdsupra\.com|natlawreview\.com|iapp\.org|fpf\.org|digitalpolicyalert\.org|regulations\.ai|artificialintelligenceact\.eu|dig\.watch|carnegieendowment\.org|brookings\.edu|csis\.org|cfr\.org|chathamhouse\.org|montrealethics\.ai|techpolicy\.press|lawfaremedia\.org|eastasiaforum\.org|cipit\.strathmore\.edu|cadeproject\.org|accessnow\.org|eff\.org|epic\.org|algorithmwatch\.org|oxfordinsights\.com|stanford\.edu|chinalawtranslate\.com|digichina\.stanford\.edu|reuters\.com|apnews\.com|bloomberg\.com|ft\.com|nytimes\.com|washingtonpost\.com|wsj\.com|theguardian\.com|bbc\.com|bbc\.co\.uk|economist\.com|politico\.eu|politico\.com|euractiv\.com|lemonde\.fr|elpais\.com|spiegel\.de|faz\.net|nikkei\.com|asia\.nikkei\.com|scmp\.com|aljazeera\.com|france24\.com|dw\.com|afp\.com|kyodonews\.net|yna\.co\.kr|koreaherald\.com|straitstimes\.com|thehindu\.com|indianexpress\.com|allafrica\.com|techcrunch\.com|theverge\.com|wired\.com|arstechnica\.com|mlex\.com|law360\.com|globalpolicywatch\.com|insideprivacy\.com|dataguidance\.com|ncsl\.org|multistate\.ai|transparencycoalition\.ai|mofo\.com|hunton\.com|osler\.com|pwc\.com|ey\.com|clydeco\.com|lewissilkin\.com|tamimi\.com|kslaw\.com|hsfkramer\.com|gtlaw\.com\.au|bellgully\.com|allenandgledhill\.com|leeandli\.com|azbpartners\.com|cyrilamarchandblogs\.com|lefosse\.com|fisherphillips\.com|jenner\.com|duanemorris\.com|gadens\.com|crowell\.com|pearlcohen\.com|trowers\.com|lexmundi\.com|rahmatlim\.com|conventuslaw\.com|svw\.no|lidings\.com|erdem-erdem\.av\.tr|ppulegal\.com|wolterskluwer\.com|managingip\.com|chinalawandpractice\.com|law\.asia|livelaw\.in|scl\.org|cidob\.org|stimson\.org|38north\.org|fdd\.org|devpolicy\.org|lirneasia\.net|cnti\.org|council\.science|michaelgeist\.ca|aiverifyfoundation\.sg|euronews\.com|dawn\.com|thestar\.com\.my|thejakartapost\.com|taipeitimes\.com|arabnews\.com|bernama\.com|thedailystar\.net|dhakatribune\.com|tribune\.com\.pk|jamaica-gleaner\.com|jamaicaobserver\.com|nippon\.com|omanobserver\.om|newtimes\.co\.rw|monitor\.co\.ug|namibian\.com\.na|malaymail\.com|mb\.com\.ph|dailysabah\.com|cyprus-mail\.com|armenpress\.am|meduza\.io|news\.cn|globes\.co\.il|thehimalayantimes\.com|thefinancialexpress\.com\.bd|telquel\.ma|elmostrador\.cl|ultimahora\.com|gna\.org\.gh|engineeringnews\.co\.za|techcabal\.com|thepeninsulaqatar\.com|kun\.uz|24\.kg|timesca\.com))$/i;
/** 1–4, from the host alone. See the comment above. */
export function tierOfLink(l: string): 1 | 2 | 3 | 4 {
  const d = domainOf(l), h = `.${d}`;
  if (!d) return 4;
  if (LEGAL_IGO.test(d)) return 1;
  if (/(^|\.)coe\.int$/i.test(d) && /\/(conventions|treaty)\b|treatynum=/i.test(l)) return 1;   // the Council of Europe treaty office
  if (/(^|\.)ncsl\.org$/i.test(d)) return 3;                                                    // an association of legislatures, not a legislature
  if (IGO.test(d)) return 2;
  if (gradeOfLink(l) === 'A' || OFFICIAL_MORE.test(h)) return 1;
  if (gradeOfLink(l) === 'B') return 2;
  return REPUTABLE.test(d) ? 3 : 4;
}

/** Queue an entry's links as documents for the pipeline: official pages first, at most `max`. Returns how many were new. */
async function queueLinks(db: Db, refId: number, country: string | null, title: string | null, urls: string[], via: string, max: number) {
  const links = [...new Set(urls)].filter((l) => /^https?:\/\//.test(l) && canonical(l))
    .sort((a, b) => Number(OFFICIAL.test(domainOf(b))) - Number(OFFICIAL.test(domainOf(a)))).slice(0, Math.max(0, max));
  let n = 0;
  for (const l of links) {
    const c = canonical(l)!;
    const d = (await db.query<{ id: string; inserted: boolean }>(`INSERT INTO intel_documents (url, canonical_url, title, discovered_via, state, country, grade, external_ref_id)
      VALUES ($1,$2,$3,$4,'discovered',$5,$6,$7) ON CONFLICT (canonical_url) DO UPDATE SET external_ref_id = coalesce(intel_documents.external_ref_id, EXCLUDED.external_ref_id)
      RETURNING id, (xmax = 0) AS inserted`, [l, c, (title ?? '').slice(0, 500), via, country, gradeOfLink(l), refId])).rows[0]!;
    if (d.inserted && await enqueue(db, { type: 'process_document', document_id: d.id, priority: 6, requested_by: via })) n++;
  }
  return n;
}

// ------------------------------------------------------------------ OECD.AI Policy Navigator
// The policy pages on oecd.ai are rendered from a public JSON endpoint (the site's own pages call it and embed the
// responses). We page through it politely (100 per request, one request a second). Staff names and e-mails of the
// OECD editors that the endpoint also returns are dropped and never stored.
export const OECD_AI_API = 'https://api.oecd.ai/policy-initiatives/public';
export const OECD_AI_FILES = 'https://api.oecd.ai/storage/';
const names = (xs: any[] | null | undefined) => (xs ?? []).map((x) => x?.name).filter(Boolean) as string[];
const plain = (html: string | null | undefined) => html ? html.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim() : null;

/** One OECD.AI initiative (as the endpoint returns it) → our reference row. */
export function oecdAiEntry(p: any) {
  const org = p.intergovernmentalOrganisation;
  const country = p.gaiinCountry?.code ? stipCountry(p.gaiinCountry.code) : org ? (/european union|european commission|^eu$/i.test(`${org.name} ${org.shortName ?? ''}`) ? 'EU' : 'INT') : null;
  const files = [...(p.sourceFiles ?? []), ...(p.evaluationFiles ?? []), ...(p.relevantFiles ?? [])].map((f: any) => f?.path && `${OECD_AI_FILES}${String(f.path).replace(/^\/+/, '')}`).filter(Boolean);
  const links = [p.website, ...(p.relevantUrls ?? []), ...(p.evaluationUrls ?? [])].filter((l: any) => typeof l === 'string' && /^https?:\/\//.test(l.trim())).map((l: string) => l.trim());
  return {
    external_id: String(p.id), country, jurisdiction: p.gaiinCountry?.code ?? org?.shortName ?? org?.name ?? null,
    name_en: p.englishName || null, name_original: p.originalName || null,
    instrument_types: p.initiativeType?.name ? [p.initiativeType.name] : [], start_year: p.startYear ? String(p.startYear) : null, end_year: p.endYear ? String(p.endYear) : null,
    responsible: p.responsibleOrganisation || org?.name || null, links, tags: names(p.tags),
    url: p.slug ? `https://oecd.ai/en/dashboards/policy-initiatives/${p.slug}` : null, status: p.status || null, category: p.category || null, binding: p.extentBinding || null,
    summary: p.description || null, files, source_updated: p.updatedAt || null,
    details: {
      overview: plain(p.overview), more: plain(p.moreInfos), action_plan: plain(p.actionPlan), budget: p.budget || null, budget_available: p.budgetAvailable ?? null,
      evaluated: p.isEvaluated ?? null, evaluation_by: p.evaluationBy || p.otherEvaluationBy || null, evaluation: plain(p.evaluationDescription),
      monitoring: p.hasMonitoringMechanism ?? null, monitoring_how: plain(p.monitoringMechanismDescription), engagement: names(p.engagementMechanisms), engagement_how: plain(p.engagementDescription),
      sectors: names(p.targetSectors), principles: names(p.principles), type_group: p.initiativeType?.displayGroup ?? null, joint: p.joint ?? null,
      organisation: org ? { name: org.name, short: org.shortName ?? null, type: org.type ?? null } : null,
      related: [...(p.relatedNationalPolicyInitiativeIds ?? []), ...(p.relatedIntergovernmentalPolicyInitiativeIds ?? [])].map(String),
      region: p.gaiinCountry?.region ?? null,
    },
  };
}

/** Job "import_external" (part 1): page through OECD.AI's policy initiatives, store them, queue their official pages. */
export async function importOecdAi(db: Db, job: Job, fetcher: Fetcher = fetch, opts: { maxDocuments?: number; perPage?: number; delayMs?: number; maxPages?: number } = {}) {
  const perPage = opts.perPage ?? 100;
  const stats = { initiatives: 0, jurisdictions: 0, unmapped: 0, newRefs: 0, updated: 0, documentsQueued: 0, pages: 0 };
  const seen = new Set<string>();
  const known = new Set((await db.query<{ code: string }>('SELECT code FROM countries')).rows.map((r) => r.code));
  let page = 1, last = 1, budget = opts.maxDocuments ?? 4000;
  do {
    const f = await fetchDoc(`${OECD_AI_API}?page=${page}&perPage=${perPage}`, fetcher, { accept: 'application/json', maxBytes: 20 * 1024 * 1024, timeoutMs: 90_000 });
    if (!f.body) throw new Error(`OECD.AI page ${page}: ${f.blocked ?? `HTTP ${f.status}`}`);
    const j = JSON.parse(f.body.toString('utf8'));
    last = Math.min(Number(j.lastPage) || 1, opts.maxPages ?? 1000); stats.pages++;
    for (const p of (j.data ?? []) as any[]) {
      if (p.editorialStatus && p.editorialStatus !== 'Published') continue;
      const it = oecdAiEntry(p); stats.initiatives++;
      // A territory we do not list (e.g. Curaçao) is kept with its own code and no country, so nothing is lost.
      if (!it.country || !known.has(it.country)) { stats.unmapped++; it.country = null; }
      seen.add(it.jurisdiction ?? it.country ?? '?');
      const r = (await db.query<{ id: number; inserted: boolean; changed: boolean }>(`INSERT INTO intel_external_refs (source, external_id, country, jurisdiction, name_en, name_original, instrument_types, start_year, end_year, responsible, links, tags, url, status, category, binding, summary, details, files, source_updated, source_modified)
        VALUES ('oecd_ai',$1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17::jsonb,$18,$19::timestamptz,$19::text)
        ON CONFLICT (source, external_id) DO UPDATE SET country = EXCLUDED.country, jurisdiction = EXCLUDED.jurisdiction, name_en = EXCLUDED.name_en, name_original = EXCLUDED.name_original,
          instrument_types = EXCLUDED.instrument_types, start_year = EXCLUDED.start_year, end_year = EXCLUDED.end_year, responsible = EXCLUDED.responsible, links = EXCLUDED.links, tags = EXCLUDED.tags,
          url = EXCLUDED.url, status = EXCLUDED.status, category = EXCLUDED.category, binding = EXCLUDED.binding, summary = EXCLUDED.summary, details = EXCLUDED.details, files = EXCLUDED.files,
          source_updated = EXCLUDED.source_updated, source_modified = EXCLUDED.source_modified, imported_at = now()
        RETURNING id, (xmax = 0) AS inserted, true AS changed`,
        [it.external_id, it.country, it.jurisdiction, it.name_en, it.name_original, it.instrument_types, it.start_year, it.end_year, it.responsible, it.links, it.tags, it.url, it.status, it.category, it.binding, it.summary, JSON.stringify(it.details), it.files, it.source_updated])).rows[0]!;
      if (r.inserted) stats.newRefs++; else stats.updated++;
      // The official pages it lists (website, relevant pages, evaluations), then the source files OECD hosts for it.
      const n = await queueLinks(db, r.id, it.country, it.name_en, [...it.links, ...it.files], 'oecd_ai', Math.min(4, budget));
      stats.documentsQueued += n; budget -= n;
    }
    page++;
    if (page <= last && (opts.delayMs ?? 1000) > 0) await new Promise((res) => setTimeout(res, opts.delayMs ?? 1000));
  } while (page <= last);
  stats.jurisdictions = seen.size;
  await log(db, job.id, 'info', `OECD.AI: ${stats.initiatives} initiatives from ${stats.pages} pages in ${stats.jurisdictions} jurisdictions; ${stats.newRefs} new, ${stats.updated} refreshed; ${stats.documentsQueued} pages and files queued for reading${stats.unmapped ? `; ${stats.unmapped} kept without a country (territories or organisations we do not list)` : ''}`);
  return stats;
}

/** Job "import_external": both OECD sources. One failing does not stop the other. */
export async function importExternal(db: Db, job: Job, fetcher: Fetcher = fetch) {
  const out: Record<string, unknown> = {};
  const errors: string[] = [];
  for (const [k, fn] of [['oecd_ai', importOecdAi], ['oecd_stip', importStip]] as const) {
    try { out[k] = await fn(db, job, fetcher); } catch (e) { errors.push(`${k}: ${(e as Error).message}`); await log(db, job.id, 'warn', `${k}: ${(e as Error).message}`); }
  }
  if (errors.length === 2) throw new Error(errors.join('; '));
  return out;
}

/** Per country: initiatives the OECD lists vs. what the Hub has verified — where research is still missing. */
export async function externalCoverage(db: Db, source = 'oecd_ai') {
  return (await db.query<any>(`SELECT c.code, c.name, count(x.id)::int AS listed, count(x.record_id)::int AS linked,
      count(DISTINCT d.id) FILTER (WHERE d.state IN ('awaiting_verification','published','verified'))::int AS read_with_findings,
      count(DISTINCT d.id) FILTER (WHERE d.state IN ('discovered','retrieved','processing'))::int AS waiting,
      (SELECT count(*)::int FROM intel_records r WHERE r.country = c.code AND r.state = 'published' AND r.deleted_at IS NULL) AS hub_records
    FROM countries c JOIN intel_external_refs x ON x.country = c.code AND x.source = $1 LEFT JOIN intel_documents d ON d.external_ref_id = x.id
    GROUP BY c.code ORDER BY count(x.id) DESC`, [source])).rows;
}
