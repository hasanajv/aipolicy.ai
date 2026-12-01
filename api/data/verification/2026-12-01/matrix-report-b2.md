# Independent check of the AI Law Provision Matrix, batch 2

Checker: Claude Fable 5.2 (AI model), independent of the coder. Date: 1 December 2026. 11 instruments × 31 provisions = 341 cells. Codebook version 2, plus the lead's version 3 sentence on duties addressed only to the State.

Method: for each instrument the saved official text was read in the original language and the 31 values were decided against the codebook before the coder's cells were opened; then values, cited articles, quotations and structured fields were compared. Limits: (1) Korea Decree: Chapters 1 to 3 (organisation and promotion, Articles 3 to 21) were read by headings only, Article 2 and Articles 22 to 33 and the addenda in full, with lines cut at about 500 characters; (2) Italy: all 28 articles read with long paragraphs cut at about 330 characters, then the passages behind each cell re-read; (3) California privacy regulations: § 7001(e), § 7021, Articles 10 and 11 and § 7300 read in full, Article 9 by its timing section, the rest not read; all 13 quotations from the regulations were then checked by program and by reading against the Agency's published text "CCPA Regulations, Effective 1/1/2026" fetched from cppa.ca.gov on 1 December 2026; (4) Council of Europe: the Treaty Office refused plain requests (HTTP 403) and EUR-Lex returned no content, so entry into force could not be verified; nothing was done to get around the refusal. Working translations were read only where shown in the comparison (Chinese, Korean, Italian, Taiwanese quotations are short and were read in the original); this is an AI model's reading, not a native-speaker check. The coder's article-span quotation check was not re-run by me.

## Result

- Value agreement: **337/341 (98.8 %)**
- Cells confirmed for import (value, article, quotation, recorded fields): **335/341 (98.2 %)**
- Held: **6** (2 value disputes, 2 unsure, 2 value agreed but content to fix)

## Per law

| Law | Value agreement | Confirmed |
|---|---|---|
| us-ca-sb243 | 31/31 (100.0 %) | 30/31 (96.8 %) |
| us-ca-sb942 | 30/31 (96.8 %) | 30/31 (96.8 %) |
| us-ca-ccpa-admt | 30/31 (96.8 %) | 30/31 (96.8 %) |
| us-ny-raise | 31/31 (100.0 %) | 31/31 (100.0 %) |
| cn-genai-measures | 30/31 (96.8 %) | 30/31 (96.8 %) |
| coe-ai-convention | 30/31 (96.8 %) | 29/31 (93.5 %) |
| kr-ai-basic-act-decree | 31/31 (100.0 %) | 31/31 (100.0 %) |
| it-l132-2025 | 31/31 (100.0 %) | 31/31 (100.0 %) |
| tw-ai-basic-act | 31/31 (100.0 %) | 31/31 (100.0 %) |
| cn-ai-labelling-measures | 31/31 (100.0 %) | 31/31 (100.0 %) |
| cn-anthropomorphic-ai | 31/31 (100.0 %) | 31/31 (100.0 %) |

## Per provision (only those below full agreement)

| Provision | Value agreement | Confirmed |
|---|---|---|
| territorial_scope | 10/11 (90.9 %) | 10/11 (90.9 %) |
| accuracy_security | 11/11 (100.0 %) | 10/11 (90.9 %) |
| documentation_logging | 10/11 (90.9 %) | 10/11 (90.9 %) |
| incident_reporting | 10/11 (90.9 %) | 10/11 (90.9 %) |
| penalties | 10/11 (90.9 %) | 10/11 (90.9 %) |
| entry_into_force | 11/11 (100.0 %) | 10/11 (90.9 %) |

## Value disputes

### us-ca-sb942 / incident_reporting

- Coder: **partial** (Bus. & Prof. Code § 22757.3(b)(4), (c)); checker: **absent**
- § 22757.3(b)(4) makes a provider report a licensee's non-compliance with a cure notice to the Attorney General. That is neither a safety incident nor unlawful content (the only case the codebook codes "partly"); it is a compliance referral. Release 1 coded comparable submissions to an authority "not found" (Korea Art. 32(2)). Keep the text in the note; value "not found".

### us-ca-ccpa-admt / penalties

- Coder: **absent**; checker: **partial**
- The coder read the rulemaking text, which leaves out unchanged sections. The published regulations (Agency text "Effective 1/1/2026", https://cppa.ca.gov/regulations/pdf/ccpa_statute_eff_20260101.pdf, fetched 1 Dec 2026) contain § 7000(b): "A violation of these regulations shall constitute a violation of the CCPA and be subject to the remedies provided for therein." That is a penalty by cross-reference to another act: "partly" under the codebook (as Colorado and the two Chinese cross-reference cells). Article: Cal. Code Regs. tit. 11, § 7000(b); no amount.


## Unsure (held; a person should decide)

### cn-genai-measures / documentation_logging

- Coder: **present** (Article 14(2); Article 19(1)); checker: **partial**
- unsure (present vs partly). The only record-keeping duty is Article 14(2): keep records when a user is found using the service for unlawful activities; Article 19 is a duty to explain training data and algorithms to inspectors on request. No documentation, log or general record duty (unlike the Deep Synthesis and Anthropomorphic texts, which require network logs). I would code "partly" (narrow case).

### coe-ai-convention / territorial_scope

- Coder: **present** (Article 32(1); Article 3(1)); checker: **partial**
- unsure (present vs partly). Article 32 is a treaty clause letting each Party declare the territories to which the Convention applies; it is not a statement of reach over actors by place (established in, used in, effects in), and the territory is left to declarations. Article 3 sets scope by actor. I would code "partly" (detail left to declarations); a person should decide how treaty territorial clauses are coded.


## Value agreed, content to fix before import

### us-ca-sb243 / accuracy_security

- Coder: **partial** (Bus. & Prof. Code § 22602(b)(1), (c)(3); § 22603(d)); checker: **partial**
- Value agreed (partly). Held because the quotation is § 22602(c)(3), which SB 1119 (Stats. 2026, ch. 190) removes on 1 January 2027, and the note does not say so (the transparency cell does). Either quote § 22602(b)(1) (which stays) or add the future-change sentence.

### coe-ai-convention / entry_into_force

- Coder: **present** (Article 30(3)); checker: **present**
- Value agreed (present: Article 30(3) fixes the rule). Held because the status is unverified: neither the coder nor I could read the Treaty Office (coe.int answered HTTP 403 to plain requests on 1 Dec 2026; EUR-Lex returned no content). Whether the five ratifications were reached, and the date, must be confirmed by a person on the Treaty Office page for CETS 225 before this cell and the law status are shown. No date must be displayed until then.


## Confirmed cells with a remark

- **us-ca-sb243 / risk_tiers** (absent): Confirmed (not found). The note leans on § 22602(c) (known minors), which is removed on 1 January 2027; add the future-change sentence.
- **us-ca-sb243 / prohibited_practices** (absent): Confirmed for the law in force today (not found). Will change on 1 January 2027: toy ban, § 22604.5 (SB 867), noted by the coder.
- **us-ca-sb942 / transparency_users** (partial): Confirmed (partly), on § 22757.2 alone for today. § 22757.3.1 is not operative until 1 Jan 2027 and will then apply as rewritten by AB 2713 (ch. 856); the note mentions the date but not the rewrite.
- **us-ca-sb942 / gpai_obligations** (present): Confirmed (present): binds those who create or produce a GenAI system as such. Consistency remark: China Labelling was coded "partly" on the ground that it concerns labelling only; SB 942 is also labelling/provenance only. The difference that justifies it is the addressee (system producers here, service providers there); say so in both notes.
- **us-ca-sb942 / entry_into_force** (present): Confirmed. The recorded date (1 Jan 2025, effective) is correct by the Code history note but no duty applied until the chapter became operative on 2 Aug 2026 (§ 22757.6, as amended by AB 853; originally 1 Jan 2026). The public display should show the operative date beside it.
- **us-ca-ccpa-admt / territorial_scope** (absent): Confirmed (not found): published § 7000 (title and scope) has no territorial clause either.
- **us-ca-ccpa-admt / transparency_users** (present): Confirmed against the published regulations. Compliance with Article 11 is required from 1 January 2027 (§ 7200(b)); say so in the note.
- **us-ca-ccpa-admt / post_market_monitoring** (absent): Confirmed (not found). The three-yearly review and update on material change concern the assessment and are coded under risk management.
- **us-ca-ccpa-admt / right_explanation** (present): Confirmed. § 7021(b) checked against the published regulations: "Businesses shall respond to a request to delete, request to correct, request to know, request to access ADMT, and request to appeal ADMT no later than 45 calendar days after receipt of the request", extendable by 45 days. Compliance with Article 11 is required from 1 January 2027 (§ 7200(b)); say so in the note.
- **us-ca-ccpa-admt / complaint_mechanism** (present): Confirmed. § 7300(b) checked word for word against the published regulations (Agency text effective 1/1/2026): identical. § 7300(a) there reads "Sworn complaints must be filed with the Enforcement Division via the electronic complaint system ... or submitted in person or by mail".
- **us-ca-ccpa-admt / redress** (present): Confirmed against the published regulations. Compliance with Article 11 is required from 1 January 2027 (§ 7200(b)); say so in the note.
- **us-ca-ccpa-admt / entry_into_force** (present): Confirmed (1 January 2026). The published regulations are headed "Effective 1/1/2026" and § 7155(b) there reads "prior to January 1, 2026" where the rulemaking text has a placeholder; cite the published text instead of the rulemaking page.
- **us-ny-raise / exempt_research** (present): Confirmed (present), narrow: academic research at accredited New York colleges and universities and the Empire AI consortium.
- **cn-genai-measures / risk_management** (partial): Confirmed (partly) under the v2 sentence: Article 9 network information security obligations by reference to other law.
- **coe-ai-convention / human_oversight** (unclear): Confirmed as "unclear": Article 8 says "oversight requirements" without saying by whom; the text alone does not settle it. I would lean "partly", but "unclear" follows the codebook rule not to guess.
- **coe-ai-convention / application_dates** (absent): Confirmed (not found): only relative time limits, no dates.
- **kr-ai-basic-act-decree / penalties** (partial): Confirmed (partly): annexed Table 2 was not retrieved; it should be before release, since the Decree itself sets the fine schedule.
- **it-l132-2025 / ai_definition** (present): Confirmed (present): an express definition clause, by reference to Article 3(1) and 3(63) of the EU AI Act.
- **it-l132-2025 / impact_assessment** (absent): Confirmed (not found) under v2. Under the lead's v3 sentence a person should look at Article 10 (new Art. 12-bis(5): the State agency AGENAS acts "having assessed the impact of the processing"): a duty on a State body only, about data processing.
- **it-l132-2025 / application_dates** (partial): Confirmed. The three computed dates were re-computed from 10 Oct 2025 and are right (8 Jan 2026, 7 Feb 2026, 10 Oct 2026). Not checked by coder or checker: conversion of Decree-Law 107/2026 into law and adoption of the delegated decrees.
- **tw-ai-basic-act / risk_management** (partial): Confirmed (partly). Note wording to be aligned with v3: "binds the State, not operators". Here the State is bound as a user of AI (Article 19).
- **cn-ai-labelling-measures / prohibited_practices** (absent): Confirmed (not found, with quotation) on the coder's rule that conduct around labels is not a banned AI use. This needs the v3 sentence (candidate 5); release 1 lists label removal among the Deep Synthesis practices.
- **cn-anthropomorphic-ai / conformity_assessment** (present): Confirmed (present) under the v2 sentence: Article 22(1)(1) is a direct duty triggered by going online or adding functions, with a report to the provincial authority.
- **cn-anthropomorphic-ai / systemic_risk_threshold** (present): Confirmed (present): user threshold 1,000,000 registered or 100,000 monthly active users. The figure sits only in the note; the codebook needs a users field (candidate 2).

## Law metadata

| Law | Result |
|---|---|
| us-ca-sb243 | Confirmed (approved 13 Oct 2025; in force 1 Jan 2026; SB 867 and SB 1119 change it from 1 Jan 2027). |
| us-ca-sb942 | Confirmed (effective 1 Jan 2025; operative 2 Aug 2026; SB 1000 in effect 30 Sep 2026; AB 2713 rewrites § 22757.3.1 from 1 Jan 2027). Signing date 19 Sep 2024 not re-checked by either of us. |
| us-ca-ccpa-admt | **Fix:** `text_version_date` and source should be the published regulations (effective 1/1/2026), not the rulemaking text of 22 Sep 2025, which mixes struck and new words and omits unchanged sections (among them § 7000). "The published CCR text itself was not retrieved" is no longer true: it is at cppa.ca.gov/regulations/pdf/ccpa_statute_eff_20260101.pdf. |
| us-ny-raise | Consistent with the saved texts (ch. 699 of 2025 replaced by ch. 96 of 2026; effect 1 Jan 2027). Signing dates and any later 2026 amendment not verified (coder says the same). |
| cn-genai-measures, cn-ai-labelling-measures, cn-anthropomorphic-ai | Confirmed from the texts. Later amendments not searched beyond the official pages. |
| coe-ai-convention | **Not verified:** entry into force and status. Needs a person. |
| kr-ai-basic-act-decree | Confirmed from the text (No. 36053 of 21 Jan 2026, in force 22 Jan 2026; No. 36506 of 20 Jul 2026; No. 36580 of 18 Aug 2026). Note for the future: the Act's amendment by Act No. 22076 applies from 21 Apr 2027 and may bring a decree amendment. |
| it-l132-2025 | Confirmed from the text. Open: conversion of Decree-Law 107/2026 (it lapses if not converted within 60 days) and the delegated decrees due 10 Oct 2026. |
| tw-ai-basic-act | Confirmed (promulgated and in force 14 Jan 2026). The adoption date 23 Dec 2025 is from the record, not from the official page. |

## Timeline

Details in `timeline-check.json`. Errors: (1) California SB 243: no event for the toy ban of § 22604.5 starting 1 January 2027 (only its repeal in 2031 is listed), and no events for the new Chapter 11.6 sections that become operative on 1 July 2027; the 2029 audit event does not say that § 21814 exists in two versions depending on AB 1405. (2) California privacy regulations: `general_application` and the `applies_from` of the provisions outside Article 11 are empty although the regulations took effect on 1 January 2026; `high_risk_categories` is given 1 January 2027 although the definition of "significant decision" (§ 7001) applies from 1 January 2026 for risk assessments. (3) Italy: the 8 January 2026 Observatory date is attached to `enforcement_authority`, which it does not concern. All other events agree with the texts; the computed dates (Italy, Taiwan, Korea Decree) were re-computed and are right.

## Version 3 sentence on duties addressed only to the State

Applied in my coding of batch 2: it gives the same values as the coder's for the Convention, Taiwan and Italy. Two points:

1. **Wording.** The coder's notes say "Addressed to the Parties ... not to operators" (Convention) and "A duty or principle addressed to the Government, not to businesses" (Taiwan). The lead's sentence prescribes the note "binds the State, not operators": the notes of the State-duty cells must be aligned before import (Convention: 12 cells; Taiwan: at least data_governance, risk_management, redress; Italy: documentation_logging, right_explanation).
2. **The sentence needs one more clause.** "Not to developers, providers or deployers" does not say what to do when the State is bound as a deployer of AI (Taiwan Art. 19, Italy Art. 14, Texas state agencies). The coder treated these as "partly"; I agree, but the sentence should say so.

**Batch 1 cells the sentence would change or put in question**

- `jp-ai-promotion / transparency_users` (not found → partly?): Article 3(4), measures to secure transparency of the process of research, development and use "must be taken"; a principle binding the State. Taiwan's Article 4(5) was coded "partly" on the same footing.
- `jp-ai-promotion / risk_management` (not found → partly?): Article 13 (the State prepares guidelines for proper implementation) and Article 16 (the State analyses cases of infringement and studies countermeasures). Weaker; a person should decide.
- `kr-ai-basic-act / data_governance` (not found → partly): Article 15(1) obliges the Minister to pursue policies to secure the quality of training data, and Article 15-2(4) (from 21 April 2027) quality management of the integrated system.
- `us-tx-hb149 / registration` (not found → partly?) only if the State as deployer counts: state agencies must list their AI systems (Government Code § 2054.0965(b)(2)).
- Not changed: Japan `data_governance` (Article 12 is about availability of datasets, not requirements), Japan `incident_reporting` (Article 16 is analysis by the State, not reporting), Japan `enforcement_authority` (already partly).

## The coder's eight version 3 candidates

Must be adopted before release, because cells of this batch depend on them:

- **1 Who is bound** (decided by the lead; add the State-as-deployer clause).
- **6 Implementing instruments**: 11 Korea Decree cells are "partly" only by the coder's own rule; the California regulations were coded by the same logic. Without a sentence the next coder will not reproduce them.
- **5 Label-tampering bans**: China Labelling `prohibited_practices` ("not found") contradicts the Deep Synthesis practice list of release 1 until the rule is written.
- **2 User thresholds**: the China Anthropomorphic threshold is "present" with its figures only in a note; the field is needed for the value to be usable.

Should be adopted, not blocking: 3 (content-safety safeguards), 4 (privacy-risk assessments), 7 (statutory damages). Not needed for this release: 8 (soft law).

## Must fix before import

1. California privacy regulations: replace the coded text by the published regulations; change `penalties` to "partly" (§ 7000(b)); state in the Article 11 cells that compliance is required from 1 January 2027.
2. Council of Europe: a person confirms status and entry into force on the Treaty Office page; until then no date and no "in force" status.
3. California SB 942 `incident_reporting`: "not found".
4. California SB 243 `accuracy_security`: quotation or note (provision removed on 1 January 2027); same sentence in `risk_tiers`.
5. Decide the two unsure cells (Convention `territorial_scope`; China Generative AI `documentation_logging`).
6. Align the State-duty notes with the version 3 wording; decide the batch 1 cells listed above.
7. Timeline: the three errors above.
8. Korea Decree: retrieve annexed Table 2 (fine schedule). Italy: check conversion of Decree-Law 107/2026 and the delegated decrees. New York: a person checks for later 2026 amendments.
9. The quotation-check styles for the six new text types must be in the repository before import (coder's own point).

## Final re-check under codebook v3 (1 December 2026)

62 changed cells re-read (57 in batch 2, 5 in the batch 1 patch): value, article, quotation inside the cited article, v3 note wording ("Binds the State, not operators", "Applies to public bodies as deployers", "Duty in the parent act"), future-change notes and the corrected timeline. The California privacy regulations were recoded on the published text; all 15 quotations are in it, and §§ 7000(b), 7301(a) and 7304(a) were read there. The release file changed in exactly the 57 listed cells. Timeline: the three errors are corrected. Result: batch 2, 340 of 341 confirmed (Council of Europe `entry_into_force` needs a person); batch 1, 277 of 279 confirmed (Japan `risk_management` needs a person; China Deep Synthesis `conformity_assessment` is still undecided from the v2 re-check). Two small remarks: the SB 243 audit event (2029) still does not say that § 21814 has two versions depending on AB 1405, and the SB 942 timeline no longer names AB 2713 at 1 January 2027 (the cell notes do).
