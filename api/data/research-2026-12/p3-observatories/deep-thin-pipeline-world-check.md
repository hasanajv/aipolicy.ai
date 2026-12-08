# Policy Pipeline Observatory, world slice (deep-thin): independent check, 8 Dec 2026

**Gate: PASSED.** 0 of 155 records failed (0%; the limit is 5%). The batch is not held, and no record is held on its own.

**File checked:** `deep-thin-pipeline-world.jsonl` (155 records, `obs-2026-12-b3-tpw-001` to `-155`). The file was rewritten in place and no record was dropped. Each record now has `check_result` and a `check` object (`checked_by`: "independent check (Fable)"). The unchecked file is kept at `<scratchpad>/chk-tpw/backup-before-check.jsonl`. The leads file was not changed.

## Method

- **Sources:** every source of every record was opened again on 8 Dec 2026: 160 distinct URLs, 100%, no sampling.
  - 154 answered on the first pass. Three Korean Assembly API calls and the LEGISinfo C-36 JSON needed a second fetch.
  - The MAS media releases first served a "Maintenance" page and were fetched again.
  - The South African Gazette PDF reset every curl connection, so it was read through a second fetch tool (saved PDF, then pdftotext).
  - consultations.health.gov.au gave empty replies three times and answered on the fourth attempt.
- **Quotes:** a script matched every `sources[].quote`, every `quotes.*` value and `source_quote` against the fetched text. All are present, including the 8 quotes the checker added.
  - Three matches (tpw-116, 122, 127) are exact apart from HTML markup splitting the words. They were confirmed by reading the page.
- **Fields:** the fields were then read against the structured data.
  - **Brazilian Chamber (63 records):** sigla, número and ano, ementa, dataApresentacao, statusProposicao date and descricaoSituacao. Every ementa names AI, algorithms or deepfakes.
  - **Brazilian Senate (12):** identificacao, ementa, dataApresentacao, and the open `situacoes` entry with its start date and description.
  - **Korean Assembly (18):** BILL_NO, BILL_ID, title, PROPOSE_DT, COMMITTEE, COMMITTEE_DT, CMT_PRESENT_DT, CMT_PROC_DT and CMT_PROC_RESULT_CD.
  - **Chile open-data XML (17):** Nombre, FechaIngreso, CamaraOrigen, TipoIniciativa and Votaciones.
  - **e-Gov Japan (7):** notice, closing and result dates, number of opinions, amendment flag and ministry.
  - **LEGISinfo JSON (2):** status, stages and event dates.
  - **The other 36 records:** pages and PDFs were read for each dated, status and scope claim.
- **Scope:** every record is AI-specific or names AI in the provision summarised. General instruments (CN minors, cyber-violence and internet-services drafts; RBI model risk; CA C-36 and C-216) are in scope only through their AI provisions, as each record states.
- **Private individuals:** none are named. Sponsors, members of Congress and senators are not recorded. The officials named in sources are ministers, governors and a chief executive, and they appear only as offices.
- **Archive:** all 64 Wayback URLs are well formed. Five of them use a different parameter order or URL case, which Wayback treats as the same page. The availability API answered HTTP 429 throughout the check, so the snapshot timestamps could not be re-confirmed this time. Every "not saved" entry carries an `archive_basis`.
- **Lint:** `research-lint.mts` gives 0 errors and 274 warnings:
  - 272 C6 warnings (no snapshot): 264 from the researcher and 8 for sources the checker added;
  - 2 C2 warnings (subdivision).

## Counts

| Result | Records |
|---|---|
| Passed | 135 (19 of them with a correction) |
| Verified via proxy | 20: CL 17 (opendata.camara.cl), AU 1 (Clayton Utz note, tpw-120), GH 2 (Ghana News Agency) |
| Held | 0 |
| Failed | 0 |

**By jurisdiction (24):** BR 75, KR 18, CL 17, JP 7, SG 5, CN 4, IN 3, AU 3, VN 3; CA, CO, MX, TR and GH 2 each; KE, NZ, MY, PH, PE, AE (DIFC), ZA, NG, INT (African Union) and HK 1 each.

**Against the bar (≥50 records, ≥10 sources, ≥5 jurisdictions):** the slice passes after checking. The caveat stands that Brazil is 48% of the records and that Africa (6) and the Middle East (3) are thin.

## Corrections (19 records)

**Status or date wrong or out of date (10):**

- **tpw-011 (BR PL 5715/2026):** the record moved on the morning of 8 Dec: statusProposicao 2026-12-08T09:09, received by the CASP committee, situation "Aguardando Designação de Relator(a)". The old quote "Aguardando Encaminhamento" is no longer on the record. Title, stage, status, dates, summary and quote were updated.
- **tpw-076, 080, 081, 083, 086 (KR):** the researcher missed the committee result. The Assembly rows carry CMT_PROC_RESULT_CD "대안반영폐기", dated 2026-12-07 for 076 and 2026-11-26 for the others: each bill was discarded after its content was folded into a committee alternative bill. The records had said "laid before committee; in progress". Status, stage, title, event_date and last_action_on were corrected, and the quote and source entry added. For 083 and 086 this also moves the date from 11-13 to 11-26.
- **tpw-104 (CL Boletín 17795-19):** the XML records a general vote in the Chamber on 2026-07-22: 128 in favour, 2 against, 5 abstentions, "Aprobado", Primer Trámite. The record had said "introduced". It is now approved in general, with event_date 2026-07-22 and block 2026-Q3.
- **tpw-108 (CL Boletín 17112-19):** the XML lists a general vote on 2026-05-12 (22 in favour, 59 against, 67 abstentions), but its result label reads "Unánime", which contradicts the totals. The vote and last_action_on were added, the outcome is left open, and a note asks for it to be confirmed on camara.cl.
- **tpw-110 (CA C-36):** last_action_on was "not stated". LEGISinfo gives LatestBillEventDateTime 2026-11-30 at second reading, which has been added with a quote.
- **tpw-137 (ZA withdrawal):** the summary gave a comment deadline of "10 June 2026", which neither source supports. It was removed and replaced by the Gazette reference: Notice 3880, Gazette 54477, 10 April 2026.

**`also_in` added: same instrument, different record type (11):** tpw-068, 084, 109, 110, 112, 119, 127, 129, 136, 137 and 142.

- The matching Hub or Law & Standards records are 068 → a702e774, 084 → 14dfddd2, 109 → 0cb31089, 110 → 87c538ea, 112 → 3ee563ae, 127 → 2c353737, 129 → e186eec6, 136 → a06b2c31, 137 → 400fba51 and 142 → 71a54990.
- For 119 the match is the Kenya AI Bill in `adjudication/law-standards-final.jsonl`. Its bill digest URL also appears in `law-standards-items.jsonl`.
- These records keep the dated pipeline step (consultation, stage or withdrawal), while the other record holds the instrument. This follows the Europe and US checks.
- The two URL overlaps the researcher flagged are settled here: tpw-119 (Kenya Senate Bill Digest) and tpw-112 (MAS release).

## Duplicates

Each record was compared with three things:

- Every other `.jsonl` under `research-2026-12/`, including the deep-r2 files and the leads files.
- `publish3/data-src`.
- A fresh export of the preview DB: obs_records 3,780 with 5,023 source rows, plus intel_records (119) and intel_evidence (314) for the 24 jurisdictions. The DB was copied under the importer lock to /dev/shm and read only. The copy was deleted afterwards, and the DB itself was not written.

The comparison matched on URLs, on bill and file identifiers, and on topic keywords for each non-bill record.

Results:

- No record duplicates an observatory-developments row or another record in the file.
- Brazil Chamber PL 750/2026 (tpw-052) and Senate PL 750/2026 (tpw-144) are different bills, as the researcher noted.
- tpw-047 (PL 1523/2026) is named in deep-r2-obs-pipeline r2p-007 only as a bill attached to PL 2338/2023, so it is not a duplicate.
- tpw-124 (VN implementing decree) is a different instrument from the Hub's Law on AI record (9aeecc1b).
- tpw-128 (PH S. No. 25) and tpw-033 (BR PL 3060/2026) fulfil leads in the world leads file and in deep-r2-obs-pipeline-leads. Those leads can be closed.

## Remarks for the importer and owner

- **tpw-121 (AU health AI review)** and the CL/KR records from 2024 are outside the 2025–2026 window. They are kept as official dated steps.
- **tpw-128:** event_date stays at month precision (2025-07). The PDF receipt stamp reads "JUL-2", but it is OCR text.
- **tpw-120:** the dates and scope rest on a law-firm note (proxy). It should be confirmed on pmc.gov.au when that site becomes reachable.
- **Korean records:** these bill statuses move fast, since many AI bills are being merged into committee alternatives. The 13 Korean records still marked "laid before committee" were correct on 8 Dec 2026.
