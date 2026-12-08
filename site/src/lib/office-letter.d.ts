// Types for office-letter.js (plain JavaScript run in the reader's browser; also imported by api/test/office-lookup.test.ts).
export const PLACEHOLDERS: string[];
export function fillSentence(text: unknown, values?: Record<string, unknown> | null): string;
export function assembleLetter(template: any, lang: string, values?: Record<string, unknown> | null): { lang: string; official: boolean; text: string; sentences: { text: string; basis: string | null }[] } | null;
export function letterLanguages(template: any): { lang: string; official: boolean }[];
