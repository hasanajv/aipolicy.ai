// Licences an engineer checked for sources that are registered from a connector table (newsroom and Hub rows of
// news_sources), not defined in code. Before this list their licence lived only in an observatory module's notes
// (modules/datasets/accountability/sources.ts INSTITUTION_PAGES) and in the docs, so src_sources.licence stayed empty and
// the short-quotation limit treated the source as restricted (modules/observatory/licence.ts).
//
// Rules (docs/SOURCE-REGISTRY.md §11):
//   * Only what a module or doc states was checked, word for word as recorded there. Never a guess: a source whose page
//     states no licence is listed with `licence: null` (the check date is kept, the licence stays empty = restricted);
//     a source nobody checked is not listed.
//   * The sync (sync.ts, step 3) writes the licence, the date and `licence_basis = 'code: checked-licences.ts'` when the
//     registry has no licence yet or still holds the value this list wrote earlier. A licence a person set in the registry
//     (`licence_basis = 'person'`) or that came from elsewhere is never overwritten.
//   * Algorithm Register sources are not listed: their licence is owned by algo_sources (the Register snapshot).
// test/sources.test.ts checks this list against INSTITUTION_PAGES.
export interface CheckedLicence {
  /** src_sources.id */
  id: string;
  /** As recorded by the check; null = the page states no licence. */
  licence: string | null;
  /** The date the statement was read on the publisher's site. */
  checked_on: string;
  /** Where the check is recorded. */
  ref: string;
}

const ACC = 'modules/datasets/accountability/sources.ts INSTITUTION_PAGES; docs/ACCOUNTABILITY-REMEDY.md §3';
export const CHECKED_LICENCES: CheckedLicence[] = [
  { id: 'uk-ico', licence: 'OGL-UK-3.0', checked_on: '2026-11-23', ref: `${ACC} (ico.org.uk footer: Open Government Licence v3.0)` },
  { id: 'fr-cnil', licence: 'CC-BY-ND-4.0-FR (texts)', checked_on: '2026-11-23', ref: `${ACC} (CNIL legal notice)` },
  { id: 'de-bfdi', licence: '© BfDI (not stated)', checked_on: '2026-11-23', ref: ACC },
  { id: 'ke-odpc', licence: 'all rights reserved', checked_on: '2026-11-23', ref: ACC },
  { id: 'it-garante', licence: null, checked_on: '2026-11-23', ref: `${ACC} (no licence stated on the page)` },
];

export const CHECKED_BASIS = 'code: checked-licences.ts';
