# AI Incident Map, deep research round 2: independent check (8 Dec 2026)

**Gate: PASSED.** 0 of 12 records failed (0%; the gate fails above 5%). The batch is not held as a whole.

Checked by: independent check (Fable), who did not write the records. File checked and rewritten in place: `deep-r2-incidents.jsonl` (12 records in, 12 out; none dropped). Every record now carries a `check` object.

## Counts

| | Count |
|---|---|
| Records | 12 |
| Sources re-opened (100% of records, no sampling) | 12 of 12 records; all 16 source addresses opened and read |
| Passed | 11 |
| Uncertain (held) | 1 (Essex Police) |
| Failed | 0 |
| Not sampled | 0 (status not used) |
| Fit to publish under decision Q, labelled "not yet reviewed by a person" | 10 |
| Held | 2: Essex Police (not in scope, and thin); Canada's finding on Grok (passed on the facts, but it is an update to existing case IM-17D8D8, to merge, not a new case) |
| Records with a field corrected from the source | 6 |
| Extra official sources opened by the checker and added | 3 |
| Quotes checked by script against the downloaded source texts | 88 of 88 found word for word (spacing and quote-mark style ignored) |

## How it was checked
- Each source was downloaded again from its official address (two PDFs of UK and Hamburg authorities, the OVIC and ANPD PDFs, and the web pages of GOV.UK, the ICO, the Dutch human rights institute, OVIC, Canada's OPC and the Garante) and read as text. Every quote was matched by script, then each stated fact (dates, amounts, parties, outcome, subject's position) was compared with the passage by reading it.
- Scope was tested against the dataset's rule: documented harm or a credible allegation with a primary source; no hypothetical risks.
- Duplicates were checked against `existing.tsv` (183 published + 2 held), `batch-1.jsonl` (8) and the Incident Map in the publish3 snapshot (189 cases), by deployer, country, title and source address. None found. Two records also exist in the Enforcement & Litigation dataset (Character.AI in Italy; Canada's finding on Grok, EN-ED16476D): same facts, a cross-dataset link, not a duplicate here.
- No private individual is named in any record. Officials appear by role only.

## Result per record

| Record | Status | Changed by the check |
|---|---|---|
| West Midlands Police, non-existent match attributed to Microsoft Copilot (GB) | passed | nothing. Harm types are the collector's classification: reviewer to confirm |
| Police National Database facial search bias (GB) | passed | full NPL report 4153 opened and added as a source; affected groups now named from it (false positive rates by ethnicity, gender and age at threshold 0.8) |
| Essex Police live facial recognition paused (GB) | uncertain, held | date corrected to 17 March 2026; held reason now starts "Not in scope": the source speaks only of potential risks, with no documented harm |
| Hamburg, EUR 492,000 fine for unexplained automated credit card refusals (DE) | passed | nothing |
| Netherlands, ruling 2025-17 on Facebook's job-advert algorithm (NL) | passed | nothing |
| Victoria, child protection report drafted with ChatGPT (AU) | passed | subject's position: the department's response as summarised in the report is now given with a quote |
| Canada, joint findings on OpenAI and ChatGPT (CA) | passed | nothing |
| Canada, finding on Grok deepfakes (CA) | passed, stays held as an update | nothing |
| Brazil, payment for iris scans suspended (BR) | passed | status date set to 24 March 2025 (date the votes were signed); summary and timeline now give that date and the proposed daily fine of BRL 50,000 |
| Italy, Character.AI fined EUR 158,000 (IT) | passed | nothing |
| Italy, eCampus fined EUR 50,000 for facial recognition (IT) | passed | decision found and read (doc. web 10221611, no. 35 of 29 January 2026): key date, start date (March 2024), case name, outcome, subject's position, timeline; decision added as a source |
| Italy, Linate "FaceBoarding" unlawful (IT) | passed | decision found and read (doc. web 10238246, no. 164 of 12 March 2026): key date, start date (7 May 2024), 24,550 people, case name, outcome, subject's position, timeline; decision added as a source |

## Money and legal outcomes (all re-opened)
- EUR 492,000 (Hamburg): confirmed in the authority's press release.
- EUR 158,000 (Character.AI): confirmed in the decision and in the press release.
- EUR 50,000 (eCampus): confirmed in the newsletter and now also in the decision's order.
- Linate: no amount. The published decision has omitted passages, so no sanction is stated. A search summary that suggested EUR 50,000 was traced to a different decision of the same day about an insurance company; it was not used.
- Brazil: the BRL 50,000 daily fine applies only if the measure is not complied with; it is described in the text and not entered as a sanction amount.

## Points for the owner's review (no action needed before publication)
- West Midlands Police: the source is an interim letter and AI involvement is contested inside it; the record says so. Later events (committee correspondence, the final inspection report) are leads only.
- Brazil (World ID) and the two Italian biometric cases: "AI involved" is "unclear" because the sources do not describe the technology as AI. Kept in scope because the dataset already holds comparable cases (Worldcoin in Kenya and Chile; Bocconi).
- Canada, OpenAI: the accuracy finding is by three of the four regulators (Québec issues no finding on that point). The quote says so; the summary could say so too.
- Essex Police: to release it, the force's own documents are needed (essex.police.uk answered 403 for the collector).

## Not done
- The collector's coverage note (`deep-r2-incidents.md`) and the leads file were not edited. The coverage note still gives the eCampus and Linate dates as newsletter dates; the records now hold the decision dates.
- No code, database or progress file was touched.
