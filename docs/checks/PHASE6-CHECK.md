# Phase 6 check: aipolicy AI Accountability Index (independent check, 8 Dec 2026)

Checked: `docs/INDEX-METHOD.md`, `docs/ACCOUNTABILITY-INDEX.md`, `api/src/modules/accountability-index/` (indicators.ts,
compute.ts, edition.ts), `api/src/routes/accountability-index.ts`, migration 381, `site/src/content/accountability-index.json`.
No code was changed.

How the sample was made: no edition existed, so I ran `computeData` (read only, nothing stored) on a **copy** of the
preview database (`phase1-pg-after`, copied on 8 Dec while the Phase 3 import was running; copy deleted afterwards).
Result: **67 jurisdictions with at least one value, 0 scored, 0 US states, 242 indicator values, 440 evidence links**.
Only 14 of the 29 indicators produced any value. Sources reported as "not used": 3 (Public AI Procurement, Procurement &
Vendor, Where to turn).

**Verdict: not ready for the first public edition.** The arithmetic follows the binding design. The coding from records
does not: two source joins silently return nothing (so pillar 1 is empty for everyone), several zeros are absence of
evidence, and about a third of the sampled values do not trace to a record with a source. The public wording claims
more than that. Nothing is public (switch off, no edition), so nothing wrong is live.

Severity: **A** = blocks the first edition; **B** = fix before the owner's ASK; **C** = smaller.

## 1. Method against "Design (binding)"

Follows the design: six equal pillars, 4-5 indicators each (29); yes/no or level, no raw counts; pillar = mean of
recorded indicators; 80% per pillar (4 of 5, 4 of 4), threshold not lowered; gap = pillar 1 minus mean of 2-6; incidents
not used anywhere in the SQL; 10 weightings x 2 aggregations, rank ranges, Cronbach's alpha; "Pilot edition"; "built for
peer review"; challenge route and firewall; first edition needs the owner; editions never deleted.

Findings:

| # | Sev | File | Problem | Fix |
|---|---|---|---|---|
| 1 | A | `indicators.ts` `LPM()` (line 89-98) | `lpm_laws.jurisdiction` holds names ("European Union", "Italy", "United States — California"), not codes. `collect()` drops every row that is not `XX`, `EU` or `US-XX`. So **R1-R5 (all of pillar 1) and E4 are recorded for nobody**: the 757 published matrix cells with a level (25 coded laws, 19 of them published and in force) are not used. Pillar 1 can never reach 4 of 5, so no jurisdiction can ever be scored and the paper-vs-practice gap can never be computed. The tests pass only because they do not exercise real jurisdiction names. | Map the law's jurisdiction to a unit code (join `intel_records`/countries, or an explicit map incl. US states), and add a test with the real names. |
| 2 | A | `indicators.ts` `SD_UNIT` (line 116-118) | Duties with `unit_code = 'self'` have `country` NULL and a name in `jurisdiction` ("European Union", "Italy", "Republic of Korea", "California", "Texas", "Colorado"). They are dropped the same way. The EU's own duties (Commission guidance, implementing rules) and all non-EU laws never count: **P3 is recorded for nobody**, and the EU cannot get pillar 2. | Resolve "self" units to the law's unit code; test with real data. |
| 3 | A | `edition.ts` `collect()` (line 164-165) | A source that returns rows which are all dropped, or no rows at all, is silent. "Sources not used" listed 3 sources; in fact 15 of 29 indicators had no value at all. The owner would read the coverage table without knowing that two joins are broken. | Report per source: rows returned, rows dropped (with the unit string), and list sources with 0 usable rows in "sources not used". |
| 4 | A | `indicators.ts` `UNIT()` (line 63) | US states are recognised only when `jurisdiction` is literally `US-XX`. Real records use names ("Connecticut", "San Francisco, California") or NULL. Result: the US-states table is always empty, and state actions are credited to the United States as a country (sample: *State of Texas v. Meta* counts for unit US). The design wants US states as a separate table. | Map state names to `US-XX`; decide and document whether state records also count for the federal unit (I recommend not). |
| 5 | A | `indicators.ts` `REGISTER_COVERAGE` (line 137-140), V1 and V2 | `none_found` is coded 0 for 33 jurisdictions. The row behind it is aipolicy's own desk search with no source and no URL (Austria: "One search (...): none found."; EU: note says "unverified, secondary"). `level` NULL is treated as national. This is absence of evidence counted as zero, against "Missing data never counts as zero" and rule 7 ("never guess"). | Code `none_found` as "not recorded" unless the row has a dated, documented search of named official places that the owner has accepted; never treat NULL level as national. |
| 6 | A | `indicators.ts` V2 (line 215-219) | (a) The same `none_found` row gives a second 0 in the same pillar (V1 and V2): one unsourced search fills 2 of the 4 values needed. (b) "Share of entries stating an impact assessment" is 0 for 7 jurisdictions and 0.05 for 2 because aipolicy's parser did not fill the field (8951 of 9858 entries "not_stated"); that measures our ingestion, not the jurisdiction. (c) Where there is no register, the indicator does not apply. | V2 not recorded where no register is held; publish the share only for registers whose field mapping was checked; otherwise not recorded. |
| 7 | B | `indicators.ts` `gov(..., {seenZero})`, E2/E3 `no(...)` | "No evidence found" is coded 0 for V3, V4, V5, T1, T2, E1, E2, E3, D1, D4. The method says so openly, but it is still missing evidence scored as zero, and the design allows no such exception. No such observation exists yet (0 rows), so nothing is affected today. | Owner decision (listed below). Until decided: code "no evidence found" as not recorded. |
| 8 | B | `indicators.ts` T1+T2, E1+E2+E3, P1+P2+P4 | One record fills several indicators of the same pillar: one GOV-IND-02 observation gives T1 and T2; one GOV-ENF-02 "no evidence found" gives three zeros (E1, E2, E3); for EU member states P1, P2 and P4 come from the same one or two duties (Sweden: pillar 2 rests on 2 records). This inflates coverage toward the 80% line, weights one fact two or three times, and inflates Cronbach's alpha. | One fact, one indicator: drop the shared fallbacks or merge the indicators; require P2/P4 to rest on a minimum number of due duties (e.g. 3) or show the count. |
| 9 | B | `indicators.ts` V1 (line 211) | "Register found whose entries are not held" = 0.5 marks a jurisdiction down for aipolicy's own backlog (9 jurisdictions). Free-text levels ("national (federal; ...)") match nothing and are dropped. | A found national register = 1 whether or not we hold its entries (with its URL); normalise `level`. |
| 10 | B | `indicators.ts` P2 (line 191-194) | "Deadlines met" codes `partly` as 0 = "not on time". Sample: Sweden P2 = 0, yet the record's own quote says Sweden notified on 30 Oct 2024, before the 2 Nov 2024 deadline. 10 jurisdictions have P2 = 0, most from one duty. The record does not support "deadline missed". | Count timing only where `delivered_on` is recorded; `partly` without a date = not recorded for P2. |
| 11 | B | `indicators.ts` E1, E3, E5 | E1 counts `preliminary_finding`, `overturned` and `closed_without_finding` as "a regulator decided a case" (and a non-binding equality-body opinion, NL). E5's rule says "final decision" but the code also takes `under_appeal` and `settled`. E3 "decisions published in full" is the share of our records with `official_decision_url`, and that field often holds a press release (Texas AG, EEOC) or a third-party copy (Kenya: cyrilla.org): 16 of 17 units get 1.0. | E1: final/settled/under appeal only, or rename. E5: align rule and code. E3: count only links whose source type is the decision text on an official site; else not recorded. |
| 12 | B | `indicators.ts` P5, D3 | These can only be 1 or "not recorded". Any unit where they are recorded gets a free 100 on that item. Today both are recorded for nobody (`recognition_kind` and `remedies_status` are empty in every published record), so two indicators are dead. | Give each a real "no" rule or remove them; do not count dead indicators in "29". |
| 13 | B | `indicators.ts` header (line 14) + `collect()` | "A yes outweighs an older no" is not what the code does: it takes the maximum with no dates, so an old "present" beats a newer confirmed "no". The rule texts say "otherwise GOV-..." (a fallback), the code and method §3 say "highest of all sources". | Pick one rule (I recommend: newest dated record wins within a source; matrix before Governance Implementation) and make text and code agree. |
| 14 | B | `indicators.ts` `LPM()` | "Absent" in one coded law is read as "binding law does not require it" for the whole jurisdiction. A country whose only coded law is narrow (e.g. a labelling rule) gets 0 for oversight or contest rights that sit in other laws not yet coded. EU member states get no credit for the EU AI Act or GDPR. | Record 0 only where the matrix marks the jurisdiction's coding as complete for that provision; state how EU law counts for member states. |
| 15 | B | `edition.ts` `withholdEdition` (line 186) | `DELETE FROM ts_points` breaks "never delete", and only this month's points go: a withheld edition of an earlier month keeps its points in the public series (`/unit/:code`). The error is swallowed by `.catch(() => {})`. | Mark points as withheld (or filter the public series by published edition id) and never delete; do not swallow the error. |
| 16 | C | `edition.ts` `collect()` (line 160) | A dataset id missing from `ds_datasets` is treated as public (`pub.has(...) &&`). | Unknown dataset = not used, reported. |
| 17 | C | `indicators.ts` V4 | `pr_procurements` does not exist on the preview database: a dead source. | Remove or point to the real table. |
| 18 | C | `edition.ts` `rows()`; `compute.ts` | CSV/Excel carry a single `rank` column beside the range (the page shows only the range: good). Pillar scores are rounded to 0.1 before the index and the ranks are computed. | Drop `rank` from downloads or name it "central rank (see range)"; aggregate unrounded, round for display. |
| 19 | C | `docs/ACCOUNTABILITY-INDEX.md` "Status" | Says Duties on the state is not public, so its indicators are not recorded. On the preview database its switch is on and P1/P2/P4 are recorded for 27 units. | Correct the sentence after fixes 1-2. |
| 20 | C | `indicators.ts` 24 `gov()` sources | 24 of the 29 indicators lean on Governance Implementation indicators that have no confirmed observation (only GOV-REG-01 has any: 7). Not an error, but the method reads as if these sources exist. | Say so in the method ("no observations yet") and add them to the monthly research list. |

## 2. Sample of 15 computed values (traced to record and quote)

| # | Unit, indicator, value | Records behind it | Result |
|---|---|---|---|
| 1 | NL V1 = 1 | Register `nl-algoritmeregister` (1691 entries held) + GOV observation 112, both to algoritmes.overheid.nl | Traces. |
| 2 | NL V2 = 0.3164 | "entries:NL — 1691 register entries held", no official URL | **Does not trace**: an aggregate, no record, no source (finding 21). |
| 3 | GB V2 = 0.6718 | "entries:GB — 195 register entries held", no URL | **Does not trace** (21). |
| 4 | AT V1 = 0 | `coverage:535` "Coverage check: Austria (none_found)", no URL; note "One search ...: none found" | **Absence of evidence as zero** (5). |
| 5 | AT V2 = 0 | the same row | **Same, counted twice** (6). |
| 6 | US E3 = 0.9167 (12 records) | incl. Texas AG press release, EEOC press release, private suits | Traces to records, but the value overstates: press releases counted as "decision text"; a state case counted for the US (4, 11). |
| 7 | IT E5 = 1 (8 records) | Garante decisions (docweb 9703988, 9751362, 10269571 ...) on garanteprivacy.it | Traces. |
| 8 | KE E2 = 1 | EN-B45C6608, judgment with quote; link is cyrilla.org, not the court | Traces to a record; **source is not an official primary source** (rule 5). |
| 9 | NL E1 = 1 (5 records) | AP fines (toeslagen, Clearview, Uber), AP report on DUO, College voor de Rechten van de Mens opinion | Traces; two of five are a report and a non-binding opinion (11). |
| 10 | FR P4 = 0.75 (2 duties) | SD-eu-ai-act-029:FR (Commission list, quote) and 036:FR (partly; quote from the ombudsmen network page) | Traces, with quotes. |
| 11 | SE P2 = 0 (1 duty) | SD-eu-ai-act-036:SE, status partly; quote: notified 30 Oct 2024 | **Value not supported by the record** (10). |
| 12 | NL D1 = 1 (3 records) | AP, College, Nationale ombudsman complaint pages | Traces to official pages; the records have no quote; they are general complaint routes, not routes "for automated decisions". |
| 13 | NL D2 = 0.5 | the same three records, "documented procedure" | Traces; same records as D1 (8). |
| 14 | CA T2 = 1 (9 records) | Peer reviews of Algorithmic Impact Assessments on open.canada.ca | Traces. |
| 15 | SI P1 = 0.5 | SD-eu-ai-act-029:SI, partly, quote from gov.si | Traces, with quote. |

Count: **9 of 15 trace cleanly** to published records with an official source; **6 do not** (2 aggregates without a
record, 2 unsourced zeros, 1 value the record contradicts, 1 overstated share). Across the whole run, **78 of 440
evidence links have no official source URL** (all from the register coverage check and the V2 aggregate).
"Not recorded" is used correctly where no row exists; nothing is imputed; the 0-scored result is honest.

| # | Sev | File | Problem | Fix |
|---|---|---|---|---|
| 21 | A | `indicators.ts` `REGISTER_IA_SHARE`, `REGISTER_COVERAGE`; `edition.ts` `Ref` | Evidence for V2 and for register zeros is a made-up reference (`entries:NL`, `coverage:535`) with `official_url` NULL. The design says anyone can click from a score to the register entry that produced it. | Link the register source record(s) with their official URL and a filtered list of the entries; no zero without a sourced record. |
| 22 | B | `edition.ts` `Ref` | Evidence links carry title, page and URL but not the quote. Duties, enforcement and matrix cells have a quote in the database; Remedy, Evaluation and Impact Assessment samples have none on their first source. | Carry the quote (or "no quote recorded") in the evidence; add missing quotes to the monthly research list. |
| 23 | B | records `EN-B45C6608` (Kenya), `EN-11B6A1D8`, `EN-2A4534BD` | `official_decision_url` is a third-party copy or a press release typed as "official decision". Records, not index code, but they move E3. | Fix in the Enforcement tracker (Phase 3 importer owner): link the court/regulator text, or type the source as press release. |

## 3. Wording (claims against what the records can prove)

Fine: "Pilot edition"; "Built for peer review; not audited"; no "peer-reviewed", "verified", "countries tracked";
"jurisdiction" used throughout; pages hidden until an edition exists; demo data marked "(sample)" on invented units.

| # | Sev | File | Problem | Fix (proposal for the wording pack; not applied) |
|---|---|---|---|---|
| 24 | A | `site/src/content/accountability-index.json` `featured.text`, `page.description`, `page.lede` | "Every score links to the records behind it" / "every score linked to its evidence" is not true for V2 and for register zeros (78 of 440 links). | True only after 5, 6, 21. Until then: "Scores link to the records behind them; where a value rests on a coverage check this is stated." |
| 25 | A | same file, `method.sections` "Only our own published records" | "each resting on an official primary source" is not true for coverage checks, the V2 aggregate, and records linked to third-party copies. | "each linked to its source; most are official primary sources, and the source type is shown". |
| 26 | A | same file, `method.sections` "Indicators" | "an official search that found no register": the search is aipolicy's own, not official. | "a documented search by aipolicy of named official sites that found no register" (and only if finding 5 is fixed that way). |
| 27 | B | same file, `method.sections` "Missing data"; `page.standingNote`; `INDEX-METHOD.md` §3 | "Missing data never counts as zero" stands beside "a recorded search that found nothing also counts as 0". Both cannot be claimed without the exception in the same sentence. | State the exception next to the claim, or remove the exception (finding 7). |
| 28 | B | same file, `jurisdiction.overTimeNote`; `routes/accountability-index.ts` `over_time_note` | "A past month is never rewritten" while withholding deletes points and an edition of the same month overwrites them. | Fix 15, or say "a published month is changed only when its edition is withheld or replaced; this is listed". |
| 29 | C | `INDEX-METHOD.md` §3, `docs/prompts/MONDAY-PROGRESS.md` | "29 indicators" while 15 have no data and 2 cannot have any (12). | Add a per-indicator "data today" column to the method. |
| 30 | C | `indicators.ts` D1 name and question | "route to complain about an automated decision" is coded from general complaint routes of a DPA or ombudsman. | "official complaint route that covers automated decisions", or require the record to say so. |

## For the owner (also to be listed under "Waiting for owner")

1. Should a recorded search with "no evidence found" count as 0 (now: yes, for 10 indicators and for the register
   coverage check), or as "not recorded"? The binding design says missing data never counts as zero.
2. Do EU-level laws (AI Act, GDPR) count for each member state's pillar 1?
3. Do US state actions also count for the United States as a country?

## Not checked
Admin screen behaviour in the browser, the monthly-update step end to end, CSV/Excel files, the map, layouts at
390/1366 px. The copy of the database was taken while an import was writing to it; counts may differ slightly from
the final preview database.

**Status of the wording findings 24–30 (final clean-up, 8 Dec 2026).** 24–28: the page texts already read as proposed or
are true after the method 1.1 coding fixes (owner decision 3; `site/src/content/accountability-index.json`). 29: the
method lists "Data today" per indicator (`INDEX-METHOD.md` §3); the method has 28 indicators. 30: applied — the D1 question
now reads "Is there an official complaint route that covers automated decisions?" (`indicators.ts`, `INDEX-METHOD.md`;
Changelog v1.24.0).
