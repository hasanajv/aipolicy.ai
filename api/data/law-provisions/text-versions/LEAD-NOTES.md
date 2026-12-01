# Text versions: seed and Wave A — notes for the lead (1 Dec 2026)

Package P6 of `docs/architecture/DESIGN-OVER-TIME-AND-STATE-DUTIES.md`. Written by Claude Fable 5.2 (AI model).
Nothing here is imported, approved or public. No site copy was changed.

Files: `seed.json` · `texts/` (7 saved texts) · `wave-a/*.json` (4 text versions, 124 answers) · `wave-a/verify.json` · `wave-a/SOURCES-wave-a.json`.

## 1. What a person must decide before anything is shown

| # | Point | Why | Who |
|---|---|---|---|
| P1 | **Colorado SB 24-205: the label "Enacted; repealed before it applied" cannot be used.** | Session Laws 2026 ch. 131, Section 5(1): "this act takes effect January 1, 2027". Only three rule-making subsections of the new Part 17, an insurance provision, the appropriation and the two closing sections took effect on passage (Section 5(2)). The duties of the 2024 Part 17 were re-dated to "JUNE 30, 2026" by SB 25B-004 (ch. 3, 2025 extraordinary session). So by the session laws the 2024 Part 17 is the statute's text from 30 June 2026 until 31 December 2026, and still is today. | Person (lawyer). Then the lead. |
| P2 | Three existing statements say the opposite of P1 and need a correction if P1 is confirmed. | `release-1-v3.json`, source note of `us-co-sb26-189` ("repealed and re-enacted its provisions before they applied"); the method page (record "repealed"); the November snapshot ("Never became operative"). A change to a published claim needs a dated Changelog entry (CLAUDE.md rule 7). I changed none of them. | Owner |
| P3 | **New York RAISE Act, Laws of 2025 ch. 699: "repealed before that article took effect" is not shown by the record.** | Assembly bill records: ch. 699 signed 19 December 2025; ch. 96 signed 27 March 2026. Section 3 of ch. 699: "on the ninetieth day after it shall have become a law". My count of the ninetieth day is 19 March 2026, eight days before ch. 96 was signed. Ch. 96 then rewrote that section to "January 1, 2027". Whether the 2025 article had effect from 19 to 27 March 2026 is a legal question (how New York counts the days; what a chapter amendment does to a chapter already in effect). The approval memorandum No. 76 was not read. | Person (lawyer) |
| P4 | Standing of the two texts until P1 and P3 are settled. | The seed sets both to `law`, with no "never applied" label and, for New York, no effective period. `enacted_never_applied` is used nowhere in the seed. | Lead |
| P5 | Decision D1 (first release per text version) is **not yet usable** for the four Wave A texts. | The second reading was made in the same run as the coding. It is not the separate, blind AI reading that the method and the first-release conditions require. A separate run must read the 124 answers before any AI-checked approval. | Owner / lead |
| P6 | California SB 1047 has no Law & Standards record. | None found in the repository. The record candidate is in `seed.json` (`history_only_laws[1].record_candidate`). It needs the normal proposal flow, and a status: `vetoed` is not in `LEGAL_STATUSES` (decision D7). | Law & Standards owner |
| P7 | Korea AI Basic Act: the coded page mixes two states of the text. | The saved page shows Articles 15 and 15-2 in their wording of 21 April 2027 (Act No. 22076). Two answers touch it: data governance (cites Article 15(1)) and application dates. Whether Article 15(1) reads the same today was not checked. | Person |
| P8 | Italy Law 132/2025: was Decree-Law 107/2026 converted? | The current answers are coded on the Normattiva version of 27 June 2026, which includes that decree-law. If it lapsed or was converted with changes, the coded text is no longer the text in force. Not checked (release 2 says so too). | Person |
| P9 | Dates still empty in the seed. | Council of Europe convention (entry into force; the Treaty Office refused again today); Peru (day of entry into force); Texas HB 149 and Illinois HB 3773 (approval dates); Utah (effective day of the 2026 amendments); NYC rules (5 July 2023 from a page that is not a legal text). | Person |
| P10 | 1 January 2027 for California SB 867, SB 1119 (changes to SB 243) and for SB 1119's own chapter. | The date is not written in the bills; it follows from California's general rule, outside the texts read. AB 2713 (change to SB 942) does write it: "This section shall become operative on January 1, 2027." | Person, or the Code history note in January |

## 2. Second reading of Wave A: figures

The second reading is by the same run (see P5). The figures show consistency only.

| Text version | Answers | Same value in the second reading | Confirmed | Changed | Held for a rule | Needs a person | Quotations checked by program |
|---|---|---|---|---|---|---|---|
| EU AI Act, Official Journal text of 12.7.2024 | 31 | 31 (100 %) | 31 | 0 | 0 | 0 | 31, no problem |
| EU AI Act, proposal COM(2021) 206 | 31 | 31 (100 %) | 31 | 0 | 0 | 0 | 24, no problem |
| New York RAISE Act, Laws of 2025 ch. 699 | 31 | 30 (96.8 %) | 27 | 1 | 2 | 1 | 15, no problem |
| California SB 1047 (2024), enrolled | 31 | 31 (100 %) | 27 | 0 | 4 | 0 | 19, no problem |
| **Total** | **124** | **123 (99.2 %)** | **116** | **1** | **6** | **1** | **89, no problem** |

For 15 answers `verify.json` also names another value a reader could defend. A blind run should start there.

The EU Official Journal answers were not coded afresh: 22 current answers were read again on the Official Journal text and kept (their quotation sits in the same article), and 9 were written for the 2024 wording (prohibited practices, high-risk note, data governance, labelling, documentation note, enforcement authority, penalties, sandboxes, application dates).

## 3. Disagreement, and how it was settled

| Cell | First coding | Second reading | Settled as | Open |
|---|---|---|---|---|
| New York ch. 699 / accuracy, robustness and cybersecurity | Partly (cybersecurity only described in the protocol, as in the 2026 text) | Present: § 1421(1)(e) is a direct duty to "implement appropriate safeguards to prevent unreasonable risk of critical harm" | **Present** (safety, in general terms). Quotation moved to § 1421(1)(e). | Lead to confirm. It makes this row "the answer differs" against the 2026 text, which has no such duty and is coded partly. |

## 4. Held for a written rule (6 answers, 3 questions)

1. **A ban on deployment defined by a risk standard: a "prohibited practice"?** New York § 1421(2) ("shall not deploy a frontier model if doing so would create an unreasonable risk of critical harm") and California SB 1047 § 22603(c). Coded **present** in both. The codebook says "not conditions for lawful use"; a reader can call this a condition. The current 2026 New York answer already describes the 2025 rule as a ban in its note. Proposed sentence: "A ban on placing on the market, deploying or using a system that is defined by a risk standard and not by a named use is coded 'present'; the note says so." Either way the two answers must match.
2. **A document sent to an authority: "registration or filing"?** New York § 1421(1)(c) (copy of the redacted protocol to two authorities before deployment): coded **not found**, following California SB 53 in release 1. California SB 1047 § 22603(f), (h) (signed statement of compliance per model, within 30 days of first use and yearly): coded **partly**. The line between the two is thin. Proposed sentence: "A duty to send an authority a statement that identifies the model or its developer on first use is coded 'partly' where no register exists; sending a policy document is documentation only."
3. **A yearly review: "monitoring after deployment"?** California SB 1047: coded **partly**, because the yearly statement must assess the harms the model in use may cause (§ 22603(f)(2)(A)). Illinois SB 315 and California SB 53 were coded not found for yearly reviews of a framework and compliance audits. Proposed sentence: "A periodic review counts only where it must assess the system or model itself while in use; a review of the developer's own policy or of its compliance does not."
4. **A shutdown capability: "human oversight"?** California SB 1047 § 22603(a)(2)(A): coded **partly** (one form of intervention). No earlier law in the matrix has such a duty. Needs a sentence.

## 5. Rows of the comparison the lead should read before a history is published

Classes are those of design 2.4. They name what differs and say nothing about direction.

| From → to | No change found | Same answer, other article or words | Recorded dates, amounts or lists differ | The answer differs |
|---|---|---|---|---|
| EU proposal 2021 → Official Journal 2024 | 1 | 11 | 11 | 8 |
| EU Official Journal 2024 → consolidated 27.7.2026 (current) | 24 | 5 | 2 | 0 |
| New York ch. 699 (2025) → ch. 96 (2026, current) | 12 | 5 | 7 | 7 |
| California SB 1047 | no later text of the same instrument | | | |

- **Artefact to fix in the diff rule or by hand:** EU proposal → 2024, entry into force. Both texts have the same sentence; only the 2024 text has a date, because the proposal was never published. The program puts the row under "recorded dates differ". It should read "No change found" with a note, or the class needs an exception for a rule without a date.
- **Rows that depend on the points held in section 4:** New York prohibited practices (present → not found), registration (not found → present), accuracy and security (present → partly), conformity assessment (partly → not found).
- **Codebook caveat (9 rows).** The current EU answers were coded under codebook version 2 and the current New York answers under version 3; Wave A is coded under 3.1. For the questions whose definition gained sentences in between (EU: prohibited practices, penalties, and four rows with no change; New York: prohibited practices, accuracy and security, threshold), each row carries `codebook_caveat` with my reading that the added sentences do not touch the current answer. Under design 2.4 these rows are "Cannot be compared" until the current answer is confirmed under 3.1 by a `codebook_change` row. Lead to decide: confirm the current answers under 3.1 (preferred), or show the rows as not comparable.
- California SB 1047 → SB 53 is not compared. The link is `aipolicy_grouping`: no official document linking the two was read, and the saved SB 53 texts do not contain "1047".

## 6. Seed: what it holds

- 30 current text versions, one per law in the matrix, each mapped to its release file and its 31 answers; 13 earlier text versions of those laws (3 coded in Wave A, 10 listed as planned with what is missing); 2 laws for history only (Colorado SB 24-205 with 2 texts, California SB 1047 with 1); 2 link candidates.
- Amendment check: 12 complete, 18 not completed, taken from the release notes and made a field.
- Scheduled changes of the text: 1 January 2027 for SB 942 (AB 2713), SB 243 (SB 867 and SB 1119), Illinois HB 3773 (P.A. 104-793; the coded subdivision is reported unchanged) and Colorado (SB 26-189 replaces the 2024 Part 17); 21 April 2027 for Korea (Act No. 22076); 1 July 2027 for Utah (Chapter 72 repealed).
- Five current texts are enacted and not yet in force today: Colorado SB 26-189, New York RAISE (ch. 96), Illinois SB 315, Washington HB 2225, California SB 1119. All five: 1 January 2027.
- 26 entries carry at least one line under `uncertain`. Nothing was filled from memory.

## 7. Limits of this work

- Live checks were made only where an official site answers a program: the EU Publications Office, the Colorado General Assembly, the New York State Assembly, California's bulk data and the Governor's site. For the other laws the seed repeats what the releases established on the same day and says whether the address answered.
- The Colorado Revised Statutes as published, and any 2026 Colorado act other than SB 26-189, were not read. Law-firm notes found by search speak of a court order staying enforcement of SB 24-205; that is not an official source and was not used.
- `text_form` has six values. Official publication pages of a ministry (China, NYC rules) and a bill passed and vetoed do not fit; the nearest value is used and `form_note` says so.
- The new texts sit in `text-versions/texts/` because this package may write only under `text-versions/`. The design expects them in `texts/`.
- Colorado SB 24-205 was not coded (not in this task). Its two session laws are saved; the 2025 one is a date-only change.
- NY ch.699 entry-into-force: structured.date_basis dropped (basis stays in the note) so the importer accepts it; sha256 updated in FINAL.json and manifest (lead, 1 Dec 2026).
