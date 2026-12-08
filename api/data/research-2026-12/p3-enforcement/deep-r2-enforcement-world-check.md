# AI Enforcement & Litigation Tracker: independent check of research round 2, Americas / Asia-Pacific / rest (8 Dec 2026)

**Gate: PASSED.** 0 of 25 records failed (0%; the limit is 5%). The batch is not held as a whole.

Checked by: independent check (Fable), not the researcher. File checked and rewritten in place: deep-r2-enforcement-world.jsonl (25 records in, 25 out; none dropped). Every record carries a "check" object. No sampling: the source of every record was requested again; "not_sampled" is not used.

## Counts
- Records: 25. Re-opened and confirmed against the source: 22. Source could not be re-opened: 3 (all Australia eSafety).
- Passed: 19 (records 1-7, 11-20, 24, 25). These are publishable under decision Q with the "not yet reviewed by a person" label.
- Uncertain (held, not published; each has a held_reason): 6 (records 8, 9, 10, 21, 22, 23).
- Failed: 0.
- Records with a field corrected or completed from the source: 11 (records 1, 4, 6, 8, 9, 10, 12, 16, 18, 20, 25).
- Private individuals named in any record: none. Sources of records 8, 9, 10 and 19 name private individuals; the records and their quotes do not.
- Duplicates of published or earlier records (batch 1, round-2 Europe file, published data): none.

## Held, and why
| # | Record | Reason |
|---|---|---|
| 8 | FTC v. Click Profit | Not in scope, or not clearly so: a business-opportunity fraud where the AI claim is one of several false marketing claims (no AI tag on the FTC release). Also, entry of the three proposed orders by the court is not confirmed (FTC case page: "Pending"). |
| 9 | FTC v. Ascend Ecom | Content confirmed and completed, but entry of the proposed order by the court is not confirmed (FTC case page: "Pending"). Same rule as batch 1, record 9 (Air AI). |
| 10 | FTC v. FBA Machine | As record 9. |
| 21 | eSafety formal warning, "nudify" operator | www.esafety.gov.au could not be re-opened (HTTP/2 stream error; HTTP 503 on a second route). Nothing confirmed. |
| 22 | eSafety Direction to Comply | As record 21. |
| 23 | eSafety notices to four AI companion providers | As record 21. |

## Corrections made (the source clearly showed the right value)
- 1 (FTC pricing inquiry): case_reference added, FTC Matter No. P246202 (special order PDF, now opened).
- 4 (Rytr set aside): case_reference added, Docket No. C-4806 (order PDF, now opened).
- 6 (accessiBe): opened_on "2025-01" changed to 2025-01-03.
- 8 (Click Profit): opened_on 2025-03-18; three further rules added to legal_frameworks; civil action number added; note that there are three proposed orders.
- 9 (Ascend Ecom): court (C.D. Cal.), total judgment USD 25 million (partly suspended), complaint date 25 Sep 2024 and case numbers added; the researcher had read only the first part of the release.
- 10 (FBA Machine): court (D.N.J.), total judgment USD 15.7 million (partly suspended), complaint date 3 Jun 2024 and case numbers added; same reason.
- 12 (Meta AI glasses): respondent_name "Meta Platforms, Inc." changed to "Meta"; the release does not give the legal entity.
- 16 (Virginia v. SpaceX): four defendants, Virginia Consumer Protection Act, e-filing number CL26006135-00 and relief sought completed from the complaint PDF (now opened).
- 18 (Florida v. OpenAI): the court is named in the release (Tenth Judicial Circuit of Florida); the record said it was not. legal_frameworks now shows the release's actual wording ("unfair and defective trade practices"); remedy sought added.
- 20 (Canada, OpenAI findings): opened_on added (May 2023, full report of findings).
- 25 (Korea, Worldcoin): the total was checked against the Korean original's title (KRW 1.104 billion): sanction_amount 1,104,000,000 is right and the English title's "1.14 billion" is wrong. Korean source added with a marked translation; one quote corrected to the page's spelling.

## Scope
- Records 1 and 3 are FTC Section 6(b) information orders, not enforcement cases. They were kept because the dataset plan lists pending 6(b) matters and each record says plainly that nothing is alleged or found. If the owner prefers to exclude studies, these two are the ones to remove.
- Records 9 and 10 are "AI claim" fraud cases; kept in scope because the FTC itself brought them as part of its action on deceptive AI claims. Record 8 did not meet that test.
- Record 19 is a criminal investigation (action type "other"); the AI system is central. Kept.

## Sources: official and primary?
- All sources are the authorities' own pages or filings (FTC, attorneys general of Texas, New York, California, Virginia, Arizona and Florida, OPC Canada, eSafety, PIPC). No tracker or news site is cited.
- Records 11, 16, 17 and 18 rest on the plaintiff's own release or filing: a correct source for an allegation, not for an outcome. All are marked alleged and unproven; none gives the respondent's position because none was published in the sources.
- The chief executive of OpenAI is a named defendant in records 11 and 18. He is a public figure named by the official source; fields give him by role, and three verbatim quotes keep his name as printed.
- The FTC release in record 1 really does say "superintelligence algorithms", and the order defines "Super Intelligence"; the quote is the source's own wording.

## Could not be read
- www.esafety.gov.au: all six release addresses (HTTP/2 stream error; HTTP 503).
- www.ftc.gov: HTTP 404/403 on direct requests; all pages were read through a second fetch route. Quotes added by the checker to records 8, 9 and 10 were read that way.
- www.myfloridalegal.com: the stamped complaint and the injunction motion (PDFs) returned HTTP 403; the two releases opened.
- FTC "nudify" warning-letter template PDF: page opened, PDF text not read.
- OPC full report of findings: first 100,000 characters read, plus searches of the saved text.

## For the next round
- Records 8, 9, 10: read the court's own record to confirm entry of the stipulated orders; decide whether record 8 belongs in this dataset.
- Records 21, 22, 23: re-open the eSafety releases and confirm every field.
- Record 18: open the stamped complaint for the case number and statute. Record 17: open the Arizona complaint.
- Record 15: confirm court approval of the LivCor settlement.
