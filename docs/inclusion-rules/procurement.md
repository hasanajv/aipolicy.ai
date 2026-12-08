# Inclusion rules: Public AI Procurement

Version 1, 8 Dec 2026. Read `COMMON.md` first. **Status: draft, not yet tested.** On 8 Dec 2026 judge B had started this
group (615 items and 474 leads) but written no decision yet, and judge A had not started, so there are no paired decisions
to measure. The tests turn the written search rules (`docs/PROCUREMENT.md` §3, `ppr_search_rules` UK-1, EU-1, US-1) and the
hold categories of the items file into ordered questions; they must be tested (`tests/run_test.py procurement`) once both
judges have finished. The largest hold categories show where judges are most likely to disagree: "uncertain" (334
items) and "AI not shown to be the thing bought" (231).

## Definition: what counts as a record

One record = **one contract award or one tender, as one official notice states it**, in which **what is bought is an AI or
automated-decision system, or a service to build, supply, host, run, test or evaluate one**. The same award on two portals
of one jurisdiction is one record with both links.

## Tests, in order (stop at the first "no")

| # | Question | If no |
|---|---|---|
| P1 | Is there **no** published record of the same notice (notice id, award id; the same award on SAM.gov and USAspending is one)? | `DUPLICATE` |
| P2 | Is the notice itself opened on the official portal (TED, Contracts Finder, Find a Tender, SAM.gov, USAspending), published from 1 Jan 2024, an award or a tender? | `SOURCE_NOT_OPENED` / `OUT_OF_SCOPE` |
| P3 | Do the **notice's own words** say that what is bought is an AI or automated-decision system, or a service to build, supply, host, run, test or evaluate one? Quote the words (`why_ai_quote`). Test in this order: (a) a keyword of the language list in the title or description, used for the thing bought (not for bidding rules, strategy or one item among many); (b) short forms (AI, KI, IA …) only as whole capitalised words, and in EU notices only with a CPV code in 48000000 or 72000000; (c) a two-word description that is only the keyword ("ARTIFICIAL INTELLIGENCE") with nothing else is **not enough**: the notice must say what is bought. | `AI_NOT_THE_THING_BOUGHT` (final unless a fuller notice is found) |
| P4 | Is it none of the exclusions: generic IT where AI is absent or a possible future feature; "smart", "intelligent", "automated" or "digital" without AI words; training, conferences, policy advice or research about AI with no system built, supplied or tested; other meanings of AI (avian influenza, artificial insemination, Adobe Illustrator, initials, codes); RPA or number-plate recognition with no AI words? | `EXCLUDED_BY_RULE` (final) |
| P5 | Is the buyer stated by the notice? | `BUYER_NOT_STATED` (re-admit) |
| P6 | Does the record use the notice's own figures with their meaning (award ceiling vs amount obligated so far) and never add amounts up as spending? | fix, never reject |
| P7 | Is a supplier who is a named private individual (sole trader) removed, and buyer contact names and e-mails never copied (C6)? | fix, never reject |

## Boundary cases (from the hold categories; to be confirmed by the judges)

| Case | Decision under these rules |
|---|---|
| PP-01F34B01, USAspending award whose whole description is "ARTIFICIAL INTELLIGENCE" | P3(c): the notice does not say what is bought. Reject `AI_NOT_THE_THING_BOUGHT`, re-admit if the SAM.gov notice for the same award describes it. |
| Notices for AI training courses or an AI strategy study | P4: no system built, supplied or tested. Reject `EXCLUDED_BY_RULE`. |

## Reason codes added by this dataset

| Code | Test | Re-admit? |
|---|---|---|
| `AI_NOT_THE_THING_BOUGHT` | P3 | yes, if a fuller notice is found |
| `EXCLUDED_BY_RULE` | P4 | no |
| `BUYER_NOT_STATED` | P5 | yes |
