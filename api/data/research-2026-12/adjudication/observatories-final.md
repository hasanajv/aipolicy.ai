# Observatories: final decisions (tie-break, 8 Dec 2026)

Owner decision 17: there is no human review queue. Every held or candidate record gets a final decision from independent judges. Judge A and judge B each decided all 223 observatory records. Where they agreed, their decision is final. Where they disagreed, or their fixes differed, the tie-breaker re-opened the source (DataCite, Crossref, the arXiv API and the publishers' own pages, 8 Dec 2026) and decided. A rejected record is unpublished with a reason. No record is deleted.

## Counts

| | Records |
|---|---|
| Items | 223 |
| **Final: publish** | **136** (104 with field fixes, 180 fixes) |
| **Final: reject (unpublished, with reason)** | **87** |
| Final records with names to remove | 0 |

| Dataset | Publish | Reject |
|---|---|---|
| Research publications (RP) | 84 | 76 |
| Socioeconomic evidence (SE) | 16 | 0 |
| Observatory developments (OD) | 14 | 11 |
| AI risk register (RR) | 10 | 0 |
| Safety commitments (SC) | 6 | 0 |
| Strategic measures (GM) | 3 | 0 |
| Safety frameworks (SF) | 2 | 0 |
| AI risk assessments (RA) | 1 | 0 |

## Agreement between A and B

- Decisions: A and B agreed on **192 of 223 (86.1%)**: 133 publish, 59 reject. Disagreements: 31 (28 where A rejected and B published, 3 where A published and B rejected).
- Fixes: of the 133 agreed publishes, the fixes were the same on **49 (36.8%)** and differed on 84. Full agreement (same decision and same fixes): **108 of 223 (48.4%)**.
- Most fix differences were one judge adding a fix the other did not make, with no conflict: B's topic trims, author counts, countries and arXiv v1 dates; A's added source quotes on the 13 key socioeconomic studies. These were merged, and each fix is tagged with `from`.
- Where both judges changed the topics differently (22 records; 21 settled this way), only the topics both judges support were kept. The exception is RP-26D2A6FA, where B's code `privacy` is not in the taxonomy, so A's `privacy_copyright` list was used.
- Other real conflicts settled by the tie-breaker: publication type of two Springer chapters (RP-3AE6B4E8, RP-7D2C6410: `book_chapter`, as Crossref states); author list and count of RP-78AB2407 (Crossref re-opened: 11 authors, "Ayelet Guttman"; the record names 6 plus 5 more); titles and actors of three compute posts (OD-13374711, OD-3D3CA147, OD-D584284C); the companies' positions on the AISI incident (OD-035E9578) and the Hugging Face incident (OD-59241E16), where B's primary sources were re-opened and used; xAI's Seoul delivery (SC-96C10BC7); NVIDIA's framework date and domains (SF-727ADDAE).
- Names to remove: neither judge listed any, and none were found.

## The 31 decision disagreements

**The rule for Zenodo self-deposits (15 records, all rejected).** The library publishes a Zenodo self-deposit only when an author gives an academic or research-institution affiliation and the text is research, not opinion or promotion. This matches the 5 Zenodo deposits both judges published (RP-1D40BF79, RP-2FE4648E, RP-498EDAFC, RP-74CB6862, RP-FF6551D3: California State University Dominguez Hills, Tsinghua Southeast Asia Center, Roskilde University, Stanford Engineering, Grand Canyon University). The DataCite record of each disputed deposit was re-opened. None gives such an affiliation. They give "Independent researcher", no affiliation, a leadership centre, or a private "foundry" that is itself listed as an author.

| Record | A | B | Final | Why |
|---|---|---|---|---|
| RP-0FA07C58: agentic CPQ governance | reject | publish | reject | Independent researcher, "Expert Notes, Publishers"; a narrow commercial subject. |
| RP-20B0147C: Vidura Nīti alignment curriculum | reject | publish | reject | Anaadi Center for Indic Leadership is not a research institution. The paper calls itself "a limited empirical instance". |
| RP-252484A0: Felo de Se | reject | publish | reject | No affiliation; a self-imprint essay. |
| RP-3E7A6702: AI doomerism | reject | publish | reject | "Independent Research". |
| RP-5E9D95E7: AIOI v1.0 | reject | publish | reject | No affiliation; calls itself preliminary. Can be added once it appears in a reviewed venue. |
| RP-622E51A2: Claude performance | reject | publish | reject | No affiliation. An unreviewed imputation about a named company, without the company's position. |
| RP-86475830: Forgetting Defendant | reject | publish | reject | Unearth Heritage Foundry is both author and affiliation. |
| RP-C175CA94: HaC Addendum 03 | reject | publish | reject | No affiliation; a "position paper and research hypotheses". |
| RP-C7A2E30B: liability treatise | reject | publish | reject | A self-published book with a promotional self-description. |
| RP-CD17460F: export controls | reject | publish | reject | No affiliation. |
| RP-D26A5489: activation patching thesis | reject | publish | reject | "Independent researcher"; no awarding institution. |
| RP-D864D025: AI-attributed layoffs | reject | publish | reject | Unearth Heritage Foundry. An unreviewed argument that implies misconduct by employers. |
| RP-DC273F5E: agentic AI rights framework | reject | publish | reject | "independent Researcher". |
| RP-DC46D815: Plans Are Not Capacity | reject | publish | reject | "This opinion essay", by its own description. |
| RP-EBD34CBC: Governing the Means | reject | publish | reject | No affiliation. |

**Scope and credibility of other research publications (13 records).** The library's relevance rule asks for AI-policy content. Both judges had already rejected narrow application-ML papers (e.g. RP-1B267559, RP-6FA97A4F, RP-D4965C3A, RP-165DFAA9).

| Record | A | B | Final | Why |
|---|---|---|---|---|
| RP-16831291, RP-89167831, RP-A5FF0410: deepfake detectors | reject | publish | reject | Engineering detection methods with no policy, governance or societal analysis. RP-A5FF0410 has no abstract. |
| RP-38755905: LLM forecasts of cancer trials | reject | publish | reject | A clinical-forecasting methods audit. |
| RP-3EFF44BC: ECG foundation models and fairness | reject | publish | reject | A clinical ML benchmark, the same line as RP-6FA97A4F. |
| RP-48E5D3F9: VeriLoop | reject | publish | reject | Quality-control tooling for agent-written research reports. |
| RP-65A15EAE: algorithmic transparency | reject | publish | reject | A student's normative overview in a general proceedings volume. Below the bar. |
| RP-74BC680C: Public Organization Review introduction | reject | publish | reject | A guest editors' introduction with no abstract and no findings. |
| RP-9F62571B: manufacturing LLM agents | reject | publish | reject | An industrial-application engineering study. |
| RP-BC60F327: "green mirage" | reject | publish | reject | Marketing-communication research. |
| RP-D082A12C: VLM personas | reject | publish | reject | A design-evaluation methods paper. |
| RP-A0CA60C3: PaSM merged-model routing | publish | reject | reject | A serving optimisation; safety is only one benchmark metric, and the title has no safety term. |
| RP-D0B5DCE9: auditability agenda | reject | publish | **publish** | The abstract frames audits that "the system under review" can shape "to appear trustworthy", under "bounded human oversight", and includes adversarial-auditability detection. That is an AI-oversight question. B's fixes are taken. |

**Observatory records (3 records).**

| Record | A | B | Final | Why |
|---|---|---|---|---|
| OD-303682D5: NVIDIA/Lambda photonics | reject | publish | reject | Re-opened: the vendor's customer story for a networking product. It announces no new site, build-out or date. The same line as the agreed rejects of vendor product posts. |
| OD-72EDD170: Gemini 4 Argon safeguards | publish | reject | **publish** | Re-opened: the quote is verbatim. This is a dated safety decision under the Frontier Safety Framework, not the model's profile (MD-21AEF80A, still a candidate). Linked both ways. |
| SC-685D673C: TII, Seoul commitment | publish | reject | **publish** | The Seoul tracker shows one row per signatory, and 16 other signatories' rows are already published. CT-0AA9866B (Commitments Tracker) holds the same promise. The two are linked as two views of one promise, and delivery stays not_assessed. |

## Checks

- Duplicates: no two final publishes share a title or a DOI within a dataset. The preview database (a copy read on 8 Dec 2026) holds no published Research Publications record yet, so no RP publish duplicates a public record. Links that are wanted, not duplicates: SE studies to their RP records; SC-685D673C to CT-0AA9866B; OD-72EDD170 to MD-21AEF80A; OD-035E9578 to the Incident Map event SI-574ED0B9 (A's note).
- Allegations: the two incidents (OD-035E9578, OD-59241E16) are documented events in official or both companies' own disclosures. Each carries the companies' own positions.

## Files and next steps

- `observatories-final.jsonl`: one line per record, with `decision`, `basis`, `reason` (the tie-breaker's reason first, then A's and B's), the merged `fixes` (each tagged with `from`) and `redact_names`.
- Some fixes use the judges' field paths (`quotes[+]`, `quotes[0].quote`, `sources`). Fixes whose field is not in the type's definition were mapped to the type's own field: `delivery_basis` (SC), `date_basis` and `summary` (SF).
- This step did not write to the preview database. Applying these decisions is a separate step and must take `.aipolicy.lock`.
