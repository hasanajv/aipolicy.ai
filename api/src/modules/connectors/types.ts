// The connector interface (M4.3; automation-architecture.md §3). A connector reads one registered source (src_sources)
// through the shared HTTP client and returns what it found: the documents it retrieved (stored by the runner, M4.4)
// and the items or rows in them. It writes nothing itself. Dataset-specific steps (candidates, normalisation,
// review) come after it and stay in their modules.
//
// A source is collected by CONFIGURATION where a generic connector fits: `src_sources.connector` names the method
// (rss, api_json, csv, xlsx, json, xml, html_page, html_listing, pdf, pdf_index, sitemap, search_api, manual) and
// `src_sources.connector_config` holds its settings, including the field mapping of tabular data (see generic.ts).
// Sources that need code (the Algorithm Register's per-source mappings, the Incident Map feeds with their keyword
// rules, the newsroom's sources) are served by dataset connectors that claim them with `appliesTo`.
import type { z } from 'zod';
import type { Db } from '../../db.js';
import type { Fetcher, HttpClient } from '../../core/http.js';
import type { Retrieval } from '../documents/store.js';
import type { TabularOptions } from '../documents/extract.js';

/** The families of the brief (§6): APIs, feeds, structured datasets, HTML pages, PDF documents, public search endpoints, manual submissions. */
export type ConnectorFamily = 'api' | 'feed' | 'dataset' | 'html' | 'pdf' | 'search' | 'manual';

/** The registry row as a connector sees it. */
export interface ConnectorSource {
  id: string; name: string; connector: string; connector_config: Record<string, any>;
  access: string; collection: string; enabled: boolean; trusted: boolean;
  licence: string | null; terms_note: string | null; raw_storage: string | null; robots_policy: string | null; rate_limit_per_min: number | null;
  auth_secret_name: string | null; frequency_hours: number | null;
  website: string | null; feed_url: string | null; api_url: string | null; data_url: string | null;
  datasets: string[]; institution: string | null; country: string | null; languages: string[];
  origin: string; legacy_table: string | null; legacy_id: string | null;
}

/** One retrieved document, as the runner stores it (modules/documents/store.ts). */
export interface FetchedDocument {
  url: string; retrieval: Retrieval; title?: string | null; tabular?: TabularOptions;
  /** What the document is to this source: the feed or listing itself, a dataset file, a linked item. */
  role: 'feed' | 'listing' | 'dataset' | 'response' | 'page' | 'item';
  /** Keep metadata and checksum only, never a copy, whatever the source's licence allows — with the reason (e.g. the
   *  response carries officials' contact details: owner decisions B6/B7 of 24 Nov 2026). */
  metadataOnly?: string;
}
/** One item or row the source lists. `fields` holds the mapped values (or the raw row when there is no mapping). */
export interface CollectedItem { url: string | null; title: string | null; published: string | null; summary?: string | null; key?: string | null; fields?: Record<string, unknown> }
export interface CollectionOutput { items: CollectedItem[]; documents: FetchedDocument[]; notes: string[]; rows_total?: number }

export interface ConnectorContext {
  db: Db; http: HttpClient; now: Date;
  /** The raw fetcher behind the client (tests inject one); only for connectors that call older helpers. */
  fetcher?: Fetcher;
  log(message: string): void;
  /** A key the caller resolved for this run (configuration centre, resolveSecret; never stored, never logged). */
  secret?: string;
  /** The ETag / Last-Modified of the latest stored version of an address, offered only when a copy of that version is
   *  stored (sha256), so a 304 answer can be read from the copy. Empty values otherwise. */
  conditional(url: string): Promise<{ etag: string | null; lastModified: string | null; sha256: string | null }>;
}

export interface Connector {
  /** Unique name, used in logs and on stored versions (doc_versions.connector holds the source's method). */
  id: string;
  label: string;
  family: ConnectorFamily;
  /** The src_sources.connector values this connector serves when no dataset connector claims the source. */
  methods: string[];
  /** A dataset connector: claims the sources it has code for (wins over the generic one of the same method). */
  appliesTo?(src: ConnectorSource): boolean;
  /** The shape of connector_config this connector reads (checked before collecting; unknown keys allowed). */
  configSchema?: z.ZodTypeAny;
  /** Tabular datasets: refuse a collection with fewer than half the rows of the last successful one (default true). */
  rowGuard?: boolean;
  collect(src: ConnectorSource, ctx: ConnectorContext): Promise<CollectionOutput>;
}
