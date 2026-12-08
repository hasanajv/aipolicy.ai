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
- Reuters Institute Generative AI and News 2026 (9 countries; pub. 2026-10-29): 9 records; 2025 report (6 countries; pub. 2025-10-07): 17 records. Question wording only in chart images: question_wording "not stated" (missing not_found).
- Gallup World Poll 2026 AI module (37 countries; fieldwork Apr-Jul 2026; pub. 2026-09-22): 37 records (medians + countries named in text). Edelman: blocked (HTTP 403), in leads.
- Gallup US: Bentley-Gallup Business in Society 2026 (AI in ads; pub. 2026-08-19) 5 records; Gallup Panel May 2026 (AI and news; pub. 2026-06-23) 3 records. tso-535..542.
- Economist/YouGov Poll 18-21 Sep 2026 (1,401 US registered voters) 5 records; 28-31 Aug 2026 (1,592 US adult citizens) 9 records. tso-543..556.
- ICO AI Omnibus March 2026 (UK regulator, fieldwork YouGov 26-27 Mar 2026, 2,157 UK adults; PDF 2026-05-08): 29 records. tso-557..585.
- OECD Trust Survey 2025 wave (2026 Results, pub. 2026-06-23): 10 records, OECD averages (INT). oecd.org 403; checked via verbatim PDF copy on astrid-online.it. tso-586..595.
- Pew Spring 2026 Global Attitudes AI report (pub. 2026-09-17; topline appendix): 196 records (Q54 heard a lot, Q55 concerned, Q56 inequality, Q57 fewer jobs: 37 each; Q58a-d trust to regulate AI: 12 countries each). tso-596..791.
- Checked, nothing in scope: Afrobarometer (no AI public-opinion release found; Feb 2026 digital-safety survey has no AI item); Latinobarometro 2026 report (AI only mentioned in prose, no survey item).
- Ipsos AI Monitor 2025 (30 countries; fieldwork 21 Mar-4 Apr 2025; PDF 2025-06-05): 14 records, Global Country Average only (country chart rows not reliably assignable to columns). tso-792..805.
- Checked, already held: Eurostat isoc_ai_iaiu (individuals' AI use) is in the DB.
## Status (8 Dec 2026)
805 records, all check_result pending; 5 leads. Session closed here.
## Next (not done)
National statistics offices with AI attitude items (Japan MIC white paper survey, ABS, Stats NZ; StatCan blocked); CBS News/YouGov; Edelman (blocked, needs owner to allow host); Ipsos 2025 country rows (need chart image reading).
