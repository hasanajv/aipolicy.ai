# Backfill r1, observatories: progress

- 11:24 Started. No earlier output file existed; an earlier run had exported records and cached 238 sources in scratchpad/b1obs/cache (reused, plus 28 more fetched).
- Fresh export of 931 published records: /dev/shm/b1obs2/export.jsonl (DB copy in /dev/shm/b1obs2/pg). Tools: /dev/shm/b1obs2/tools (emit.py verifies every quote against the cached source text and refuses already-filled fields).

## Done
- ai-models: all 44 records (summary, capabilities, benchmarks or not-stated reason, some modalities/risks/compute). Flags: 4.

## Next
safety-frameworks (25), safety-commitments (38), ai-security-incidents (12), ai-risk-assessments (9), ai-risk-register (34), observatory-developments (31 summaries + 4 countries), public-opinion-ai (75), socioeconomic-indicators (106), commitments-tracker (484).
