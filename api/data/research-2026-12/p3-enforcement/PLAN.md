# Phase 3, dataset 1 (AI Enforcement & Litigation Tracker): scan and plan, 7 Dec 2026
1. Existing: 183 published Incident Map cases, of which 133 are enforcement candidates (list in existing.tsv); the tracker itself has 1 published EN- record. New records must not repeat these.
2. Scope is far bigger than one round (2018-today, about 40 authorities plus courts): estimated 600-900 qualifying actions in total. This round does the newest blocks only; older blocks are "next round".
3. Block A (exceptions first): matters still open whose status can change or with a date in the next 60 days (EU/IE/UK Grok inquiries, pending FTC 6(b)/chatbot matters, appeals pending). Expected 5-10.
4. Block B, Sep-Dec 2026 (2026-Q4 plus Sept): EU DPAs (CNIL, Garante, AEPD, AP, DPC, IMY, Datatilsynet, German state DPAs, EDPB register), expected 10-20; sources: authorities' own decision pages and press releases.
5. Block B, UK: ICO enforcement page, Ofcom bulletins where AI is central, tribunals (BAILII/judiciary.uk); expected 3-6.
6. Block B, US: FTC press releases and cases, CFPB, EEOC, attorneys general of CA, NY, TX, IL, MA; courts via the court's own opinion (CourtListener for docket identification only); expected 10-20.
7. Block B, other: Canada OPC, Brazil ANPD, Korea PIPC, Japan PPC, Australia OAIC (host recorded as blocked earlier today), CJEU (curia); expected 5-10.
8. Block C, rest of 2026 (Jan-Aug), same sources, newest first; expected 40-70; done only as far as the hour allows, stopping at a block boundary.
9. Block D, 2025 and earlier years, one year per block: next round (expected 80-120 for 2025; 400+ for 2018-2024).
10. Method: every record from the opened primary source with quotes; trackers and news as leads only; held: named private individuals, unproven allegations without the subject's position, uncertain. Output: batch-1.jsonl, leads.jsonl, batch-1.md.
