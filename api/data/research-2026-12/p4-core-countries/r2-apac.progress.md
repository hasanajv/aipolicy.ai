# Progress: core-countries round 2, Asia-Pacific (CN, IN, JP, KR, SG, AU, ID, VN, TW)

Started 8 Dec 2026. Definition: docs/coverage/CORE-COUNTRIES.md section 3 (C1-C7). Files in this folder:
`r2-apac-law-standards.jsonl`, `r2-apac-enforcement.jsonl`, `r2-apac-coverage.jsonl` (one line per country per element),
this log. Record shapes and ids follow round 1 (law-standards.jsonl, enforcement.jsonl); numbering continues per country.

Resume rule: read the three .jsonl files; records and coverage lines already present are done; continue with the next
country in the order CN, IN, JP, KR, SG, AU, ID, VN, TW.

Git: inside the shared lock, `git pull -q --rebase --autostash` before `git push` (other helpers leave unstaged changes).

## Log (append-only)
- 8 Dec: started; helpers (fetch, text extraction, quote check) in the session scratchpad `r2apac/`.
- 17:46 CN: law CN-001 (SPC AI disputes opinions), CN-002 (PIPL, C2), CN-003 (AI+health opinions, C4); enforcement CN-002 (CAC 2025 Qinglang AI-abuse campaign phase 1).
- 17:49 CN coverage C1-C7 written. IN: law IN-001 (SEBI Reg. 16C, C4); coverage C1-C7 (C3 gap). Sources added: cn-npc-gov, cn-miit, cn-gov-zhengceku, in-dpb, in-ccpa, in-sci, in-indiaai; BLOCKED: dpb.gov.in, doca.gov.in, gov.cn zhengceku root.
- 17:52 JP: enforcement JP-001 (IP High Court AI-inventor ruling), law JP-002 (FSA AI Discussion Paper v1.1); coverage C1-C7; sources jp-kanpo, jp-sangiin, jp-caa, jp-courts-hanrei, jp-fsa.
