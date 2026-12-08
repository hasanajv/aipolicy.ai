# Inclusion rules: Global Algorithm Register and AI Impact Assessment Registry

Version 1, 8 Dec 2026. Read `COMMON.md` first. This adjudication group holds two record types: systems declared in
public registers (`algo_systems`, Algorithm Register) and impact assessments linked from those registers
(`obs_records` + `ia_assessments`, Impact Assessment Registry). Sources of the existing method:
`docs/codebooks/algorithm-register.md`, `docs/ALGORITHM-REGISTER.md`, `docs/codebooks/impact-assessments.md`,
`docs/IMPACT-ASSESSMENTS.md`, `api/data/research-2026-12/p3-algorithm-register/SEARCH-RULES.md`.

## Part 1. Algorithm Register: what counts as a record

One record = one **system as a public body describes it in one entry** of a register or inventory of a registered kind
(official register, research compilation, commercial-AI category, oversight compendium, academic repository,
non-official open database, official survey). The register shows what public bodies declare, not everything they use.

| # | Question | If no |
|---|---|---|
| R1 | Is there **no** published record for the same source entry (entry id, or body + system name in the same source)? | `DUPLICATE` |
| R2 | Is the entry in a source with a registered kind of record, and does the entry itself (re-opened) read as recorded? | `SOURCE_DOES_NOT_SUPPORT` |
| R3 | Does the source declare the system as in use, in an active pilot, in development, decommissioned after use, **or planned with a stated plan to use it**? A system the source lists only as considered and never used with no plan, or a pilot cancelled before it ran, is not a system the body uses, tests, builds or plans. | `NOT_DEPLOYED` (final) |
| R4 | Status: is the coded status supported by the entry? Where the entry contradicts itself (phase "Production" but "not live yet"), the record keeps the source's words verbatim and codes the more cautious status. | fix, never reject |

## Part 2. Impact Assessment Registry: what counts as a record

One record = one **assessment document** (DPIA, PIA, algorithmic impact assessment, human-rights impact assessment) of
one system, carried out by or for the body that runs it. A planned or pending assessment is not a record. The registry
describes documents; a link in a register is a pointer to a document, not evidence by itself.

| # | Question | If no |
|---|---|---|
| A1 | Is there **no** published record of the same document for the same system? (The same document cited for two different systems is two records only if it describes both.) | `DUPLICATE` |
| A2 | Does the source state an assessment that **exists**: a document link or a statement that it was carried out? "Pending", "to be posted", "see register", a general index page, or an application's own web page is not an assessment. | `NO_ASSESSMENT_EVIDENCED` (re-admit when published) |
| A3 | Was the **document itself** opened (C2: direct, page-reading tool, archive copy, official mirror)? A search-index listing of its title is not enough, because about a third of the agency links checked on 8 Dec 2026 pointed to a document about something else. | `SOURCE_NOT_OPENED` (re-admit) |
| A4 | Is the document **about this system**: does its text name the system or use case, or describe the specific function the use case performs (for example automatic target recognition in body scanners for a target-recognition algorithm)? Naming only the parent programme, the agency's hiring systems in general, or a different activity of the parent system is not enough. If the document says the function is done without AI, or that AI will not be used for it, the answer is no. | `IA_DOC_NOT_ABOUT_SYSTEM` (final for this link) |
| A5 | Was it carried out **by or for this body**? Another body's assessment of a product (a central-government DPIA on Microsoft 365 Copilot, a sector body's DPIA, a news item about one) is not this body's assessment. A civil-society inventory saying an assessment was done, with no public body or document stating it, is not enough. | `WRONG_ATTRIBUTION` |
| A6 | Completion, date, level and conclusion: only as the document states them; otherwise "not stated". | fix, never reject |

Publish when A1 to A5 pass.

## Source requirements

- Algorithm Register: the register entry itself, re-opened.
- Impact assessments: the assessment document itself, opened (A3), plus the register or inventory entry that links it.
  Contents (risks, affected groups, consultation, mitigation, oversight, monitoring) only as quoted from the document.

## Boundary cases (from the 8 Dec 2026 disagreements)

| Case | Why it was hard | Decision under these rules |
|---|---|---|
| IA-4A4E23BA, DHS CBP "Cargo Classification Tool" | The OMB inventory links an update of the Automated Targeting System PIA; both judges read it: it concerns TSA/CBP passenger-data sharing, not cargo classification. A: does not support; B: it is the PIA of the parent system | A4: names the parent system but not the function. **Reject `IA_DOC_NOT_ABOUT_SYSTEM`**. |
| IA-920C98ED, DHS ICE "Hurricane Score" | The linked PIA covers the Alternatives to Detention programme; it never mentions a score or absconding prediction | A4: programme only. **Reject `IA_DOC_NOT_ABOUT_SYSTEM`**. |
| IA-E51FEC72, DHS ICE "AI-Assisted Resume Screening Tool" | The linked PIA covers DHS hiring systems including résumé review, and says DHS will not use AI features in candidate assessments | A4: contradicts AI use. **Reject `IA_DOC_NOT_ABOUT_SYSTEM`**. |
| IA-2647787A, SSA "Digital Identity Verification Services" | The linked PIA page answered 403 to two networks; A confirmed its title and subject through a search index; B treated it as unverified | A3: not opened. **Reject `SOURCE_NOT_OPENED`**, re-admit when the archive copy (snapshot of 9 Nov 2026 exists) is read. |
| Contrast: IA-3332053D, TSA "Low-Pfa" (published by both) | The PIA does not name the algorithm but covers Automatic Target Recognition in Advanced Imaging Technology, the function the algorithm belongs to | A4: the function is described. Publish. |

## Reason codes added by this dataset

| Code | Test | Re-admit? |
|---|---|---|
| `NOT_DEPLOYED` | R3 | no (yes if the body later reports use) |
| `NO_ASSESSMENT_EVIDENCED` | A2 | yes, when the assessment is published |
| `IA_DOC_NOT_ABOUT_SYSTEM` | A4 | no for this document |
| `WRONG_ATTRIBUTION` | A5 | no |

## Disagreements of 8 Dec 2026

Judges A and B agreed on 86 of 90 items (95.6%). All 4 disagreements are impact-assessment records linked from the US
federal AI use case inventory; none is an Algorithm Register system. Causes: whether a linked document that covers only
the parent system or programme is "the assessment of this system" (3, A4), and whether a search-index listing shows that
a document exists (1, A3).

| Item | A | B | A's reason (shortened) | B's reason (shortened) | Cause |
|---|---|---|---|---|---|
| IA-2647787A: Social Security Administration — Chief Information Officer, Digital Customer … | publish | reject | OMB 2025 federal AI use case inventory row re-read 8 Dec 2026 (official ombegov repository file, commit of 14 May 2026): it gives this address as the PIA link for the use case. The address (ssa.gov/privacy/pia/e-Auth PIA May 31 … | Source could not be re-opened. OMB 2025 consolidated inventory row re-read 2026-12-08 (raw.githubusercontent.com/ombegov): pia_url matches. The linked SSA page (e-Auth PIA of 31 May 2011) answered HTTP 403 to two different … | Source type: document not opened, existence shown by a search index only |
| IA-4A4E23BA: Department of Homeland Security — CBP — Privacy impact assessment (PIA): Cargo … | reject | publish | OMB 2025 federal AI use case inventory row re-read 8 Dec 2026 (official ombegov repository file, commit of 14 May 2026): it gives this address as the PIA link for the use case. Document re-opened 8 Dec 2026: "Privacy Impact … | In scope (PIA of a system with an AI component, cited by the agency itself). OMB 2025 consolidated inventory row re-read 2026-12-08 (raw.githubusercontent.com/ombegov): pia_url matches. Linked document re-opened on dhs.gov/agency … | Scope of the document: PIA of the parent system, not of the AI function |
| IA-920C98ED: Department of Homeland Security — ICE — Privacy impact assessment (PIA): … | reject | publish | OMB 2025 federal AI use case inventory row re-read 8 Dec 2026 (official ombegov repository file, commit of 14 May 2026): it gives this address as the PIA link for the use case. Document re-opened 8 Dec 2026: "Privacy Impact … | In scope (PIA of a system with an AI component, cited by the agency itself). OMB 2025 consolidated inventory row re-read 2026-12-08 (raw.githubusercontent.com/ombegov): pia_url matches. Linked document re-opened on dhs.gov/agency … | Scope of the document: PIA of the programme, not of the score |
| IA-E51FEC72: Department of Homeland Security — ICE — Privacy impact assessment (PIA): … | reject | publish | OMB 2025 federal AI use case inventory row re-read 8 Dec 2026 (official ombegov repository file, commit of 14 May 2026): it gives this address as the PIA link for the use case. Document re-opened 8 Dec 2026: "Privacy Impact … | In scope (PIA of a system with an AI component, cited by the agency itself). OMB 2025 consolidated inventory row re-read 2026-12-08 (raw.githubusercontent.com/ombegov): pia_url matches. Linked document re-opened on dhs.gov/agency … | Scope of the document: general hiring PIA that excludes AI use |

## Test of these rules

Method as in `enforcement.md` (`tests/algorithm-register-evidence.jsonl`, `tests/algorithm-register-results.json`).

| | Items | Two passes agree | Match the earlier agreed decision |
|---|---|---|---|
| Disagreement set | 4 | 4 (100%), all reject | (no tie-break yet) |
| Agreed controls (4 assessments, 4 register systems) | 8 | 8 (100%) | 8 of 8 |

One deliberate tightening, outside the test set: IA-6EE44612 (Gemeente Haarlem, visitor parking DPIA) was published by
both judges on the register entry plus a search-index listing of the council document; under A3 it needs the document
opened (re-admit). Agreement estimate for the whole group: before 95.6% (86/90); with these rules about 98-100%.
