# AI Remedy Database, thin sections (outside Europe): independent check (8 Dec 2026)

**Gate: PASSED.** 14 records checked (100%, no sampling): 13 pass, 1 verified_via_proxy, 0 fail, 0 hold. Failure rate 0% (limit 5%), so the batch is not held.

Checked by: independent check (Fable). File checked and rewritten in place: `deep-thin-remedy-world.jsonl` (14 records, none dropped). Every record now carries `check_result` and a `check` object (status, result, date, gate, notes; `corrected_fields` where changed). The file as it stood before the check is kept in the checker's scratchpad (`check-thin-remedy-world/world.before-check.jsonl`). The 9 leads in `deep-thin-remedy-world-leads.jsonl` are not records and were not checked.

## Counts
| Result | Records |
|---|---|
| pass | 13 (two with corrections: tw-005, tw-006) |
| verified_via_proxy | 1 (tw-001) |
| fail | 0 |
| hold | 0 |

By kind: 12 outcomes (tw-001 to tw-008, tw-011 to tw-014) and 2 routes (tw-009, tw-010). Jurisdictions: AU 2, US 8 (incl. NYC), CA 3 (federal, CA-BC), BR 1.

## What was done
- All 23 source addresses were opened again by the checker on 8 Dec 2026, independently of the writer's saved copies. Fetched directly and converted to text: theioi.org (2), govinfo (2), consumerfinance.gov, osc.ny.gov, bccourts.ca (2), scc-csc.ca, priv.gc.ca (2), gov.br. ftc.gov (9 addresses), nyc.gov and pmc.gov.au refuse plain automated access (403 / Incapsula); they were opened at the official address through the WebFetch tool. The four PDFs among them (Evolv order and entry order, accessiBe letters package, PM&C Government response) were saved and converted locally with pdftotext; for the six HTML pages each quoted passage was tested for word-for-word presence (31 passages, all present). This is the official source, not a proxy, so those records are `pass`.
- Quote matching: 166 passages (source quotes, extra quotes, field texts) checked against the local texts, whitespace and Unicode normalised: 0 missing. One FTC passage (tw-006) carried a full stop the page does not have; corrected.
- Context read for every record: dates, amounts, counts, provisions, and that title and summary say no more than the source. Confirmed include 964 and 45 people and 7 recommendations (Ombudsman, August 2025; IOI news 6 August 2025); "all 56 recommendations" (November 2023); USD 930,000 = 880,000 + 2 x 25,000; USD 15.7 million partially suspended for inability to pay, D.N.J., 30 July 2025; Evolv No. 1:24-cv-12940, filed 26 Nov 2024, entered 5 Dec 2024, Section 13(b); accessiBe letters 21 April 2025, release 22 April 2025, vote 3-0; 90 FR 20084, withdrawals applicable 12 May 2025, 67 documents listed (8+7+13+39); Comptroller Report 2024-N-6 (two complaints, 9 of 12 calls, USD 500-1,500 a day); 2024 BCSC 2311 (18 Dec 2024), 2026 BCCA 67 (18 Feb 2026), SCC 42312 last entry 2 June 2026, no leave judgment; PIPEDA #2026-002 (6 May 2026) and #2026-004 (11 June 2026); ANPD notice 2 July 2024, BRL 50,000 a day.
- Duplicates: checked against the mechanisms in the preview database copy (`acc_mechanisms`, 72, dumped 8 Dec 2026 14:57), existing.tsv, batch-1, batch-1.outcomes, deep-r2-remedy and deep-thin-remedy-europe. None found. AM-3FC049AE (Robodebt Federal Court class action) is a different matter from tw-001 and tw-002. Matches in Enforcement (Rytr, Workado, FBA Machine, accessiBe, Cox Media Group, Grok) and the Incident Map (IM-F128BB, IM-DD9A26) are other datasets with other record types; tw-001 already links IM-F128BB.
- Scope: all records are AI-specific or applied to AI (automated decisions, AI-powered products or claims, AI training data, generative AI). tw-004 records the withdrawal of an AI-specific order and says so. tw-009 rests on Regulation B as applied to algorithmic credit decisions; the record states that the AI-specific CFPB circular was withdrawn on 12 May 2025.
- Private individuals: none named (the FBA Machine individual defendant and FTC officials are not named in the records). Allegations: the FTC settlements are marked `alleged_or_unproven: true` and say no admission is stated.

## Verified via proxy (1)
- **tw-001** (AU, Commonwealth Ombudsman TCF report): read in the full report PDF republished by the International Ombudsman Institute (theioi.org); ombudsman.gov.au refuses automated access. The source now carries `proxy_name` and `access: verified_via_proxy`; the record carries the reader note with the official URL (https://www.ombudsman.gov.au).

## Corrections made (2)
- **tw-005** (Workado): summary said "formerly Content at Scale AI"; the FTC page only lists Content at Scale AI as a related case. Wording changed to that (`corrected_fields: summary`).
- **tw-006** (FBA Machine): quote "The proposed order includes a total monetary judgment of $15.7 million." ends with a full stop where the page continues ", which is partially suspended,"; full stop removed in the quote and source quote list.

## For the reviewer (not errors)
- tw-003: the redress sentence attaches only to the two USD 25,000 payments; the summary flags this.
- tw-002 is a 2023 policy commitment; implementation is not confirmed in the record (as it says).
- tw-012 and tw-013: commitments are monitored by the OPC; implementation not checked.
- tw-014: later ANPD developments (lifting of the measure) are a lead, not checked.

## Archive and lint
- archive.org/wayback/available answered 429 (rate limit) to the checker's retries for the two sources without a snapshot (theioi.org news item, govinfo CFR PDF); they keep the writer's "not saved" note. The other 21 sources carry a Wayback snapshot address.
- research-lint after the check: 0 errors, 15 warnings (C6_archive 2, C4_missing 13).
