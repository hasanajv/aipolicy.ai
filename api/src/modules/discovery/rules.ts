// Deterministic source-discovery rules (M4.10; docs/SOURCE-REGISTRY.md §10). No AI, no network: pure functions over an
// address, a page, a robots.txt or a catalogue answer. Every match names the rule that made it, so a reviewer can see
// why an address was suggested. The rules only ever SUGGEST; a person decides (class C).
import { links, decodeEntities, cleanText, pageTitle, htmlLang } from '../../core/html.js';

// ------------------------------------------------------------------ addresses

/** The matching key of a suggestion: host without www, lower case; path without trailing slash; query kept; no fragment. */
export function suggestionKey(raw: string): string | null {
  try {
    const u = new URL(raw.trim());
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    const host = u.hostname.toLowerCase().replace(/^www\./, '');
    const path = u.pathname.replace(/\/+$/, '');
    return `${host}${path}${u.search}`;
  } catch { return null; }
}
export const hostOf = (raw: string) => { try { return new URL(raw).hostname.toLowerCase().replace(/^www\./, ''); } catch { return ''; } };

/** Host rules for official publishers (government, parliament, EU and international bodies). */
const OFFICIAL_HOSTS: [RegExp, string][] = [
  [/(^|\.)gov(\.[a-z]{2})?$/, 'host:.gov'], [/(^|\.)gouv\.[a-z]{2}$/, 'host:.gouv'], [/(^|\.)gob\.[a-z]{2}$/, 'host:.gob'], [/(^|\.)go\.[a-z]{2}$/, 'host:.go'],
  [/(^|\.)govt\.nz$/, 'host:.govt.nz'], [/(^|\.)gc\.ca$/, 'host:.gc.ca'], [/(^|\.)canada\.ca$/, 'host:canada.ca'], [/(^|\.)admin\.ch$/, 'host:.admin.ch'],
  [/(^|\.)europa\.eu$/, 'host:.europa.eu'], [/(^|\.)bund\.de$/, 'host:.bund.de'], [/(^|\.)gv\.at$/, 'host:.gv.at'], [/(^|\.)public\.lu$/, 'host:.public.lu'],
  [/(^|\.)overheid\.nl$/, 'host:.overheid.nl'], [/(^|\.)government\.[a-z]{2}$/, 'host:government'], [/(^|\.)regeringen\.(se|no|dk)$/, 'host:regeringen'],
  [/(^|\.)int$/, 'host:.int'], [/(^|\.)(parliament|parlament|parlamento|parlement|bundestag|assemblee-nationale|senat|senado|senate|congress|riigikogu|eduskunta|folketinget|stortinget|riksdagen|sejm|knesset)\./, 'host:parliament'],
  [/(^|\.)gov\.[a-z]{2,3}$/, 'host:gov.cc'], [/(^|\.)mil\.[a-z]{2}$/, 'host:.mil'],
];
export function officialHost(host: string): { official: boolean; basis: string | null } {
  const h = host.toLowerCase().replace(/^www\./, '');
  for (const [re, basis] of OFFICIAL_HOSTS) if (re.test(h)) return { official: true, basis };
  return { official: false, basis: null };
}

/** The country an address belongs to, from its host (country-code top-level domain or a national government suffix). */
const TLD_COUNTRY: Record<string, string> = { uk: 'GB', gov: 'US', eu: 'EU', int: 'INT', mil: 'US' };
const NOT_COUNTRY = new Set(['com', 'org', 'net', 'info', 'io', 'ai', 'co', 'tv', 'me', 'app', 'dev', 'edu', 'biz', 'eus', 'cat', 'gal']);
export function countryOfHost(host: string): string | null {
  const h = host.toLowerCase();
  if (/(^|\.)europa\.eu$/.test(h)) return 'EU';
  const tld = h.split('.').pop() ?? '';
  if (TLD_COUNTRY[tld]) return TLD_COUNTRY[tld]!;
  if (NOT_COUNTRY.has(tld) || !/^[a-z]{2}$/.test(tld)) return null;
  return tld.toUpperCase();
}

// ------------------------------------------------------------------ what an address is (categories and datasets)

export interface Classification { category: string; datasets: string[]; rule: string }
// Ordered: the first matching rule wins. Words in the main languages of the jurisdictions in scope.
const CLASSES: { rule: string; category: string; datasets: string[]; host?: RegExp; path?: RegExp; text?: RegExp }[] = [
  { rule: 'register:algorithm', category: 'register', datasets: ['algorithm-register'],
    host: /algorit|algorithm|ai-?register|airegister/, path: /algorit|ai[-_ ]?(register|inventory|use[-_ ]?cases?)|use[-_ ]case[-_ ]inventory|automated[-_ ]decision/,
    text: /algorithm(ic)? (register|transparency|inventory)|algoritme(register|s)|algorithmes publics|registro (de )?algoritmos|registre des algorithmes|AI (use case )?inventory|inventory of AI|AI register|automated decision(-making)? (register|systems)|KI-Register/i },
  { rule: 'procurement:portal', category: 'procurement_portal', datasets: ['procurement'],
    host: /(^|\.)(ted\.europa\.eu|contractsfinder|find-tender|sam\.gov|usaspending|tenders?|procurement|vergabe|aanbested|marches-?publics|boamp|contrataciondelestado|comprasnet|licitac|mercadopublico|hankinnat|upphandling|udbud|anskaffelser)/,
    path: /procurement|tender|contract(s)?[-_]?(finder|register)|vergabe|aanbested|marches-?publics|licitac|compras|upphandling|appalti|zamowienia|beschaffung/,
    text: /public procurement|procurement portal|tenders? (portal|notices)|contracts? finder|marchés publics|Vergabeplattform|aanbestedingen|licitaciones|contratación pública|appalti pubblici|upphandlingar/i },
  { rule: 'standards:body', category: 'standards_body', datasets: ['standards-implementation', 'law-and-standards'],
    host: /(^|\.)(iso\.org|iec\.ch|cencenelec\.eu|cen\.eu|etsi\.org|din\.de|afnor\.org|bsigroup\.com|nist\.gov|ansi\.org|standards\.(gov|org)|sis\.se|nen\.nl|une\.org|uni\.com|jisc\.go\.jp|sac\.gov\.cn|ieee\.org|itu\.int)$/,
    text: /standards? (body|organi[sz]ation|institute)|normalisation|Normung|normalización|harmoni[sz]ed standards/i },
  { rule: 'legislative:portal', category: 'gazette', datasets: ['law-and-standards'],
    host: /(^|\.)(eur-lex\.europa\.eu|legislation\.gov\.uk|legifrance\.gouv\.fr|gesetze-im-internet\.de|boe\.es|normattiva\.it|wetten\.overheid\.nl|fedlex\.admin\.ch|ris\.bka\.gv\.at|congress\.gov|federalregister\.gov|govinfo\.gov|riigiteataja\.ee|finlex\.fi|retsinformation\.dk|lovdata\.no|riksdagen\.se|planalto\.gov\.br|dof\.gob\.mx|laws\.|legis|gazette|journal-?officiel|diariooficial|bundesgesetzblatt)/,
    path: /gazette|official[-_]journal|legislation|journal[-_]officiel|bulletin[-_]officiel|gesetzblatt|staatsblad|diario[-_]oficial|boletin[-_]oficial/,
    text: /official (journal|gazette)|legislation database|journal officiel|Bundesgesetzblatt|Staatsblad|Boletín Oficial|Diário Oficial|Gazzetta Ufficiale/i },
  { rule: 'legislative:parliament', category: 'parliament', datasets: ['law-and-standards'],
    host: /(^|\.)(parliament|parlament|parlamento|parlement|bundestag|assemblee-nationale|senat|senado|senate|congress|riigikogu|eduskunta|folketinget|stortinget|riksdagen|sejm|knesset|europarl\.europa\.eu)\./,
    text: /\b(parliament|national assembly|congress|senate|Bundestag|Assemblée nationale|Tweede Kamer|Congreso de los Diputados|Parlamento)\b/i },
  { rule: 'court:court', category: 'court', datasets: ['enforcement', 'incident-map'],
    host: /(^|\.)(curia\.europa\.eu|hudoc\.echr\.coe\.int|supremecourt|courts?\.|tribunal|judiciary|rechtspraak|bundesverfassungsgericht|conseil-etat|courdecassation|stf\.jus\.br|poderjudicial|kenyalaw|saflii|bailii|austlii|canlii|courtlistener)/,
    text: /\b(supreme court|court of justice|constitutional court|tribunal|judgments?|case law|jurisprudence|Rechtsprechung)\b/i },
  { rule: 'regulator:data_protection', category: 'regulator', datasets: ['enforcement', 'incident-map', 'law-and-standards'],
    host: /(^|\.)(cnil\.fr|ico\.org\.uk|edpb\.europa\.eu|edps\.europa\.eu|garanteprivacy\.it|aepd\.es|autoriteitpersoonsgegevens\.nl|datatilsynet|imy\.se|dataprotection|bfdi\.bund\.de|edoeb\.admin\.ch|oaic\.gov\.au|priv\.gc\.ca|pipc\.go\.kr|ppc\.go\.jp|anpd\.gov\.br|privacy\.org\.nz|dpa|dpc\.ie|uodo\.gov\.pl|dsb\.gv\.at|apd-gba\.be|cnpd)/,
    text: /data protection (authority|commission(er)?|board)|privacy commissioner|supervisory authority|Datenschutz(behörde|beauftragte)|protection des données|protección de datos|garante (per la )?privacy/i },
  { rule: 'regulator:market', category: 'regulator', datasets: ['enforcement', 'law-and-standards'],
    host: /(^|\.)(ftc\.gov|cma\.gov\.uk|ofcom\.org\.uk|fca\.org\.uk|accc\.gov\.au|bundeskartellamt\.de|autoritedelaconcurrence\.fr|acm\.nl|cnmc\.es|agcm\.it|consumerfinance\.gov|sec\.gov|eeoc\.gov|equalityhumanrights\.com|defenseurdesdroits\.fr|antidiskriminierungsstelle\.de|ombudsman)/,
    text: /\b(competition (authority|commission)|consumer protection|market (authority|surveillance)|equality (body|commission)|ombudsman|regulator|supervisory authority|AI office)\b/i },
  { rule: 'opendata:portal', category: 'government', datasets: [],
    host: /(^|\.)(data\.gov(\.[a-z]{2})?|data\.gouv\.fr|govdata\.de|datos\.gob\.[a-z]{2}|dados\.gov\.br|open\.canada\.ca|data\.europa\.eu|opendata\.swiss|data\.overheid\.nl|data\.gov\.uk|data\.gov\.au|catalog\.data\.gov|opendata|open-data|dati\.gov\.it)/,
    text: /open (government )?data portal|open data|données ouvertes|datos abiertos|dados abertos|Open-Data-Portal/i },
];

/** What an address (and the text of the link to it) most likely is, by fixed host, path and link-text rules. */
export function classifyAddress(url: string, text = ''): Classification | null {
  const host = hostOf(url);
  let path = '';
  try { path = decodeURIComponent(new URL(url).pathname.toLowerCase()); } catch { /* no path */ }
  // The address itself first (host, then path, over every class); the words around it only when the address says nothing.
  for (const c of CLASSES) if (c.host?.test(host)) return { category: c.category, datasets: c.datasets, rule: `${c.rule}:host` };
  for (const c of CLASSES) if (c.path?.test(path)) return { category: c.category, datasets: c.datasets, rule: `${c.rule}:path` };
  if (text) for (const c of CLASSES) if (c.text?.test(text)) return { category: c.category, datasets: c.datasets, rule: `${c.rule}:text` };
  return null;
}

// ------------------------------------------------------------------ pages

/** RSS autodiscovery: <link rel="alternate" type="application/rss+xml|atom+xml" href> in a page head. */
export function feedLinks(html: string, base: string): { url: string; title: string }[] {
  const out: { url: string; title: string }[] = [];
  const seen = new Set<string>();
  for (const m of html.matchAll(/<link\b([^>]*)>/gi)) {
    const a = m[1]!;
    if (!/\brel\s*=\s*["']?[^"'>]*\balternate\b/i.test(a)) continue;
    if (!/\btype\s*=\s*["']?application\/(rss|atom)\+xml/i.test(a)) continue;
    const href = /\bhref\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(a)?.slice(2).find((x) => x != null);
    if (!href) continue;
    try {
      const u = new URL(decodeEntities(href), base).toString();
      if (!/^https?:/.test(u) || seen.has(u)) continue;
      seen.add(u);
      out.push({ url: u, title: cleanText(/\btitle\s*=\s*"([^"]*)"/i.exec(a)?.[1] ?? '') });
    } catch { /* not an address */ }
  }
  return out;
}

/** Official publication pages, by link text or path, in the main languages in scope. Ordered by kind. */
const PUBLICATION: { kind: string; re: RegExp }[] = [
  { kind: 'decisions', re: /\b(decisions?|rulings?|sanctions?|enforcement( actions?)?|fines?|penalties|délibérations|décisions|sanctions|Entscheidungen|Bußgelder|beslissingen|besluiten|boetes|decisiones|resoluciones|sanciones|decisões|decisioni|provvedimenti|beslut|vedtak|afgørelser|päätökset)\b/i },
  { kind: 'press', re: /\b(press( releases?| room| office)?|newsroom|media( centre| center)?|communiqués?( de presse)?|Pressemitteilungen|Presse|persberichten|nota de prensa|notas de prensa|sala de prensa|comunicados?|imprensa|comunicati stampa|pressmeddelanden|pressemeldinger|pressemeddelelser)\b/i },
  { kind: 'news', re: /\b(news|latest|updates|actualités|actualites|Aktuelles|Nachrichten|nieuws|actualidad|noticias|notícias|notizie|nyheter|nyheder|uutiset|aktualności)\b/i },
  { kind: 'publications', re: /\b(publications?|reports?|guidance|guidelines|opinions?|publikationen|veröffentlichungen|publicaties|rapports?|lignes directrices|avis|publicaciones|informes|publicações|pubblicazioni|rapporter|publikationer|julkaisut)\b/i },
  { kind: 'consultations', re: /\b(consultations?|calls? for (evidence|input|comments)|public comments?|Konsultation(en)?|consultaties|consultas? públicas?|consultazioni|remisser|høringer)\b/i },
  { kind: 'legislation', re: /\b(legislation|bills?|laws?|acts|regulations|lois?|Gesetze|Gesetzgebung|wetgeving|leyes|legislación|leis|legislação|leggi|lagar|lover|love)\b/i },
];
const PUBLICATION_PATH = /\/(news|press|media|newsroom|actualites|actualite|aktuelles|presse|nieuws|noticias|prensa|imprensa|notizie|nyheter|decisions?|sanctions|enforcement|beslissingen|decisiones|publications?|publicaties|consultations?|guidance|rulings|judgments)(\/|$|-|\.)/i;

export function publicationPages(html: string, base: string): { url: string; text: string; kind: string; rule: string }[] {
  const baseHost = hostOf(base);
  const out: { url: string; text: string; kind: string; rule: string }[] = [];
  const seen = new Set<string>();
  for (const l of links(html, base)) {
    if (hostOf(l.url) !== baseHost) continue;   // the site's own pages only
    const text = l.text.slice(0, 80);
    let path = '';
    try { path = new URL(l.url).pathname; } catch { continue; }
    if (path === '/' || path === '') continue;
    const byText = text.length <= 60 ? PUBLICATION.find((p) => p.re.test(text)) : undefined;
    const byPath = PUBLICATION_PATH.exec(path);
    if (!byText && !byPath) continue;
    const key = suggestionKey(l.url);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    const kind = byText?.kind ?? (PUBLICATION.find((p) => p.re.test(byPath![1]!))?.kind ?? 'publications');
    out.push({ url: l.url, text, kind, rule: byText ? `pattern:${kind}:text` : `pattern:${kind}:path` });
    if (out.length >= 12) break;
  }
  return out;
}

/** Links to a site's terms of use, legal notice, copyright or licence page. */
const TERMS = /\b(terms( of (use|service))?|terms and conditions|legal( notice| information)?|copyright|licen[cs]e|re-?use|open data licen[cs]e|conditions (générales )?d'utilisation|mentions légales|Nutzungsbedingungen|Impressum|Urheberrecht|gebruiksvoorwaarden|aviso legal|condiciones de uso|termos de uso|note legali|vilkår|användarvillkor)\b/i;
export function termsLinks(html: string, base: string): { url: string; text: string }[] {
  return links(html, base).filter((l) => l.text.length <= 60 && TERMS.test(l.text)).slice(0, 5);
}

/** Licences named in a text, by fixed patterns (the first that matches). A restrictive notice is reported as such. */
const LICENCES: [RegExp, string][] = [
  [/\bCC0\b|creativecommons\.org\/publicdomain\/zero/i, 'CC0-1.0'],
  [/\bCC[- ]BY[- ]SA[- ]?4(\.0)?\b|creativecommons\.org\/licenses\/by-sa\/4/i, 'CC-BY-SA-4.0'],
  [/\bCC[- ]BY[- ]?4(\.0)?\b|creativecommons\.org\/licenses\/by\/4/i, 'CC-BY-4.0'],
  [/\bCC[- ]BY[- ]?3(\.0)?\b|creativecommons\.org\/licenses\/by\/3/i, 'CC-BY-3.0'],
  [/Open Government Licen[cs]e|nationalarchives\.gov\.uk\/doc\/open-government-licence/i, 'OGL-UK-3.0'],
  [/Licence Ouverte|Etalab/i, 'etalab-2.0'],
  [/Datenlizenz Deutschland|dl-de\/by-2-0/i, 'DL-DE-BY-2.0'],
  [/\bODbL\b|Open Database License/i, 'ODbL-1.0'],
  [/public domain|17 U\.S\.C\.? § ?105|works of the (US|United States) government/i, 'public-domain'],
];
export function licenceIn(text: string): { licence: string | null; restrictive: boolean; basis: string | null } {
  for (const [re, id] of LICENCES) { const m = re.exec(text); if (m) return { licence: id, restrictive: false, basis: `text:"${m[0].slice(0, 60)}"` }; }
  const r = /all rights reserved|no reproduction|may not be reproduced|reproduction (is )?prohibited|tous droits réservés|alle Rechte vorbehalten/i.exec(text);
  return { licence: null, restrictive: !!r, basis: r ? `text:"${r[0]}"` : null };
}

/** Signs that a page is behind a paywall or a sign-in (fixed phrases; HTTP 401/402/403 are judged by the caller). */
export function accessSignals(html: string): { paid: boolean; login: boolean; basis: string | null } {
  const t = html.slice(0, 200_000);
  const paid = /subscribe (now )?to (read|continue)|subscribers only|paywall|premium (content|article)|réservé aux abonnés|nur für Abonnenten|exclusivo para suscriptores/i.exec(t);
  const login = /<input[^>]+type=["']?password|please (log|sign) in to (view|access|continue)|login required|connexion requise|Anmeldung erforderlich/i.exec(t);
  return { paid: !!paid, login: !!login, basis: paid ? `text:"${paid[0]}"` : login ? `text:"${login[0].slice(0, 60)}"` : null };
}

/** Name, language and description of a home page (title, <html lang>). */
export function pageFacts(html: string) {
  return { title: pageTitle(html).slice(0, 200) || null, language: htmlLang(html) };
}

// ------------------------------------------------------------------ addresses in collected documents

/** http(s) and www. addresses written in a text (stored text of a PDF or page), with the words around them. */
export function urlsInText(text: string, max = 400): { url: string; context: string; before: string }[] {
  const out: { url: string; context: string; before: string }[] = [];
  const seen = new Set<string>();
  for (const m of text.matchAll(/\b(?:https?:\/\/|www\.)[^\s<>"'()\[\]{}]+/gi)) {
    let raw = m[0].replace(/[.,;:!?»”’)]+$/, '');
    if (/^www\./i.test(raw)) raw = `https://${raw}`;
    const key = suggestionKey(raw);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    const i = m.index ?? 0;
    out.push({ url: raw, context: text.slice(Math.max(0, i - 60), i + m[0].length + 20).replace(/\s+/g, ' ').trim(), before: text.slice(Math.max(0, i - 50), i).replace(/\s+/g, ' ').trim() });
    if (out.length >= max) break;
  }
  return out;
}

/** Sitemaps declared in a robots.txt. */
export const robotsSitemaps = (txt: string) => [...txt.matchAll(/^\s*sitemap\s*:\s*(\S+)/gim)].map((m) => m[1]!).filter((u) => /^https?:\/\//i.test(u)).slice(0, 5);

// ------------------------------------------------------------------ open-data catalogues (free, no key)

export interface Catalogue { id: string; name: string; kind: 'ckan' | 'socrata'; api: string; country: string | null; site: string }
/** Default catalogues: free CKAN and Socrata search APIs needing no account. Editable in settings "discovery.catalogues". */
export const DEFAULT_CATALOGUES: Catalogue[] = [
  { id: 'us-data-gov', name: 'Data.gov catalogue (United States)', kind: 'ckan', api: 'https://catalog.data.gov/api/3/action/package_search', country: 'US', site: 'https://catalog.data.gov' },
  { id: 'gb-data-gov-uk', name: 'data.gov.uk (United Kingdom)', kind: 'ckan', api: 'https://data.gov.uk/api/action/package_search', country: 'GB', site: 'https://www.data.gov.uk' },
  { id: 'ca-open-canada', name: 'Open Government Portal (Canada)', kind: 'ckan', api: 'https://open.canada.ca/data/api/action/package_search', country: 'CA', site: 'https://open.canada.ca' },
  { id: 'au-data-gov-au', name: 'data.gov.au (Australia)', kind: 'ckan', api: 'https://data.gov.au/data/api/3/action/package_search', country: 'AU', site: 'https://data.gov.au' },
  { id: 'ch-opendata-swiss', name: 'opendata.swiss (Switzerland)', kind: 'ckan', api: 'https://ckan.opendata.swiss/api/3/action/package_search', country: 'CH', site: 'https://opendata.swiss' },
  { id: 'ie-data-gov-ie', name: 'data.gov.ie (Ireland)', kind: 'ckan', api: 'https://data.gov.ie/api/3/action/package_search', country: 'IE', site: 'https://data.gov.ie' },
  { id: 'socrata-discovery', name: 'Socrata Discovery API (public portals of Socrata customers)', kind: 'socrata', api: 'https://api.us.socrata.com/api/catalog/v1', country: null, site: 'https://www.tylertech.com' },
];
/** Search terms and the dataset a match is proposed for. */
export const CATALOGUE_QUERIES: { q: string; datasets: string[] }[] = [
  { q: 'algorithm register', datasets: ['algorithm-register'] },
  { q: 'algorithmic transparency', datasets: ['algorithm-register'] },
  { q: 'AI inventory', datasets: ['algorithm-register'] },
  { q: 'artificial intelligence use case inventory', datasets: ['algorithm-register'] },
  { q: 'automated decision', datasets: ['algorithm-register', 'impact-assessments'] },
  { q: 'algorithmic impact assessment', datasets: ['impact-assessments'] },
  { q: 'artificial intelligence procurement', datasets: ['procurement'] },
  { q: 'artificial intelligence contracts', datasets: ['procurement'] },
];

export interface CatalogueHit { url: string; name: string; publisher: string | null; licence: string | null; country: string | null; data_url: string | null; format: string | null; portal: string }
const RELEVANT = /algorit|artificial intelligence|\bAI\b|machine learning|automated decision|inteligencia artificial|intelligence artificielle|künstliche intelligenz/i;

/** CKAN package_search answer → datasets whose title or description speaks of algorithms or AI. */
export function ckanHits(json: any, c: Catalogue): CatalogueHit[] {
  const rows: any[] = json?.result?.results ?? [];
  return rows.filter((r) => RELEVANT.test(`${r.title ?? ''} ${r.notes ?? ''}`)).slice(0, 20).map((r) => {
    const res = (r.resources ?? []).find((x: any) => /csv|json|xlsx|xml/i.test(x.format ?? '')) ?? (r.resources ?? [])[0];
    const page = `${c.site.replace(/\/$/, '')}/dataset/${r.name ?? r.id}`;
    return { url: page, name: String(r.title ?? r.name ?? 'Dataset').slice(0, 200), publisher: r.organization?.title ?? null, licence: r.license_id ?? r.license_title ?? null,
      country: c.country, data_url: typeof res?.url === 'string' && /^https?:\/\//.test(res.url) ? res.url : null, format: res?.format ? String(res.format).toLowerCase() : null, portal: c.id };
  });
}
/** Socrata catalog/v1 answer → datasets (each on its own customer portal). */
export function socrataHits(json: any, c: Catalogue): CatalogueHit[] {
  const rows: any[] = json?.results ?? [];
  return rows.filter((r) => RELEVANT.test(`${r.resource?.name ?? ''} ${r.resource?.description ?? ''}`)).slice(0, 20).map((r) => {
    const domain = String(r.metadata?.domain ?? '');
    const id = String(r.resource?.id ?? '');
    return { url: String(r.permalink ?? r.link ?? `https://${domain}/d/${id}`), name: String(r.resource?.name ?? 'Dataset').slice(0, 200), publisher: r.resource?.attribution ?? domain ?? null,
      licence: r.metadata?.license ?? null, country: countryOfHost(domain) ?? (/\.gov$/.test(domain) || /^data\.[a-z]+\.(gov|us)$/.test(domain) ? 'US' : null),
      data_url: domain && /^[a-z0-9]{4}-[a-z0-9]{4}$/.test(id) ? `https://${domain}/resource/${id}.json` : null, format: 'json', portal: c.id };
  });
}

/** Free + public, from what is known about an address (never a decision). */
export function freePublic(o: { http_status?: number | null; paid?: boolean; login?: boolean; robots?: string; catalogue?: boolean }): { value: 'yes' | 'no' | 'unknown'; access: string; basis: string } {
  if (o.paid) return { value: 'no', access: 'not_collected_paid', basis: 'paywall phrases on the page' };
  if (o.http_status === 402) return { value: 'no', access: 'not_collected_paid', basis: 'HTTP 402' };
  if (o.login || o.http_status === 401) return { value: 'no', access: 'not_collected_login', basis: o.login ? 'sign-in form on the page' : 'HTTP 401' };
  if (o.robots === 'disallowed') return { value: 'no', access: 'not_collected_robots', basis: 'robots.txt does not allow our agent' };
  if (o.http_status === 403) return { value: 'no', access: 'not_collected_robots', basis: 'HTTP 403 (access refused)' };
  if (o.catalogue) return { value: 'yes', access: 'public', basis: 'listed in a free public open-data catalogue' };
  if (o.http_status && o.http_status >= 200 && o.http_status < 300) return { value: 'yes', access: 'public', basis: `HTTP ${o.http_status} without sign-in or paywall signs` };
  return { value: 'unknown', access: 'public', basis: 'not probed yet' };
}
