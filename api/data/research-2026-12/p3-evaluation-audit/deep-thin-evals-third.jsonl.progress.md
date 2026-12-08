# Progress: deep-thin-evals-third (track B2, third-party and developer evaluations), started 2026-12-08

Output: deep-thin-evals-third.jsonl (records, check_result pending), deep-thin-evals-third-leads.jsonl (unconfirmed leads).
IDs: eva-2026-12-b3-third-NNN. Dedup against DB copy (73 evo rows), batch-1, deep-r2, deep-thin-evals-gov (UK AISI / CAISI / public auditors are the gov track's slice; not repeated here).

## Plan (sub-areas)
1. METR blog/reports 2026 -> 2025 (-> 2024)
2. Apollo Research research list
3. Other independent evaluators: Epoch AI, FAR.AI, SecureBio, Palisade, Transluce, Gray Swan, PRISM Eval
4. NYC Local Law 144 published bias-audit summaries
5. Academic audit studies of named AI systems
6. Developer system cards / safety reports: Anthropic, OpenAI, Google DeepMind, Meta, xAI, Mistral, DeepSeek, Alibaba (self_report true)

## Done
- METR 2026 (sitemap read, all blog/evaluation/notes URLs 2024-2026): records 001-010 (Mythos 5.1, GPT-5.6 Sol, Mythos 5, Anthropic monitoring red-team, 4 risk-report reviews, AI R&D acceleration assessment [held: organisation], HF incident investigation [held: incident]). Leads: Q4 capability update, Frontier Risk Report, propensities proposal.
- METR 2025 complete (records 011-021: GPT-5.1-Codex-Max, GPT-5, DeepSeek/Qwen x6, o3/o4-mini, Claude 3.7, DeepSeek-V3, DeepSeek-R1, GPT-4.5, Sonnet 3.5 new + o1, gpt-oss review, pilot sabotage report review). METR 2024 (gpt-4o, o1-preview, claude-3.5-sonnet reports) deferred to the end.
- Apollo Research: sitemap read (all 2024-2026 items); records 022-025 (GLM-5.3 update-aware reasoning, Anthropic auto-mode red-team [held: no results], o3/o4-mini anti-scheming stress test, Claude 3.7 eval awareness); 6 leads.
- Palisade: 026 (GPT-5 at CTFs); 4 leads. Transluce: 027 (pre-release o3 truthfulness), 028 (mental health evaluation, 77 variants); 4 leads. Gray Swan: JS-rendered, lead. prism-eval.ai: proxy 502. Epoch/FAR.AI/SecureBio: next.
- FAR.AI: 029-031 (Kimi K3.1 Pro, DeepSeek-V4-Pro, Qoder CLI stress tests); 2 leads. Epoch AI: 032 (Grok 4 math, commissioned by xAI), 033 (Automation Reports, Fable 5.2 / GPT-6.2 Astra and 4 others).
- SecureBio (securebio.org/resources listing read): 035 GPT-6 Astra pre-release assessment, 036 GPT-5.6 Sol pre-release assessment, 037 review of Anthropic Feb 2026 risk report (CB sections). PDFs carry zero-width spaces; quotes checked against cleaned copies.
- Developer cards: 034 OpenAI GPT-6.2 System Card, 038 Anthropic Fable 5.2 / Mythos 5.2 System Card, 039 Google DeepMind Gemini 4 Argon Model Card (country GB + US, following the developer; not stated on the card). xAI: x.ai and data.x.ai blocked (Cloudflare block page) -> lead. Other Anthropic/OpenAI/GDM cards and Meta, Mistral, DeepSeek, Alibaba -> leads.
- Archives: retried 2026-12-08; 006, 024, 026 now have snapshots. 001, 003, 038 still no usable snapshot; 002 snapshot is HTTP 204 (not stored). add.py now also rejects 204 snapshots; later bulk re-check of stored snapshot statuses failed (availability API returned non-JSON, likely rate limit) - re-check at verification.
- Not reached in this run: NYC LL144 bias-audit summaries, academic audit studies, METR 2024 reports (all as leads / next).
- NEXT: LL144 summaries; remaining 2026 system cards (one record per card); Meta, Mistral, DeepSeek, Alibaba; METR 2024; academic audits.
