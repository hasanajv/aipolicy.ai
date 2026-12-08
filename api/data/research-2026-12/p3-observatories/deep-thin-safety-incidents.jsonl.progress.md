# deep-thin-safety-incidents: progress (B2 deep research, 8 Dec 2026)
Output: deep-thin-safety-incidents.jsonl (records, record_dataset ai-security-incidents, ids obs-2026-12-b3-tsi-NNN), deep-thin-safety-incidents-leads.jsonl.
Re-check lines carry "recheck_of": <SI-... id of the held DB record> and "recheck_decision" (publish | keep_held | reject).
Every quote is checked by script against the saved page text before the line is written (tools in /dev/shm/sec-inc/tools, pages in /dev/shm/sec-inc/pages).
ATLAS case text read from the official release data (raw.githubusercontent.com/mitre-atlas/atlas-data dist/v6/ATLAS-2026.11.yaml); atlas.mitre.org study pages are a script app (HTTP 404 to a plain request).
## Done
- tsi-001..054: all 54 held records re-checked (29 ATLAS: 23 publish with primary sources opened, 6 keep_held; 2 GTIG publish; 23 OpenAI publish, 1 as alleged). Archive lookups throttled (archive.org 429); archpass.py fills them.
- tsi-055..064: government advisories (FBI IC3 PSAs and FLASH x8, Taiwan ACS, CERT-UA).
- tsi-065..076: CISA KEV AI-software CVEs (LiteLLM x4, Langflow x6, MLflow, Ray) via cisagov/kev-data + NVD API.
- tsi-077..080: Anthropic threat reports (Sep 2026, Jun 2026 ATT&CK analysis, Aug 2025, Apr 2025).
- tsi-081..084: Microsoft-disclosed AI command/prompt-injection CVEs (CVE-2025-32711 EchoLeak, CVE-2025-53773, CVE-2025-55319, CVE-2026-26133) via NVD API (msrc update guide is a script app); none in KEV.
- archpass --all run: 96 of 127 sources have a Wayback snapshot; rest marked not saved / no snapshot.
- leads: n8n KEV, WaterPlum, NK IT workers alert, QTFY, two guidance docs.
## Next
Done for this run (84 records: 48 publish, 6 keep_held, 30 new). Possible follow-ups: remaining ~30 Microsoft Copilot prompt-injection CVEs and other vendor CNAs (ServiceNow, Salesforce, OpenAI Codex, Amazon Strands, JetBrains) from NVD; GTIG Jan 2025 and Nov 2025 AI misuse reports; Anthropic distillation report (Oct 2026, names a company -> alleged).
