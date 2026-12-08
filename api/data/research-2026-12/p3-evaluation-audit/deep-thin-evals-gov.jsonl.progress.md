# Progress: deep-thin-evals-gov (track B2, government and public evaluations), started 2026-12-08

Output: deep-thin-evals-gov.jsonl (records, check_result pending), deep-thin-evals-gov-leads.jsonl (unconfirmed leads).
IDs: eva-2026-12-b3-gov-NNN. Dedup checked against DB copy (73 evo rows) and batch-1, deep-r2, evaluation-audit/backfill files.

## Plan (sub-areas)
1. NL Algemene Rekenkamer (sitemap read: 2026, 2025, 2024 algorithm audits) - in progress
2. UK NAO, GAO (proxy), ANAO, ECA, other SAIs (NO, SE, DK, DE, FR, NZ, CA OAG, BR TCU)
3. Regulator audits (ICO AI audits, CNIL etc.)
4. UK AISI 2026 Q1-Q3 + 2025; US CAISI / US AISI 2024-2026; joint network reports 2024-2025
5. Japan AISI, Korea AISI, Singapore (Moonshot, sgaisi), Canada CAISI, EU AI Office

## Done
- NL Algemene Rekenkamer: done back to 2024 (records 001-009; sitemap scanned for 2024-2026 algorithm/AI items). 2022-2023 items are leads.
- UK NAO: sitemap scanned (reports, insights, WIP); record 010 (Justice Transcribe, Oct 2026); 2024 AI-in-government strategy audit -> lead. GAO: www.gao.gov and files.gao.gov HTTP 403, no official mirror found.
- US inspectors general via Oversight.gov (official IG portal) search 'artificial intelligence': records 011-014 (TIGTA x2, Commerce OIG USPTO, VA OIG); statutory-compliance/governance-only audits -> leads. oig.dhs.gov 403.
- NEXT: UK AISI 2026 Q1-Q3 + 2025 (from leads.jsonl list), CAISI, network, JP/KR/SG/CA/EU, ANAO, ECA, other SAIs, ICO.
- UK AISI blog (sitemap of 176 blog/research URLs): records 015-024 cover Jul 2026 back to 20 Apr 2026. NEXT: AISI Mar 2026 back to 2024 (sandbox escape, multi-step cyber, inference scaling, fraud framework, ElevenLabs, boundary point jailbreaking, trends report, async monitoring, sandbagging, misalignment, voters, Claude 3.5 Sonnet, o1, May 2024 update).
- Done AISI Mar 2026: 025 SandboxEscapeBench (models not named in post), 026 cyber ranges (seven models).
- Done US CAISI: 027 DeepSeek (2025-09-30), 028 Kimi K2 Thinking (2025-12-12).
- Done Singapore 2025 Global AI Assurance Pilot, public-sector deployers: 029 Synapxe HealthHub AI, 030 HTX Productivity Co-pilot, 031 CGH report summarisation. (2026 sandbox case studies already in DB.)
- Checked: Japan AISI outputs are guides only (no named-system evaluations) -> lead. Network joint testing Feb/Jun/Jul 2025 already in files/DB.
- Note: disk filled at 2026-12-08 ~midday; deleted my own DB copy (evgov-pgcopy) and raw PDFs. Output file verified intact (30 lines then).
- Done: 032 NO Riksrevisjonen KI i staten (held, scope), 033-034 UK/US AISI joint pre-deployment (Claude 3.5 Sonnet upgraded, o1; 2024), 035 AISI misalignment (Nov 2025), 036 AISI Boundary Point Jailbreaking (Feb 2026).
- FINAL (2026-12-08): 36 records (GB 17, NL 9, US 6, SG 3, NO 1), 2 held; 24 leads. Lint: 0 errors, 20 warnings (C6 archive 18, C4 2). DB copy deleted.
- Not reached: Korea AISI (no response), ANAO (no response), NZ OAG (403), GAO (403), Canada OAG, ECA, EU AI Office, ICO/CNIL regulator audits, remaining AISI 2025 posts (see leads).
- CHECK (2026-12-08, independent checker): all 36 checked; 32 pass, 4 hold (009, 032, 023, 025), 0 fail; 9 records corrected (see deep-thin-evals-gov-check.md). Gate PASSED.
