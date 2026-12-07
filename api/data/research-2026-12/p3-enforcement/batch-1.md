# AI Enforcement & Litigation Tracker: research batch 1 (7 Dec 2026)

Files: PLAN.md, existing.tsv (183 published Incident Map cases used for the duplicate check), batch-1.jsonl (9 records), leads.jsonl (21 lines: 19 leads, 2 read-and-excluded).

## Counts
- Records: 9. By block: 2026-Q4 3, 2026-Q3 3, 2026-Q2 1, 2026-Q1 2.
- Held for the owner (held_reason set): 5 (Oregon v. Grok companies; California v. OpenAI; Character.AI bankruptcy; Brazil ANPD on Grok; FTC v. Air AI). Not held: 4 (FTC Cox Media Group and others; Garante R.T.I.; Garante Character.AI; Canada OPC Grok findings).
- With money or a legal outcome (checker re-opens 100%): all 9.
- No record duplicates a published case. Four relate to published Incident Map cases on Grok or Character.AI but are different actions by different authorities (see each record's notes).

## Blocks
- Exceptions first (status can still change): covered only through the records above (Character.AI bankruptcy, R.T.I. court challenge, OPC "not resolved", pending state suits). No systematic pass over open matters was made.
- 2026-Q4 (Sep-Dec 2026): NOT finished. Listings read in full for the period: FTC artificial-intelligence tag (nothing after 27 Aug 2026), CNIL sanctions list (8 Oct-18 Nov: no AI matter), Garante AI topic page (to 29 Jul), EDPB news (16 Oct-25 Nov), Ireland DPC news (21 Sep-4 Dec), Canada OPC news (20 Oct-4 Dec), Oregon DOJ (20 Nov-3 Dec). Searched but own listing not read: ICO, AP (NL), AEPD, ANPD, Korea PIPC, Japan PPC, CJEU, CFPB, EEOC, attorneys general of NY, MA, IL. Not reached at all: other EU authorities (DE, SE, NO, AT, BE, etc.), OAIC (host blocked earlier today), national courts.
- Rest of 2026 and 2025: not started as blocks. The six 2026-Q1 to Q3 records were found on the way and are written up, but those quarters are not covered.

## Complete back to
- None yet. The newest block (Sep-Dec 2026) is still open, so the dataset cannot be called complete back to any date. Charts over time should not use this batch to show a trend.

## Next round (in this order)
1. Finish 2026-Q4: the eight state suits against OpenAI of 14 Oct 2026 and Oregon's of 17 Nov (official releases and complaints), Virginia v. Grok companies, Texas v. OpenAI (blocked host), the Character.AI bankruptcy outcome, the São Paulo court order on Meta; then the unread listings named above.
2. Rest of 2026 (Jan-Aug), then 2025, then one year at a time back to 2018 and earlier. Leads for these are in leads.jsonl.
3. For the checker: open the complaint PDFs noted "not opened" in sources (California v. OpenAI; states' objection), and the ANPD decision itself.

## Limits the checker should know
- Pages were read through the session's page-reading tool, which returns extracts; quotes are the passages it returned as verbatim. Only the Oregon complaint was read as full text (PDF). Every quote should be compared with the page when re-opened.
- Direct downloads from the shell were not permitted in this session, so listing pages that load by script (ICO enforcement list) or by page number (EDPB news page 2 onwards returned page 1 again) could not be read.
- Scope note: Oregon and Minnesota releases were used although the brief lists CA, NY, TX, IL and MA first; California, New York, Illinois and Massachusetts are members of the Character.AI coalition.

## Could not be reached or read
- www.texasattorneygeneral.gov: HTTP 402. www.myfloridalegal.com: HTTP 403. Both added to ../BLOCKED.md; not worked around.
- Not blocks: coag.gov PDF (opened, no readable text); azag.gov and doj.state.or.us guessed addresses (404); ico.org.uk enforcement list (loaded by script).
