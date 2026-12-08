# deep-thin-safety-research: progress (B2 deep research, 8 Dec 2026)
Output: deep-thin-safety-research.jsonl (ids obs-2026-12-b3-tsr-NNN), leads in deep-thin-safety-research-leads.jsonl.
Record routes: safety-frameworks (record_dataset safety-frameworks, observatory ai-safety); official safety reports
(record_dataset ai-risk-assessments); research outputs (shared shape, record_type observatory-developments, tracker research,
kind "research publication"; bibliographic fields kept under "bibliographic" for a later Research Publications import).
Every quote is checked by script against the saved page text before the line is written (tools: /dev/shm/saf-res/tools).
Dedup: DB copy URLs (/dev/shm/saf-res/dburls.txt) + grep of all research-2026-12 files.
## Done
- tsr-001..007 frameworks: Meta v2.1/v2.0/v1.0(proxy), OpenAI FGF (2026-05-28), Cohere V1.0, G42 (proxy, PR Newswire), IBM. Leads: Samsung (undated), non-publishing signatories, Anthropic FCF (script portal), Amazon PDF (robots).
- tsr-008..009 IASR: Second Key Update as RA (also OD-6481D8CC), Interim report 2024. IASR publications page lists nothing after Feb 2026 (no 2026 key update yet, 8 Dec).
- tsr-010..058 UK AISI research page (aisi.gov.uk/research, 72 items read; 23 skipped as already in DB / evals-gov file / blog records).
## Next
1. [done] Frontier safety frameworks: Seoul signatories missing from DB (Meta, Cohere, G42, IBM, Samsung, Mistral, Zhipu, TII, Inflection, Amazon PDF, NVIDIA, OpenAI PF v3+, GDM, Anthropic, Microsoft new versions).
2. [done] International AI Safety Report: 2026 key updates, interim 2024, Second Key Update as RA.
3. AISI research outputs ([UK done], US CAISI, JP, SG, CA, KR, AU, FR, EU), 2026 back through 2025.
4. Lab safety research publications (Anthropic, OpenAI, Google DeepMind, others), 2026 back through 2025.
## Done (continued, 8 Dec 2026)
- tsr-059..060 US CAISI/NIST (transcript-analysis joint paper 2026-02-18; measurement-science agenda 2025-12-02). NIST AI 800-2 draft (30 Jan 2026) skipped: already in p3-law-standards/deep-r2-law-standards.jsonl.
- tsr-061..071 Japan AISI (11 outputs, JA quotes with aipolicy translations). tsr-072..074 Singapore (Consensus 2025, AAIMES blog, Network pilot testing 2024). tsr-075 Canada CAISI (AAIMES blog).
- tsr-076..093 Anthropic Alignment Science Blog (18 posts, Dec 2026 back to Nov 2024; dates per post or blog-index month).
- tsr-094..107 OpenAI "Safety and Alignment" posts (14, Dec 2026 back to Jun 2025; dates from page + news RSS). Control Room and "Towards safety cases" skipped (already in DB / batch-1).
- tsr-108..112 Google DeepMind Responsibility & Safety posts (5; page date used where RSS differs by a day). Gemini 4 Argon safety post skipped (in DB / batch-1).
- tsr-113 Shanghai AI Lab frontier-risk technical report (arXiv:2507.16534), CN. Lead: its SafeWork-F1 framework document.
- Incident: disk full on / at ~tsr-098 truncated one partial line; the partial line was removed and tsr-098 rewritten from the saved page (no complete record lost).
## Not done (next round)
- Korea, Australia, France (INESIA), EU AI Office outputs; Meta/Microsoft/Amazon lab safety research; 2024 lab posts beyond Anthropic.
## Finished: 113 records, 7 leads; DB copy and api/.saf-q.ts deleted at the end.
