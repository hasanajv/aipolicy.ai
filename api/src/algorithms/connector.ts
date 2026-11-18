// The Algorithm Register's adapters as connectors (M4.3). The adapters (adapters/*) stay where they are and keep their
// per-source mapping code; this wraps each of them in the platform's Connector interface so a register source can be
// collected by the shared runner (modules/connectors/registry.ts): its official files fetched through the shared
// client, stored as documents (M4.4), its rows returned as items. Writing the register itself (new / changed /
// withdrawn entries, the half-rows and re-keying guards, snapshots) remains the monthly refresh (refresh.ts), which
// calls the same adapters: nothing about the register's data changes through this connector.
import type { Connector, ConnectorSource, FetchedDocument } from '../modules/connectors/types.js';
import type { HttpResult } from '../core/http.js';
import { ADAPTERS } from './adapters/index.js';
import type { Adapter } from './adapters/types.js';
import { contextFromClient } from './http.js';

export const adapterFor = (sourceId: string | null | undefined): Adapter | null => (sourceId ? Object.values(ADAPTERS).find((a) => a.sources.includes(sourceId)) ?? null : null);

export const registerAdapterConnector: Connector = {
  id: 'register-adapter', label: 'Algorithm Register adapter (official open-data file or API with a per-source mapping)', family: 'dataset', methods: [],
  appliesTo: (s: ConnectorSource) => s.legacy_table === 'algo_sources' && !!adapterFor(s.legacy_id),
  async collect(src, ctx) {
    const adapter = adapterFor(src.legacy_id)!;
    // Every response the adapter reads is kept with its HTTP metadata, so the files it archives are stored as documents.
    const seen = new Map<string, HttpResult>();
    const inner = contextFromClient(ctx.http, { now: ctx.now, log: ctx.log });
    const r = await adapter.run({ ...inner, get: async (url, o) => { const g = await inner.get(url, o); if (g.result) { seen.set(g.url, g.result); seen.set(url, g.result); } return g; } });
    const rows = r.rows[src.legacy_id!] ?? [];
    const documents: FetchedDocument[] = [];
    for (const f of r.raw) {
      const res = seen.get(f.url);
      if (!res) continue;   // a file the adapter assembled itself (not a retrieval): nothing to store as a document
      documents.push({ url: f.url, role: 'dataset', retrieval: { ...res, body: f.data } });
    }
    const str = (v: unknown) => (v == null || v === '' ? null : String(v));
    return {
      rows_total: rows.length, documents, notes: [...(r.notes ?? []), `adapter ${adapter.name}`],
      items: rows.map((row) => ({ url: str(row.entry_url), title: str(row.name ?? row.title), published: str(row.source_updated), key: str(row.source_record_id ?? row.id), fields: row })),
    };
  },
};
