# Independent check of the AI Law Provision Matrix, release 1

Checker: Claude Fable 5.2 (AI model), independent of the coder. Date: 1 December 2026. 9 laws × 31 provisions = 279 cells.

Method: for Korea, Japan, China (Deep Synthesis), California, Colorado, Texas and Utah the saved official text was read in full in its original language and the 31 values were decided against the codebook before the coder's cells were opened. Two limits: (1) China's Algorithmic Recommendation Provisions were read in full, but the coder's cells were displayed in the same step, so that law's check is a reading against the text rather than a blind coding; (2) the EU consolidated text (about 390,000 characters) was not read end to end: the 31 values were set first from the checker's knowledge of the Regulation, then every cited article, and every provision changed by Regulation (EU) 2026/1744 that a cell relies on (Articles 2, 5, 6, 10, 11, 49, 50, 57, 75, 99, 111, 113, Annex III), was re-read in the consolidated text of 27 July 2026. Cited articles and quotations were checked by reading; "not found" cells were searched with synonyms in the original language. The coder's quote checker (verify.mjs) was re-run: 151 quotations, 0 problems. Working translations for Korean, Japanese and Chinese quotations were read against the originals and found faithful (this is an AI model's reading, not a native-speaker check).

## Result

- Value agreement: **273/279 (97.8 %)**
- Cells confirmed for publication (value, article, quotation and recorded fields): **270/279 (96.8 %)**
- Held for human review: **9** (2 value disputes, 4 unsure, 3 value agreed but recorded content needs a correction)

## Per law

| Law | Value agreement | Confirmed for publication |
|---|---|---|
| eu-ai-act | 30/31 (96.8 %) | 29/31 (93.5 %) |
| kr-ai-basic-act | 30/31 (96.8 %) | 29/31 (93.5 %) |
| jp-ai-promotion | 31/31 (100.0 %) | 31/31 (100.0 %) |
| cn-deep-synthesis | 30/31 (96.8 %) | 30/31 (96.8 %) |
| cn-algorithm-recommendation | 29/31 (93.5 %) | 29/31 (93.5 %) |
| us-ca-sb53 | 31/31 (100.0 %) | 31/31 (100.0 %) |
| us-co-sb26-189 | 30/31 (96.8 %) | 30/31 (96.8 %) |
| us-tx-hb149 | 31/31 (100.0 %) | 31/31 (100.0 %) |
| us-ut-aipa | 31/31 (100.0 %) | 30/31 (96.8 %) |

## Per provision

| Provision | Value agreement | Confirmed for publication |
|---|---|---|
| ai_definition | 9/9 (100.0 %) | 9/9 (100.0 %) |
| territorial_scope | 9/9 (100.0 %) | 9/9 (100.0 %) |
| exempt_defence | 9/9 (100.0 %) | 9/9 (100.0 %) |
| exempt_research | 9/9 (100.0 %) | 9/9 (100.0 %) |
| exempt_open_source | 9/9 (100.0 %) | 9/9 (100.0 %) |
| risk_tiers | 9/9 (100.0 %) | 9/9 (100.0 %) |
| prohibited_practices | 9/9 (100.0 %) | 9/9 (100.0 %) |
| high_risk_categories | 9/9 (100.0 %) | 9/9 (100.0 %) |
| risk_management | 7/9 (77.8 %) | 7/9 (77.8 %) |
| impact_assessment | 9/9 (100.0 %) | 9/9 (100.0 %) |
| data_governance | 9/9 (100.0 %) | 9/9 (100.0 %) |
| transparency_users | 9/9 (100.0 %) | 9/9 (100.0 %) |
| content_labelling | 9/9 (100.0 %) | 9/9 (100.0 %) |
| human_oversight | 8/9 (88.9 %) | 8/9 (88.9 %) |
| accuracy_security | 9/9 (100.0 %) | 9/9 (100.0 %) |
| documentation_logging | 9/9 (100.0 %) | 8/9 (88.9 %) |
| conformity_assessment | 8/9 (88.9 %) | 8/9 (88.9 %) |
| registration | 9/9 (100.0 %) | 9/9 (100.0 %) |
| post_market_monitoring | 9/9 (100.0 %) | 9/9 (100.0 %) |
| incident_reporting | 9/9 (100.0 %) | 9/9 (100.0 %) |
| local_representative | 9/9 (100.0 %) | 9/9 (100.0 %) |
| gpai_obligations | 9/9 (100.0 %) | 9/9 (100.0 %) |
| systemic_risk_threshold | 9/9 (100.0 %) | 9/9 (100.0 %) |
| right_explanation | 9/9 (100.0 %) | 9/9 (100.0 %) |
| complaint_mechanism | 9/9 (100.0 %) | 9/9 (100.0 %) |
| redress | 8/9 (88.9 %) | 8/9 (88.9 %) |
| enforcement_authority | 9/9 (100.0 %) | 9/9 (100.0 %) |
| penalties | 9/9 (100.0 %) | 8/9 (88.9 %) |
| sandboxes | 8/9 (88.9 %) | 8/9 (88.9 %) |
| entry_into_force | 9/9 (100.0 %) | 9/9 (100.0 %) |
| application_dates | 9/9 (100.0 %) | 8/9 (88.9 %) |

## Value disputes

### kr-ai-basic-act / sandboxes

- Coder: **absent**; checker: **partial**
- Coder missed Article 19(3): the Government "shall actively support" the smooth operation of temporary permits (ICT Special Act art. 37) and regulatory exceptions for demonstration (실증을 위한 규제특례, art. 38-2) for AI convergence products and services. That is a regulatory-sandbox regime reached by cross-reference to another act, which the codebook codes "partly". The coder note only discusses Article 24 (test facilities). Quote candidate: 제19조③ "…임시허가 및 같은 법 제38조의2에 따른 실증을 위한 규제특례가 원활히 시행될 수 있도록 적극 지원하여야 한다."

### us-co-sb26-189 / human_oversight

- Coder: **partial** (C.R.S. § 6-1-1702(1)(d); § 6-1-1701(15)); checker: **absent**
- § 6-1-1702(1)(d) only makes developers hand deployers "instructions for ... meaningful human review, where applicable": a documentation duty, not a duty to design for or exercise oversight. The only human-review duty (§ 6-1-1705(1)(a)(II)) is review of one decision on request, which the codebook sends to redress. Comparable "nearby" duties were coded "not found" in other laws (e.g. California conformity_assessment, Texas post_market_monitoring), so "partly" is also inconsistent across laws. Quote is accurate but does not support a human-oversight duty.


## Unsure (held; a person should decide)

### eu-ai-act / redress

- Coder: **absent**; checker: **partial**
- unsure (not found vs partly). The coder is right that the Regulation creates no right of action, review or compensation of its own. But Article 110 adds the Regulation to Annex I of Directive (EU) 2020/1828 (representative actions for injunctions and redress measures), i.e. a collective redress route by cross-reference to another act, which the codebook codes "partly". The coder note does not mention Article 110. A human should decide; at minimum the note should mention it.

### cn-deep-synthesis / risk_management

- Coder: **present** (Article 7); checker: **partial**
- unsure (present vs partly). Article 7 requires information-security "management systems" (algorithm mechanism review, ethics review, data security, emergency response) and Article 15(1) periodic review of algorithm mechanisms; neither is framed as identification, assessment and mitigation of risks, as the codebook definition requires. The coder note itself says it is "framed as management systems for information security rather than as a risk management process". I would code "partly"; a human should decide and apply the same rule to the Algorithmic Recommendation Provisions.

### cn-algorithm-recommendation / risk_management

- Coder: **present** (Article 7); checker: **partial**
- unsure (present vs partly). Same issue as Deep Synthesis: Article 7 lists management systems and technical measures (including "security assessment and monitoring" and "security incident emergency response") and Article 8 periodic review; closer to the definition than Deep Synthesis Art. 7 but still not a risk identification/assessment/mitigation process in terms, as the coder note concedes. Decide both Chinese cells with one rule.

### cn-algorithm-recommendation / conformity_assessment

- Coder: **present** (Article 27; Article 28(1)); checker: **partial**
- unsure (present vs partly). Article 27 requires a security assessment "in accordance with the relevant state rules" for one group of providers only, and says nothing about timing: the text does not make it a check before launch (filing under Art. 24 is within ten working days AFTER service starts). Narrow group + cross-reference + no prior element points to "partly" under the codebook. (Deep Synthesis is different: Art. 15(2) is a direct duty and Art. 20 attaches to launching new products.)


## Value agreed, but the recorded content needs a correction before publication

### eu-ai-act / documentation_logging

- Coder: **present** (Article 11(1); Article 12(1); Article 19(1)); checker: **present**
- Value agreed (present); held for the structured field. Retention is recorded as "logs: at least six months" only. Article 18(1) (not cited) requires the provider to keep the technical documentation and related documents for 10 years after the system is placed on the market or put into service; deployers also keep logs at least six months (Art. 26(6)). The codebook says retention periods are recorded. Add Article 18 and "documentation: 10 years".

### kr-ai-basic-act / application_dates

- Coder: **present** (Addenda (Act No. 20676), Article 1 proviso; Addenda (Act No. 21311)); checker: **present**
- Value agreed (present); held because the dated list is incomplete. The saved law.go.kr text also shows an amendment promulgated 20 Oct 2026: Article 15(4)-(5) deleted, Article 15(6) amended and new Article 15-2 (integrated training-data system), all marked "[시행일: 2027. 4. 21.]". That future application date is missing from the structured dates and the cited addenda; the supplementary provision of the October 2026 amending Act is not in the saved text and its Act number should be retrieved. Also consider Article 7(13) (the Committee exists for 5 years from the date of entry into force).

### us-ut-aipa / penalties

- Coder: **present** (Utah Code § 13-77-105(4)(a), (5)(e), (7)(a)); checker: **present**
- Value agreed (present); held for the structured field. "Highest amount" is recorded as 2,500, but the highest amount stated in the text is USD 5,000 per violation (civil penalty for violating an administrative or court order, § 13-77-105(7)(a)), which the coder puts only in "basis". The codebook says the highest amount is recorded as written. Either record 5,000 with the basis, or keep 2,500 and label it explicitly as the fine for a violation of the chapter.


## Confirmed cells with a remark

- **eu-ai-act / prohibited_practices** (present): Confirmed against the consolidated text: points (a), (b), (ba), (bb), (c)–(h) and paragraphs 1a, 1b.
- **eu-ai-act / application_dates** (present): Confirmed against Articles 111 and 113 of the consolidated text of 27 July 2026, all ten dates.
- **kr-ai-basic-act / risk_tiers** (present): Confirmed. Borderline with "partly": generative AI is a class by technology and the compute class a capability class, not strictly "by risk or impact"; but high-impact AI plus the compute class give two classes with separate consequences.
- **kr-ai-basic-act / data_governance** (absent): Confirmed. Future Art. 15-2(2) (from 21 Apr 2027) obliges public bodies and grant recipients to supply training data to the integrated system; not a quality or management requirement for AI operators.
- **kr-ai-basic-act / registration** (absent): Confirmed. Checked 등록/신고/제출: only the notification of the domestic agent (Art. 36) and submission of results (Art. 32(2)); Art. 22-2 (permit for AI research institutes) is not registration of AI.
- **kr-ai-basic-act / post_market_monitoring** (present): Confirmed. Applies only to systems above the decree compute threshold (stated in the coder note).
- **jp-ai-promotion / enforcement_authority** (partial): Confirmed (partly): guidance and advice only, no sanctioning power.
- **cn-deep-synthesis / registration** (present): Confirmed. The filing duty is stated in Art. 19 itself; procedure and the ten-working-day deadline are in the Algorithmic Recommendation Provisions (not recorded here, correctly).
- **cn-deep-synthesis / gpai_obligations** (partial): Confirmed (partly). Judgement call: duties reach "technical supporters" supplying generative models and templates; no general-purpose model concept.
- **cn-algorithm-recommendation / data_governance** (partial): Confirmed (partly). Art. 10 rule on user tags is a requirement on data used to operate the service; no training-data rule.
- **cn-algorithm-recommendation / right_explanation** (present): Confirmed, borderline. Art. 17(3) is an enforceable duty (sanctioned through Art. 31) to explain "in accordance with law", without a request procedure. The codebook codes a "principle without a procedure" as partly; this is a duty rather than a principle, so "present" stands.
- **us-ca-sb53 / documentation_logging** (present): Confirmed. Minor: the five-year retention of unredacted information (§ 22757.12(f)(2)) is in the note but not in the structured "retention" field.
- **us-ca-sb53 / entry_into_force** (present): Confirmed. Date is from the official Code history note, not from the bill text (the coder says so); 1 January 2026 is also the constitutional default for a 2025 regular-session statute.
- **us-co-sb26-189 / application_dates** (present): Confirmed. Section 5(2) of the Act names "6-1-1706 (6)" although the rule-making power is § 6-1-1706(5); the coder reproduces the Act as printed. "Upon passage" is recorded as the approval date, 14 May 2026.
- **us-tx-hb149 / application_dates** (present): Confirmed. Section 8 is a deadline for the attorney general to post the complaint mechanism rather than a staged application date for regulated persons; acceptable as a dated part.
- **us-ut-aipa / high_risk_categories** (present): Confirmed. The class is of generative-AI interactions, defined by kinds of data and advice domains.
- **us-ut-aipa / application_dates** (present): Confirmed. Checked le.utah.gov on 1 Dec 2026: § 63I-2-213 current version is still the one effective 7 May 2025 (Chapter 72 repealed 1 July 2027).

## Systemic points

**Texts**

1. Korea: the saved law.go.kr page is headed "in force 21 July 2026, Act No. 21311", but it already carries a later amendment promulgated on 20 October 2026 (Article 15 changed, Article 15-2 new, applying from 21 April 2027). The law's `text_version` does not mention it, and the addendum of that amending Act is not in the saved text. No cell value changes, but the version label and the application dates should be completed.
2. Japan: Supplementary Provisions Articles 3 and 4 (amendments to other acts) are not in the saved e-Gov text; no cell depends on them.
3. Utah: checked against le.utah.gov today; § 63I-2-213 is current. Texas, California, Colorado, China, EU: saved texts are complete for the cells coded; later amendments beyond the saved official pages were not searched (the coder says the same for China). California's 2026 chaptered bills were not searched for amendments operative 1 January 2027.
4. The quote checker ignores case, spacing and punctuation and checks only that a quotation occurs somewhere in the saved text, not that it sits in the cited article. All 151 citations were therefore checked by reading; none was misplaced.

**Codebook**

1. `risk_management`: the definition needs a boundary sentence for "management system" duties that are not framed as risk identification, assessment and mitigation (both Chinese instruments). Without it "present" and "partly" are both defensible.
2. `conformity_assessment`: say whether an assessment with no "before launch" element, or one imposed only by reference to other rules, is "present" or "partly".
3. `redress`: say whether a collective route by amendment of another act (EU Article 110) counts.
4. `human_oversight`: say that a duty to pass on instructions for human review is documentation, not oversight (Colorado).
5. `penalties.max_amount`: say whether the figure is the highest amount anywhere in the text (Utah USD 5,000 for breach of an order; Texas USD 200,000 per violation while the daily penalty can exceed it over time) or the highest for a primary violation.
6. `documentation_logging.retention`: one text field cannot hold several periods cleanly (EU: 10 years for documentation, six months for logs); California's five years is only in the note.
7. `sandboxes`: support for a sandbox that lives in another act (Korea Article 19(3)) is "partly" under the general value definition; a boundary sentence would prevent it being missed.
8. `right_explanation`: "a principle without a procedure is partly" does not say what to do with an enforceable duty without a procedure (China Art. 17(3), coded present; Korea Art. 3(2) + 34(1)(2), coded partly). The two cells are defensible but the difference is thin.
9. `risk_tiers` and `high_risk_categories` overlap heavily for laws with one heightened group (Utah, both Chinese texts: both "partly"/"present" from the same article).

## Re-check after codebook v2 (1 December 2026)

The coder changed 11 cells (the 9 held cells plus the retention lists for California and Colorado). All 11 were re-read against the official texts and codebook v2: value, cited articles, quotation inside the cited article, structured fields and note. **All 11 confirmed.** One other cell is now held because of a v2 sentence: 278/279 confirmed. Korea's Act No. 22076 (20 October 2026, applying 21 April 2027) was verified in the saved official list; its addendum was not retrieved, as the note says. The 8 new boundary sentences were read against the affected provisions in all 9 laws: the other 268 values in the release are identical to those checked, and one of them is now doubtful: **cn-deep-synthesis / conformity_assessment** (coder present; checker unsure, leaning partly). The v2 sentence codes as partly an assessment with no before-launch element or one imposed only by reference to other rules; Article 15(2) is a direct duty without a before-launch element, and Article 20 attaches to launch but only "in accordance with the relevant state rules". A person should decide, in line with the Algorithmic Recommendation cell now coded partly. Remarks, not disputes: Korea, China Deep Synthesis and China Algorithmic Recommendation `documentation_logging` have no retention list because their texts state no period (logs "as required by law"); Korea `penalties` is unaffected by the "highest figure anywhere" sentence (Article 42's fine is also 30 million won).

## Final re-check under codebook v3 (1 December 2026)

62 changed cells re-read (57 in batch 2, 5 in the batch 1 patch): value, article, quotation inside the cited article, v3 note wording ("Binds the State, not operators", "Applies to public bodies as deployers", "Duty in the parent act"), future-change notes and the corrected timeline. The California privacy regulations were recoded on the published text; all 15 quotations are in it, and §§ 7000(b), 7301(a) and 7304(a) were read there. The release file changed in exactly the 57 listed cells. Timeline: the three errors are corrected. Result: batch 2, 340 of 341 confirmed (Council of Europe `entry_into_force` needs a person); batch 1, 277 of 279 confirmed (Japan `risk_management` needs a person; China Deep Synthesis `conformity_assessment` is still undecided from the v2 re-check). Two small remarks: the SB 243 audit event (2029) still does not say that § 21814 has two versions depending on AB 1405, and the SB 942 timeline no longer names AB 2713 at 1 January 2027 (the cell notes do).
