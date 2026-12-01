// The text a quote is checked against (docs/OBSERVATORIES.md §31). A quote kept with an item must appear WORD FOR WORD in
// this text of the page we fetched: markup removed, entities decoded, whitespace collapsed (pageText, the conference rule);
// a Hugging Face model card (README.md) is Markdown, so its link, emphasis and heading marks are removed first. Written
// rules; nothing is rewritten.
import { pageText } from '../datasets/observatory-developments/conferences.js';

/** A model card in Markdown → its readable text (front matter, images and Markdown marks removed; link texts kept). */
export function readmeText(md: string): string {
  const body = md.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, '');
  return pageText(body
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/(\*\*|__|`)/g, '')
    .replace(/^\s{0,3}#{1,6}\s+/gm, '')
    .replace(/^\s*[-*+]\s+/gm, '')
    .replace(/^\s*>\s?/gm, '')
    .replace(/\|/g, ' '));
}

/** The text of a fetched source: a model card (Markdown) or a web page (HTML). */
export const sourceText = (body: string, kind: 'page' | 'readme') => (kind === 'readme' ? readmeText(body) : pageText(body));

/** Is the quote in the source, word for word (after the same normalisation of whitespace)? */
export const quoteFound = (text: string, quote: string) => text.includes(quote.replace(/\s+/g, ' ').trim());
