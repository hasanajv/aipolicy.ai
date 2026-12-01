# Wave A: blind coding compared with the first coding (1 Dec 2026)

Written by Claude Fable 5.2 (AI model), in a run separate from the one that coded Wave A.
Nothing here is imported, approved or public. No existing file was changed.

## 1. How this was done

- The four official texts were coded on all 31 questions under codebook 3.1 from the saved texts alone. `wave-a/*.json`, `verify.json` and `LEAD-NOTES.md` were opened only after the four blind files were written and their quotations had passed the program check.
- Read beforehand: `codebook.ts`, `quote-check.ts`, the method document (sections 1 to 5) and the cell format of release 1 (Texas only).
- Quotation check: `quote-check.ts`, unchanged, styles `eu`, `us-ny`, `us-ca-code`. 91 blind quotations, 0 problems (EU 2024: 31; EU 2021: 24; New York: 17; California: 19).
- Limit: the blind coder is the same AI model as the first coder. Agreement shows that two separate runs read the text the same way. It does not catch an error the model makes both times.

## 2. Agreement on the value

| Text version | Answers | Same value | Rate |
|---|---|---|---|
| EU AI Act, Official Journal 12.7.2024 | 31 | 31 | 100 % |
| EU proposal COM(2021) 206 | 31 | 31 | 100 % |
| New York RAISE Act, Laws of 2025 ch. 699 | 31 | 28 | 90.3 % |
| California SB 1047, enrolled | 31 | 28 | 90.3 % |
| **Total** | **124** | **118** | **95.2 %** |

Per question: 27 of the 31 questions agree on all four texts. The other four:

| Question | Same value | Texts that differ |
|---|---|---|
| Exemption: research and development | 3 of 4 | New York |
| Human oversight | 3 of 4 | California |
| Registration or filing | 2 of 4 | New York, California |
| Monitoring after deployment | 2 of 4 | New York, California |

All six disagreements are one step apart (present/partly or partly/not found). None is present against not found. Five of the six sit on the three questions that the first coder had already held for a rule.

## 3. The six disagreements: final verdicts

| # | Cell | Wave A | Blind | Verdict | Final value recommended |
|---|---|---|---|---|---|
| 1 | New York / research exemption | Present | Partly | **Wave A right** | Present |
| 2 | New York / registration | Not found | Partly | **Needs a rule** | Not found (under the proposed sentence) |
| 3 | New York / monitoring after deployment | Not found | Partly | **Wave A right** | Not found |
| 4 | California / human oversight | Partly | Present | **Needs a rule** | Partly (with a new sentence) |
| 5 | California / registration | Partly | Present | **Needs a rule** | Partly (under the proposed sentence) |
| 6 | California / monitoring after deployment | Partly | Present | **Needs a rule** | Present (blind) |

Reasons, after re-reading the text:

1. **New York, research.** § 1420(9): "Accredited colleges and universities shall not be considered large developers under this article to the extent that such colleges and universities are engaging in academic research." That is an express exclusion of research, which is what the definition asks for. I coded partly because only one group benefits. The current New York answer (ch. 96, § 1426(1)) is present for the same kind of clause. Present is right and keeps the two text versions comparable.
2. **New York, registration.** § 1421(1)(c) sends a copy of the redacted protocol to two authorities before deployment. No model is named and no developer is enrolled. Both values can be defended on the words "file ... with an authority". With the lead's proposed sentence ("sending a policy document is documentation only") the answer is not found, as for California SB 53.
3. **New York, monitoring.** § 1421(3) is a yearly review of the protocol. SB 53, Illinois SB 315 and the current New York text are all not found for the same duty. My partly would break that line.
4. **California, human oversight.** § 22603(a)(2)(A): "Implement the capability to promptly enact a full shutdown." The definition lists oversight, supervision or intervention as alternatives, so present follows its words. But the duty is one last-resort control and the text has no duty to oversee the model in use. The codebook codes single-aspect coverage as partly elsewhere. Recommended: partly, with a new sentence: "A duty only to keep the capability to stop or shut down the AI, with no duty to oversee it in operation, is coded 'partly'."
5. **California, registration.** § 22603(h): a signed statement per covered model to the Attorney General within 30 days of first use, then yearly. It is a filing that identifies the model, but a statement of compliance and not an entry in a register. Illinois SB 315 and New York ch. 96 are present for a disclosure statement with a published list of filers. Partly is the better value under the proposed sentence.
6. **California, monitoring.** The definition reads "a duty to monitor, or periodically review, an AI system or model". § 22603(f)(1)(B) and (2)(A) require, every year while the model stays in use, "an assessment of the nature and magnitude of critical harms that the covered model or covered model derivatives may reasonably cause"; § 22603(d) adds a yearly re-evaluation of safeguards and capabilities. That is a periodic review of the model itself. Wave A's partly has no ground in the definition of "partly". The lead's proposed sentence should end "... is coded 'present'"; then this answer is present. If the lead wants partly for a review that sits inside a compliance statement, the sentence must say so.

## 4. The six held answers and the one for a person: recommended resolution

| Cell | Wave A | Blind | Recommendation |
|---|---|---|---|
| New York / prohibited practices (§ 1421(2)) | Present, held | Present | **Present.** Two separate codings agree. Adopt the proposed sentence, narrowed to texts worded as a prohibition ("shall not deploy ... if"). A duty to make a system safe before deployment is not a ban. The practices field must say the ban is defined by a risk standard. |
| California / prohibited practices (§ 22603(c)) | Present, held | Present | **Present**, same sentence. The two answers must match. |
| New York / registration | Not found, held | Partly | **Not found** under the proposed sentence (row 2 above). |
| California / registration | Partly, held | Present | **Partly** under the proposed sentence (row 5 above). |
| California / monitoring after deployment | Partly, held | Present | **Present**, and the sentence should state the value (row 6 above). |
| California / human oversight | Partly, held | Present | **Partly**, with the new sentence on shutdown capability (row 4 above). |
| New York / entry into force (needs a person) | Present, date empty | Present, date 2026-03-19 | **Present; record the date 2026-03-19** with the basis "computed from Section 3 and the date of signing". The start of the period is settled by the official record. Only the end of the period still needs a lawyer. See `STANDING.md`, part (b). |

Effect on the consistency rule in LEAD-NOTES section 5: with these values, the New York history rows read prohibited practices present → not found, registration not found → present, accuracy and security present → partly. Each is a real change of the text between ch. 699 and ch. 96.

## 5. Other points the blind coding confirms or adds

- **New York, accuracy and security.** Wave A changed this cell in its own second reading (partly → present). The blind coding reached present on § 1421(1)(e) independently. Confirmed.
- **The 15 "defensible alternative" cells in `verify.json`.** The blind coding chose the same value as Wave A in 10 of them (EU proposal: military exemption, research, impact assessment, local representative, sandboxes; California: research, prohibited practices, conformity assessment; New York: prohibited practices, conformity assessment). The other 5 are among the six disagreements above.
- **California, entry into force.** Both codings: not found (no effective-date clause; vetoed). Agreed.
- **California, penalties.** Both codings record USD 10,000,000 as the highest stated figure (aggregate ceiling for operators of computing clusters and auditors) and put the developer penalty, a share of compute cost, in the basis. Agreed. It is a share of cost, not of turnover, so the turnover field stays empty.

Recorded fields that differ where the value agrees (for the lead to tidy, none changes a value):

| Cell | Wave A | Blind | Better |
|---|---|---|---|
| New York / entry into force, date | empty | 2026-03-19 | Blind, see STANDING.md |
| New York / territorial scope, reaches outside | "not stated" | "yes (by where the model is ...)" | Wave A: the text does not say so in terms |
| EU 2024 / registration, deadline | empty | "before placing on the market or putting into service" | Blind: Article 49(1) states it |
| EU 2021 / application dates | 4 entries, periods written in the date field (includes Article 83(1)) | 3 entries, date empty | Wave A is more complete; the date field holds text, not a date, which the schema should allow or the entries should move to the note |
| California / application dates | 3 entries (includes CalCompute "upon appropriation") | 2 entries | Wave A |
| California / territorial scope, reaches outside | "not stated" | field left empty, said in the note | Wave A |
| EU 2024 / application dates | 6 entries | 7 entries (Article 6(1) and Article 111(3) split) | Same content |

Citations differ in form in many cells (paragraph level against article level). The quotation sits in the same article in every case checked.

## 6. What this run does and does not settle

- It is the separate reading that LEAD-NOTES P5 says was missing. Whether it meets the first-release condition is for the lead: it is a separate run and was blind to the answers, but it is the same model.
- 118 answers are confirmed by two codings. 6 need the three sentences of LEAD-NOTES section 4 plus one new sentence (shutdown capability).
- Working translations: none in these four texts.
