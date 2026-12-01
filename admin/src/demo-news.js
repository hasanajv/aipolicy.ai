// Demo backend for the AIPolicy News control centre (/news/*). Every story, article, job and figure here is invented and
// marked "Sample"; source names come from the real registry file. The demo never crawls, never calls a model and
// never spends money: actions change only this in-memory sample data.
import REGISTER from '../../api/news-sources.json';
import WRITER from '../../api/prompts/news-writer.md?raw';
import ASSESSOR from '../../api/prompts/news-assessor.md?raw';
import VERIFIER from '../../api/prompts/news-verifier.md?raw';
import DAILY from '../../api/prompts/news-daily.md?raw';

const H = 3_600_000;
const ago = (h) => new Date(Date.now() - h * H).toISOString();
const ahead = (h) => new Date(Date.now() + h * H).toISOString();
const day = (d) => new Date(Date.now() - d * 24 * H).toISOString().slice(0, 10);
let n = 1;
const uid = () => `00000000-0000-4000-a000-${String(n++).padStart(12, '0')}`;

const CATEGORIES = [['policy', 'AI Policy & Regulation'], ['politics', 'Global AI Politics'], ['technology', 'Technology & Innovation'], ['research', 'AI Research'], ['business', 'AI Business'], ['society', 'AI & Society'], ['safety', 'AI Safety & Ethics']]
  .map(([slug, name], i) => ({ slug, name, description: 'Sample description of what this category covers.', ord: i + 1, active: true, published: [3, 1, 1, 0, 0, 1, 0][i] }));
const TAGS = [['ai-act', 'EU AI Act', 'policy'], ['legislation', 'Legislation', 'policy'], ['regulators', 'Regulators', 'policy'], ['us-china', 'US–China', 'politics'], ['compute', 'Compute and infrastructure', 'technology'],
  ['frontier-models', 'Frontier models', 'technology'], ['evaluation', 'Evaluation', 'research'], ['employment', 'Employment and labour', 'society'], ['education', 'Education', 'society'], ['ai-safety', 'AI safety', 'safety'], ['investment', 'Investment', 'business']]
  .map(([slug, name, category]) => ({ slug, name, category, active: true, published: 0 }));
const DIM_LABELS = { global: 'Global significance', policy: 'Policy and regulatory relevance', technology: 'Technological importance', society: 'Societal and economic impact', novelty: 'Novelty', credibility: 'Source credibility', audience: 'Relevance to the aipolicy audience' };
let settings = {
  edition: { target: 5, max: 8, breakingMax: 2 }, weights: { global: 20, policy: 20, technology: 15, society: 15, novelty: 15, credibility: 10, audience: 5 },
  thresholds: { preScore: 4, minScore: 60, breakingScore: 88, minConfidence: 'medium', maxAgeHours: 72, assessBatch: 15, assessPerCycle: 45 },
  models: { assess: 'gpt-5-nano', write: 'gpt-5-mini', escalate: null, verify: 'gpt-5-mini', fallback: false },
  generation: { minWords: 200, maxWords: 300, maxInputTokens: 12000, maxOutputTokens: 6000, timeoutMs: 120000, maxAttempts: 2, evidenceCharsPerSource: 2500, aiReview: 'risky' },
  budget: { dailyUsd: 3, monthlyUsd: 60, maxCallsPerDay: 400 }, autopublish: { enabled: false, minScore: 75, maxTier: 2 }, slots: { times: ['06:30', '09:30', '12:30', '15:30', '18:30'] }, crawler: { paused: false },
};
let prices = { 'gpt-5-nano': { input: 0.05, cached: 0.005, output: 0.4 }, 'gpt-5-mini': { input: 0.25, cached: 0.025, output: 2 }, 'gpt-5': { input: 1.25, cached: 0.125, output: 10 }, 'text-embedding-3-small': { input: 0.02, output: 0 } };

// ---------------------------------------------------------------- sources (names from the registry; figures are samples)
const sources = REGISTER.sources.filter((s) => (s.purpose ?? 'news') !== 'policy' && s.kind !== 'gdelt').slice(0, 48).map((s, i) => {
  const crawls = 30 + (i % 7) * 11, fails = i % 9 === 0 ? 14 : i % 4 === 0 ? 1 : 0;
  return { id: s.id, name: s.name, homepage: s.homepage, kind: s.feed ? 'rss' : 'page', feed_url: s.feed ?? null, newsroom_url: s.newsroom ?? null, query: null, country: s.country ?? null, language: s.language ?? 'en',
    category: s.category ?? 'media', tier: s.tier ?? 2, grade: null, editorial_relevance: 3, news_every_minutes: s.tier === 1 ? 30 : 60, priority: 5, active: i % 15 !== 14, ai_only: !!s.aiOnly, image_policy: 'none',
    image_licence: null, image_licence_url: null, image_attribution: null, notes: 'Demo: sample figures; this source has not been crawled.', news_crawls: crawls, news_failures: fails,
    last_fetched_at: ago(0.3 + i * 0.05), last_success_at: fails > 5 ? ago(30) : ago(0.4 + i * 0.05), last_item_at: ago(2 + i), last_status: fails > 5 ? 'http_403' : 'ok', last_error: fails > 5 ? 'Sample: HTTP 403 from the server' : null,
    items_30d: 120 - i, published_stories: i < 6 ? 2 : 0 };
});
const health = (s) => (!s.active ? 'off' : !s.last_fetched_at ? 'unverified' : s.last_error ? 'failing' : 'ok');
const srcOut = (s) => ({ ...s, health: health(s), success_rate: s.news_crawls ? Math.round((1 - s.news_failures / s.news_crawls) * 100) : null });
const suggested = [{ id: 'web-example-news.org', name: 'example-news.org', homepage: 'https://example-news.org/', kind: 'rss', category: 'media', tier: 3, active: false, country: null, language: 'en', notes: 'Suggested: reported 4 assessed stories in 30 days (best score 71) — sample', news_crawls: 0, news_failures: 0, news_every_minutes: 60, editorial_relevance: 3, priority: 5, image_policy: 'none' }];

// ---------------------------------------------------------------- stories and articles
const src = (i) => sources[i % sources.length];
const item = (s, title, h, language = 'en', title_en = null) => ({ id: uid().replace(/-/g, '').slice(0, 32), title, title_en, url: `${s.homepage.replace(/\/$/, '')}/sample-${n}`, publisher: s.name, tier: s.tier, kind: s.category, language, country: s.country, published_at: ago(h) });
const dims = (a) => Object.fromEntries(Object.keys(DIM_LABELS).map((k, i) => [k, a[i]]));
const score = (d) => Math.round(Object.entries(d).reduce((a, [k, v]) => a + v * settings.weights[k], 0) / Object.values(settings.weights).reduce((a, b) => a + b, 0) * 100) / 10;
const S = (status, head, cat, countries, d, conf, sens, items, extra = {}) => { const dd = d ? dims(d) : null; return { id: uid(), status, headline: null, headline_en: `Sample: ${head}`, original: { title: items[0].title, url: items[0].url, publisher: items[0].publisher, language: items[0].language },
  sources: items, independent_sources: new Set(items.map((i) => i.publisher)).size, category: cat, tags: [], countries, regions: [], languages: [...new Set(items.map((i) => i.language))], pre_score: 6 + items.length * 2,
  filter_reason: null, editorial_score: dd ? score(dd) : null, dims: dd, confidence: conf, assessment: dd ? { headline_en: `Sample: ${head}`, reason: 'Sample reasoning: why the engine scored this event as it did.', confidence_reason: 'Sample: an official source and an established newsroom.', organisations: ['Sample organisation'], model: 'gpt-5-nano (sample)' } : null,
  sensitivity: sens, priority: 0, breaking: false, duplicate_of: null, reject_reason: null, research_note: null, first_seen_at: ago(items.length + 3), assessed_at: dd ? ago(2) : null, selected_at: null, updated_at: ago(1), published_at: items[0].published_at, ...extra }; };
const stories = [
  S('assessed', 'National parliament adopts law creating an AI supervisory authority', 'policy', ['DE'], [7, 9, 3, 6, 8, 9, 9], 'high', ['legal'], [item(src(0), 'Sample: Bundestag beschließt Gesetz über KI-Aufsicht', 3, 'de', 'Sample: Bundestag passes law on AI supervision'), item(src(3), 'Sample: German MPs approve AI watchdog law', 4)]),
  S('assessed', 'Regulator opens consultation on transparency rules for AI chatbots', 'policy', ['GB'], [5, 8, 3, 5, 6, 8, 8], 'high', ['legal'], [item(src(5), 'Sample: Regulator consults on chatbot transparency', 5)]),
  S('assessed', 'Two governments sign agreement on AI safety testing', 'politics', ['JP', 'KR'], [7, 7, 4, 4, 7, 7, 8], 'medium', ['political'], [item(src(7), 'Sample: Japan and Korea agree joint AI safety evaluations', 6), item(src(8), 'Sample: 日韓、AI安全性評価で協力へ', 7, 'ja', 'Sample: Japan and Korea to cooperate on AI safety evaluation')]),
  S('assessed', 'University study finds bias in automated hiring tools across five countries', 'research', ['INT'], [6, 5, 5, 8, 7, 7, 8], 'medium', [], [item(src(9), 'Sample: Study finds hiring algorithms disadvantage older applicants', 8)]),
  S('assessed', 'Chipmaker announces new data-centre accelerator', 'technology', ['US'], [5, 2, 7, 3, 5, 6, 3], 'high', [], [item(src(11), 'Sample: Chipmaker unveils next data-centre chip', 9)]),
  S('assessed', 'Company launches AI writing assistant with discount offer', 'business', ['US'], [1, 0, 2, 1, 2, 3, 1], 'high', [], [item(src(12), 'Sample: New AI writing tool launches with 30% off', 3)], { editorial_score: 0, reject_reason: 'not news: promotional' }),
  S('discovered', 'Ministry publishes AI procurement guidance', 'policy', ['FR'], null, null, [], [item(src(13), 'Sample: Le ministère publie un guide sur les achats d’IA', 2, 'fr')]),
  S('discovered', 'Opinion: what the AI race means for Europe', 'politics', [], null, null, [], [item(src(14), 'Sample: Opinion: what the AI race means for Europe', 10)], { filter_reason: 'pre-score 2 below 4' }),
  S('awaiting_generation', 'Court rules on use of facial recognition by police', 'safety', ['NL'], [6, 8, 3, 8, 7, 8, 9], 'high', ['legal'], [item(src(15), 'Sample: Court limits police facial recognition', 4), item(src(16), 'Sample: Rechter beperkt gezichtsherkenning door politie', 5, 'nl')], { selected_at: ago(1) }),
  S('duplicate', 'German MPs approve AI watchdog law (second report)', 'policy', ['DE'], null, null, [], [item(src(17), 'Sample: Germany passes AI oversight law', 4)], { duplicate_of: null }),
  S('rejected', 'Celebrity uses AI image app', 'society', [], [1, 0, 1, 1, 2, 4, 0], 'medium', [], [item(src(18), 'Sample: Celebrity posts AI portraits', 12)], { reject_reason: 'Not significant enough' }),
];
stories[9].duplicate_of = stories[0].id;

const BODY = ['Sample text. This paragraph stands in for the opening of an article: what happened, who is involved, where it happened and why it matters, with the source named.',
  'Sample text. A second paragraph gives context and the official position, attributed to the institution that stated it.',
  'Sample text. A third paragraph explains the implications for policy and for the people affected, where the sources support it.',
  'Sample text. A last paragraph says what happens next and when, if the sources give a date.'].join('\n\n');
const checks = (bad) => [
  { id: 'length', ok: true, severity: 'block', label: 'Length 200–300 words' }, { id: 'headline', ok: true, severity: 'review', label: 'Headline: 30–110 characters, no question, exclamation or hype' },
  { id: 'claims_quoted', ok: bad !== 'quote', severity: 'review', label: 'Every factual claim is quoted from its source', detail: bad === 'quote' ? 'Sample: 1 of 4 not found in the source: "the law takes effect in March"' : undefined },
  { id: 'numbers', ok: bad !== 'number', severity: 'block', label: 'Every number appears in a source', detail: bad === 'number' ? 'Sample: not in any source: 1,500' : undefined },
  { id: 'dates', ok: true, severity: 'block', label: 'Every date appears in a source' }, { id: 'attribution', ok: true, severity: 'review', label: 'Information is attributed to its sources' },
  { id: 'references', ok: true, severity: 'block', label: 'Source references are present and valid' }, { id: 'copying', ok: true, severity: 'review', label: 'No passage copied from a source (fewer than 18 consecutive words)' },
  { id: 'repetition', ok: true, severity: 'review', label: 'No repeated sentences' }, { id: 'category', ok: true, severity: 'block', label: 'Category is one of the active categories' }];
const A = (status, head, cat, countries, bad, extra = {}) => {
  const st = S(status, head, cat, countries, [7, 8, 4, 6, 7, 8, 8], 'high', cat === 'policy' ? ['legal'] : [], [item(src(n % 40), `Sample: ${head}`, 6), item(src((n + 3) % 40), `Sample: report on ${head.toLowerCase()}`, 7)]);
  return { ...st, slug: head.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 60), headline: `Sample: ${head}`, subtitle: 'Sample subtitle: one sentence that adds the key detail and why it matters.', body: BODY, words: 236,
    review_reasons: cat === 'policy' ? ['sensitive_legal', 'legal_development'] : bad ? ['quality_checks'] : [], quality: { ok: bad !== 'number', checks: checks(bad), sources_disagree: null },
    claims: [{ text: 'Sample claim stated by the official source', type: 'official_statement', source: 0, quote: 'Sample quote copied from the source text', url: 'https://example.org', publisher: 'Sample official source' }, { text: 'Sample reported allegation', type: 'allegation', source: 1, quote: 'Sample quote', url: 'https://example.org', publisher: 'Sample newsroom' }],
    gen: { model: 'gpt-5-mini (sample)', provider: 'openai', input: 4210, output: 1630, cost: 0.0043, ms: 21400, attempts: 1, prompt_version: 'sample', escalated: false }, version: 2,
    scheduled_for: null, published_at: null, approved_by: null, approved_at: null, generated_at: ago(3), public_updated_at: null, corrections: [],
    costs: { total: 0.0049, calls: [{ task: 'news.write', model: 'gpt-5-mini (sample)', input_tokens: 4210, output_tokens: 1630, cost_usd: 0.0043, ms: 21400, ok: true, at: ago(3) }, { task: 'news.verify', model: 'gpt-5-mini (sample)', input_tokens: 2300, output_tokens: 20, cost_usd: 0.0006, ms: 4100, ok: true, at: ago(3) }] },
    image: null, versions: [{ version: 2, source: 'system', editor: null, note: 'Sample: generated', at: ago(3) }, { version: 1, source: 'ai', editor: null, note: 'Generated', at: ago(3) }], images: [], links: [], ...extra };
};
const articles = [
  A('awaiting_verification', 'Parliament adopts law creating a national AI supervisory authority', 'policy', ['DE'], null),
  A('awaiting_verification', 'Regulator finds errors in automated benefit decisions', 'society', ['AU'], 'number'),
  A('awaiting_verification', 'Two governments agree joint testing of advanced AI models', 'politics', ['JP', 'KR'], 'quote'),
  A('scheduled', 'Study measures bias in automated hiring across five countries', 'research', ['INT'], null, { scheduled_for: ahead(4), approved_by: 'Demo editor', approved_at: ago(1) }),
  A('published', 'Court limits police use of facial recognition', 'safety', ['NL'], null, { published_at: ago(5), approved_by: 'Valon Hasanaj', approved_at: ago(5) }),
  A('published', 'Regulator publishes first guidance under national AI law', 'policy', ['KR'], null, { published_at: ago(28), approved_by: 'Demo editor', approved_at: ago(28), corrections: [{ at: ago(20), kind: 'correction', text: 'Sample: an earlier version gave the wrong name of the regulator.' }], public_updated_at: ago(20) }),
];
const PIC = `data:image/svg+xml;utf8,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360"><rect width="640" height="360" fill="#2F5D62"/><text x="320" y="190" font-family="sans-serif" font-size="28" fill="#F6F3EC" text-anchor="middle">Sample image</text></svg>')}`;
const images = [
  { id: 1, story_id: articles[0].id, kind: 'official', url: 'https://example.org/sample.jpg', page_url: 'https://example.org/sample', source_name: 'Sample parliament', creator: null, copyright_holder: null, licence: null, licence_url: null, attribution: null, width: null, height: null, status: 'candidate', reason: 'No licence on record for this source: needs an editor’s decision', alt: 'Sample: the parliament chamber', decided_by: null, decided_at: null, stored: false, preview: null },
  { id: 2, story_id: articles[1].id, kind: 'publisher', url: 'https://example.org/sample2.jpg', page_url: 'https://example.org/sample2', source_name: 'Sample newsroom', creator: null, copyright_holder: null, licence: null, licence_url: null, attribution: null, width: null, height: null, status: 'candidate', reason: 'No licence on record for this source: needs an editor’s decision', alt: '', decided_by: null, decided_at: null, stored: false, preview: null },
  { id: 3, story_id: articles[4].id, kind: 'licensed_api', url: 'https://example.org/sample3.jpg', page_url: 'https://example.org/sample3', source_name: 'Sample (Openverse)', creator: 'Sample photographer', copyright_holder: null, licence: 'CC BY 4.0', licence_url: 'https://creativecommons.org/licenses/by/4.0/', attribution: 'Photo: Sample photographer, CC BY 4.0', width: 1600, height: 900, status: 'approved', reason: 'Sample', alt: 'Sample: a courthouse', decided_by: 'Demo editor', decided_at: ago(5), stored: true, preview: PIC },
];
articles[4].image = images[2]; articles[4].images = [images[2]]; articles[0].images = [images[0]]; articles[1].images = [images[1]];

const JT = ['news_crawl', 'news_crawl', 'news_crawl', 'news_cycle', 'news_write', 'news_crawl', 'news_crawl', 'news_research', 'news_crawl', 'news_crawl'];
let jobs = JT.map((type, i) => { const s = type === 'news_crawl' ? src(i * 3) : null; const status = i === 0 ? 'running' : i === 1 ? 'queued' : i === 6 ? 'failed' : 'succeeded';
  return { id: 900 - i, type, status, source: s ? { id: s.id, name: s.name, country: s.country, method: s.kind } : null, story: type === 'news_write' || type === 'news_research' ? { id: articles[0].id, headline: articles[0].headline } : null,
    attempts: i === 6 ? 3 : 1, max_attempts: 3, stats: status === 'succeeded' ? (type === 'news_crawl' ? { added: 4 - (i % 4) } : type === 'news_cycle' ? { assessed: 18 } : { words: 236 }) : {}, error: i === 6 ? 'Sample: HTTP 403' : null,
    requested_by: i === 4 ? 'Demo editor' : 'scheduler', last_log: status === 'succeeded' ? 'Sample log line' : null, created_at: ago(i * 0.2 + 0.1), run_after: ago(i * 0.2), started_at: status === 'queued' ? null : ago(i * 0.2),
    finished_at: ['running', 'queued'].includes(status) ? null : ago(i * 0.2 - 0.01), duration_ms: status === 'queued' ? null : 2000 + i * 900 }; });

// ---------------------------------------------------------------- daily runs (Mode A: one AI window a day) — all sample
const REASONS = { ai_off: 'AI switched off', budget: 'the daily-news budget ran short', not_enough_verified: 'not enough stories passed the checks', duplicates: 'candidates repeated stories already published or rejected', source_failures: 'sources could not be read' };
let dailyWindow = { hour: 5, minute: 41, maxArticles: 5, lookbackDays: 60 };
const wlabel = (w) => `${String(w.hour).padStart(2, '0')}:${String(w.minute).padStart(2, '0')} UTC`;
const RUNS = [[5, [], 0.142], [4, ['budget'], 0.118], [5, [], 0.151], [3, ['not_enough_verified', 'duplicates'], 0.097], [5, [], 0.139], [2, ['source_failures', 'not_enough_verified'], 0.071], [0, ['ai_off'], 0]];
const dailyRuns = RUNS.map(([produced, shortfall, cost], i) => {
  const d = day(i + 1), off = shortfall.includes('ai_off');
  return { day: d, status: off ? 'skipped' : 'completed', window_label: '05:41 UTC', started_at: `${d}T05:41:00.000Z`, finished_at: `${d}T05:${off ? '41' : '49'}:30.000Z`, triggered_by: 'scheduler',
    target: 5, produced, held: off ? 0 : (5 - produced > 0 ? 1 : 0), selected: off ? 0 : Math.min(5, produced + (5 - produced > 0 ? 1 : 0)), assessed: off ? 0 : 38 + i, candidates: off ? 0 : 21 + i, duplicates: shortfall.includes('duplicates') ? 3 : i % 2,
    source_failures: shortfall.includes('source_failures') ? 14 : 0, shortfall, reason: !shortfall.length ? null : `Sample: ${off ? 'AI switched off: paused until the owner switches AI on. No articles were written.' : `${produced} of 5: ${shortfall.map((k) => REASONS[k]).join('; ')}.`}`,
    ai_calls: off ? 0 : 4 + produced * 2, cost_usd: cost, budget_usd: off ? null : 0.7, stories: [], detail: { sample: true } };
});

const series = (k, f) => Array.from({ length: k }, (_, i) => ({ day: day(k - 1 - i), ...f(i) }));
export function newsDemo({ method, p, seg, q, body, me, can, ok, bad, log }) {
  if (seg[0] !== 'news') return null;
  if (!can('news')) return bad(403, 'not_allowed');
  const admin = me.role === 'admin';
  const part = seg[1];
  // -------------------------------------------------------------- daily runs (sample)
  if (part === 'daily-runs' && !seg[2]) return ok({ window: { ...dailyWindow, label: wlabel(dailyWindow), dailyMax: 5 }, aiOff: 'Sample: AI switched off: paused until the owner switches AI on', briefing: { enabled: false },
    reasons: REASONS, today: null, runs: dailyRuns, totals: { days: dailyRuns.length, produced: dailyRuns.reduce((a, r) => a + r.produced, 0), costUsd: dailyRuns.reduce((a, r) => a + r.cost_usd, 0) } });
  if (part === 'daily-runs' && seg[2] === 'window') { if (!admin) return bad(403, 'forbidden'); dailyWindow = { ...dailyWindow, ...body, maxArticles: Math.min(5, body.maxArticles ?? dailyWindow.maxArticles) }; log('changed the daily news window (demo)'); return ok({ ok: true, window: { ...dailyWindow, label: wlabel(dailyWindow) } }); }
  if (part === 'daily-runs' && seg[2] === 'digest') return seg[3] ? bad(403, 'Demo: the digest is not changed in the demonstration') : ok({ day: day(0), digest: null, recent: [], settings: { autoPublish: false },
    rule: { version: 'top5-v1 (1 Dec 2026)', max: 5, skipReasons: {} }, canAutoPublish: false });
  if (part === 'daily-runs' && seg[2] === 'run') { if (!admin) return bad(403, 'forbidden'); log('started the daily news window (demo)'); return ok({ status: 'skipped', demo: 'Demo: no AI call was made' }); }
  // -------------------------------------------------------------- dashboard
  if (part === 'overview') return ok({
    sources: { total: sources.length, active: sources.filter((s) => s.active).length, errors: sources.filter((s) => s.last_error).length, never: 0 },
    today: { discovered: 412, filtered: 131, stories: 96, duplicates: 22, assessed: 45, selected: 5, generated: 4, published: articles.filter((a) => a.status === 'published' && a.published_at > ago(24)).length, rejected: 3 },
    now: { candidates: stories.filter((s) => ['discovered', 'assessed'].includes(s.status)).length, awaiting_review: articles.filter((a) => a.status === 'awaiting_verification').length, scheduled: articles.filter((a) => a.status === 'scheduled').length,
      awaiting_generation: stories.filter((s) => s.status === 'awaiting_generation').length, avg_score: 58.4, avg_article_cost: 0.0049, last_cycle: ago(0.3), running: jobs.filter((j) => j.status === 'running').length, queued: jobs.filter((j) => j.status === 'queued').length },
    spend: { today: 0.21, month: 3.84, callsToday: 37, unpricedToday: 0, budget: settings.budget }, paused: settings.crawler.paused, edition: settings.edition,
    charts: {
      discovery: series(30, (i) => ({ items: 280 + ((i * 37) % 160), stories: 60 + ((i * 13) % 40), published: i < 25 ? 0 : 3 + (i % 3) })),
      byCategory: [{ label: 'AI Policy & Regulation', n: 3 }, { label: 'AI & Society', n: 1 }, { label: 'AI Safety & Ethics', n: 1 }, { label: 'Global AI Politics', n: 1 }],
      byCountry: [{ code: 'EU', label: 'European Union', n: 2 }, { code: 'NL', label: 'Netherlands', n: 1 }, { code: 'KR', label: 'South Korea', n: 1 }, { code: 'US', label: 'United States', n: 1 }],
      sources: sources.slice(0, 6).map((s, i) => ({ label: s.name, n: 3 - Math.floor(i / 2) })),
      costs: series(30, (i) => ({ usd: i < 25 ? 0 : 0.12 + (i % 4) * 0.05, calls: i < 25 ? 0 : 30 + i })), crawls: series(14, (i) => ({ ok: 900 + (i * 41) % 200, failed: 20 + (i * 7) % 15 })),
    },
  });
  // -------------------------------------------------------------- jobs
  if (part === 'jobs' && !seg[2] && method === 'GET') { const list = q.status ? jobs.filter((j) => j.status === q.status) : jobs;
    return ok({ paused: settings.crawler.paused, counts: Object.fromEntries(['running', 'queued', 'succeeded', 'failed', 'cancelled'].map((k) => [k, jobs.filter((j) => j.status === k).length])), items: list }); }
  if (part === 'jobs' && !seg[2]) {
    log(`started a newsroom job: ${body.action} (demo)`);
    if (body.action === 'daily_briefing') return ok({ skipped: 'Demo: no AI call was made' });
    if (['cycle', 'discover'].includes(body.action)) return ok({ [body.action === 'cycle' ? 'cycle' : 'discover']: true });
    return ok({ crawls: 0, cycle: false, demo: 'Demo: nothing was crawled' });
  }
  if (part === 'jobs' && seg[2] === 'stop') { const k = jobs.filter((j) => j.status === 'queued'); k.forEach((j) => { j.status = 'cancelled'; }); return ok({ cancelled: k.length }); }
  if (part === 'jobs' && seg[2] === 'retry-failed') { const k = jobs.filter((j) => j.status === 'failed'); k.forEach((j) => { j.status = 'queued'; j.error = null; }); return ok({ restarted: k.length }); }
  if (part === 'jobs' && seg[3] === 'cancel') { const j = jobs.find((x) => x.id === Number(seg[2])); if (!j) return bad(404, 'not_found'); j.status = 'cancelled'; return ok({ ok: true }); }
  if (part === 'jobs' && seg[2]) { const j = jobs.find((x) => x.id === Number(seg[2])); if (!j) return bad(404, 'not_found');
    return ok({ job: { ...j }, logs: [{ level: 'info', message: 'Sample log: the demo does not run jobs.', at: j.created_at }, ...(j.error ? [{ level: 'error', message: `Failed: ${j.error}`, at: j.created_at }] : [])] }); }
  if (part === 'crawler') { settings.crawler.paused = !!body.paused; log(body.paused ? 'paused the newsroom' : 'resumed the newsroom'); return ok({ paused: settings.crawler.paused }); }
  // -------------------------------------------------------------- sources
  if (part === 'sources' && !seg[2] && method === 'GET') {
    let list = q.suggested === '1' ? suggested : sources;
    if (q.q) list = list.filter((s) => (s.name + s.homepage).toLowerCase().includes(q.q.toLowerCase()));
    if (q.country) list = list.filter((s) => s.country === q.country);
    if (q.category) list = list.filter((s) => s.category === q.category);
    if (q.health === 'failing') list = list.filter((s) => s.active && s.last_error);
    if (q.health === 'off') list = list.filter((s) => !s.active);
    if (q.health === 'repeated') list = list.filter((s) => s.news_failures >= 3);
    const page = Number(q.page) || 1;
    return ok({ items: list.slice((page - 1) * 50, page * 50).map(srcOut), total: list.length, page, pageSize: 50, categories: [] });
  }
  if (part === 'sources' && !seg[2]) {
    if (!/^https?:\/\//.test(body.homepage ?? '')) return bad(400, 'invalid', { fields: ['homepage'] });
    const id = `${body.category}-${new URL(body.homepage).hostname.replace(/^www\./, '').replace(/[^a-z0-9]+/g, '-')}`;
    sources.unshift({ ...body, id, grade: null, news_crawls: 0, news_failures: 0, last_fetched_at: null, last_success_at: null, last_item_at: null, last_status: null, last_error: null, items_30d: 0, published_stories: 0 });
    log('added a news source', body.name); return ok({ id }, 201);
  }
  if (part === 'sources') {
    const s = sources.find((x) => x.id === decodeURIComponent(seg[2])) ?? suggested.find((x) => x.id === decodeURIComponent(seg[2]));
    if (!s) return bad(404, 'not_found');
    if (seg[3] === 'test') return ok({ status: 'ok', error: null, method: s.kind, feed: s.feed_url, found: 0, aiRelated: 0, new: 0, sample: [] });
    if (method === 'PUT') { Object.assign(s, body); log('edited a news source', s.name); return ok({ ok: true }); }
    return ok({ source: srcOut(s), jobs: jobs.filter((j) => j.source?.id === s.id).map((j) => ({ id: j.id, status: j.status, stats: j.stats, error: j.error, started_at: j.started_at, finished_at: j.finished_at })),
      items: stories.flatMap((st) => st.sources.filter((i) => i.publisher === s.name).map((i) => ({ ...i, filtered: null, story_status: st.status, story_id: st.id }))) });
  }
  if (part === 'items') return ok({ items: [], total: 0, page: 1, pageSize: 50 });
  // -------------------------------------------------------------- stories
  if (part === 'stories' && !seg[2]) {
    const view = q.view ?? 'candidates';
    let list = view === 'candidates' ? stories.filter((s) => ['discovered', 'assessed', 'selected', 'awaiting_generation'].includes(s.status)) : stories.filter((s) => s.status === view);
    if (q.filtered === '0') list = list.filter((s) => !s.filter_reason);
    if (q.category) list = list.filter((s) => s.category === q.category);
    if (q.confidence) list = list.filter((s) => s.confidence === q.confidence);
    if (q.minScore) list = list.filter((s) => (s.editorial_score ?? 0) >= Number(q.minScore));
    if (q.country) list = list.filter((s) => s.countries.includes(q.country));
    if (q.language) list = list.filter((s) => s.languages.includes(q.language));
    if (q.q) list = list.filter((s) => [s.headline_en, ...s.sources.map((x) => x.title)].join(' ').toLowerCase().includes(q.q.toLowerCase()));
    list = [...list].sort(q.sort === 'recent' ? (a, b) => b.first_seen_at.localeCompare(a.first_seen_at) : q.sort === 'prescore' ? (a, b) => b.pre_score - a.pre_score : (a, b) => (b.editorial_score ?? -1) - (a.editorial_score ?? -1));
    const counts = Object.fromEntries(['discovered', 'assessed', 'selected', 'awaiting_generation', 'duplicate', 'rejected'].map((k) => [k, stories.filter((s) => s.status === k).length]));
    counts.candidates = stories.filter((s) => ['discovered', 'assessed', 'selected', 'awaiting_generation'].includes(s.status)).length;
    return ok({ items: list, total: list.length, page: 1, pageSize: 40, counts, weights: settings.weights, dimensions: DIM_LABELS });
  }
  if (part === 'stories') {
    const s = stories.find((x) => x.id === seg[2]); if (!s) return bad(404, 'not_found');
    const a = seg[3];
    if (a === 'reject' && !(body.reason ?? '').trim()) return bad(400, 'reason_required');
    if (a === 'select' || a === 'generate') { s.status = 'awaiting_generation'; s.selected_at = new Date().toISOString(); }
    if (a === 'reject') { s.status = 'rejected'; s.reject_reason = body.reason; }
    if (a === 'restore') { s.status = s.editorial_score == null ? 'discovered' : 'assessed'; s.reject_reason = null; s.duplicate_of = null; }
    if (a === 'merge') { const into = stories.find((x) => x.id === body.into); if (!into) return bad(400, 'invalid'); into.sources.push(...s.sources); into.independent_sources = new Set(into.sources.map((x) => x.publisher)).size; s.sources = []; s.status = 'duplicate'; s.duplicate_of = into.id; }
    if (a === 'priority') s.priority = body.priority;
    if (a === 'category') s.category = body.category;
    if (a === 'research') s.research_note = body.note ?? 'Find more coverage and official sources';
    if (a === 'assess') return bad(503, 'ai_unavailable', { message: 'Demo: no AI call is made.' });
    log(`news story: ${a} (demo)`, s.headline_en); return ok({ ok: true });
  }
  // -------------------------------------------------------------- articles
  if (part === 'articles' && !seg[2]) {
    const cur = ['generated', 'awaiting_verification', 'approved', 'scheduled', 'published'];
    const list = articles.filter((a) => (q.status ? a.status === q.status : cur.includes(a.status)));
    return ok({ items: list, total: list.length, page: 1, pageSize: 30 });
  }
  if (part === 'articles') {
    const a = articles.find((x) => x.id === seg[2]); if (!a) return bad(404, 'not_found');
    const act = seg[3];
    if (!act && method === 'GET') return ok({ article: a, taxonomy: { categories: CATEGORIES, tags: TAGS }, nextSlot: nextSlot() });
    if (act === 'versions') return ok({ version: Number(seg[4]), source: 'ai', editor: null, note: 'Sample version', at: a.generated_at, data: { headline: a.headline, dek: a.subtitle, body: a.body, category: a.category } });
    if (act === 'preview') return ok({ id: a.id, slug: a.slug, headline: a.headline, subtitle: a.subtitle, body: a.body.split(/\n{2,}/), category: a.category, tags: a.tags, countries: a.countries, publishedAt: a.published_at ?? a.scheduled_for ?? new Date().toISOString(), updatedAt: a.public_updated_at,
      image: a.image, sources: a.sources.map((s) => ({ publisher: s.publisher, url: s.url, title: s.title, official: s.tier === 1 })), corrections: a.corrections, disclosure: { aiAssisted: true }, preview: true });
    if (method === 'PUT') {
      if (a.status === 'published' && (body.headline || body.body || body.dek) && !body.note) return bad(400, 'note_required');
      if (body.headline) a.headline = body.headline; if (body.dek) a.subtitle = body.dek; if (body.body) { a.body = body.body; a.words = body.body.split(/\s+/).length; }
      ['category', 'tags', 'event_date', 'breaking'].forEach((k) => { if (body[k] !== undefined) a[k] = body[k]; }); if (body.jurisdictions) a.countries = body.jurisdictions;
      if (body.note) { a.corrections.push({ at: new Date().toISOString(), kind: body.note.kind, text: body.note.text }); a.public_updated_at = new Date().toISOString(); }
      if (['approved', 'scheduled'].includes(a.status) && (body.headline || body.body || body.dek)) a.status = 'awaiting_verification';
      a.version++; a.versions.unshift({ version: a.version, source: 'editor', editor: me.name, note: body.note?.text ?? 'Edited', at: new Date().toISOString() });
      log('edited a news article (demo)', a.headline); return ok({ ok: true, version: a.version });
    }
    if (act === 'override') { const c = a.quality.checks.find((x) => x.id === body.check); if (c) c.overridden = { by: me.name, reason: body.reason }; return ok({ ok: true }); }
    if (act === 'recheck') return ok({ ok: !(a.quality?.checks ?? []).some((c) => !c.ok && c.severity === 'block' && !c.overridden), words: a.words, failed: (a.quality?.checks ?? []).filter((c) => !c.ok).length, demo: 'Demo: checks were not run again' });
    if (act === 'images') return ok(seg[4] === 'search' ? { added: 0 } : { id: 0, warning: 'Demo: no image was fetched' });
    const blocked = a.quality.checks.filter((c) => !c.ok && c.severity === 'block' && !c.overridden);
    if (['approve', 'publish', 'schedule'].includes(act) && blocked.length && a.status !== 'scheduled') return bad(400, 'checks_failed', { message: `Blocked by checks: ${blocked.map((c) => c.label).join('; ')}` });
    if (act === 'publish' || (act === 'approve' && !body.slot && !body.at)) { Object.assign(a, { status: 'published', published_at: new Date().toISOString(), approved_by: me.name, scheduled_for: null }); log('published a news article (demo)', a.headline); return ok({ status: 'published', at: null }); }
    if (act === 'approve' || act === 'schedule') { const at = body.at ?? nextSlot(); Object.assign(a, { status: 'scheduled', scheduled_for: at, approved_by: me.name }); return ok({ status: 'scheduled', at }); }
    if (act === 'unpublish') { if (!body.reason) return bad(400, 'reason_required'); Object.assign(a, { status: 'awaiting_verification' }); return ok({ ok: true }); }
    if (act === 'archive') { a.status = 'archived'; return ok({ ok: true }); }
    if (act === 'regenerate') { if (!body.reason) return bad(400, 'reason_required'); return ok({ ok: true }); }
    if (act === 'notify') return ok({ configured: false, sent: 0, failed: 0 });
    return bad(404, 'not_found');
  }
  // -------------------------------------------------------------- prompts
  if (part === 'prompts') {
    const files = { 'news-writer': WRITER, 'news-assessor': ASSESSOR, 'news-verifier': VERIFIER, 'news-daily': DAILY };
    if (!seg[2]) return ok({ items: Object.keys(files).map((name) => ({ name, version: 'file', source: 'file' })) });
    const text = files[seg[2]]; if (!text) return bad(404, 'not_found');
    if (method === 'POST') return ok({ version: 1 });
    return ok({ name: seg[2], file: { version: 'file', text }, versions: [], active: null, current: { name: seg[2], text, version: 'file', source: 'file' } });
  }
  // -------------------------------------------------------------- images
  if (part === 'images' && !seg[2]) {
    const st = q.status ?? 'candidate';
    return ok({ items: images.filter((i) => i.status === st).map((i) => { const a = articles.find((x) => x.id === i.story_id); return { ...i, story: { id: a.id, headline: a.headline, status: a.status, slug: a.slug } }; }),
      counts: Object.fromEntries(['candidate', 'approved', 'rejected'].map((k) => [k, images.filter((i) => i.status === k).length])), fallback: 'No usable image: the site shows the category cover.' });
  }
  if (part === 'images') {
    const img = images.find((i) => i.id === Number(seg[2])); if (!img) return bad(404, 'not_found');
    if (seg[3] === 'approve') { if (!(body.licence ?? img.licence) || !(body.attribution ?? img.attribution)) return bad(400, 'licence_required'); Object.assign(img, body, { status: 'approved', decided_by: me.name, decided_at: new Date().toISOString(), preview: PIC, stored: true });
      const a = articles.find((x) => x.id === img.story_id); a.image = img; log('approved an image (demo)'); return ok({ id: img.id }); }
    if (seg[3] === 'reject') { Object.assign(img, { status: 'rejected', reason: body.reason, decided_by: me.name, decided_at: new Date().toISOString() }); const a = articles.find((x) => x.id === img.story_id); if (a.image?.id === img.id) a.image = null; return ok({ ok: true }); }
  }
  // -------------------------------------------------------------- calendar
  if (part === 'calendar') return ok({ from: q.from, to: q.to, slots: settings.slots.times, target: settings.edition.target,
    items: articles.filter((a) => ['published', 'scheduled', 'awaiting_verification', 'approved'].includes(a.status)).map((a) => ({ id: a.id, headline: a.headline, status: a.status, breaking: a.breaking, category: a.category, score: a.editorial_score, at: a.status === 'scheduled' ? a.scheduled_for : a.published_at, waiting_since: a.generated_at })) });
  // -------------------------------------------------------------- settings, taxonomy, briefings
  if (part === 'settings' && method === 'GET') return ok({ settings, defaults: settings, dimensions: Object.entries(DIM_LABELS).map(([id, label]) => ({ id, label })), push: false,
    models: { available: Object.keys(prices).filter((m) => !m.startsWith('text-')).map((id) => ({ id, price: prices[id] })), configured: { enabled: true, providers: [{ name: 'openai', model: 'sample-model', configured: true }] } } });
  if (part === 'settings') { if (['models', 'budget', 'generation', 'autopublish'].includes(seg[2]) && !admin) return bad(403, 'forbidden'); settings = { ...settings, [seg[2]]: body }; log('changed AI Policy News settings (demo)', seg[2]); return ok({ ok: true }); }
  if (part === 'taxonomy' && !seg[2]) return ok({ categories: CATEGORIES, tags: TAGS, regions: { europe: 'Europe', north_america: 'North America', latin_america: 'Latin America', asia_pacific: 'Asia-Pacific', middle_east: 'Middle East', africa: 'Africa', global: 'Global' } });
  if (part === 'taxonomy') { const list = seg[2] === 'categories' ? CATEGORIES : TAGS; const x = list.find((c) => c.slug === body.slug); if (x) Object.assign(x, body); else list.push({ ...body, published: 0 }); return ok({ ok: true }); }
  if (part === 'briefings' && !seg[2]) return ok({ items: [{ id: 'b1', day: day(1), headline: 'Sample: the day in AI policy', intro: 'Sample introduction of one or two sentences.', items: [], status: 'published', checks: { ok: true }, model: 'sample', created_at: ago(26), published_at: ago(26) },
    { id: 'b2', day: day(0), headline: 'Sample: courts and regulators set the pace', intro: 'Sample introduction.', items: [], status: 'draft', checks: { ok: false, unknownNumbers: ['1,500'], droppedItems: 0 }, model: 'sample', created_at: ago(1), published_at: null }] });
  if (part === 'briefings') return ok({ ok: true });
  // -------------------------------------------------------------- costs
  if (part === 'costs' && !seg[2]) return ok({ days: Number(q.days) || 30, spend: { dayUsd: 0.21, monthUsd: 3.84, today: 0.21, month: 3.84, dayCalls: 37, callsToday: 37, unpricedDay: 0 }, budget: settings.budget, models: settings.models, prices,
    pricesNote: 'Demo: sample prices. In the real panel this says who last set the prices and when.',
    byModel: [{ model: 'gpt-5-nano (sample)', calls: 412, failures: 3, input: 1_980_000, output: 590_000, cached: 120_000, usd: 0.33, unpriced: 0 }, { model: 'gpt-5-mini (sample)', calls: 96, failures: 1, input: 412_000, output: 155_000, cached: 0, usd: 0.41, unpriced: 0 }],
    byTask: [{ task: 'news.assess', calls: 412, input: 1_980_000, output: 590_000, usd: 0.33, avg_ms: 9100 }, { task: 'news.write', calls: 64, input: 270_000, output: 104_000, usd: 0.28, avg_ms: 21000 }, { task: 'news.verify', calls: 32, input: 142_000, output: 51_000, usd: 0.13, avg_ms: 6000 }],
    groups: { classification: 0.33, generation: 0.28, verification: 0.13, briefing: 0 }, daily: series(30, (i) => ({ usd: i < 25 ? 0 : 0.12 + (i % 4) * 0.05, calls: i < 25 ? 0 : 30 + i, tokens: 0 })),
    perArticle: { articles: 64, avgUsd: 0.0049 }, assessPerStory: 0.0007, imageStorage: { images: 1, bytes: 420_000 } });
  if (part === 'prices') { if (!admin) return bad(403, 'forbidden'); prices = body; return ok({ ok: true }); }
  if (part === 'costs' && seg[2] === 'simulate') {
    const per = (m, i, o) => { const pr = prices[m]; return pr ? (i * pr.input + o * pr.output) / 1e6 : null; };
    const line = (label, model, calls, i, o) => { const u = per(model, i, o); return { label, model, calls: Math.round(calls), inputTokens: Math.round(calls * i), outputTokens: Math.round(calls * o), usd: u == null ? null : Math.round(u * calls * 100) / 100, basis: 'Demo: assumption', priced: u != null }; };
    const lines = [line('Assessment (batched)', body.assessModel, body.candidatesPerDay * body.assessedShare / settings.thresholds.assessBatch * 30.4, 6300, 5700), line('Article writing', body.writeModel, body.selectedPerDay * 30.4, 4500, 2200), line('Second review', body.verifyModel, body.selectedPerDay * body.verifyShare * 30.4, 3000, 600)];
    return ok({ llm: { lines, totalUsd: lines.every((l) => l.priced) ? Math.round(lines.reduce((a, l) => a + l.usd, 0) * 100) / 100 : null, unpriced: lines.filter((l) => !l.priced).map((l) => l.model) },
      crawling: { requestsPerMonth: Math.round(body.sources * body.crawlsPerDay * 30.4), note: 'HTTP requests to feeds and pages. No per-request fee.', estimatedGb: Math.round(body.sources * body.crawlsPerDay * 30.4 * 60_000 / 1e8) / 10 },
      images: { perMonth: Math.round(body.imagesPerDay * 30.4), storageMb: Math.round(body.imagesPerDay * 30.4 * 4.5) / 10, note: 'Approved images only. No image generation.' }, caveat: 'Demo: an illustration of the calculation, not a measurement.' });
  }
  return bad(404, 'not_found');
}
function nextSlot() {
  const t = new Date();
  for (let d = 0; d < 3; d++) for (const s of settings.slots.times) { const [h, m] = s.split(':').map(Number); const at = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate() + d, h, m)); if (at > t) return at.toISOString(); }
  return ahead(1);
}
