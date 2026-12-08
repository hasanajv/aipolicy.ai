# Progress: core-countries round 2, region Africa / Middle East / Europe (non-EU)

Countries in order: ZA, NG, KE, EG, SA, AE, TR, CH, NO. Definition C1-C7: docs/coverage/CORE-COUNTRIES.md section 3.
Files: r2-emea-law-standards.jsonl, r2-emea-enforcement.jsonl, r2-emea-coverage.jsonl (one line per country per element).
Quotes are checked by script (scratchpad r2emea/bin/qcheck.py) against the page text saved when the source was opened.

Resume rule: read the three .jsonl files; a country with all seven coverage lines is done; continue with the next country.

## Log (append-only)
- 8 Dec 2026: round started; dedup index built from research-2026-12 and the preview data (core.json, explorer.json, extra.json).
- ZA done: law ZA-001 (POPIA), ZA-002 (FSCA/PA/SARB AI discussion paper), ZA-003 (SAHPRA AI/ML devices); enforcement ZA-001 (MDPMI remedial actions incl. OpenAI); coverage C1-C7. Blocked: www.saflii.org (403), www.dcdt.gov.za (TLS, already listed).
- NG done: law NG-001 (NDPA 2023), NG-002 (GAID 2025 Art. 43), NG-003 (NCC Internet Code 2026 s.5.4 AI), NG-004 (FCCPC draft AI content guidance); enforcement NG-001 (NDPC ADM/credit scoring investigations, unnamed); coverage C1-C7. Leads not recorded: FCCPC draft Sales Promotion Regs 2026 (text only on a law-firm site), CBN AML AI circular (news only).
- KE done: law KE-002 (Data Protection Act 2019; 002 because round 1 used KE-001); coverage C1-C7. Leads blocked or not found officially: KBC facial-recognition judgment (Kenya Law 202), ODPC AI guidance note and determinations (bot check / 404), CBK draft AI guidance note (notice 404), Senate ICT committee rejection of AI Bill (news only).
- EG done: no new record (PDPL 151/2020 has no official online text readable; FRA decrees read, no AI provisions); coverage C1-C7 (C2 gap, C3/C4/C5 none found). Blocks: parliament.gov.eg, sis.gov.eg (TLS), senategov.eg (502), eca.gov.eg (TLS reset).
- SA done: law SA-001 (PDPL + Implementing Regulation from Umm al-Qura), SA-002 (SFDA MDS-G027 AI/ML device requirements); coverage C1-C7. Note: istitlaa.ncc.gov.sa now redirects to istitlaa.scbc.gov.sa.
- AE done: law AE-001 (CBUAE AI/ML guidance note 11 Feb 2026), AE-002 (PDPL Federal Decree-Law 45/2021 from u.ae summary); coverage C1-C7. Lead: ADGM wasted-costs AI judgment [2025] ADGMCFI 0032 (PDF not located).
- TR (8 Dec 2026): 2 law records (TR-001 Law 6698; TR-002 MEB AI Ethics Board Directive), 0 new enforcement (round 1 TR-001/002 cover Rekabet AI cases), 7 coverage lines; C2 met, C1/C3/C6 partial, C4 gap, C5 none_found, C7 gap. Blocks: kvkk.gov.tr, anayasa.gov.tr, cbddo.gov.tr, karararama.yargitay.gov.tr.
- CH (8 Dec 2026): 3 law records (CH-001 DSG; CH-002 EDÖB 'KI und Datenschutz'; CH-003 Swissmedic AI framework), 2 enforcement (ENF-CH-001 EDÖB/X Grok inquiry closed; ENF-CH-002 EDÖB formal investigation, unnamed company, pending), 7 coverage lines; C2 met, C1/C3/C4/C6 partial, C5 none_found, C7 gap. Block: www.bger.ch.
- NO (8 Dec 2026): 2 law records (NO-001 personopplysningsloven; NO-002 Finanstilsynet insurer AI expectations), 0 enforcement, 7 coverage lines; C2 met, C1/C4/C6 partial, C3/C5 none_found, C7 gap. Blocks already in BLOCKED.md (regjeringen.no 403, forbrukertilsynet.no 406).
- Round 2 EMEA done 8 Dec 2026: 9 countries, 63 coverage lines.
