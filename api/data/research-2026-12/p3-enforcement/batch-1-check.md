# AI Enforcement & Litigation Tracker: independent check of batch 1 (7 Dec 2026)

**Gate: PASSED.** 0 of 9 checked records failed (0%; the limit is 10%). The batch is not held as a whole.

Checked by: independent check (Fable), not the researcher. File checked and rewritten in place: batch-1.jsonl (9 records in, 9 records out; none dropped). Every record now carries a "check" object.

## Counts
- Records: 9. All 9 state money or a legal outcome, so all 9 were re-opened (100%). No "rest" group was left, so the every-5th sample did not apply and no record is "not_sampled".
- Passed: 5 (records 1, 4, 5, 6, 7).
- Uncertain (held, never published): 4 (records 2, 3, 8, 9).
- Failed: 0.
- Records with a field corrected from the source: 3 (records 4, 7, 8).
- Publishable under decision P (passed and no held_reason): 4 (records 4, 5, 6, 7).
- Held for the owner: 5 (records 1, 2, 3, 8, 9).

## Per record
| # | Record | Check | Held | What the check found |
|---|---|---|---|---|
| 1 | Oregon v. Grok companies (complaint) | passed | yes (researcher's hold) | Release and full complaint text match every field. Complaint signed 22 Nov 2026; release 23 Nov 2026. |
| 2 | California v. OpenAI (complaint) | uncertain | yes | oag.ca.gov returned HTTP 500 on four tries; no field could be confirmed. |
| 3 | Character.AI bankruptcy: states' notice and objection | uncertain | yes | Both releases match, but court, case number, lead state, two legal-framework entries and the auction result are not confirmed. |
| 4 | FTC final orders: Cox Media Group, MindSift, 1010 Digital Works | passed | no | USD 880,000 + 25,000 + 25,000 = 930,000, 2-0 vote, 27 Aug 2026 confirmed. Corrected the legal basis to Section 5 of the FTC Act. |
| 5 | Garante v. R.T.I. (reprimand and ban, no fine) | passed | no | Decision and press release match, including the pending court challenge. |
| 6 | Garante v. Character Technologies (EUR 158,000) | passed | no | Fine, articles, 120 days, appeal terms confirmed in the operative part. |
| 7 | Canada OPC findings on X Corp. and xAI | passed | no | Confirmed. Corrected: subsection 11(2) is how the complaints were opened, not a contravention. |
| 8 | Brazil ANPD preventive measure on Grok | uncertain | yes | Measure confirmed on the ANPD's own page (added as a source). Opening date removed (it came from a search result). Current status not confirmed. |
| 9 | FTC v. Air AI (proposed settlement) | uncertain | yes | Release matches, but the FTC case page still says "Pending": court entry of the order is not confirmed. |

## Corrections made (source clearly showed the right value)
- Record 4: legal_frameworks "FTC Act (section not cited in the release)" changed to "FTC Act, Section 5 (cited in the FTC release of 21 May 2026)"; the May release, which the researcher had listed but not opened, was opened.
- Record 7: legal_frameworks entry for PIPEDA subsection 11(2) now says it is the basis for the Commissioner-initiated complaints, not a provision found contravened.
- Record 8: opened_on "2026-01-14" changed to "not stated" (no opened source gives it); the ANPD's own notice of 11 Feb 2026 added to sources with a quote and a marked translation; held_reason rewritten.
- Records 2 and 9: one sentence added to held_reason giving the checker's reason.

## Held categories
- No record names a private individual. Record 9's source names three individual defendants and record 5's source names the complainant (a well-known journalist, tagged "public figures" by the authority); both records leave the names out.
- No "not kept" status, procurement lead or Bias Registry item in this batch.
- No held category was missed by the researcher. Record 1 is held by the researcher for a reason outside decision P's list (unproven allegation, respondents' position not found); it passed the check and the hold was left for the owner or importer to decide.

## Sources: official and primary?
- All sources are the authorities' own pages (Oregon DOJ, California OAG, Minnesota AG, FTC, Garante, OPC Canada, MPF and ANPD). No tracker or news site is cited.
- Records 1, 2, 3 and 9 rest on the plaintiff's own release or filing, not a court record; that is a correct source for an allegation but not for an outcome. No court docket was read for any of them.

## Could not be read
- oag.ca.gov: HTTP 500 on the release (two addresses) and the complaint PDF.
- gov.br/anpd technical note PDF: page opened, PDF text not returned.
- The two Character.AI bankruptcy filings (Oregon DOJ and Colorado AG PDFs): not re-tried; the researcher reported one unreadable and one unopened.

## For the next round
- Record 2: re-open oag.ca.gov and the complaint for defendants, case number and relief.
- Record 3: find the bankruptcy court, case number and the result of the 1 Dec 2026 auction.
- Record 8: read the ANPD decision and find what happened after February 2026.
- Record 9: confirm entry of the stipulated order on the court's own record.
