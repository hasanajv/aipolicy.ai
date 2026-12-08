# AI Security Incidents (deep-thin B2): independent check, 8 Dec 2026

**Gate: PASSED.** 0 of 84 records failed (0%; the limit is 5%). The batch is not held. 13 records are held individually. Each hold has a reason below.

**File checked:** `deep-thin-safety-incidents.jsonl`, 84 records (`obs-2026-12-b3-tsi-001` to `-084`). The file was rewritten in place and no record was dropped. Each record now has `check_result` and a `check` object (`checked_by`: "independent check (Fable)"). Corrections are listed in `check.corrections`. The unchecked file is kept at `/tmp/claude-0/-home-user-aipolicy-ai/f7e7793b-d6d6-5cd2-b4c4-a4a8f9e3c5f6/scratchpad/chk-tsi/backup-before-check.jsonl`.

## Counts

| Result | Records |
|---|---|
| Passed (`pass`) | 36: GTIG 030, OpenAI 032-054 (23), FBI IC3 055-062 (8), Anthropic 077-080 (4) |
| Verified via proxy (`verified_via_proxy`) | 35: ATLAS 001-023 (23), CISA KEV 065-076 (12) |
| Held (`hold`) | 13 (reasons below) |
| Failed | 0 |

26 records were corrected. 20 of these corrections only add a missing-value code.

## Method (100%, no sampling)

- I fetched all 133 distinct source and data addresses again on 8 Dec 2026. Every one answered HTTP 200 except atlas.mitre.org (29 pages, script app, 404) and cisa.gov (2 pages, 403). For those I used the official proxies: `mitre-atlas/atlas-data` ATLAS-2026.11.yaml, parsed with PyYAML; `cisagov/kev-data` (catalog 2026.12.07); and the FBI IC3 copy of AA26-251A. NVD and MSRC pages are script apps, so I read them through the NVD CVE API 2.0. CERT-UA was read through its own article API.
- A script matched all 284 quotes (`source_quote`, `quotes.*`, `sources[].quote`) against the page text it fetched again. All were found. The one JSON-key quote, KEV `knownRansomwareCampaignUse` for CVE-2025-3248 ("Known"), was checked in the raw JSON.
- ATLAS: for all 29 cases I confirmed that the type is "Incident". I also checked created-date against reported_on, and start-date and its precision against activity_date.
- KEV: for all 12 I compared vulnerabilityName, dateAdded (= reported_on), dueDate, ransomware use and CWEs with the record. NVD confirmed the CVE text.
- Dates: OpenAI (23) and Anthropic dates were checked against each page's date line or datePublished. IC3 dates were checked against the document identifier (I-MMDDYY-PSA, FLASH number and date). The Taiwan ACS date was checked on its page.
- Translations (zh, uk) were read against the originals. They are accurate.
- Archive links: 96 snapshots are well formed and their `archived_on` matches the timestamp. 6 were re-confirmed with archive.org/wayback/available. The other 31 sources are marked "not saved".
- Duplicates: I compared against a /dev/shm copy of the preview DB (66 asi_incidents: 54 candidate, 12 published) and against every file in `research-2026-12/`. The copy has been deleted and nothing was written to the DB. All 54 re-checks match only their own `recheck_of` SI id. None of the 30 new records is in the DB by URL, except 063 and 064 (see below). AISI 003 and HF/OpenAI 007 also appear in the developments, evaluation and adjudication files. The records already say to link these, not merge them.
- Private individuals: none are named. Storm-2139 people, the GitHub username, Unit 42 aliases, the arrested person in Argentina and the crypto figures in the FBI FLASH are all left out.

## Held (13)

| Records | Reason |
|---|---|
| 024-029 (ATLAS CS0034, CS0032, CS0017, CS0002, CS0004, CS0006) | The researcher's keep_held is confirmed. 024: Cato still returns a 212-byte shell. 025: research paper, no verbatim incident passage. 026: DOJ is blocked and the case turns on a named individual. 027: no reference. 028: WSJ paywall only. 029: secondary press only. |
| 031 GTIG Q2 2026 tracker | Duplicate under the codebook rule ("a report already used by an ATLAS case study ... is not created again"). It is a reference of AML.CS0075 (tsi-005, SI-7747C579). The facts are correct, so the owner may release it as a wider aggregate report. |
| 063 Taiwan ACS release | Same rule. It is a reference of AML.CS0071 (tsi-009, SI-B0ED4C2D). Correct. The owner may keep it as the government's own record. |
| 064 CERT-UA#16039 | Same rule. It is a reference of AML.CS0044 (tsi-016, SI-BAA9F3D1). Correct. reported_on was also corrected. |
| 081-084 Microsoft prompt-injection CVEs | Out of scope (uncertain). They are vendor vulnerability disclosures, not documented attacks: not in KEV and no exploitation stated. Microsoft as a CNA is not a government advisory, and the codebook has no matching source_kind. actor_type "researcher" is not stated in the source. The quotes are verified. |

## Corrections (26)

- **002 VAPOR PANDA:** actor_type changed from state_linked to not_stated. ATLAS says "China-based espionage activity cluster" and CrowdStrike says "China-nexus", but neither states a link to a state. The researcher asked the checker to decide this.
- **049 OpenAI DPRK:** status changed from confirmed_by_source to alleged. The source's "potentially associated" means the attribution is not established.
- **064:** reported_on changed from 2025-07 to 2025-07-17, the `<date>` of the CERT-UA article API. data_url added.
- **019 ShadowRay, 023 Tay:** `quotes.incident` added, because the first-paragraph source_quote does not describe the incident.
- **022 PyTorch:** the ATLAS created-date (2022-02-03) is earlier than the incident (25-30 Dec 2022). This is an ATLAS data error. The date is kept as the source gives it and flagged in date_basis.
- **077:** note added that the source calls the state-sponsored actors "suspected".
- **065-084:** `missing.actor_stated = not_stated` added (20 records).

## For the owner

- Decide whether the codebook's "never twice" rule should give way for a government's own report (063, 064) and for the wider GTIG tracker (031).
- If vendor CVE disclosures are wanted (081-084, and the ~30 more Copilot CVEs the researcher lists), the codebook needs a source_kind and an inclusion rule for them first.
- The researcher proposed a technique code `exploit_ai_software_vulnerability`. It would replace "other" in the 12 KEV records.
