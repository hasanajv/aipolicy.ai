# Independent check of the AI Law Provision Matrix, batch 3

Checker: Claude Fable 5.2 (AI model), independent of the coder. Date: 1 December 2026. 10 instruments x 31 provisions = 310 cells. Codebook version 3, plus the lead's sentence on "reasonable measures to prohibit/prevent".

Method and its limits. Read in full and coded blind before the coder's cells were opened: Illinois HB 3773 (the AI subdivision, the definitions and the effective date; the reprinted Human Rights Act text around them only in part), New York City Local Law 144, Washington HB 2225, California SB 1119, Illinois BIPA (Sections 15 to 99 in full, Sections 5 and 10 through the coder's quotations). Illinois SB 315: Sections 5 to 30 read in full and coded blind; the reprinted Freedom of Information Act and Whistleblower Act sections not read. **Not blind:** (1) EU GDPR: values set first from my knowledge of the Regulation, then compared; the 194,000-character text was not re-read, only the coder's quotations were checked by program to occur in the saved text; (2) Peru: Articles 3, 4, 17, 22 to 25, 29 to 32 and the final provisions read in full, the rest by headings, and the comparison was made with the coder's cells open; (3) India: the coder's cells were compared with my knowledge of the 2026 amendment and with the passages I searched (rule 3(1)(c), (ca), (l)); the 100,000-character consolidated Rules were not read; (4) New York City rules: § 5-300 read in full, §§ 5-301 to 5-304 not read, compared from memory of the rule and the coder's quotations. For all ten laws every quotation was checked by program to occur in the law's saved texts (159 quotations, none missing); that check does not prove the cited article, which I checked by reading only for the laws read in full. Translations (Spanish) were not shown in my comparison and were not checked.

## Result

- Value agreement: **307/310 (99.0 %)**
- Confirmed for import: **304/310 (98.1 %)**
- Held: 6 (3 unsure, 2 structured-field corrections, 1 needs a person)

## Per law

| Law | Value agreement | Confirmed |
|---|---|---|
| us-il-hb3773 | 31/31 | 31/31 |
| us-nyc-ll144 | 31/31 | 31/31 |
| us-nyc-aedt-rules | 31/31 | 30/31 |
| us-il-sb315 | 30/31 | 30/31 |
| us-wa-hb2225 | 31/31 | 31/31 |
| us-ca-sb1119 | 31/31 | 30/31 |
| pe-l31814-regulation | 31/31 | 31/31 |
| in-it-rules-sgi-2026 | 30/31 | 30/31 |
| eu-gdpr | 31/31 | 30/31 |
| us-il-bipa | 30/31 | 30/31 |

## Held cells

### us-nyc-aedt-rules / entry_into_force

- Coder: **present**; checker: **present** (needs_person)
- needs_person. The recorded date (5 July 2023) is quoted from the Department's page as the start of enforcement; the rule's own effective date was not read (rules portal refused access; the coder says so). I believe the final rule was also effective on 5 July 2023, but that is memory, not a text read. A person should read the effective date on the City rules portal; until then the cell should say "start of enforcement", not entry into force.

### us-il-sb315 / territorial_scope

- Coder: **present**; checker: **partial** (unsure)
- unsure (present vs partly). The only words on place are in Section 18(a) (disclosure statement: "in whole or in part in this State"); the framework, transparency report, audit and incident duties have none, as the coder note says. New York RAISE has a general scope section (§ 1425) and was coded present; here the statement covers one duty only, which points to "partly".

### us-ca-sb1119 / penalties

- Coder: **present**; checker: **present** (content)
- Value agreed (present; up to USD 15,000 per affected child for an intentional violation, § 21816(a)(1)(B)). Held for the structured field: "min_amount": 5000 is the ceiling for a negligent violation ("not more than"), not a lowest amount. Remove it from min_amount and keep it in "basis".

### in-it-rules-sgi-2026 / incident_reporting

- Coder: **absent**; checker: **partial** (unsure)
- unsure (not found vs partly). Rule 3(1)(l) of the principal Rules obliges every intermediary to report cyber security incidents to CERT-In (by reference to the CERT-In Rules, 2013). The coder coded other general intermediary duties of the 2021 Rules as present or partly with the note "general intermediary duty not specific to synthetic content" (complaint mechanism, redress, local representative, record preservation) but left this one "not found". For consistency it should be "partly" (general duty, by cross-reference), or all general duties should be treated alike.

### eu-gdpr / penalties

- Coder: **present**; checker: **present** (content)
- Value agreed (present; EUR 20 000 000 or 4 %, Article 83(5), (6)). Held for the structured field: "min_amount": 10 000 000 is the ceiling of the lower tier (Article 83(4)), not a lowest amount; GDPR fines have no minimum. Remove it from min_amount and keep it in "basis".

### us-il-bipa / accuracy_security

- Coder: **partial**; checker: **absent** (unsure)
- unsure (partly vs not found). Section 15(e) is a duty to store, transmit and protect biometric data with reasonable care: security of data, which the codebook places under data governance ("quality, lawfulness, security or management of the data"), while accuracy_security is about "the technical performance of the AI itself". The same duty is already described in the data_governance cell. GDPR Article 32 is different (security and resilience of processing systems). The general-law convention should settle this.

## Confirmed cells with a remark

- **us-il-hb3773 / territorial_scope** (partial): Confirmed (partly). Correction to the note: the public act does reprint the definition of "employer" (5/2-101(B)(1)(a): "Any person employing one or more employees within Illinois ..."); the note says it is in a subsection "not changed here" in a way that reads as if it were not in the text.
- **us-nyc-ll144 / impact_assessment** (present): Confirmed (present): the bias audit assesses disparate impact on persons; the same audit as a condition of use is "partly" under conformity assessment (no requirement to meet). Both readings match my blind coding.
- **us-il-sb315 / conformity_assessment** (partial): Confirmed (partly) under the v2 sentence: the yearly third-party audit (Section 10(d)) is not a check before deployment.
- **us-il-sb315 / redress** (absent): Confirmed (not found, private right of action expressly excluded, Section 25(d)). Unlike California SB 53, Section 20 gives covered employees no action of its own; it preserves the Whistleblower Act.
- **us-wa-hb2225 / prohibited_practices** (partial): Confirmed (partly) under the lead's sentence on "reasonable measures to prohibit/prevent". The list of practices holds only the "prohibit" clause (Sec. 4(1)(c)); the "prevent" clauses (Sec. 3(3), 4(1)(b), 5(2)(c)) are under accuracy_security. Whether "prevent" clauses also belong here depends on the final wording of the sentence (see report).
- **us-wa-hb2225 / enforcement_authority** (absent): Confirmed (not found): the Act names no body; enforcement follows from the Consumer Protection Act by cross-reference, which is why penalties and redress are "partly".
- **us-ca-sb1119 / data_governance** (partial): Confirmed (partly); I leaned "present" (limits on use of child users' data and on conversational memory are requirements on data used to operate the chatbot), but there is no rule on training data.
- **us-ca-sb1119 / conformity_assessment** (present): Confirmed (present). § 21814 exists in two versions depending on whether AB 1405 is chaptered and takes effect by 1 January 2027; which one becomes operative was not settled by coder or checker. Needs a person.
- **us-ca-sb1119 / entry_into_force** (absent): Confirmed as coded from the text (not found: no effective-date clause, no Code history note yet). Remark: SB 53, SB 243 and SB 942 show a date from the history note; here the public would see "not found" for a law that takes effect on 1 January 2027 under the constitutional rule. The timeline carries the date as "outside coded text"; the cell note says so.
- **pe-l31814-regulation / risk_management** (present): Confirmed (present, "Applies to public bodies as deployers", Article 29(a)). Timeline remark: regional governments, public universities and public enterprises have two years and local governments three; the timeline gives only 10 September 2026 for the public-body provisions.
- **pe-l31814-regulation / entry_into_force** (present): Confirmed (present: the text fixes the rule, 90 working days after publication on 9 September 2025). The date 22 January 2026 comes from the Law & Standards record, not from the text; my own count of working days gives about 20 to 22 January 2026 depending on decreed non-working days. A person should confirm it before the timeline shows it.
- **eu-gdpr / ai_definition** (partial): Confirmed as coded (partly, "profiling"), but it sits badly with the coder's own convention ("a definition of data is not a definition of the regulated technology"; BIPA is "not found"). The convention should say whether a defined kind of automated processing counts.
- **eu-gdpr / incident_reporting** (present): Confirmed against the saved consolidated text of 2016 (72 hours, Article 33(1)). The amendment check for the GDPR was not completed (see law metadata): this figure is one that a later amendment would touch.
- **us-il-bipa / redress** (present): Confirmed (present, Section 20). The note lacks the "General law, not AI-specific:" prefix that the convention requires.

## The lead's sentence on "reasonable measures to prohibit/prevent" and California SB 243

Applied: Washington (Sec. 4(1)(c)), India (rule 3(3)(a)(i)) and California SB 1119 are "partly" for prohibited practices, as the coder has them.

**Should batch 2's SB 243 `prohibited_practices` change from "not found" to "partly"?** It depends on one word in the sentence.

- If the sentence covers every "reasonable measures to prevent" clause, **yes**: § 22602(c)(3) ("Institute reasonable measures to prevent its companion chatbot from producing visual material of sexually explicit conduct ...") is such a clause, so SB 243 becomes "partly" today (and the clause is removed on 1 January 2027, when the toy ban of § 22604.5 begins). Washington's list of practices would then also have to take in Sec. 3(3), 4(1)(b) and 5(2)(c), and the same clauses would be coded twice (also under accuracy_security by the v3 sentence on output safeguards).
- If the sentence follows the coder's proposed split (report §4: measures against a named *practice or technique* are "partly" here; measures against named *output content* go to accuracy_security only), **no**: SB 243 has only output-content clauses and stays "not found", and batch 3 is already consistent with it.

I recommend the split, because it avoids the double coding; the lead should write it into the sentence either way.

## The convention for general laws (candidates.md §2)

The law-level attribute `scope_type` is needed and sound: without it a "present" for the GDPR or BIPA would be read as an AI duty. The coding convention works for most provisions but has gaps that should be closed before it becomes a codebook rule:

1. **It is not applied uniformly.** The prefix "General law, not AI-specific:" is missing from 12 present/partly GDPR notes and 3 BIPA notes. Either every present/partly note carries it or the rule says when it may be left out.
2. **Definition.** GDPR `ai_definition` is "partly" on "profiling"; BIPA is "not found". The rule says a definition of data does not count but not whether a defined kind of automated processing does.
3. **Data security.** For a data law, security of the data belongs under data_governance; BIPA has it under both (held above). The rule should say so.
4. **Structured fields travel.** GDPR's EUR 20 000 000 and 4 % will sit in the same penalty columns and calendars as AI laws; views, CSV and the API must filter or group by `scope_type`, not only show it.
5. **Selection.** The rule gives no test for which general laws qualify ("enforcement against AI relies on them"); without one the matrix can drift into consumer, equality and labour law. A short list decided by the lead is safer than a criterion.
6. **Importer.** `scope_type` is a new key; releases 1 and 2 need a default.

## Law metadata and amendment status

| Law | Result |
|---|---|
| us-il-hb3773 | In force 1 Jan 2026 (Section 99): confirmed. Adoption date not verified (coder says so). The statement that P.A. 104-793 leaves subdivision (L) unchanged from 1 Jan 2027 was not re-checked by me. |
| us-nyc-ll144 | Passed 10 Nov 2021, returned unsigned 13 Dec 2021, in effect 1 Jan 2023: confirmed from the text. Amendment check not completed: needs a person. |
| us-nyc-aedt-rules | Effective date not read; 5 July 2023 is the start of enforcement. Amendment check not completed: needs a person. |
| us-il-sb315 | Takes effect 1 Jan 2027 (Section 99): confirmed. Approval date 6 July 2026 not verified by me. |
| us-wa-hb2225 | Approved 24 Mar 2026, filed 25 Mar 2026, effective 1 Jan 2027: confirmed from the certificate. |
| us-ca-sb1119 | Dates in the text confirmed. Open: 1 Jan 2027 rests on the general rule; which § 21814 applies depends on AB 1405: needs a person. |
| pe-l31814-regulation | Signed 8 Sep 2025; rule of 90 working days confirmed; the date 22 Jan 2026 is not in the text: needs a person. No amendment check. |
| in-it-rules-sgi-2026 | Commencement (20 Feb 2026) is quoted from the Ministry's FAQ, not from the Gazette; whether the draft Second Amendment (30 Mar 2026) was notified is not established: needs a person. |
| eu-gdpr | **Hold the law.** The text coded is the consolidated version of 2016/2018 and the check for later amendments was not completed. EUR-Lex did not answer my requests either. A person must confirm that no amending act is in force before any GDPR cell is shown. |
| us-il-bipa | Compiled statutes read on 1 Dec 2026; last amendment P.A. 103-769 (2 Aug 2024): consistent with the source notes in the text. No Law & Standards record exists. |

## Timeline

See `timeline-check.json`. Errors: (1) Peru: the public-body provisions (risk management, impact assessment, accuracy and security, prior assessment, monitoring) carry only 10 September 2026, though regional governments, public universities and public enterprises have until 10 September 2027 and local governments of types A to C until 10 September 2028; and the entry-into-force event of 22 January 2026 is not from the text. (2) New York City rules: 5 July 2023 is used as general application although it is the start of enforcement. (3) California SB 1119: the 2029 audit event does not say that § 21814 has two versions depending on AB 1405. All other events agree with the texts.

## Must fix before import

1. GDPR: a person confirms the amendment status; until then the law is held. Remove the false `min_amount`.
2. Decide the lead's sentence (with or without the practice/output split) and, with it, SB 243.
3. Decide the three unsure cells (Illinois SB 315 `territorial_scope`; BIPA `accuracy_security`; India `incident_reporting`).
4. California SB 1119: remove `min_amount`; a person settles AB 1405.
5. New York City rules: read the rule's effective date; complete the amendment check for the law and the rules.
6. Peru: confirm the entry-into-force date; complete the timeline for public bodies.
7. India: Gazette notification and the fate of the draft Second Amendment.
8. General-law convention: apply the prefix to all present/partly notes; settle points 2 to 5 above; importer default for `scope_type`.
