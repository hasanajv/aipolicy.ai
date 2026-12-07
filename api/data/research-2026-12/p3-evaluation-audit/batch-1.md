# AI Evaluation & Audit Database: research batch 1, coverage note (7 Dec 2026)

## Blocks done
- **Block A, 7 Sep - 7 Dec 2026 (label "2026-Q4"): 12 records.** UK AI Security Institute 7, METR 3 (one with Redwood Research), US CAISI at NIST 1, Apollo Research 1.
- **Exceptions (earlier 2026 evaluations cited by Block A reports): 4 records.** UK AISI Mythos Preview cyber test (Apr 2026), UK AISI / CAISI Kimi K3 (Jul 2026), CAISI GLM-5.2 (Jul 2026), UK AISI incident report (Aug 2026).
- Not started: the rest of 2026 (Block B), 2025 (Block C), earlier years.

## Counts
- Records: 16 (batch-1.jsonl). Existing public records before this round: 14, no overlap.
- Held for the owner's review: 3, all "uncertain" (Apollo Codex auto-review: no results published; CAISI GLM-5.2: rests on the news summary, full assessment not opened; AISI incident report: an incident, may belong only in the Incident Map). None names a private individual; none carries an allegation against a person.
- Records with money or a legal outcome: 0. Records that quote a cost figure from a report: 3 (Zero Energy, ESM-2 filtering, ReproBAIT notes).
- By kind: pre-deployment test 4, test of a released system 4, red-teaming 3, research study 1, benchmark study 1, other 2, kind not stated 1.
- Independence: "independent as stated" 2 (METR summaries; see the caveat in each record's notes), "not stated" 14.
- Leads not confirmed or left for later: 26 (leads.jsonl).

## Complete back to
- **2026-09-07** for these sources only: UK AISI (blog and research lists), NIST CAISI (news tag list), METR (updates list), Apollo Research (research list).
- **Not complete for any date** for public auditors and regulators (ICO, NAO, GAO, Netherlands Court of Audit, CNIL, BSI), NIST FRTE, Singapore, Korea, Japan beyond the home page, France, Australia, and NYC Local Law 144 audit summaries. Charts over time should not start before these are done, or should say they cover safety-institute and third-party model evaluations only.

## How the records were made
- Every record comes from the evaluator's own page, opened and read on 7 Dec 2026. Each quoted field was checked by script against the downloaded page text (0 mismatches at write time).
- Linked technical reports (PDFs on cdn.prod.website-files.com, arXiv papers, the CAISI full assessment of GLM-5.2) were **not** read; each record's notes say so. Fields that need them are "not stated".
- Version: the model name as the report gives it counts as stated; no report gave a snapshot identifier except METR's "Model 3 Early". Test period: stated in 5 records, "not stated" in 11.
- Developer is recorded only where the page read names it; 3 multi-model AISI records leave it "not stated".
- Titles and summaries are our words and avoid certifying and comparing words; results are quoted, not re-computed.

## For the checker
- Decide the independence label of the two METR summaries (listing says "independent"; the page says the developer could review and edit the text).
- Decide the evaluator kind for CAISI (recorded "ai_safety_institute"; could be "public_body") and for METR / Apollo / Redwood (recorded "other").
- The site header at nist.gov now reads "CAISSI ... for Super Intelligence" while the reports say "CAISI": records keep the reports' wording.
- AISI incident record: check the Incident Map for the same event before import.

## Next round
1. Finish Block A for the unread sources: ICO audit list (needs a browser), NAO, Netherlands Court of Audit sub-pages, Korea AISI assessment pages, Japan AISI output list, AI Verify sandbox case studies, NIST FRTE (decide record shape first).
2. Open the technical reports behind the 16 records and fill version, sample, limitations and uncertainty.
3. Block B, 1 Jan - 6 Sep 2026: about 35-50 items, addresses in leads.jsonl (UK AISI about 20, CAISI about 6, METR about 10, Apollo about 4).
4. Block C, 2025; then 2024 and earlier (first AISI pre-deployment tests, 2024; international joint testing exercises; NIST FRVT editions back to 2017).
5. Separate sub-rounds: NYC Local Law 144 bias-audit summaries (no central list; search-led), developers' self-reported evaluations (owner decision), evaluations of organisations rather than systems (METR assessment of AI R&D at Anthropic; owner decision).

## Sources not reached
- www.gao.gov (HTTP 403), www.inesia.gouv.fr (proxy refused), www.industry.gov.au (connection failed): added to ../BLOCKED.md, not worked around.
- ico.org.uk audit list and www.imda.gov.sg press list: reachable, but the lists are loaded by script.
