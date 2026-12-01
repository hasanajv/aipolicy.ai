# Duties on the state, release 1: independent check

Checked on 1 December 2026 by an independent AI verification run, separate from the coding run. This is the separate verification run required by lead decision 10 and the owner's first-release rule (design section 3.4). Nothing is published by this check. Information, not legal advice.

Files: `verdicts.json` has one entry per duty (91) and one per tracked delivery row (133), each with a verdict and per-field verdicts. This note gives the method, precision per field, the release gate, every correction, and the rows a person must read.

## 1. What was checked, and how

- **Duty quotations (91).** Each quotation and deadline quotation was looked for in the saved official text named in the row (`api/data/law-provisions/texts/`), with whitespace normalised. The file's sha256 was checked against the row. All 91 were found word for word, all hashes match, and all quotations are 600 characters or fewer.
- **Inclusion, type, addressee, deadline (91).** Each duty was read against the inclusion rule (design 3.2: obligation; government body; discrete public act; not a duty on parliament to legislate), the closed type list, and the deadline rules. Every computed date was worked out again: Italy +120 days = 2026-02-07, +90 days = 2026-01-08, +12 months = 2026-10-10; EU Article 97(2) = 2028-11-01; EU Article 99 = 2025-08-02 under Article 113(b).
- **Delivery evidence (68 rows with an address, 50 distinct addresses).** Every address was fetched again by program into a fresh folder. The quotation was looked for exactly (whitespace normalised), then by letters and digits only. 65 matched on the first fetch. Germany's KI-MIG PDF matched exactly on a later fetch, with the same sha256 as recorded. Italy's Law 132/2025 Article 20(2) matched on the live Normattiva article page, which prints accented letters where the saved text has apostrophes. One row could not be matched at the official source: the Korean Enforcement Decree (see section 4). Every evidence publisher is an official kind from the evidence rule.
- **Statuses.** Each status was checked against its evidence, its part_note and lead decisions 1 to 4. Done-after-deadline and done-before-deadline dates were compared at their own precision (all day precision; California SB 53 § 22757.14 is month 2026-11 against 2027-01-01, which is before at month precision).
- **Absence rows (14).** Each row was checked against `search-places.json` and its own `sd_searches` records for the as_of date. The independent check also read the Commission's list of single points of contact again ("-" for Austria, Belgium and Croatia; "Last update 25 November 2026"). For the 11 Union-level rows, the required places (Service Desk resources pages 0 to 3, regulatory-framework page) and the optional Board, Office and Enforcement pages were read again, and the row's terms were searched; no notice was found. The Belgian gazette and the FPS Economy pages were tried again: they still answer only with a script challenge.
- **not_assessed and not_yet_due rows.** Checked that they make no claim and carry no evidence fields, and that every not_yet_due date is after 1 December 2026. The 270 untracked Member-State rows are all not_assessed, with no evidence fields.
- **Banned words.** The six banned words of design section 3.11 (and the stem of the last) were searched in every string field of `duties.json`, `delivery.json`, `search-places.json` and `verify.json`, and in REPORT.md, LEAD-DECISIONS.md and SOURCES.md. None was found, before or after the corrections.

## 2. Precision per field

Precision = confirmed ÷ (confirmed + corrected). Rows that are not confirmed are not decided; they wait for a person.

| Campaign | Field | Confirmed | Corrected | Not confirmed | Precision |
|---|---|---|---|---|---|
| Duties | quote | 91 | 0 | 0 | 1.000 |
| Duties | deadline | 89 | 0 | 2 | 1.000 |
| Duties | addressee | 89 | 0 | 2 | 1.000 |
| Duties | inclusion (extra) | 89 | 0 | 2 | 1.000 |
| Duties | duty_type (extra) | 91 | 0 | 0 | 1.000 |
| Delivery | status | 131 | 2 | 0 | 0.985 |
| Delivery | evidence_quote | 67 | 0 | 1 | 1.000 |
| Delivery | delivered_on | 27 | 0 | 1 | 1.000 |
| Delivery | evidence address official (extra) | 68 | 0 | 0 | 1.000 |
| Delivery | absence rule (extra, 14 rows) | 13 | 1 | 0 | 0.929 |
| Delivery | no claim in not_assessed rows (extra, 37 rows) | 33 | 4 | 0 | 0.892 |
| Delivery | note matches status (extra) | – | 1 | – | – |

Rows as a whole:

- **Duties:** 87 confirmed, 0 corrected, 4 not confirmed. Precision 1.000 on 87 decided rows.
- **Delivery:** 126 confirmed, 7 corrected, 0 not confirmed. Precision 0.947 on 133 decided rows. Of the 7 corrections, 2 change a status. The other 5 only change the wording of a note: 4 notes in not_assessed rows made absence statements, and 1 note was out of date.

## 3. Release gate (design section 3.4: min_precision 0.95, MIN_DECIDED 20)

The design defines the gate per campaign, on the fields named for it:

- **Duties campaign** (quote, deadline, addressee): 269 field verdicts decided, 0 corrected. Precision **1.000**. **PASS.**
- **Delivery campaign** (status, evidence_quote, delivered_on): 227 field verdicts decided, 2 corrected. Precision **0.991**. **PASS.**

**Gate result: PASS.** Both campaigns are at or above 0.95, and each has far more than 20 decided rows.

Caveat: when whole delivery rows are counted, and wording-only note fixes count as errors, the delivery precision is 0.947, just under 0.95. The gate as designed does not measure notes. The owner should know that this stricter reading falls just short. All note fixes are applied.

The gate passing does not release the rows in section 5. They stay for a person, as do the rows the lead already flagged for a person (`needs_person_review`).

## 4. Corrections applied

All corrections are in `api/data/state-duties/release-1/delivery.json` and `duties.json`. Each is also listed in `verdicts.json`, with the old and new values.

### Status corrections

1. **SDD-0314, Article 70, Belgium: no_official_notice_found → not_assessed.**
   - The absence rule says an unreachable required place blocks "no official notice found".
   - For an Article 70 Member-State unit, the national official gazette is where a designating act is published. The design names the gazette first among the places to declare. In the Austrian and Croatian rows, the gazette search is the actual basis of the absence statement.
   - The Belgian gazette (P-BE-GAZ) and the declared national place (P-BE-NAT70) both answered with a script challenge on 1 December 2026. The independent check re-tested both and got the same result.
   - Their flag `required: false` was set during the follow-up research. Its only effect is to let the status rest on the two Commission places. Those places cannot show that no national notice exists: the Commission's own list marks designations still pending national adoption.
   - So the gazette is a required place by the rule, and the status may not stand. The note was rewritten to make no claim, and needs_person_review was set to true.
2. **SDD-0388, Korea AI Basic Act, Enforcement Decree (SD-kr-ai-basic-act-007): done → not_assessed.**
   - The owner's rule says the check must fetch the official source and find the words. law.go.kr was fetched three ways (the current-law page, lsInfoP and lsInfoR). The addenda line `<대통령령 제36053호, 2026. 1. 21.>` was in none of the responses, because the page is built by script.
   - The words exist only in the repository's saved copy (`kr-decree.txt`). The second pass had already marked the row `not_found (confirmed_in_saved_text)`.
   - The brief says unconfirmed evidence does not stay as claimed. The evidence fields were cleared and the note now makes no claim.
   - The withdrawn evidence is kept in full in `verdicts.json`: URL, quotation, date 2026-01-21 and its basis. A person who opens law.go.kr in a browser can restore it.

### Note corrections (the status is unchanged)

3. **SDD-0365, Article 77, Spain (partly).** The note still read "Not yet checked by aipolicy … No statement about delivery is made for this unit". That is the release-1 text, and it contradicts the row's status and its BOE evidence. It was replaced with a note that describes the evidence and what was not read.
4. **SDD-0017, SDD-0018, SDD-0019 (EU Articles 60(1), 92(6) and 101(6), all not_assessed).** Each note said "Nothing on … was found on the Service Desk resources pages". That is an absence statement inside a not_assessed row. The sentence was removed.
5. **SDD-0023 (EU Article 65(6), not_assessed).** The note said the Board page "does not name the two standing sub-groups". That is an absence statement. It was replaced with "Whether the two standing sub-groups of Article 65(6) exist was not decided".

### Evidence added by this check (the claimed values were correct; not counted as errors)

- **SDD-0012 (Article 56(6)).** The basis now cites Commission Opinion C(2025) 5361 of 1.8.2025, which prints the full date. The coder had inferred the year 2025, because the Board page says only "On 1 August".
- **SDD-0389 and SDD-0390 (Colorado).** The adopted rule text (`November_18_Final_Double_Redline.docx` on coag.gov) was opened. Its statement of basis cites § 6-1-1704(4) and § 6-1-1705(3) as amended by SB26-189, so the rules cover both duties. This was added to the notes.
- **SDD-0373 (Italy Article 12(2)).** The decree PDF was opened. It sets the Observatory's tasks, composition and functioning. The note was updated.

### Flags set on duties (`recheck: true`, with `recheck_reason`)

No values were changed. See section 5.

## 5. Rows for a person

### Not confirmed by this check

| Row | Why |
|---|---|
| SD-kr-ai-basic-act-002 (Article 7(1)) | **Inclusion.** The quotation creates the committee by law ("…위원회를 둔다") and places no act on a named body. Coder decision 3 excludes such passages, as it does for the Texas council and the EU Board. Either re-quote the duty to Article 7(4), point 4 (members appointed by the President) or reject it. Its delivery row SDD-0383 is confirmed on its evidence, but depends on this decision. |
| SD-us-ca-sb53-006 (Gov. Code § 11546.8(a)) | **Inclusion.** "There is hereby established … a consortium" creates the body by statute. No act of setting it up is placed on a named body, and the framework duty is already SD-us-ca-sb53-007. Reject or re-quote. Its delivery row is not_assessed, so it makes no claim. |
| SD-us-ca-sb53-003 and SD-us-ca-sb53-005 (§ 22757.13(g), § 22757.14(d)) | **Deadline.** "Beginning January 1, 2027, and annually thereafter … shall produce a report" says when the yearly duty starts, not when the first report is due. Compare § 22757.14(a), "On or before January 1, 2027". Read as a deadline, both rows would show "deadline passed" from 2 January 2027. Decide between recurring (first due 2027-01-01) and none_stated with recurrence P1Y. Their delivery rows (not_yet_due) are correct under both readings today. |

### Corrected to not_assessed; a person can restore them

| Row | What to do |
|---|---|
| SDD-0314 Belgium, Article 70 | Search the Moniteur belge in a browser. If no designation is found and the gazette was read, the absence status can be restored with that search recorded. If a designation is found, set the status from the act. |
| SDD-0388 Korea, Enforcement Decree | Open law.go.kr in a browser and read the addenda. If the line is there, restore the evidence kept in `verdicts.json`. |

### Already flagged by the lead; confirmed by this check, but still for a person

- **Cyprus, Article 70 (SDD-0317):** "done" on the national source, while the Commission list marks Cyprus "*".
- **Netherlands, Article 77 (SDD-0359):** done_after_deadline on the date of the list itself (19-11-2024). An earlier publication was not searched for.
- **France, Article 77 (SDD-0349):** "partly", on a Défenseur des droits statement republished on the European Ombudsman's network site.
- **Austria and Croatia, Article 70 (SDD-0313, SDD-0316):** no_official_notice_found. The absence rule is met, and both rows name a government.
- **The 13 Article 70 rows with as_reported_by_commission, and the 8 Article 77 rows that are not assessed.**
- **The 54 Member-State rows as a whole, as the lead recommends.**

## 6. Observations that are not corrections

- `search-places.json` was not changed: the brief limits writes to `delivery.json`, `duties.json` and this folder. The `required` flag of the national gazettes for Article 70 units (P-AT-GAZ, P-HR-GAZ, P-BE-GAZ) should be set to `true` before import, so that the database rule `sd_absence_listed` enforces what section 4 applies here.
- EUR-Lex is listed for the EU unit but is treated as required only for `implementing_rules` duties. None of the 11 Union-level absence rows is of that type, so the rule holds. A person may still want EUR-Lex read for SD-eu-ai-act-037 (a Commission designation decision could appear there).
- Lead decisions 1 to 7 were applied consistently in the rows, with one exception: the Spanish note (correction 3).
- `delivery.json` `status_counts` were recomputed after the corrections. All rows: done 32, done_after_deadline 8, partly 13, as_reported_by_commission 14, no_official_notice_found 13, not_yet_due 14, not_assessed 309. Tracked rows: done 32, done_after_deadline 8, partly 13, as_reported_by_commission 14, no_official_notice_found 13, not_yet_due 14, not_assessed 39.
- REPORT.md was not changed. Its section 7 counts predate this check.
