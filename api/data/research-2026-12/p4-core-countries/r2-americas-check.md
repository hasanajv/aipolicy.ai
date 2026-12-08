# Core countries round 2, Americas: independent check of 8 Dec 2026

Checked: `r2-americas-law-standards.jsonl` (19), `r2-americas-enforcement.jsonl` (12), `r2-americas-coverage.jsonl` (16 of 49
lines spot-checked). Per-record verdicts: `r2-americas-law-standards-check.jsonl`, `r2-americas-enforcement-check.jsonl`
(`verdict` pass | fix | fail; `status` for the importer: pass = passed, fix = uncertain until the fix is applied, fail =
failed). The research files were not edited and nothing was imported.

GATE PASSED: 0 of 31 records failed. 6 pass, 25 need a fix before import. Most fixes are codes only, but four records also
need date corrections (CA-002, CA-003, CO-004, CL-001). There is also a fix line for the existing Chile Law 21.719 record.

Method:
- Every source of every record was re-fetched in this session (38 URLs). I used my own fetch, not the researcher's saved
  pages. Text was extracted from HTML or with pdftotext.
- Every field quote and source quote was matched by script, with whitespace and quote marks normalised. All 188 matched.
  Each was then read in context to check dates, status, jurisdiction, type and scope.
- Duplicates: grep of all of `api/data/research-2026-12` and the preview data (`publish3/data-src/*.json`). I read in full
  the preview Law & Standards records for BR, CA, MX, CL, CO, AR and PE, and the preview enforcement record list
  (`/v1/records/enforcement/*` in extra.json).
- Codes were compared with `src/intel/taxonomy.ts` (KINDS, SUBTYPES, LEGAL_STATUSES, POLICY_STATUSES), the `ai_relation`
  DB check (migration 017: ai_specific | ai_provisions | indirect) and `src/modules/datasets/enforcement/definition.ts`
  (vocabularies and FINDINGS_ALLOWED). The importer's mappings in `src/jobs/research-import.ts` were also checked.
- The Federal Court PDF answered HTTP 403 to a browser user agent and HTTP 200 to a plain request. No challenge was bypassed.

## Law & Standards (19)

| Verdict | Records |
|---|---|
| pass | 6: BR-002, BR-003, BR-004, CA-001, PE-002, PE-003 |
| fix | 13: CA-002, CA-003, MX-002, MX-003, CL-001, CL-002, CO-002, CO-003, CO-004, AR-002, AR-003, AR-004, AR-005 |
| fail | 0 |

Fixes (exact values in the check lines):
- Invalid codes:
  - `kind: "standard"` is not a kind: CL-002, CO-003, AR-004, AR-005. Set `kind: "legal"`.
  - Then `subtype: "guidance"` for CO-003 (was "directive") and AR-005 (was "supervisory_guidance").
  - `ai_relation: "ai_relevant"` is not a code: CA-003, CL-001, CO-002 and AR-003 become "indirect"; MX-002 becomes
    "ai_provisions" (Art. 26 fr. II covers automated decisions).
  - MX-003: policy subtype "guidance" -> "guideline".
  - AR-002: subtype "resolution" and status "in_force" are not valid for a policy. Set `public_sector_strategy` /
    `in_preparation`: the resolution only sets up a working table to draft the justice AI strategy.
  - AR-003: subtype "strategy" -> `innovation_policy`; status "in_force" -> `being_implemented`.
- Dates the records missed (read in the texts):
  - CA-002 (Bill C-16): s. 205(1) brings s. 15 (the AI intimate-image definition) into force on the 30th day after assent:
    `in_force_on` 2026-07-18.
  - CA-003 (Bill C-25): in force on assent (s. 89 defers only ss. 88-88.2): `in_force_on` 2026-06-18.
  - CO-004 (Law 2502): under Art. 6, the AI aggravating factor applies one year after sanction: `applicable_on` 2026-07-28,
    `in_force_on` 2025-07-31.
  - CL-001 (Law 21.855): in force on publication, 2026-11-23.
- Marginal AI relevance (keep, but a person should confirm):
  - CO-002: general data-protection law, recorded for C2.
  - CL-001: date and board change only.
  - AR-003: general science and technology strategy.
  - AR-002: working-table resolution.
  - CA-003: technology-neutral election deepfake offence.

### Specific item: Chile Law 21.855 and Law 21.719

Verified on Ley Chile:
- Ley 21.855: promulgated 19 Nov 2026 and published in the Diario Oficial (No. 44606) on 23 Nov 2026. Its Artículo único
  N° 2 replaces the commencement rule of Law 21.719 ("día primero del mes vigésimo cuarto posterior a la publicación") with
  "15 de octubre de 2027".
- The consolidated Law 21.719 text now reads "entrarán en vigencia el 15 de octubre de 2027". Law 21.719 was published on
  13 Dec 2024, so the old rule gave 1 Dec 2026.

The existing record is preview record `95a0a3d8-3a7b-444b-9d10-b90eff84fab4` (Law 21.719; public_key
`law-21-719-on-personal-data-protection-and-creating-the-personal-data-protection-cl`). Its summary and evidence id 1046 carry
the old rule. Backfill line `lawbf-2026-12-b1-344` in `law-standards/backfill-r1-law-standards.jsonl` would set `in_force_on`
2026-12-01 (check_result pass): **do not apply it as it stands**.

Fix line written (id starts "EXISTING 95a0a3d8-..."):
- `in_force_on` 2027-10-15. Status stays adopted.
- Summary: last sentence updated.
- New evidence quote from Ley 21.855.
- Relationship to P4-LAW-CL-001.
- Backfill value 2026-12-01 -> 2027-10-15.

Also out of date: where-to-turn lead `wtt-2026-12-r2-lead-01` and SEARCH-RULES WTT-7 ("Chile from 1 Dec 2026").

No record names a private individual. No duplicates found. Details are in each line.

## Enforcement (12)

| Verdict | Records |
|---|---|
| pass | 0 |
| fix | 12: BR-001, BR-002, CA-001, MX-001, MX-002, CL-001, CO-002, CO-003, CO-004, CO-005, AR-001, AR-002 |
| fail | 0 |

Every record matches its sources. Every record needs code fixes.

Fixes:
- `action_type` "judicial" or "court_ruling" -> `litigation` (all 10 court records).
- `procedural_status`:
  - "decided" -> `final_decision` (CO-002, CO-003, CO-004, AR-001, AR-002).
  - "decided" -> `closed_without_finding` (CO-005: tutela inadmissible, AI question not decided).
  - "interim_measure" -> `preliminary_finding` with finding `preliminary_violation` (BR-001 CADE, BR-002 ANPD). This
    follows the AGCM and Commission interim-measure records in `p3-enforcement/deep-r2-enforcement-europe.jsonl`.
- `finding`:
  - Free text or "law_upheld" -> `violation` (CO-002, CO-004, AR-001, AR-002).
  - Free text or "law_upheld" -> `no_violation`, challenge rejected (MX-001, MX-002, CO-003).
- `final_status`:
  - "not_final" -> `pending` (BR-001, BR-002).
  - "not stated" -> `unknown` (AR-001, AR-002).
- `appeal_status`:
  - "final (...)" or "none" -> `not_applicable` for Constitutional Court and SCJN plenary rulings.
  - "rejected" -> `decided` (BR-002).
- `sanction_type` "periodic_penalty" -> `fine`, with `sanction_amount` 250000 BRL (BR-001). The daily rate stays in
  `outcome`.
- CL-001:
  - I opened the judgment linked from the court's news page (pjud.cl getRulingNew/77673, Rol 23.322-2025). It is dated
    **22 Apr 2026**: set `decided_on` and `main_date`, and add it as a source.
  - "5 UTM" / "CLP (UTM)" are not an amount and currency: leave them empty and keep "5 UTM" in outcome.
- AR-002: `decided_on` holds words and does not parse. Set 2026-02-05, the date of the court's release; the ruling date
  is not stated.

Scope (for a person):
- MX-001, MX-002 and CO-003 are abstract constitutional reviews of AI-specific provisions, not action against an AI actor.
  They meet the C3 wording "court ruling on AI".
- CO-005 is a procedural ruling.
- CO-004's AI link is conditional ("si es que los utiliza").
- The lawyer-sanction cases (CL-001, AR-001, AR-002) follow preview precedent EN-8C30D4A3 (2024 BCSC 285).

Duplicates:
- No duplicate enforcement record.
- BR-002 (ANPD World ID) covers the same matter as incident-map record IM-0A115D. That is a different dataset: cross-link
  the two, do not merge.
- BR-002 is distinct from round-1 P4-ENF-CO-001 (Colombia SIC).

Private individuals:
- None named.
- CL-001: the judgment names the lawyer, and the news page names the professors whose works were falsely cited. The
  record names none of them.
- AR-002: the release names the judge (a public official). The record does not.

Minor, all enforcement lines, same as rounds 1 and APAC: `source_type` "regulator", "court", "court_decision",
"court_bulletin" and "official_press_release" are not enforcement source types. The vocabulary is official_decision |
court_judgment | authority_announcement | ... The importer keeps typed sources as given. Map them to court_judgment /
official_decision / authority_announcement, or let `inferEnforcementSources` type them.

## Coverage spot-check (16 of 49 lines)

Lines checked: BR C1, BR C3, BR C4, BR C6, CA C3, CA C4, CA C6, MX C3, MX C5, CL C2, CL C3, CL C6, CO C3, AR C4, AR C6,
PE C3.

Every HTTP result in these lines was reproduced on 8 Dec 2026:
- HTTP 200:
  - Brazil: Chamber API, in.gov.br, CADE news.
  - Canada: priv.gc.ca (fr and the investigations list), gazette.gc.ca, competition-bureau.canada.ca.
  - Mexico: gob.mx/atdt.
  - Chile: FNE and CPLT searches, pjud.cl, juris.pjud.cl.
  - Argentina: senado.gob.ar, boletinoficial.gob.ar, argentina.gob.ar/aaip.
  - Colombia: Constitutional Court T-159-26.
  - Peru: the gob.pe ANPD search and RD 4361-2025 page.
- HTTP 403: portal.stf.jus.br, tse.jus.br, tramitacion.senado.cl, hcdn.gob.ar.
- HTTP 503: sjconsulta.csjn.gov.ar.
- No connection:
  - sernac.cl: TLS reset (curl 35).
  - sic.gov.co: certificate not verifiable (curl 60).
  - canada.ca: the connection failed (curl 92, HTTP/2 stream error). The line says "timed out"; it is unreachable either
    way.

Content:
- BR C1: the PL 2338/2023 status "Aguardando Parecer", last step 13 Nov 2026, is confirmed on the Chamber API.
- PE C3: RD 4361-2025 (BCP, 19 Dec 2025) is confirmed on gob.pe.
- CL C2: right once the 21.719 fix above is applied.

Statuses are justified, with three remarks:
- BR C1 is "met", but the line itself names an instrument in force that has no record (TSE Res. 23.755/2026, blocked).
  Under C1 ("every instrument ... has a record") it should be "partial".
- BR C4 is "met" with health only. This is acceptable because C4 says "where it exists": none was found for finance or
  telecom.
- MX C5 "none_found" rests on one search, as the line says.

## Limits

- The check was run by Claude in a separate session from the researcher.
- Coverage evidence that rests on web searches by the researcher was not re-searched. Only the stated addresses and the
  recorded statuses were reproduced.
- Not opened (the records cite other pages):
  - the SCJN comunicados 055/2025 and 112/2025;
  - the Portuguese CADE pages;
  - the BCRA guide PDF;
  - the Procuraduría copy of Directive 007.
