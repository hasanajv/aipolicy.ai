// Types for office-search.js (plain JavaScript run in the reader's browser; also imported by api/test/office-lookup.test.ts).
export interface PreparedOffice { o: any; forms: { full: string; words: string[] }[]; abbr: string[]; extra: string[]; sort: string }
export function fold(s: unknown): string;
export function editDistance(a: string, b: string, max?: number): number;
export function prepare(o: any): PreparedOffice;
export function scoreEntry(p: PreparedOffice, query: string): number;
export function search(prepared: PreparedOffice[], query: string, opts?: { country?: string | null; limit?: number }): any[];
export const LEVEL_ORDER: string[];
export function browse(offices: any[]): { country: string; country_name: string; levels: { level: string; regions: { region: string; offices: any[] }[] }[] }[];
