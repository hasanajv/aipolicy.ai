// Method notes of the intelligence layer (Phase 5: M5.3–M5.6; docs/INTELLIGENCE.md). Wording approved by the owner on
// 24 Nov 2026 (approval pack A1.1): every public response of /v1/intelligence carries `wording: 'approved'` and these notes. The same texts are in
// site/src/content/hub/intelligence.json (`apiNotes`), the one file the owner approves in one sitting;
// test/intelligence.test.ts checks that the two copies are identical. Rules: CLAUDE.md (pre-launch tense, "jurisdictions in
// scope", no ranking, absence of records is not absence of activity, a change in coverage is not a change in prevalence).
export const WORDING = 'approved' as const;

export const NOTES = {
  what: 'Profiles, comparisons and counts over time, built only from records that have been checked against their sources and published in the aipolicy databases.',
  published_only: 'Only published records are counted. Records still being collected or reviewed, candidates and proposed links are never included.',
  absence: 'Absence of records is not absence of activity: where no records are published yet, there may well be laws, systems, cases, assessments or procurement that we have not yet collected or checked.',
  coverage_change: 'A change in these counts over time shows a change in what we have collected and published (our coverage), not a change in how common something is (its prevalence).',
  not_ranking: 'These figures describe what each database holds. They are not a ranking, a score or an index: jurisdictions, organisations and sectors are always listed by name, and counts from different databases are never added together.',
  confirmed_links_only: 'Related records are shown only where a person has confirmed the link between them. Links proposed by an automatic rule are not shown.',
  organisations: 'An organisation profile groups the published records that give the same name (ignoring capitals and accents) for the same kind of body in the same country. Unless the profile says it was reviewed, a person has not checked the grouping, and names that only look alike are never joined automatically.',
  roles: 'The role of an organisation (for example public body, developer, deployer, respondent) is the field of the record that names it, as the database records it. A supplier is not necessarily the developer of a model, and a procurement is not evidence that a system is in use.',
  sectors: 'Each database codes sectors in its own vocabulary. The table of correspondences shows which codes of each database are counted under each sector. Records without a sector, or coded "other" or "not stated", are not counted under any sector.',
  register_basis: 'Algorithm Register: a sector is counted where the source register states it or a person has confirmed it; the two are counted separately. A sector assigned only by a keyword rule from the entry\'s text is not counted until a person has checked it.',
  governance: 'Governance indicators: only indicators approved by a researcher, each shown on its own with its confirmed observation and source. There is no overall score.',
  bias_registry: 'Bias Registry: reports are never published individually. Counts appear only in aggregate, under the Registry\'s publication thresholds, and never over time or by sector here.',
  scope: 'Jurisdictions in scope: the countries, the European Union and international instruments. Being in scope does not mean that a jurisdiction is covered.',
} as const;

/** Plain-language names of the confirmed link types (obs_links.relation), read from the record that holds the link
 *  (`outgoing`) and from the record it points to (`incoming`). */
export const RELATION_LABELS: Record<string, { outgoing: string; incoming: string }> = {
  RELATES_TO: { outgoing: 'Related to', incoming: 'Related to' },
  ADDRESSED_BY: { outgoing: 'Addressed by', incoming: 'Addresses' },
  INVESTIGATES: { outgoing: 'Investigates', incoming: 'Investigated in' },
  APPLIES: { outgoing: 'Applies', incoming: 'Applied in' },
  HAS_ASSESSMENT: { outgoing: 'Has an impact assessment', incoming: 'Impact assessment of' },
  ASSESSES: { outgoing: 'Assesses', incoming: 'Assessed in' },
  EVALUATES: { outgoing: 'Evaluates', incoming: 'Evaluated in' },
  CONCERNS_STANDARD: { outgoing: 'Concerns the standard', incoming: 'Implementation evidence' },
  REFERENCED_IN_LAW: { outgoing: 'Referenced in the law', incoming: 'References' },
  HAS_LEGAL_BASIS: { outgoing: 'Legal basis', incoming: 'Provides the legal basis for' },
};
