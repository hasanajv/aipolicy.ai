# AI Incident Map, research batch 1: coverage note (7 Dec 2026)

**Result:** 8 candidate cases in `batch-1.jsonl`, 18 leads in `leads.jsonl`. Existing before: 183 published + 2 held. No duplicates of existing cases (checked against `existing.tsv` and the 185 collected keys).

**Every record is held.** The Incident Map belongs to the Bias Registry arm, which is never auto-published (rule 6). Three records carry a further reason: the Fargo and Jacksonville Beach arrests (private individual, press only, unproven) and the eight-state OpenAI suits (unproven, the company's position not yet found). One more concerns a child (Santa Monica), not named.

## Blocks
| Block | State | Records |
|---|---|---|
| Exceptions (open matters whose status can change) | partly done: US vehicle-automation inquiries only | 3 (Tesla FSD EA26002; Waymo Santa Monica PE26001; Jacksonville Beach facial recognition lawsuit) |
| Sep-Dec 2026 | **partly done, not finished** | 5 (Waymo school buses; comma.ai; Avride; Fargo facial recognition; eight states v. OpenAI) |
| Jan-Aug 2026 | not started (leads only) | 0 |
| 2025 and earlier | not started (leads only) | 0 |

**Complete back to:** no new date for the dataset as a whole. It stays where the November snapshot left it (newest published key date 21 Aug 2026), and Sep-Dec 2026 is only partly covered. One sub-area is complete: **US federal vehicle-automation safety inquiries (NHTSA) are complete back to 1 Jan 2026** (all 2026 action numbers PE26001-009, EA26001-006, AQ26001-003, RQ26001-006 were listed through NHTSA's own interface and read; the ones about driving automation are recorded). "Over time" charts must not treat Sep-Dec 2026 as complete.

## What was done in Sep-Dec 2026
- Vehicle automation (NHTSA, NTSB): complete.
- Generative AI: the eight state suits against OpenAI of 14 Oct 2026 (Idaho complaint and two official announcements read). Not searched to the end: regulators outside the US (Garante, CNIL, ICO, Ofcom, eSafety), private lawsuits, FTC.
- Facial recognition: one case (Fargo). Data protection authorities and police oversight bodies not searched to the end.
- Public-sector algorithms: one strong lead (Australia, aged care assessment tool), sources blocked. Europe (NL, FR, SE, DK, UK) not searched.
- Lists read page by page: FTC press releases 26 Aug - 3 Dec 2026 (no AI harm case besides those already in the Enforcement batch) and the CNIL sanctions list for 2026 (none about AI or algorithms).
- Web search returned few results for Oct-Dec 2026; the next round should read the authorities' own lists page by page instead.

## Evidence
- 6 records grade A (official documents opened), 2 grade C (press, and the plaintiff's lawyers in one; always "reported").
- All 8 are open investigations or pending lawsuits: no finding of harm. Subject's position: found for 2 (Fargo police; the Florida agencies); the other 6 say "No public statement found in the sources consulted", with what the official source records about the company's own actions.
- For the checker: two NTSB pages and the four press and ACLU pages (Fargo, Jacksonville Beach) were read through a page-reading tool; the quotes and figures taken from them (17 mph, age 9, "six vehicles", the police chief's sentence) need re-opening. NHTSA documents were read directly (interface records and the opening PDFs).
- No money or legal outcome is stated as decided in any record. Sums appear only as "sought" (Fargo USD 10 million; Idaho USD 5,000 per violation).
- Coordinates (lat, lon) are not set in any record.

## Next round
1. Finish Sep-Dec 2026: read the news and decision lists of Garante, CNIL, AEPD, AP, DPC, ICO, Ofcom, eSafety, OAIC, OPC Canada, ANPD, PIPC, FTC, CFPB, EEOC month by month; ombudsman and audit offices (NL, UK, AU, CA, FR, SE, DK); court rulings on facial recognition arrests and benefit algorithms.
2. Timeline updates to existing cases (Grok, Character.AI, Workday, Clearview, Uber NL) from the Enforcement batch.
3. Then Jan-Aug 2026 (expected 30-50), then 2025 (60-90), then one year per block back to 2015 and earlier.
4. The 18 leads, first: Australia aged care tool; Harper v. Sirius XM (a "not upheld" case); UK police facial recognition audits and the Home Office bias finding; Florida v. OpenAI.

## Sources not reachable (also in ../BLOCKED.md)
www.aph.gov.au (403), www.ombudsman.gov.au (listed earlier), www.documentcloud.org (403), www.ag.ks.gov and dojmt.gov (403), www.jurist.org (403), www.esafety.gov.au (503, twice), www.autoriteitpersoonsgegevens.nl (403), www.ofcom.org.uk (403 on one page), www.priv.gc.ca (no response); the ICO news list loads by script and could not be read. fargond.gov and courtlistener.com gave no usable result for the Fargo complaint.

## New sources for the source registry (step 6)
- NHTSA investigations interface: `https://api.nhtsa.gov/safetyIssues/byNhtsaId?nhtsaId=<PE|EA|AQ|RQ><yy><nnn>` (official, free; documents on static.nhtsa.gov). Rule: each month, read the new action numbers and keep those about driving automation.
- NTSB investigation pages `https://www.ntsb.gov/investigations/Pages/<id>.aspx` and its list of automated-driving investigations.
- State attorneys general news pages: ag.idaho.gov, ago.nebraska.gov, ago.wv.gov, iowaattorneygeneral.gov (reachable).
