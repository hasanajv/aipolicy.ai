# AI Policy Pipeline, US slice (deep-thin): independent check, 8 Dec 2026

**Gate: PASSED.** 0 of 505 records failed (0%; the limit is 5%). The batch is not held. 20 records are held individually, all because their AI scope is uncertain.

**File checked:** `deep-thin-pipeline-us.jsonl` (505 records, `obs-2026-12-b3-tpu-001` to `-505`). It was rewritten in place and no record was dropped. Each record now has `check_result` and a `check` object (`checked_by`: "independent check (Fable)"). The unchecked file is kept at `<scratchpad>/chk-tpu/backup-before-check.jsonl`.

**Method:** the source of every record was opened again on 8 Dec 2026: 529 distinct URLs, all answered HTTP 200 (100%, no sampling). A script matched every quote (each `sources[].quote`, `quotes.*` and `source_quote`) against the page as fetched again. All of them were present.
- **Federal bills (305):** the Bill Status XML was parsed. Introduced date, latest action date and text, `event_date`, bill number, title, committees, cosponsor count, action count, policy area and every history line were compared. Stage was re-derived from the action list.
- **State bills (177):** the last-action date was compared with the quoted date. For New Jersey, the latest and earliest dates in the billHistory JSON were compared with `last_action_on` and `introduced_on`. Stages were read against each bill's history.
- **Federal Register items (23):** publication date, closing date or meeting date, and scope sentence were checked against the govinfo copy and the FR API.
- **Archive links:** a sample of 8 archive URLs was confirmed with the availability API. All 276 are well formed.
- **Lint:** `research-lint.mts` gives 0 errors and 366 C6 warnings (no snapshot exists).

## Counts

| Result | Records |
|---|---|
| Passed | 485 (35 of them with a correction) |
| Held (`hold`) | 20 (all for "scope uncertain") |
| Failed | 0 |
| Verified via proxy | 0 (every source is the official publisher) |
| Private individuals | 0 (members of Congress appear in official action lines by office only) |

Passed records by jurisdiction: US federal 321, US-NJ 93, US-NC 18, US-TX 16, US-MA 13, US-MI 11, US-MO 11, US-WA 2. By type: bills 462, consultations 19, hearings 4.

## Held: scope uncertain (20)

For each of these bills, the official title was checked and then the bill text was opened (govinfo BILLS, pub.njleg.state.nj.us, malegislature.gov, capitol.texas.gov). Neither names artificial intelligence, machine learning or automated decision systems. The facts in these records are correct.
- **Algorithmic pricing, ranking or risk-scoring (15):**
  - Federal: tpu-119 (H.R. 9371 SLASH Prices), 209 (H.R. 6253 Algorithmic Transparency and Choice), 227 and 232 (Algorithm Accountability Act), 269 and 270 (Medicare predictive risk-scoring pilot), 294 (H.R. 1788 Fair Grocery Pricing).
  - New Jersey: 390, 405, 409, 467.
  - Massachusetts: 330 (H.5222).
  - Texas: 498, 500, 501 (rent-pricing algorithmic devices).
- **Facial recognition (5):** New Jersey 384, 428, 455, 479, 483. These are AI-adjacent, but no AI term appears in the text. The owner can release them if the codebook counts facial recognition as an application of AI.

## Corrections made (35)

- **Scope settled from the bill text; source and `quotes.scope_text` added (28):**
  - Federal: 005, 053, 089, 120, 134, 137, 160, 198, 199, 215, 220, 228, 240, 265, 285, 302.
  - New Jersey: 391, 406, 432, 433, 450, 461, 465, 466, 481.
  - Massachusetts: 339, 342.
  - North Carolina: 369.

  The new sources have an archive snapshot where one exists.
- **Scope quote replaced by the full sentence from the CRS summary (6):** NO FAKES Act 111, 142, 287, 288 ("unauthorized digital replicas (e.g., digital content made using generative artificial intelligence)"). DEFIANCE Act 201 and 275: the old quote was only the fragment ", deepfakes)."
- **tpu-216:** removed the history line "2025-12-04: None" (an action with no text in the XML).

## Duplicates

I compared these records with every other file under `research-2026-12/` and with a fresh export of the preview DB (obs_records/obs_sources 5,022 rows, intel_records and evidence for the US). The copy was taken to /dev/shm and deleted after the export. The DB was not written.
- tpu-144 (GUARD Act, S. 3062) is in Law & Standards (`1a8c3077-…`). `also_in` is already set, so it passes as a dated development.
- tpu-310 and tpu-316 (Federal Register 2026-24107 and 2026-06952) also appear as `obs-2026-12-b3-tfc-026/-025` in `deep-thin-frontier-chips.jsonl` (Frontier AI & Commitments). That file was written later and has not been checked. Its check should set `also_in`. Both records pass here.
- No duplicates within this file.

## Remarks for the importer and owner

- tpu-310 and tpu-316 are calls for applications or proposals, not comment consultations. They are filed under `consultations`.
- Texas SB 156 and SB 255 (tpu-500, -501) show the same council document (90R 1471). Both are held anyway.
- The coverage limits stated by the researcher still apply: 8 of 50 states were searched, and no congressional resolutions or hearing calendars were covered.
- Four jurisdictions show "US" as the country, so the 5-jurisdiction bar is met only through state subdivisions.
