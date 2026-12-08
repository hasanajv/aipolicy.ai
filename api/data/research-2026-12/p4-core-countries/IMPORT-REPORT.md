# Core countries research round: import report (8 Dec 2026)

Status: files ready for import; nothing has been imported into the database (the owner's brief: leave files ready). Branch
`quality/coverage-core-countries`. Method and the "covered" definition: `docs/coverage/CORE-COUNTRIES.md`.

## Files

| File | Lines | Check results | Gate |
|---|---|---|---|
| `law-standards.jsonl` | 11 | `law-standards-check.jsonl`, `law-standards-check.md` | PASSED (0 failed) |
| `enforcement.jsonl` | 5 | `enforcement-check.jsonl`, `enforcement-check.md` | PASSED (0 failed) |

Each line: original-language quotes per field, aipolicy's own English translation of non-English quotes (`translation.by =
"aipolicy"`), official sources only, the lead in `provenance.lead` (general web search; no other tracker's text, summary,
tag or score was used), `check.status` left "pending" in the research line, the verdict in the `-check.jsonl` file.

## What the importer will do (decision P)

| Dataset | Published ("not yet reviewed by a person") | Held for a person | Dropped |
|---|---|---|---|
| Law & Standards | 7: MX-001, JP-001, BR-001, VN-002, SG-001, AR-001, AU-001 | 4: CO-001, PE-001, VN-001 (possible duplicates of records awaiting verification; use them to verify those records), KE-001 (possible duplicate of a pending proposal; status may be stale) | 0 |
| Enforcement | 4: CN-001, KR-001, TR-001, TR-002 | 1: CO-001 (check not independent) | 0 |

Commands (from `api/`), dry run first:

```
npm run research:import -- --dataset law-standards --file data/research-2026-12/p4-core-countries/law-standards.jsonl --dry-run
npm run research:import -- --dataset enforcement --file data/research-2026-12/p4-core-countries/enforcement.jsonl --dry-run
```

Before the real run a person should decide the four Law & Standards duplicates (update the held record from the primary
source, or keep separate). `--complete-back-to` is not set: the round is not complete back to any date for any jurisdiction.

## Records per jurisdiction in this round

| Jurisdiction | Law & Standards (passed / held) | Enforcement (passed / held) |
|---|---|---|
| Colombia | 0 / 1 | 0 / 1 |
| Peru | 0 / 1 | |
| Mexico | 1 / 0 | |
| Japan | 1 / 0 | |
| Brazil | 1 / 0 | |
| Vietnam | 1 / 1 | |
| Singapore | 1 / 0 | |
| Argentina | 1 / 0 | |
| Australia | 1 / 0 | |
| Kenya | 0 / 1 | |
| China | | 1 / 0 |
| South Korea | | 1 / 0 |
| Türkiye | | 2 / 0 |
| Canada, India, Chile, South Africa, Nigeria, Egypt, Saudi Arabia, UAE, Indonesia, Taiwan, Switzerland, Norway | none this round | none this round |

Before the restart of 8 Dec 2026: 10 Law & Standards and 4 Enforcement lines, none checked. Added after the restart: KE-001
(law) and CO-001 (enforcement); then the check pass over all 16 lines.

## Searched, nothing recorded (C3 evidence, searched 8 Dec 2026)

- Nigeria: no AI-specific decision of the NDPC found (ndpc.gov.ng and web search); investigations found (Temu, CAC) are not AI.
- South Africa: the Information Regulator's enforcement notices list no AI-related notice.
- Norway: no AI decision of Datatilsynet found for 2026; the draft AI Act (KI-loven) consultation is on regjeringen.no, blocked.
- Switzerland: the consultation draft on AI regulation is postponed to spring 2027 (status update for the existing round-2
  record, not a new record).
- Mexico: SCJN Second Chamber, Amparo Directo 6/2025 (AI-generated works not protected by copyright, 2025): only the
  pre-session draft could be read; the signed ruling is behind a bot challenge. Not recorded; the claimant is a private
  individual and must not be named.
- India: MeitY's notice to X on Grok (2 Jan 2026) is known only from news reports; no official text found. Not recorded.
- Indonesia: the two AI Presidential Regulations had not been enacted by September 2026 (news reports); not recorded.

## Blocked sources (also in `../BLOCKED.md`)

regjeringen.no (403, Norway), www2.scjn.gob.mx and transparencia-ciudadana.scjn.gob.mx (bot challenge / redirect loop,
Mexico), kenyalaw.org (403), infopublik.id (TLS, Indonesia), plus the 31 source-map addresses recorded at step 2. The Kenya AI
Bill text in the Parliament library is a scan without text (not OCRed).

## "Covered" (CORE-COUNTRIES.md section 3)

No core jurisdiction meets the definition yet. C1 and C2 are close for several (Vietnam, Peru, Brazil, Japan), but C3 needs
every AI enforcement action since 2025 or a dated "none found" per source, C6 needs every source tested in the registry
(all 117 are still switched off), and C7 needs monthly reading. This report is internal; it makes no public claim.
