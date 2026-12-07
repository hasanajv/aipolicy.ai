# Global Algorithm Register — research batch 1 (7 Dec 2026)

**What this batch is.** Entries the official registers published after the platform's baseline (data as of 17 Nov 2026), found by comparing each register's own record ids with the 9,821 existing entries. Every entry was read from the register itself (its own file, API or page). No search snippets, no other trackers.

## Block 2026-Q4 (Sep–Dec 2026): done for 11 sources, open for 25

| Source | How read | In source now | New (in batch-1.jsonl) | Notes |
|---|---|---|---|---|
| nl-algoritmeregister | bulk JSON | 1,688 | 30 | 4 baseline entries gone, 5 with a newer version (monthly refresh) |
| uk-atrs | GOV.UK search + content API | 161 | 6 | 2 baseline records updated 3 Dec 2026 |
| gb-sct-ai-register | pages | 35 | 1 | |
| ca-gc-ai-register | CKAN record | file of 28 Apr 2026 | 0 | unchanged |
| fi-helsinki-ai-register | page | 15 | 0 | unchanged |
| ca-toronto-ai-register | page | 3 | 0 | unchanged |
| us-nyc, us-sf, us-ct, us-ny-state, es-ct (Socrata) | file metadata | last changed 2026-04-10, 2026-08-06, 2025-12-08, 2025-12-30, 2026-07-08 | 0 | all before the baseline |

**Counts.** 37 candidate records: 36 for the independent check, 1 held (UK "Home Energy Advice": the record's phase says "production" while its text says the service is not yet live). 0 duplicates of existing ids. 0 records name a private person (one supplier employee's mailbox was left out; senior-owner fields were not collected). 30 records are Dutch: original text kept, English name and opening of the description added under "translation", marked "translation: aipolicy". 9 leads in leads.jsonl.

**Coding choices to check.** Technology was coded by the researcher only for the 6 UK records and the Scottish one (basis "extracted", quote given); policy area, function and role in decisions are "not_coded" for the platform's own rules. Dutch developer type is "not_stated" (the platform's rule decides). The Scottish status "planned" is a reading of the lifecycle stage "Initiation".

## Complete back to

- Existing sources were taken in full at the baseline, so the dataset stays **complete back to each source's own start, as of 17 Nov 2026**.
- For the 11 sources above it is now **current to 7 Dec 2026**. For the other 25 ingested sources the newest block (18 Nov–7 Dec 2026) is **not yet checked**: the block is not finished and no older block was started.

## Next round

1. Finish block 2026-Q4 for the remaining sources: US federal 2025 inventory and COTS file (raw.githubusercontent.com), EU JRC PSTW (look for an edition after 2026-09), Québec, Ontario, Canada's published Algorithmic Impact Assessments, Chile, Switzerland, Basque Country, Uruguay, Estonia, the French files, Vermont, Maryland, Washington, California, New Zealand, Brazil CNJ, NSW compendium.
2. First ingestion of registers not yet in the dataset (all years, newest first): Germany MaKI (needs a browser), Australia's transparency statements (decide the unit first), then the US state and city inventories in the source list marked "found, not ingested".
3. Older blocks for sources that keep only the latest year (New York City earlier reporting years, US federal 2024 and earlier, Brazil CNJ earlier waves): only with a rule against double counting.
4. Re-check the leads: Zurich AES register, Canada register version 2, a 2026 US federal cycle (expected early 2027).

## Sources that could not be reached (also in ../BLOCKED.md)

- www.digital.gov.au, www.dta.gov.au: no response.
- www.data.gouv.fr (API): no response.
- www.kratid.ee: HTTP 403. www.sanjoseca.gov: HTTP 403. github.com (organisation page): HTTP 403.
- maki.beki.bund.de: reachable, but the content is drawn by a script and could not be read with a plain request.
