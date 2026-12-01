# Provision Matrix, batch 3: second (blind) check

Date: 1 December 2026. Checker: Claude Fable 5.2, independent run. Codebook v3 plus the v3.1 notes of `candidates.md` §2–§2a.
Files: `cells.json` (183 rows: 124 for Task A, 59 for Task B), `blind.py` / `blind.json` (my codings, written before `release-3.json` was opened), `cmp.py`, `build.py`.

## Method and limits

- Task A: I read the saved official texts and coded all 31 provisions for each of the four laws before opening `release-3.json` or any coder file. Then I compared cell by cell.
- GDPR: I read the articles I relied on in the saved text (Articles 1–5, 8–15 in part, 22, 24–36, 42, 51, 57–58, 77–84, 89, 94–99). I did not read the recitals or the remaining articles line by line. Peru, the NYC rule, the India Gazette notification (English part) and Parts I–II of the consolidated India Rules were read in full; Part III of the India Rules (digital media) and the MeitY FAQ were not read.
- Quotations: checked by program against the saved texts (letters and digits only), for all ten laws of release 3: every quotation is found. For the four laws I also checked that each sits in the cited article (by position, and by hand where a heading is broken in the text layer).
- Task B: the 59 before/after pairs match a fresh diff of `release-3.before-check.json` against `release-3.json` (exactly 59 cells differ). The six laws I did not blind-code (Illinois HB 3773, SB 315, BIPA, California SB 1119, and the others) were checked only on the changed points, against the saved texts.

## Task A: agreement on the value (blind)

| Law | Same value | Confirmed | Disputed | Needs a person |
|---|---|---|---|---|
| EU GDPR | 29 / 31 | 31 | 0 | 0 |
| Peru, Regulation of Law 31814 | 31 / 31 | 30 | 0 | 1 |
| India, IT Rules amendment (SGI) | 26 / 31 | 28 | 1 | 2 |
| NYC DCWP rules (6 RCNY 5-300 ff.) | 27 / 31 | 30 | 0 | 1 |
| **Total** | **113 / 124 (91 %)** | **119** | **1** | **4** |

"Confirmed" with a different blind value means: both values are defensible under the codebook and the coder's reasoning is consistent with it (the note in `cells.json` says why).

### Differences in value (11)

| Cell | Mine | Coder | Verdict |
|---|---|---|---|
| GDPR risk_management | present | partly | confirmed (no named risk system; v2 sentence) |
| GDPR transparency_users | partly | present | confirmed (Art. 13(2)(f) fits "AI is used in a decision") |
| India ai_definition | partly | present | confirmed (same practice as China's labelling measures, release 2) |
| India documentation_logging | not found | partly | confirmed (principal rule 3(1)(g),(h); scope choice) |
| India local_representative | not found | partly | confirmed (principal rule 4(1); scope choice) |
| India redress | partly | present | confirmed (rule 3A(3)); other principal-rule duties were coded "partly" |
| India systemic_risk_threshold | partly | not found | **needs a person** (see below) |
| NYC data_governance | partly | present | confirmed (data used to test the tool) |
| NYC conformity_assessment | present | partly | confirmed (implementing-instrument rule) |
| NYC enforcement_authority | not found | partly | confirmed (Department named in the preamble, no sanction power) |
| NYC entry_into_force | not found | present | **needs a person** (see below) |

Most India differences come from one choice: I coded only what the 2026 amendment inserted or changed; the coder also coded general duties of the 2021 Rules "through which they operate". The coder states this in the text version, so I accept it, but it is not applied evenly (next section).

## Disputes and points for a person

1. **India, human_oversight: disputed.** The note says "No human oversight duty". The text has one: rule 4(4), second proviso, "such intermediary shall implement mechanisms for appropriate human oversight of measures deployed under this sub-rule, including a periodic review of any automated tools". Rule 4(4) is within the instrument: the amendment itself changed it (G.S.R. 120(E), rule 4(b): "endeavour to deploy" became "deploy appropriate technical measures") and new rule 2(1A) extends rule 4(4) to synthetic information. My own blind value was also "not found" (I treated the proviso as old text); on comparison, under the coder's wider scope, "partly" is the consistent value (significant social media intermediaries only; oversight of detection tools), citing rule 4(4). At the least the note must be corrected. The text version's list of changed provisions also leaves out rule 4(4), rule 3(1)(d) (three hours) and rule 3(2) (seven days, thirty-six hours, two hours).
2. **India, post_market_monitoring: needs a person.** Same basis: rule 4(4), third proviso (periodic review of automated tools for accuracy, fairness, bias, privacy, security). "Partly" is arguable if rule 4(4) is in scope.
3. **India, systemic_risk_threshold: needs a person.** Rule 4(1A) places extra duties on a "significant social media intermediary", defined by a number of registered users that the Government notifies (rule 2(1)(v)). The codebook says classes of operator by size are coded under the threshold provision, and "partly" where the criterion is fixed and the figure left to later rules. The coder's "not found" follows California SB 942 in release 2 (platform threshold, not a model or tool provider). The lead should decide the boundary once for both.
4. **NYC rules, entry_into_force: needs a person** (also one of the 59 changed cells). The Notice of Adoption has no effective-date clause. The cell is "present", 2023-07-05, on a sentence of the Department's page about the start of enforcement (not a legal text, and not an effective date) and on a rules-portal page that was not saved. The date is plausible. Until a person saves the portal or City Record page, the strict reading of the codebook is "not found in the text" or "partly" with the date kept as an official note.
5. **Peru, entry_into_force: needs a person** for the date only. Value and quotation are right. My count of 90 working days from 10 September 2025: 20 January 2026 with statutory holidays only; 22 January 2026 if 26 December 2025 and 2 January 2026 were non-working days for the public sector. "A partir de los noventa días hábiles siguientes" may also be read as the day after the ninetieth. 22 January 2026 on the record is within the range but not proven.

## Task B: the 59 changed cells

58 confirmed, 1 needs a person (NYC entry_into_force, point 4 above).

- **Illinois SB 315, penalties (min_amount removed): confirmed.** Section 18(e)(1): "a civil penalty of $1,000 for each day" is a fixed daily amount, not a minimum. Section 25(a) states only ceilings ($1,000,000; $3,000,000). The same field in New York RAISE (release 2) should be removed for consistency: lead decision.
- **Illinois SB 315, territorial_scope present → partly: confirmed.** Words on place appear only in Section 18 ("in whole or in part in this State").
- **India, prohibited_practices partly → not found: confirmed** (also my blind value). Rule 3(3)(a)(i) is a duty to deploy measures against named unlawful output content: accuracy only under the v3.1 sentence.
- **India, incident_reporting not found → partly (rule 3(1)(l)): confirmed**, quotation word for word. **India, entry_into_force**: now quoted from the Gazette, rule 1(2); confirmed, 20 February 2026.
- **California SB 1119**: penalties ("not more than" $5,000 and $15,000: ceilings, no minimum) and the note on the two versions of § 21814: confirmed against the saved text.
- **GDPR**: penalties (Article 83(4) is a ceiling; no minimum) and accuracy_security (now Article 32(1)(b)): confirmed. 18 prefix-only changes confirmed.
- **Illinois BIPA**: accuracy_security partly → not found and Sec. 15(e) moved to data_governance: confirmed against Sec. 15(e). 27 prefix-only changes confirmed. All 62 notes of the two general laws start with "General law, not AI-specific:".
- **Illinois HB 3773, territorial_scope note**: confirmed; the quoted words are a fragment of 5/2-101(B)(1)(a).

## Timeline issues for the four laws (`provmatrix-b3/timeline.json`)

- **India:** every provision has `applies_from` 2026-02-20, including duties of the 2021 Rules that the amendment did not create: documentation (rule 3(1)(g),(h)), incident reporting (rule 3(1)(l)), local officers (rule 4(1)), redress (rule 3A, added in 2022), penalties (rule 7). These applied before 20 February 2026. Only the amended parts (labelling, definition, deadlines) start on that date. Should be corrected or noted before the Deadlines Calendar uses it.
- **India:** whether the draft Second Amendment Rules (30 March 2026) were notified is not established; it would change rule 3(3)(a)(ii).
- **Peru:** `general_application` is empty and the provisions that are not phased (prohibited uses of Article 23, risk classes, complaints channel, sandbox) have no `applies_from`. They apply from entry into force (20–23 January 2026, unverified). The phased dates (10 September 2026 to 2029) are counted correctly from the day after publication and are end-of-period deadlines ("no mayor de"), as labelled. The 180-working-day deadline for the ethical guidelines (Second Final Complementary Provision) is not in the timeline (a State duty).
- **NYC rules:** `general_application` 2023-07-05 rests on evidence that is not saved (point 4).
- **GDPR:** 4 May 2016, 24 May 2016 (computed, correct), 25 May 2018: no issue.

## Other remarks

- Peru: 31 of 31 values identical; quotations all inside the cited articles (Article 31's heading is split over five lines in the text layer; checked by hand). Several cells are "present" for public bodies only under the "public bodies as deployers" rule; the notes say so.
- NYC enforcement_authority quotes the Notice preamble, not a rule section; the citation says so.
- Not checked by me: amendment status of any of the four laws (the coder marks Peru, India and NYC as "not completed").

## Re-check after the coder's follow-up changes (same day)

- India human_oversight, post_market_monitoring (both now "partly", rule 4(4), provisos quoted word for word) and systemic_risk_threshold (now "partly", rule 2(1)(v), users field): **confirmed**. The dispute and two of the four "needs a person" points are closed. Task A now: 122 confirmed, 0 disputed, 2 need a person (NYC and Peru entry-into-force dates).
- `release-1-2-v31-patch.json`: New York RAISE min_amount removed: **confirmed** (§ 1428(5)(a): "one thousand dollars for each day"; § 1427(1) ceilings only). California SB 942 systemic_risk_threshold → partly, 2,000,000 users: **confirmed** against § 22757.1(i)(1); it rests on the lead decision, since the figure is in the text. Still open for the lead: China anthropomorphic AI threshold (present) and SB 942 penalties min_amount 5,000 (the text says "in the amount of five thousand dollars": a fixed amount, not a minimum).
- Still to fix: India timeline `applies_from` for human_oversight and post_market_monitoring should not be 2026-02-20 (provisos of 2021).
