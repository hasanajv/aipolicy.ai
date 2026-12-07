# Global Algorithm Register — independent check of batch 1 (7 Dec 2026)

**Gate: PASSED.** 2 of 37 checked records had a wrong field (5.4%; the limit is 10%). Both were corrected from the source.

Checked by: independent check (Fable), not the researcher. File checked: `batch-1.jsonl` (37 records; none dropped). Every record now carries a `check` object.

## What was re-opened

- Records that state money, a legal outcome, a named person or a "not kept" status: **0** in this batch (register entries; searched every record for amounts, court/fine wording and personal names).
- The rest: the rule asks for every 5th record (7 of 37). Because the sources are machine-readable, **all 37 were re-read (100%)**, so no record is "not sampled".
  - 30 Dutch entries: compared field by field with the register's bulk file (algoritmes.overheid.nl), fetched again on 7 Dec 2026.
  - 6 UK entries: compared with the GOV.UK content API record of each entry.
  - 1 Scottish entry: page re-read at scottishairegister.com.
- All three sources are official registers and primary. All 37 ids are absent from the 2026-11 baseline (9,821 entries) and were first published after 17 Nov 2026.

## Result

| Result | Records |
|---|---|
| Passed (publish under decision P, "not yet reviewed by a person") | 35 |
| of which corrected by the checker | 2 |
| Uncertain: held for the owner, never published | 2 |
| Failed / dropped | 0 |
| Not sampled | 0 |

**Corrected (2)**
- UK, Royal Armouries "AI Avatar of Thomas Wardley": impact assessment "yes" → "not_stated". The source says the supplier annex "is not itself the completed DPIA" and that no other completed impact assessment is identified.
- Scotland, "Oracle Fusion Application Cloud AI": technology "mixed" → "generative_ai". The platform's "mixed" means rules and learning; the source lists "Generative AI, Prediction, RAG".

**Held (2)**
- UK, DESNZ "Home Energy Advice" (held by the researcher, confirmed): phase "production", but the text says "The service is not yet live".
- NL, Gemeente Noardeast Fryslân "eDiensten Burgerzaken" (id 87342299; **held added by the checker**): status "In gebruik" with a begin date of 2027-01, in the future. The researcher had noted it but not held it.

## Points for the owner's review (not errors)

- UK, HMPPS "Risk of Reoffending Tools": technology kept as "statistical_model" (logistic regression); the source also says the tools "are based on machine learning". Either code is defensible.
- NL, Gemeente Pekela "Audio Transcriptie": impact assessment "yes" rests only on "Risicoclassificatie" in the register's impact-assessment field (the platform's rule for this source).
- NL, Den Haag "Werkcentrum Haaglanden" and "Dani": the free text says no DPIA/IAMA was carried out; the code stays "not_stated" under the platform's rule (it reads only the structured field).
- Named people: none in any record. Two sources name a person (a senior owner in the UK record held above; a supplier employee's mailbox in the Doesburg entry); neither is carried into the records.
- Translations (30 Dutch entries): read and faithful; marked "translation: aipolicy".
- Not checked here: link liveness and formats (step 4, Clean) and the licence text of each source.
