import type { HttpResult } from '../../core/http.js';
/** One downloaded file, kept exactly as retrieved (archived under the Hub storage volume). */
export interface RawFile { name: string; url: string; data: Buffer; contentType?: string | null }
export interface AdapterResult {
  /** Rows per source id, mapped to the row schema. A source id missing from the map was not refreshed. */
  rows: Record<string, Record<string, unknown>[]>;
  raw: RawFile[];
  /** The source's own count of entries, where it states one. */
  entriesInSource?: Record<string, number>;
  notes?: string[];
}
export interface AdapterContext {
  /** Polite GET: identifying User-Agent, robots.txt honoured, a pause between requests to the same host. */
  get(url: string, o?: { accept?: string; maxBytes?: number }): Promise<{ status: number; data: Buffer; contentType: string | null; url: string; /** the shared client's full result (HTTP metadata), when available */ result?: HttpResult }>;
  now: Date;
  log(message: string): void;
}
export interface Adapter {
  /** A short name for logs. */
  name: string;
  /** The source ids this adapter fills (one download can feed two sources). */
  sources: string[];
  /**
   * The source gives its entries new ids with every edition (a yearly list with the year in the id). The refresh then
   * recognises an entry by its public body and name, so it keeps its register id instead of being withdrawn and added anew.
   */
  rekeys?: boolean;
  run(ctx: AdapterContext): Promise<AdapterResult>;
}
