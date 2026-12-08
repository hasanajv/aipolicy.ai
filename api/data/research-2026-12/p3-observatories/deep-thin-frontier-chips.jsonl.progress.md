# deep-thin-frontier-chips: progress (B2 deep research, 8 Dec 2026)
Started 2026-12-08. Output: deep-thin-frontier-chips.jsonl (records), deep-thin-frontier-chips-leads.jsonl (leads).
IDs: obs-2026-12-b3-tfc-NNN. Every quote is checked by script against the saved page text before the line is written.
Dedupe: batch-1 already holds US 2026-23529 (remote access) and 2026-23999 (entity list, 25 Nov 2026) -> not repeated.
## Done
- 18 US BIS records (tfc-001..018): FR rules 2024-01 to 2026-07 read at govinfo + BIS press releases. Not recorded (out of scope or not AI/chip): 2026-19537 polysilicon, 2026-24863, 2025-19508, 2025-05426, 2024-25411, firearms/space/Russia rules.
- tfc-019..028: BIS enforcement (AMAT, Cadence), Treasury outbound thresholds (2), E.O. 14320 + ITA AI Exports Program (4), US-UAE AI agreement, G42/Humain approvals (via Reuters proxy; commerce.gov 403).
- tfc-029 EU Delegated Reg. 2025/2003 (Cellar copy; EUR-Lex 202), tfc-030 NL Stcrt. 2025, 38653, tfc-031..033 Japan (METI US-JP chip project; two METI notices on semiconductor technologies). NL 2024-09 and 2025-01 measures skipped (already curated nl-sme-2024-09, nl-sme-2025-04).
- Run 2 (resumed 8 Dec): tfc-034..044 China MOFCOM (aqygzj.mofcom.gov.cn list API): 2026 No.48 tech-catalogue AI draft, 2026 No.59/58 suspensions, 2025 No.72/70 suspensions, 2025 No.61/62/57/56/18 rare earths, 2024 No.46 Ga/Ge ban to US.
  Skipped -> leads: dual-use regulation 792 (general), 2025 No.55 superhard, No.58 batteries, UEL TechInsights / Shield AI, 2026 Japan measures.
- tfc-045 China anti-discrimination probe on US IC measures (2025 No.50). tfc-046 Taiwan Huawei/SMIC entity listing (proxy PTS + official ITA screening tool). tfc-047 US-Taiwan ART Art. 5.2 (USTR PDF). Leads file started (China, Taiwan, MY/ID ART).
## Next
1. US BIS rules via Federal Register API + govinfo copies (2026 back to 2024)
2. BIS press releases (rescission of AI diffusion rule, guidance, licences)
3. DONE China, Taiwan. NEXT: Korea; Netherlands (Nexperia order 2025); EU dual-use 2024 update + Jan 2026?; Japan 2025 METI; chip deals (Saudi/UAE licences, Nvidia China licences)

## Update (tfc-048..054), final
- 048 KR Semiconductor Special Act passed (MOTIR); 049 NL Nexperia Wbg order and its suspension; 050 EU Recommendation 2025/63 (Cellar, verified_via_proxy); 051 MY MITI STA permit for US AI chips; 052 US Proclamation 11002, s232 25% chip tariff; 053 JP Cabinet Order 102/2025 adding advanced IC chips; 054 JP FEFTA TPP IC wording revision, effective 2026-02-14.
- Status: done. 54 records in total. Leads are in deep-thin-frontier-chips-leads.jsonl. The DB copy /dev/shm/fchips-pg has been deleted.
- Next steps (unfinished): the US-Saudi/UAE chip deal fact sheets, the SAMR/CAC Nvidia notices, and the text of EU 2024/2547 (all in the leads file).

## Independent check (8 Dec 2026), done
- 54 checked: 32 pass, 6 verified_via_proxy, 16 hold, 0 fail. Gate PASSED. See deep-thin-frontier-chips-check.md. DB copy /dev/shm/chk-tfc-pg deleted.
