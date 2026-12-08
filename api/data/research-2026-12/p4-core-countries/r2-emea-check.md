# Core countries round 2, Africa / Middle East / non-EU Europe: independent check of 8 Dec 2026

Checked files:
- `r2-emea-law-standards.jsonl` (19 records)
- `r2-emea-enforcement.jsonl` (4 records)
- `r2-emea-coverage.jsonl` (16 of 63 lines spot-checked)

Per-record verdicts are in `r2-emea-law-standards-check.jsonl` and `r2-emea-enforcement-check.jsonl`. Each line has a
`verdict` (pass | fix | fail) and a `status` for the importer: pass = passed, fix = uncertain until the fix is applied,
fail = failed. Each fix line has a `fix` object. The research files were not edited and nothing was imported.

GATE: 1 of 23 records failed (P4-ENF-NG-001). The rest: 12 pass and 10 need a fix before import.

Method: the same as the Asia-Pacific check (`r2-apac-check.md`).
- Every source of every record was re-fetched in this session: 31 URLs, all HTTP 200. These were my own fetches, not
  the researcher's saved pages. Only the extracted text was kept.
- Every field quote and source quote was matched by script, with whitespace, quote marks and dashes normalised: 144 of
  144 found. One needed a line-break allowance after a dash (NG-001 penalties).
- Each quote was then read in context, together with the Arabic, Turkish, German and Norwegian translations, to confirm
  dates, status, jurisdiction, type and scope.
- Duplicates: titles, key terms and every source URL were grepped across all of `api/data/research-2026-12` and the
  preview data (`publish3/data-src/*.json`). The preview Law & Standards and enforcement records for these countries were
  listed.
- Codes were compared with `src/intel/taxonomy.ts`, `src/modules/datasets/enforcement/definition.ts` and
  `src/jobs/research-import.ts`.

## Law & Standards (19)

| Verdict | Records |
|---|---|
| pass | 12: ZA-001, ZA-002, ZA-003, NG-001, NG-002, NG-004, KE-002, SA-002, AE-001, TR-001, CH-001, NO-001 |
| fix | 7: NG-003, SA-001, AE-002, TR-002, CH-002, CH-003, NO-002 |
| fail | 0 |

Fixes:
- CH-002, CH-003, NO-002: `subtype` "guideline" is not a legal subtype, and the importer holds such a line. Set
  `subtype: "guidance"`, as in the APAC check. The policy records with "guideline" (ZA-002, ZA-003, NG-004, SA-002,
  AE-001) are valid. They also follow the preview convention: 95 policy/guideline records against 6 legal/guidance in
  core.json.
- NO-002: also set `published_on` 2024-09-12. The Finanstilsynet news item for the survey carries "Publisert: 12.
  september 2024". Add it as a source.
- NG-003: the Code is signed "Dated: February 13, 2026", so set `adopted_on` 2026-02-13.
  - It "is issued as a Guidelines" under s.70 NCA, and the Commission "hereby publishes this amended Internet Code of
    Practice". Set `subtype` code_of_practice and `status` published.
- SA-001: the Umm al-Qura decree page reads "1443-2-17 الموافق 24-09-2021", so set `published_on` 2021-09-24.
  - Note that the Implementing Regulation was published on 7 Sep 2023 and applies from the Law's entry into force
    (Art. 38). The impact-assessment duty is Art. 25.
- TR-002: a yönerge is an internal ministerial directive, so `subtype` regulation -> ministerial_regulation.
- AE-002 (the UAE PDPL taken from the u.ae summary). Decision:
  - u.ae is the UAE Government's official portal. It is an acceptable official source for what it states: the law's
    number, scope, consent rule, in force on 2 Jan 2022, and the UAE Data Office as regulator. The record may be imported
    on it, with its caveat kept.
  - It is not the law text. uaelegislation.gov.ae still answers HTTP 403 (curl and a second fetch tool, 8 Dec 2026).
  - Fix: set `official_url` to https://uaelegislation.gov.ae/en/legislations/1972, the page the u.ae portal itself links
    to. Keep the u.ae pages as the quoted sources.
  - Keep `ai_relation` "ai_relevant" until a person reads the text. Art. 18, on objection to decisions based solely on
    automated processing, is known only from secondary knowledge. Once it is quoted, raise the field to ai_provisions.

Notes:
- NG-004 (FCCPC guidance): the exposure-draft status rests on the official file name only ("...-Exposure-Draft.pdf").
  The text and the PDF metadata do not say "draft". This is enough for "drafted", and the title says so. Optional:
  `published_on` "2026-04".
- CH-003 (Swissmedic): marginal. It is an information page that mainly points to international guidelines. It is
  kept as official guidance.
- The C2 data-protection laws (ZA, NG, KE, TR, CH, NO) are not duplicates in Law & Standards. Their URLs appear only in
  accountability (AM-) and where-to-turn (WT-) records, which are other datasets.

## Enforcement (4)

| Verdict | Records |
|---|---|
| pass | 0 |
| fix | 3: ZA-001, CH-001, CH-002 |
| fail | 1: NG-001 |

- ZA-001 (MDPMI). Genuinely about AI: yes.
  - The inquiry's terms of reference cover generative AI systems. It found that AI chatbots and LLMs scraped news
    content, and it imposes AI-specific remedial actions on OpenAI OpCo LLC (training on opt-out of LLM training and
    grounding), with AI modules for Google and Microsoft.
  - `opened_on` 2023-10-17 is confirmed by Annexure 8. The gazette notice misprints the year as 2025.
  - Fixes:
    - `procedural_status` "decided" -> final_decision.
    - `finding` "adverse_effect_on_competition" is not a code -> not_stated. A market-inquiry adverse-effect finding is
      not an infringement; keep the wording in `outcome`.
    - `final_status` "final" -> unknown (no appeal or review information).
    - Source types -> official_decision / authority_announcement / authority_announcement.
- NG-001: FAIL.
  - The NDPC Annual Report says the Commission handles "multiple investigations" in named sectors (health, social
    media, telecoms, banking/fintech, hospitality).
  - It then lists ADM without human intervention ("quite notorious in credit scoring", "a strong suspicion") as a
    thematic row in a table of major areas.
  - This is more than statistics, but there is no identifiable investigation: no respondent, case, date or measure.
  - The title "reports investigations into automated decision-making" overstates the source.
  - Keep it as C3 coverage evidence and as a lead.
- CH-001 (FDPIC / X Grok preliminary inquiry):
  - The quotes and facts are confirmed. But the closure was reported on 21 Mar 2025 (press, "wie der EDÖB mitteilt"),
    before the report period (1 Apr 2025 to 31 Mar 2026), so the summary's period wording needs rewording.
  - Code fixes:
    - `procedural_status` "closed" -> closed_without_finding.
    - `finding` -> none. The opt-out assessment stays in `outcome`.
    - `final_status` "closed" -> final.
    - `action_type` "preliminary_inquiry" -> regulatory.
    - Source type -> official_report.
  - `decided_on` is required for a closed matter: "2025-03", with the press report as a supporting source.
- CH-002 (FDPIC formal investigation, unnamed company):
  - It is correctly marked alleged and pending, and the company is unnamed, as in the source. Do not add identifying
    detail.
  - Fixes:
    - `procedural_status` "pending" -> investigation.
    - `finding` -> none.
    - `action_type` "investigation" -> regulatory.
    - Source type -> official_report.
    - `status_as_of` 2026-03-31 (the report is signed "Bern, den 31. März 2026"). The 30 June 2026 publication date is
      not in the source.

Cross-cutting (enforcement):
- Source types "decision", "press_release", "gazette" and "annual_report" are not enforcement source types.
- `inferEnforcementSources` keeps a typed source as it is. With no official type, the blocking `official_source` check in
  `observatory/store.ts` fails.
- The Asia-Pacific enforcement lines use "regulator" and "court" and have the same problem. That check did not flag it.
  Recommend mapping those too (regulator -> official_decision or authority_announcement; court -> court_judgment).

## Coverage spot-check (16 of 63 lines)

Lines checked: ZA C3, ZA C7, NG C3, KE C3, KE C4, EG C2, EG C3, SA C2, AE C2, AE C4, TR C4, TR C6, CH C3, CH C5,
NO C3, NO C5.

Every HTTP result in these lines was reproduced on 8 Dec 2026:
- HTTP 200: inforegulator, compcom MDPMI, ndpc, fccpc, cak, centralbank.go.ke, pdpc.gov.eg, cpa, sccourt, cc.gov.eg,
  dgp.sdaia, bddk, titck, btk, danistay, weko, datatilsynet, domstol, konkurransetilsynet, digdir.
- Blocked or failing:
  - saflii 403.
  - kenyalaw 202 with an empty page.
  - ODPC determinations: a Radware bot check (the status shows 200).
  - ODPC AI note PDF 404.
  - eca.gov.eg, cbddo and yargitay: connection reset.
  - uaedataoffice: 502.
  - doh.gov.ae, kvkk, anayasa and bger: TLS failure.

Statuses are justified, with these corrections:
- CH C5 is wrong. The preview algorithm-register data holds 116 official-register entries for Switzerland from
  "KI-Projekte der Bundesverwaltung (Projektliste der Anlaufstelle KI-Netzwerk)" (source ch-bund-ki-projekte). An
  official federal list exists, and entries are collected. Status none_found -> met, with that source named. NO has only
  JRC PSTW research-compilation entries (53), so NO C5 none_found stands.
- NG C3 cites P4-ENF-NG-001, which failed. The line should say "none found for named decisions" and cite the report as
  context only. Status partial -> none_found, or keep partial only for the unsearched court portal.
- AE C2 "met" through a portal-summary record is lenient. It is acceptable under the source decision above, provided
  the AE-002 fix (held note for the gazetted text) is applied.
- SA C2 "met" stands once the SA-001 fix is applied.
- CH C3: the "30 Jun 2026" report date is not in the source. CH-001's closure was in March 2025, which is still within
  "from 2025 on".
- The remaining lines are honest:
  - KE C3 and C4: gap with recorded blocks.
  - EG C2: gap, no official text found.
  - EG C3: none_found with searched sources.
  - TR C4 and C6, ZA C3 and C7: correct.
  - NO C3: none_found.
  - AE C4: met through AE-001.

## Limits

- The check was run by Claude in a separate session from the researcher.
- Gazetted law texts not read: the UAE PDPL (uaelegislation.gov.ae 403) and the Saudi PDPL body text (laws.boe.gov.sa,
  as the record notes).
- The ZA-002 discussion paper itself was not opened; the record cites the press release only.
- The EDÖB's own March 2025 notice on the X/Grok closure was not located. The date rests on a press report.
