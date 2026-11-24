// Demo backend for Settings → Public API (M8.4) and dataset snapshots (M8.5). Sample data only; nothing is sent anywhere.
const keys = [];
const snapshots = [];
const day = () => new Date().toISOString().slice(0, 10);
const rnd = (n) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'[b % 64]).join('');
const sampleUsage = () => {
  const ep = [['GET', '/v1/datasets', 412], ['GET', '/v1/enforcement/records', 233], ['GET', '/v1/search', 198], ['GET', '/v1/openapi.json', 41], ['GET', '/v1/incidents/dictionary.json', 12]];
  const by_endpoint = ep.map(([method, route, requests]) => ({ method, route, requests, client_errors: Math.round(requests / 40), rate_limited: 0, server_errors: 0, days_used: 7 }));
  const total = by_endpoint.reduce((s, e) => s + e.requests, 0);
  return { days: 30, key: null, totals: { requests: total, client_errors: 21, rate_limited: 0, server_errors: 0 },
    by_day: [{ day: day(), requests: total, client_errors: 21, rate_limited: 0, server_errors: 0 }], by_endpoint,
    by_key: [{ key_id: null, name: null, prefix: null, anonymous: true, requests: total, client_errors: 21, rate_limited: 0, server_errors: 0 }],
    by_day_endpoint: by_endpoint.map((e) => ({ day: day(), ...e })), privacy: 'Sample figures (demo). Counts per day, method, route pattern and API key only. No IP address, user agent, reader account or query is stored.' };
};

export function apiDemo({ method, p, seg, body, me, can, ok, bad, log }) {
  if (seg[0] === 'api-access') {
    if (!can('config')) return bad(403, 'not_allowed');
    if (p === '/api-access/overview') return ok({ openapi: { url: '/v1/openapi.json', version: '1.0.0', paths: 177, operations: 177, not_described: ['Site forms (sample).'] }, header: 'X-API-Key',
      rules: ['Anonymous access needs no key and is unchanged; a key is optional.', 'A key is shown once, when it is issued. Only its hash is stored.'] });
    if (p === '/api-access/keys' && method === 'GET') return ok({ items: keys });
    if (p === '/api-access/keys' && method === 'POST') {
      if (!body?.name) return bad(400, 'invalid');
      const key = `aip_${rnd(43)}`;
      const item = { id: crypto.randomUUID(), name: body.name, holder: body.holder ?? null, purpose: body.purpose ?? null, prefix: key.slice(0, 12), status: 'active', requests_per_minute: body.requests_per_minute ?? 600,
        route_limit_multiplier: body.route_limit_multiplier ?? 10, expires_at: body.expires_at ?? null, created_at: new Date().toISOString(), created_by: me.name, revoked_at: null, revoked_by: null, revoke_reason: null, last_used_at: null, requests_30d: 0, requests_total: 0 };
      keys.unshift(item); log(`issued API key ${item.prefix}`);
      return ok({ key, item });
    }
    const k = keys.find((x) => x.id === seg[2]);
    if (seg[1] === 'keys' && !k) return bad(404, 'not_found');
    if (seg[3] === 'limits') { Object.assign(k, { requests_per_minute: body.requests_per_minute ?? k.requests_per_minute, route_limit_multiplier: body.route_limit_multiplier ?? k.route_limit_multiplier }); return ok({ item: k }); }
    if (seg[3] === 'revoke') { Object.assign(k, { status: 'revoked', revoked_at: new Date().toISOString(), revoked_by: me.name, revoke_reason: body?.reason ?? null }); log(`revoked API key ${k.prefix}`); return ok({ item: k }); }
    if (seg[1] === 'usage') return ok(sampleUsage());
    return bad(404, 'not_found');
  }
  if (seg[0] === 'datasets' && seg[1] === 'snapshots') {
    if (!can('datasets')) return bad(403, 'not_allowed');
    const datasets = [{ id: 'incident-map', name: 'AI Incident Map' }, { id: 'algorithm-register', name: 'Global Algorithm Register' }];
    if (method === 'GET') return ok({ datasets, items: snapshots });
    const d = datasets.find((x) => x.id === body?.dataset);
    if (!d) return bad(404, 'not_found');
    const n = snapshots.filter((s) => s.dataset === d.id).length;
    const s = { dataset: d.id, version: n ? `${day()}.${n + 1}` : day(), created_at: new Date().toISOString(), data_as_of: day(), row_counts: { records: 0 }, checksum: `sha256:${'0'.repeat(64)}`, files: [], dictionary_version: 'sha256:demo', created_by: me.name };
    snapshots.unshift(s);
    return ok({ snapshot: s, created: true });
  }
  // Readers & API → Reader accounts: invented sample counts (no reader exists in the demo; counts only, as in the API).
  if (seg[0] === 'readers' && method === 'GET') {
    if (!can('audience')) return bad(403, 'not_allowed');
    const now = new Date(), wk = (i) => { const d = new Date(now); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7) - 7 * i); return d.toISOString().slice(0, 10); };
    return ok({
      accounts: { open: 134, closed: 3, with_email: 121, with_phone: 19, with_both: 6, new_30d: 22, signed_in_30d: 71, first_at: new Date(Date.now() - 80 * 864e5).toISOString(), signed_in_now: 48 },
      weeks: [4, 6, 9, 7, 12, 10, 14, 11, 13, 16, 18, 14].map((n, i) => ({ week: wk(11 - i), n })),
      updates: { frequency: [{ k: 'weekly', n: 98 }, { k: 'off', n: 24 }, { k: 'daily', n: 12 }], sent_30d: 412, readers_sent_30d: 104 },
      follows: { readers: 88, countries: [{ k: 'EU', n: 41 }, { k: 'UK', n: 27 }, { k: 'US', n: 24 }, { k: 'CH', n: 13 }], topics: [{ k: 'enforcement', n: 32 }, { k: 'legislation', n: 29 }, { k: 'guidance', n: 11 }] },
      saved: [{ k: 'record', n: 210 }, { k: 'news', n: 96 }, { k: 'research', n: 17 }],
      downloads: { days: 30, total: 258, readers: 121, rows: [{ database: 'intel', format: 'csv', n: 88, readers: 52 }, { database: 'algorithms', format: 'xlsx', n: 63, readers: 47 }, { database: 'incidents', format: 'xlsx', n: 35, readers: 30 }, { database: 'enforcement', format: 'r', n: 9, readers: 6 }] },
      research_assistant: { saved_sessions: 0, readers: 0 },
      privacy: 'Sample figures (demo). In the real panel: counts only; addresses and phone numbers are stored encrypted and are never shown here.',
    });
  }
  return null;
}
