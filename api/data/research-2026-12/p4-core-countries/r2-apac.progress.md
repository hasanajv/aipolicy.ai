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
- 17:59 KR: law KR-001 (PIPA AI special rule, promulgated 8 Sep 2026), KR-002 (FSC financial AI guidelines); enforcement KR-002 (PIPC Kanana prior-adequacy decision). PIPC press list scanned pages 1-49 (some pages refused, retrying). SG: law SG-002 (PDPA, C2); enforcement SG-001 ([2026] SGHC 49 AI fictitious citations personal costs). mfds.go.kr refused (tunnel closed).
- 18:02 KR: enforcement KR-003 (AI textbook inspection), KR-004 (Meta celeb-bait facial recognition review); PIPC list pages 1-51 read (back to 2 Dec 2024) after retries; KR coverage written. SG coverage written. AU: coverage written (C4 gap, C7 gap; AU-001 status now Assent per APH list, flag for update). Sources: kr-fsc, kr-gwanbo, kr-scourt-portal, kr-mfds, sg-parliament, sg-egazette, sg-elitigation, sg-mddi, au-aph-bills, au-oaic, au-hcourt. BLOCKED: scourt, mfds, pipc intermittent, AU hosts.
- 18:04 ID: law ID-001 (UU 27/2022 PDP, C2), ID-002 (OJK AI governance for banking, C4); coverage C1-C7 (C3 gap: Grok block lead on blocked hosts; AI PerPres drafts finalised 5 May 2026, unsigned). Sources id-jdih-setneg, id-jdih-kemenkeu, id-dpr, id-mahkamahagung-putusan, id-bpkn.
- 18:05 VN: law VN-003 (PDP Law 91/2025/QH15 via SBV article, C2); coverage C1-C7 (C3/C4/C7 gaps; courts, VCCA, A05 unreachable). Sources vn-sbv, vn-a05, vn-vcca, vn-toaan-banan.
