# deep-thin-society-opinion: progress (B2 deep research, thin sections, 8 Dec 2026)
Output: deep-thin-society-opinion.jsonl (ids obs-2026-12-b3-tso-NNN; one survey result per record; public-opinion-ai fields + C1-C8), leads in deep-thin-society-opinion-leads.jsonl.
Tools: scratchpad/tso/tools (fetch.sh saves page text; add.py checks every quote word for word against saved text, dedups by dedup_key, looks up archive.org availability, appends one line).
Dedup: DB copy (spo_findings = 75 Pew Global Attitudes 2025-10-15 results; obs_sources URLs) + grep of all research-2026-12 files (r2 society holds 20 Pew/Gallup/ONS opinion items).
## Done
- Ipsos AI Monitor 2026 (32 countries; pub. 2026-06-02): 206 records (6 questions x 33 rows + 8 averages). tso-001..206.
- KPMG/University of Melbourne global trust study 2025 (47 countries; pub. 2025-04-29): 190 records (Fig 24 regulation needed 48, Fig 23 benefits>risks 48, Fig 25 regulation adequate 47, Fig 13 willing to trust 47). tso-207..396.
- Special Eurobarometer 572 Digital Decade 2026 (EU-27; fieldwork 5 Feb-1 Mar 2026; pub. 2026-06-17): 38 records (EU-level AI items + Member States named in the text). tso-397..434.
- Special Eurobarometer 554 AI and the future of work (EU-27; fieldwork 25 Apr-22 May 2024; pub. 2025-02-13): 17 records. tso-435..451.
- DSIT Public Engagement Survey 2025/2026 (UK official statistics; fieldwork 18 Nov 2025-31 Mar 2026; pub. 2026-07-16): 20 records. tso-452..471.
- Reuters Institute Generative AI and News 2026 (9 countries; pub. 2026-10-29): 9 records; 2025 report (6 countries; pub. 2025-10-07): 16 records. Question wording only in chart images: question_wording "not stated" (missing not_found).
## Next
Reuters Institute (GenAI and News 2026, 2025; DNR 2026); Edelman; Gallup (beyond r2); YouGov; OECD; Afrobarometer; Latinobarometro; national statistics offices.
