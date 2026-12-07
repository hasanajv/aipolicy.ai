# AI Remedy Database: research batch 1 (7 Dec 2026)

Files: PLAN.md, existing.tsv (28 mechanism records, 75 enforcement records, 183 Incident Map cases, used for the duplicate check and for "related_cases"), batch-1.jsonl (8 records), leads.jsonl (19 lines: 17 leads, 2 read and excluded).

## Counts
- Records: 8. Netherlands 2, Australia 1, Sweden 1, United States 3, United Kingdom 1.
- By block: exceptions first 3 (Robodebt payments expected in the next 60 days; DUO compensation and DUO repayments, both still running); 2025 2 (Sweden withdrawal, FTC DoNotPay); 2024 1 (ICO Serco); 2023 2 (FTC Rite Aid, EEOC iTutorGroup).
- By kind of outcome: compensation or refund 4, reversal of decisions 1, withdrawal of a system 1, orders that change practice or delete data 3 (some records have more than one).
- Held for the owner (held_reason set): 0. No record names a private individual. One record (Robodebt) should be marked uncertain by the checker if the court's judgment cannot be opened: see its notes.
- With money or a legal outcome (checker re-opens 100%): all 8.
- Duplicates: none. No outcome record existed before; every record points to its published Incident Map or enforcement case in "related_cases".

## Record shape (for the importer and the checker)
- The spec (docs/ACCOUNTABILITY-REMEDY.md) describes routes to a remedy, not outcomes, and the importer sends "remedy" lines into the same table. Each outcome is therefore written with the spec's field names (mechanism_type, institution_*, legal_basis_*, practical_*, remedies_*, remedy_types, use_*, status_as_of, and the nine stated / not stated answers) plus extra keys the table does not have: record_kind "remedy_outcome", outcome_kind, outcome_date, outcome_status, amount, currency, people_covered, related_cases.
- This needs a decision before import: either the table gets outcome columns, or outcomes are shown from these extra keys. Imported as they are, the records would look like mechanisms and the amounts would be lost. mechanism_type was assigned by the research helper (type_basis "keyword_rule", the closest honest value); legal basis is "not checked" except where the decision names it.
- practical_status is "observed_in_use" with the source that shows the outcome; for the FTC Rite Aid record the source only announces a proposed order, so the checker should confirm entry of the order or lower this value.

## Blocks
- Exceptions first: partly done (3 records). Not reached: Dutch childcare benefits recovery figures, Australian Targeted Compliance Framework compensation, Michigan MiDAS, open class settlements (Clearview, Workday, Character.AI).
- Sep-Dec 2026: NOT finished. Read in full: FTC refunds list (76 programmes, January 2025 to December 2026: one with "AI" in its name, read and excluded), FTC artificial-intelligence case list (nothing newer than January 2026 on the page). Searches for the period (class settlements, state attorneys general, EEOC, ombuds and tribunals, facial recognition settlements) returned nothing dated Sep-Dec 2026 other than the Robodebt payments and the excluded Cleo AI refunds. Not read: data protection authorities' own listings, court databases, ombuds listings.
- Rest of 2026 and 2025, earlier years: not started as blocks. Five records from 2023-2025 were found on the way and written up; those years are not covered.

## Complete back to
- None yet. The newest block (Sep-Dec 2026) is still open, so "over time" charts must not use this batch to show a trend.

## Next round (in this order)
1. Close the exceptions and Sep-Dec 2026: Robodebt (court judgment, start of payments), Targeted Compliance Framework compensation, Dutch childcare benefits figures, DUO progress report (Stand van de Uitvoering OCW), NGL payments, then the authorities' own listings.
2. Walk the pool in existing.tsv: 47 Incident Map cases whose outcome text names a remedy, and the 75 enforcement records, each against its primary source (about 60 to 90 outcome records expected).
3. Jan-Aug 2026, then 2025, then one year at a time back to 2016. Leads are in leads.jsonl.

## Limits the checker should know
- Pages were read through the session's page-reading tool, which returns extracts; quotes are the passages it returned as verbatim, and other figures are its report of the page. Two documents were read as full text (PDF): the Dutch letter to parliament (Kamerstuk 24 724, nr. 250) and the Swedish IMY decision.
- Non-English quotes (Dutch, Swedish) are kept in the original; English is in "translation", marked "translation: aipolicy".
- Our titles and summaries were checked against the dataset's rule on advice wording (no "you", no "will receive", no "is entitled").

## Could not be reached or read (added to ../BLOCKED.md; not worked around)
- www.servicesaustralia.gov.au, www.dewr.gov.au, ministers.ag.gov.au: HTTP 503. www.judgments.fedcourt.gov.au: HTTP 403. www.mass.gov: HTTP 403. decisions.civilresolutionbc.ca: HTTP 403. www.ombudsman.gov.au: already listed, not retried.
- Not blocks: herstel.toeslagen.nl/cijfers/ and a guessed FTC address (404); robodebtclassaction.com.au is a parked domain, not an official site.
