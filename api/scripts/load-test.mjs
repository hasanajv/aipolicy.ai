#!/usr/bin/env node
// M8.10 — a small, reproducible load test of the public API and search (docs/OPERATIONS.md §7.3; 2.0 paths: §9.8). No external service,
// no dependency: Node's own fetch against a running API, normally a LOCAL copy (never production without the owner's
// go-ahead: it sends thousands of requests).
//
//   node scripts/load-test.mjs [--base http://127.0.0.1:8787] [--concurrency 8] [--duration 30] [--out results.json]
//                              [--paths a,b,c] [--warmup 3]
//
// Every virtual user loops over the path list in its own order for `duration` seconds and records each request's
// status and time. Rate limits apply per client: run the API with TRUST_PROXY=1 on the local copy and each virtual user
// sends its own made-up X-Forwarded-For address (10.x.x.x), so the limits are tested per user as on the real site;
// 429 answers are counted separately, not as errors. Output: per path the number of requests, errors, 429s,
// p50/p95/p99/max in milliseconds, and the overall requests per second.
const args = Object.fromEntries(process.argv.slice(2).reduce((a, v, i, all) => (v.startsWith('--') ? [...a, [v.slice(2), all[i + 1]?.startsWith('--') ? 'true' : all[i + 1]]] : a), []));
const base = (args.base ?? process.env.LOAD_BASE ?? 'http://127.0.0.1:8787').replace(/\/$/, '');
const concurrency = Number(args.concurrency ?? 8);
const duration = Number(args.duration ?? 30);
const warmup = Number(args.warmup ?? 3);

// Public list, detail, filter, export-free reads and search. Detail ids are taken from the first list answers.
const DEFAULT_PATHS = [
  '/v1/datasets', '/v1/coverage', '/v1/sources',
  '/v1/intel/records', '/v1/intel/records?country=DE', '/v1/intel/countries', '/v1/intel/overview',
  '/v1/algorithms/systems', '/v1/algorithms/systems?country=NL', '/v1/algorithms/systems?q=police', '/v1/algorithms/systems?q=education', '/v1/algorithms/dashboard', '/v1/algorithms/map',
  '/v1/incidents/cases', '/v1/incidents/dashboard', '/v1/incidents/map',
  '/v1/enforcement/records', '/v1/impact-assessments/records', '/v1/evaluations/records', '/v1/standards-implementation/records', '/v1/accountability/records',
  '/v1/search?q=data%20protection', '/v1/search?q=facial%20recognition', '/v1/search?q=germany', '/v1/search?q=transparancy', '/v1/search?q=algorithm&country=NL', '/v1/search/suggest?q=data',
  // aipolicy 2.0 (WP7.2): the Observatories, Analysis, Knowledge Engine and News & Publications arms.
  '/v1/observatories', '/v1/observatories/ai-safety', '/v1/observatories/ai-safety/records', '/v1/observatories/frontier-ai/records',
  '/v1/analysis/meta', '/v1/analysis/signals', '/v1/analysis/early-warning', '/v1/analysis/benchmark', '/v1/analysis/trends', '/v1/analysis/policy-technology-gap',
  '/v1/records/meta', '/v1/graph/entities',
  '/v1/news/front', '/v1/news/all', '/v1/news/briefings',
];
const DETAILS = [['/v1/intel/records', '/v1/intel/records/'], ['/v1/algorithms/systems', '/v1/algorithms/systems/'], ['/v1/incidents/cases', '/v1/incidents/cases/'], ['/v1/enforcement/records', '/v1/enforcement/records/']];

const ip = () => `10.${(Math.random() * 255) | 0}.${(Math.random() * 255) | 0}.${(Math.random() * 255) | 0}`;
const get = async (path, xff) => {
  const t = performance.now();
  try {
    const r = await fetch(base + path, { headers: { 'x-forwarded-for': xff, accept: 'application/json' } });
    await r.arrayBuffer();
    return { status: r.status, ms: performance.now() - t };
  } catch { return { status: 0, ms: performance.now() - t }; }
};

async function main() {
  const health = await get('/v1/health', ip());
  if (health.status !== 200) { console.error(`The API at ${base} does not answer /v1/health (status ${health.status}). Start it first (docs/OPERATIONS.md §5).`); process.exit(1); }
  let paths = args.paths ? args.paths.split(',') : [...DEFAULT_PATHS];
  if (!args.paths) for (const [list, prefix] of DETAILS) {
    try {
      const j = await (await fetch(base + list, { headers: { 'x-forwarded-for': ip() } })).json();
      const first = (j.items ?? j.records ?? j.cases ?? j.systems ?? [])[0];
      if (first?.id) paths.push(prefix + encodeURIComponent(first.id));
    } catch { /* that list is not available on this copy */ }
  }
  for (let i = 0; i < warmup; i++) for (const p of paths) await get(p, ip());

  const stats = new Map(paths.map((p) => [p, { times: [], errors: 0, limited: 0 }]));
  const end = Date.now() + duration * 1000;
  let total = 0;
  const user = async () => {
    const xff = ip();
    const order = [...paths].sort(() => Math.random() - 0.5);
    for (let i = 0; Date.now() < end; i++) {
      const p = order[i % order.length];
      const r = await get(p, xff);
      const s = stats.get(p);
      total++;
      if (r.status === 429) s.limited++;
      else if (r.status === 0 || r.status >= 500) s.errors++;
      else s.times.push(r.ms);
    }
  };
  const t0 = performance.now();
  await Promise.all(Array.from({ length: concurrency }, user));
  const secs = (performance.now() - t0) / 1000;

  const pct = (a, q) => (a.length ? a[Math.min(a.length - 1, Math.floor(q * a.length))] : null);
  const rows = [...stats.entries()].map(([path, s]) => {
    const a = s.times.sort((x, y) => x - y);
    const r = (v) => (v == null ? null : Math.round(v * 10) / 10);
    return { path, n: a.length, errors: s.errors, rate_limited: s.limited, p50: r(pct(a, 0.5)), p95: r(pct(a, 0.95)), p99: r(pct(a, 0.99)), max: r(a.at(-1)) };
  });
  const all = rows.flatMap((r) => stats.get(r.path).times).sort((x, y) => x - y);
  const summary = { base, concurrency, duration_s: duration, requests: total, rps: Math.round((total / secs) * 10) / 10,
    errors: rows.reduce((n, r) => n + r.errors, 0), rate_limited: rows.reduce((n, r) => n + r.rate_limited, 0),
    p50: Math.round(pct(all, 0.5) * 10) / 10, p95: Math.round(pct(all, 0.95) * 10) / 10, p99: Math.round(pct(all, 0.99) * 10) / 10, at: new Date().toISOString() };
  console.log(`Load test: ${base}, ${concurrency} virtual users, ${duration} s`);
  console.log('path'.padEnd(52) + 'n'.padStart(7) + 'err'.padStart(5) + '429'.padStart(5) + 'p50'.padStart(9) + 'p95'.padStart(9) + 'p99'.padStart(9) + 'max'.padStart(9));
  for (const r of rows) console.log(r.path.slice(0, 51).padEnd(52) + String(r.n).padStart(7) + String(r.errors).padStart(5) + String(r.rate_limited).padStart(5) + String(r.p50).padStart(9) + String(r.p95).padStart(9) + String(r.p99).padStart(9) + String(r.max).padStart(9));
  console.log(`Total ${summary.requests} requests, ${summary.rps} req/s, errors ${summary.errors}, rate-limited ${summary.rate_limited}; p50 ${summary.p50} ms, p95 ${summary.p95} ms, p99 ${summary.p99} ms.`);
  if (args.out) (await import('node:fs')).writeFileSync(args.out, JSON.stringify({ summary, rows }, null, 1));
  process.exit(summary.errors ? 1 : 0);
}
main();
