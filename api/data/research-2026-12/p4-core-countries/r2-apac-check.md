# Core countries round 2, Asia-Pacific: independent check of 8 Dec 2026

Checked: `r2-apac-law-standards.jsonl` (12), `r2-apac-enforcement.jsonl` (6), `r2-apac-coverage.jsonl` (16 of 63 lines
spot-checked). Per-record verdicts: `r2-apac-law-standards-check.jsonl`, `r2-apac-enforcement-check.jsonl` (`verdict`
pass | fix | fail; `status` for the importer: pass = passed, fix = uncertain until the fix is applied, fail = failed).
The research files were not edited and nothing was imported.

GATE PASSED: 0 of 18 records failed. 9 pass, 9 need a fix before import (7 of them are code or vocabulary fixes only), plus a status fix for round-1 AU-001.

Method: every source of every record re-fetched in this session (my own fetch, not the researcher's saved pages), text
extracted (HTML / pdftotext), every field quote and source quote matched by script (whitespace and quote marks
normalised), then read in context for dates, status, jurisdiction and type. Duplicates: grep of all of
`api/data/research-2026-12` and the preview data (`publish3/data-src/*.json`, the APAC Law & Standards and enforcement
record lists read in full). Coded values were compared with the vocabularies in `src/intel/taxonomy.ts` and
`src/modules/datasets/enforcement/definition.ts`. All quotes matched (two PIPC pages needed retries after connection resets).

## Law & Standards (12)

| Verdict | Records |
|---|---|
| pass | 6: CN-001, CN-002, IN-001, KR-001, SG-002, ID-001 |
| fix | 6: CN-003, JP-002, KR-002, ID-002, VN-003, TW-001 |
| fail | 0 |

Fixes:
- CN-003, JP-002, KR-002, ID-002: `subtype` "guideline" is not a legal subtype (the importer holds such a line). Set
  `subtype: "guidance"`. The content checks passed.
- VN-003 (item b): the official text was read. Cong bao No. 971+972 of 24 Jul 2025, PDF at
  congbaocdn.chinhphu.vn/CongBaoCP/VanBan/2025/6/45578/57730-1-2025971-97291-2025-qh15.pdf (vbpl.vn and
  vanban.chinhphu.vn still return HTTP 403). It confirms the number, passage on 26 Jun 2025, entry into force on 1 Jan 2026
  (Art. 38(1)), the fines in Art. 8(4)-(5), and the Ministry of Public Security as lead authority (Art. 36(2)). Corrections:
  - `ai_relation` "indirect" -> "ai_provisions". Art. 30 covers personal data in big data, AI, blockchain and the cloud,
    and AI processing must be classified by risk.
  - The credit-scoring ban is Art. 27(1)(b).
  - Add `published_on` 2025-07-24, the gazette as primary source and official_url, and the quotes listed in the check line.
- TW-001: the MOJ page says some articles are not yet in force, with the last effective date not set
  ("最後生效日期：未定"). Art. 1-1 (PDPC as competent authority) and the 2025 amended articles await an Executive Yuan
  order. `status` "in_force" -> "partially_applicable"; reword `responsible_body` (see the check line).

Item (a), round-1 P4-LAW-AU-001 (fix line added to the Law & Standards check file):
- The APH bill page shows "Status Assent", and the House agreed to the Senate amendments on 25 Nov 2026.
- The Federal Register lists Online Safety Amendment (Digital Duty of Care) Act 2026, Act No. 117, 2026 (C2026A00117).
  Assent date 02 December 2026, registered 3 Dec 2026.
- Commencement: Schedules 1 and 4 on 3 Dec 2026. Schedule 2 (the digital duty of care) and Schedule 3 on 2 Dec 2027.
- Fix: title "...Act 2026 (No. 117, 2026)...", status `partially_applicable`, adopted_on 2026-11-25, published_on
  2026-12-02, in_force_on 2026-12-03, applicable_on 2027-12-02, reference_number "Act No. 117, 2026 (C2026A00117)",
  official_url on legislation.gov.au.

No record names a private individual; no duplicates found (details per line).

## Enforcement (6)

| Verdict | Records |
|---|---|
| pass | 3: CN-002, JP-001, SG-001 |
| fix | 3: KR-002, KR-003, KR-004 |
| fail | 0 |

Fixes:
- KR-002 and KR-004 (PIPC prior-adequacy reviews):
  - Set `finding: "not_stated"`. "none" is not allowed with `final_decision`.
  - Set `appeal_status: "not_applicable"` (with the underscore) and `final_status: "final"`.
  - Scope, for a person to confirm: a plenary decision (심의·의결) on an AI service meets "a decision on AI". But the p3
    world leads (`p3-enforcement/deep-r2-enforcement-world-leads.jsonl`) excluded the same reviews as advisory, so the two
    rounds disagree.
- KR-003: `sanction_type` "order" -> "other". These are recommendations under PIPA Art. 63-2, coded like the preview's
  PIPC recommendations to DeepSeek (EN-97EB3829). Also set `final_status: "final"`.
- Minor, all decided lines (also round-1 KR-001): `final_status` "decided" is not a code (pending | final | unknown). The
  importer drops it and reports it. Set "unknown" for JP-001 and SG-001, where a further appeal is not known.

Notes:
- JP-001 does not name the appellant (anonymised in the judgment).
- SG-001 removes the solicitors' and parties' names, which appear in the judgment. The court found it likely the
  citations were AI-generated.
- CN-002 is the 2025 campaign and is distinct from round-1 CN-001 (the 2026 campaign).

## Coverage spot-check (16 of 63 lines)

Lines checked: CN C2, CN C6, IN C2, JP C3, SG C1, SG C2, SG C6, AU C1, AU C6, KR C2, KR C3, ID C3, VN C2, VN C6, TW C2,
TW C3.

- Every HTTP result in these lines was reproduced on 8 Dec 2026:
  - HTTP 403: gov.cn zhengceku root, jftc.go.jp, parlinfo, kppu, putusan3, komdigi, vbpl.
  - No answer (tunnel failure): dpb.gov.in and a05.bocongan.gov.vn.
  - HTTP 200: cac, ppc press lists, the SG sources, legislation.gov.au, pdpc.gov.tw, FJUD default page, ftc.gov.tw.
- JP C3: the PPC FY2025/FY2026 lists contain no AI action. Its complete-back-to (2025-04-01) is stated honestly.
- KR C3: PIPC list page 51 reaches Dec 2024, matching the stated back-to date of 2 Dec 2024.
- Statuses are justified, with three remarks:
  - VN C2 can move to "met" once the VN-003 fix is applied (the gazette text is now read; vn-a05 is registered with its
    block recorded).
  - KR C2 (and round-1 JP C2) count "met" through an amendment record only. That is lenient against "one Law & Standards
    record for the law".
  - AU C1 evidence is right: Assent is confirmed, and the Act is No. 117, 2026.

## Limits

- The check was run by Claude in a separate session from the researcher.
- The Cong bao search API call was refused by the session's permission policy. The gazette PDF was found through web
  search and fetched directly instead.
- The Korean FSC guideline attachment and the OJK guide PDF were not opened (the records cite the press releases only).
