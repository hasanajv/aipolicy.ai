// The evidence tracker reuses Research Publications (owner rule "do not repeat ourselves"): a curated key study is held as
// a Research Publications record through THAT record type's own path. Dataset modules never import each other (boundary
// rule R1), so the path is handed in by the datasets index (modules/datasets/index.ts) as this small port.
export interface HeldPublication {
  title: string; authors: string[]; affiliations: { name: string }[]; venue: string | null; publication_type: string; published_on: string | null; doi: string | null;
  arxiv_id: string | null; openalex_id: string | null; landing_url: string | null; abstract: string | null; abstract_licence: string | null; abstract_source_url: string | null;
  source_categories: string[]; open_access: string; language: string | null;
}
export interface PublicationPort {
  /** One OpenAlex work → the fields Research Publications keeps (as published). */
  fromOpenAlex(work: unknown, query: string): HeldPublication | null;
  /** Research Publications' own candidate path (its topic rules decide; an existing record is never duplicated). */
  hold(db: unknown, sourceId: string, items: HeldPublication[], stats: Record<string, unknown>): Promise<void>;
}
let port: PublicationPort | null = null;
export const setPublicationPort = (p: PublicationPort) => { port = p; };
export function publicationPort(): PublicationPort {
  if (!port) throw new Error('the Research Publications port is not set (import modules/datasets/index.ts)');
  return port;
}
