# Progress: core-countries round 2, AMERICAS (BR, CA, MX, CL, CO, AR, PE; US out of scope)

Started 8 Dec 2026. Definition: docs/coverage/CORE-COUNTRIES.md section 3 (C1-C7). Record shapes and id style as round 1
(P4-LAW-XX-nnn, P4-ENF-XX-nnn); round-2 ids continue after round 1 numbers.

Files (appended record by record): r2-americas-law-standards.jsonl, r2-americas-enforcement.jsonl,
r2-americas-coverage.jsonl (one line per country per element C1-C7). Quotes are checked by script against the saved page
text (helper scripts and saved pages kept in the session scratchpad, not committed).

Resume rule: read the three .jsonl files; countries with 7 coverage lines are done; continue with the next country in
the order BR, CA, MX, CL, CO, AR, PE.

## Log (append-only)
- 8 Dec: setup; dedup index built from all of api/data/research-2026-12 and the preview data (595 Americas lines).
- 8 Dec: BR done. law: P4-LAW-BR-002 (CNJ Res. 615/2025), BR-003 (CFM Res. 2.454/2026, C4 health), BR-004 (Decree 13.135/2026); enf: P4-ENF-BR-001 (CADE Meta/WhatsApp AI chatbots), BR-002 (ANPD World ID). TSE Res. 23.755/2026 not recorded (tse.jus.br 403). Coverage BR C1-C7 written. Next: CA.
- 8 Dec: CA done. law: P4-LAW-CA-001 (OSFI E-23, C4 financial), CA-002 (C-16 Protecting Victims Act, AI intimate images), CA-003 (C-25 elections, fake images/voices); enf: P4-ENF-CA-001 (2025 FC 1286 Chinook). Health Canada MLMD guidance not recorded (canada.ca timeout). Next: MX.
- 8 Dec: MX done. law: P4-LAW-MX-002 (LFPDPPP 2025, C2), MX-003 (Chapultepec Principles); enf: P4-ENF-MX-001 (SCJN AI 66/2024 Sinaloa AI deepfakes), MX-002 (SCJN AI 80/2024 Zacatecas). SCJN bulletins Jan 2025-Oct 2026 read. Health AI guideline found only on UNAM copy (not recorded). Next: CL.
- 18:10 CL done: law +2 (P4-LAW-CL-001 Law 21.855, P4-LAW-CL-002 CPLT algorithmic-transparency guide), enforcement +1 (P4-ENF-CL-001), coverage COV-CL-C1..C7 (C1 partial, C2 met, C3 partial, C4 gap, C5 none_found, C6 partial, C7 partial). Next: CO.
- 18:16 CO done: law +3 (P4-LAW-CO-002 Law 1581/2012, -003 Joint Directive 007/2025, -004 Law 2502/2025), enforcement +4 (P4-ENF-CO-002 T-067/25, -003 C-212/26, -004 T-148/26, -005 T-008/26), coverage COV-CO-C1..C7 (C1 partial, C2 met, C3 partial, C4 gap, C5 partial, C6 partial, C7 partial). Next: AR.
- 18:22 AR done: law +4 (P4-LAW-AR-002 MinJus Res 469/2026, -003 JGM Res 282/2025, -004 AAIP AI guide 2025, -005 BCRA AI supervision guide 2026), enforcement +2 (P4-ENF-AR-001 CNACAF, -002 Tucumán), coverage COV-AR-C1..C7 (C1 partial, C2 met, C3 partial, C4 partial, C5 none_found, C6 partial, C7 partial). Next: PE.
- 18:25 PE done: law +2 (P4-LAW-PE-002 DS 016-2024-JUS, -003 Law 32314), enforcement 0, coverage COV-PE-C1..C7 (C1 partial, C2 met, C3 none_found, C4 gap, C5 none_found, C6 partial, C7 partial). All seven countries done.
