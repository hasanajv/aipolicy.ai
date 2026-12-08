# AI Incident Map, deep research round 2: coverage note (8 Dec 2026)

**Focus:** incident kinds other than US vehicle automation: public-sector use, facial and biometric recognition, generative AI with official findings, finance and employment; worldwide; 2026 first, then 2025.

**Result:** 12 records in `deep-r2-incidents.jsonl`, 20 leads in `deep-r2-incidents-leads.jsonl`. No duplicate of the 183 published cases, the 2 held ones or the 8 of batch 1 (checked against `existing.tsv` and `batch-1.jsonl` by title, deployer and country).

| | Count |
|---|---|
| Records fit to publish under decision Q ("not yet reviewed by a person") | 10 |
| Held: update to an existing case (Canada's finding on Grok, to merge into IM-17D8D8) | 1 |
| Held: too thin until the force's own documents are read (Essex Police) | 1 |
| With a money amount (all fines, each quoted from the authority) | 3: EUR 492,000 (Hamburg), EUR 158,000 (Character.AI, Italy), EUR 50,000 (eCampus, Italy) |
| Non-English (original quote plus translation marked "aipolicy") | 6 (Italian 3, German 1, Dutch 1, Portuguese 1) |

## Records by block
- **2026 (Jan-Aug), 7:** West Midlands Police report with a non-existent match attributed to Microsoft Copilot (HMICFRS letter, 14 Jan); Canada's joint findings on OpenAI/ChatGPT (6 May); Canada's finding on Grok deepfakes (11 June, update, held); Italy: Character.AI fine (3 July), eCampus facial recognition fine (Feb), Linate "FaceBoarding" unlawful (Apr); Essex Police live facial recognition pause (ICO, March, held).
- **2025, 4:** UK Police National Database facial-search bias (Home Office, 4 Dec); Hamburg fine for unexplained automated credit card refusals (30 Sep); Netherlands human rights institute on Facebook's job-advert algorithm (18 Feb); Brazil's suspension of payment for iris scans (Jan-Feb).
- **2024, 1:** Victoria (Australia) child protection report drafted with ChatGPT (OVIC, 24 Sep).

## Sources read (official, opened and read as text)
- Regulators' own lists, newest first: Canada OPC "investigations into businesses" (titles on pages 1-5 of 18, which hold all findings dated 2025-2026; the two about AI systems were read and recorded; the 2025 TikTok finding was not opened); Ireland DPC news (back to June 2025: only the Grok inquiry is relevant, kept as a lead/update); Italy Garante newsletters, every issue from 10 Sep 2025 to 27 Nov 2026 (20 issues: three AI cases found, all recorded).
- Single documents: HMICFRS letter (UK Parliament deposited paper); Home Office summary of the NPL test; two ICO statements; Hamburg authority press release; College voor de Rechten van de Mens ruling 2025-17; OVIC report and web page; ANPD board vote; Garante press release, decision and two newsletters.
- Every quote in the 12 records was checked by script against the downloaded source texts (ignoring spacing and quote-mark style): all found. One ANPD quote was restored from a PDF whose text layer drops some letter pairs: the checker should compare it with the PDF.

## Complete back to
- No new date for the dataset as a whole; it stays at the November snapshot (newest published key date 21 Aug 2026). **Sep-Dec 2026 is still only partly covered** for these incident kinds: this round found no new Sep-Dec 2026 case in the three lists read to the end.
- Sub-areas complete: **Italy (Garante newsletters) back to 10 Sep 2025; Canada (federal OPC business findings) back to 1 Jan 2025; Ireland (DPC news) back to 1 June 2025.**
- Not complete in any period: US courts (facial recognition arrests), ombudsmen and audit offices, health, finance outside Hamburg, employment outside the Dutch ruling, Asia, Africa, Latin America outside one Brazilian case.

## What the sources did not support (honest gaps)
- **Facial recognition wrongful arrests:** no new record. Court records could not be opened (CourtListener search needs an account); press is a lead only. One lead line, no names.
- **Health:** no new record with an official source this round.
- **Public-sector benefit algorithms:** no new record; the Australian ombudsman reports (aged care tool; a visa cancelled by an automated process) are blocked (HTTP 403) and stay leads.

## For the checker
- Re-open 100%: the three fines; the Canadian findings (legal outcome); West Midlands Police (a finding about a named force; people are given by role only); the Dutch ruling.
- Medium confidence, with the reason in each record's notes: West Midlands (interim letter only; later events not read), Police National Database (summary read, not the full report), Brazil (source is a vote reciting earlier decisions), eCampus and Linate (newsletter text; decisions not opened), Essex (held).
- Classification choices to confirm: West Midlands harm types (collector's judgement); the Dutch ruling as "official inquiry finding" (equality body, not a court); `date_key` for eCampus and Linate is the newsletter date.

## Next round
1. Finish Sep-Dec 2026 for these kinds: Garante decisions behind the newsletters; AP (Netherlands, the news list was reachable today), AEPD, IMY, Datatilsynet lists (reachable, not read through); ICO single pages; OPC federal-institution findings; US state attorneys general.
2. The 20 leads, first: Essex documents (to release the held record); West Midlands follow-ups; full NPL report; Aena (Spain); BriefCam (France); Ontario and Québec decisions; DeepSeek (Korea); the Australian ombudsman reports.
3. US court records for facial recognition arrests (needs a route to the courts' own records).
4. Then 2025 remaining, 2024, and one year per block back to 2015.

## Sources not reachable (also in ../BLOCKED.md, 8 Dec 2026)
www.cnil.fr / cnil.fr (403 on the BriefCam page), www.legifrance.gouv.fr (challenge page), decisions.ipc.on.ca (403), decisions.cai.gouv.qc.ca (404), www.essex.police.uk (403), ombudsman.gov.au (403), pipc.go.kr notice page (connection reset), www.ftc.gov (404 on every address), www.courtlistener.com search (401, needs an account), www.anao.gov.au and www.esafety.gov.au (no response). Wrong addresses, not blocks: two guessed ICO and FTC addresses; two publicaties.mensenrechten.nl files that were other documents.

## New sources for the source registry
- Canada OPC findings list: `https://www.priv.gc.ca/en/opc-actions-and-decisions/investigations/investigations-into-businesses/?Page=<n>` (reachable today; rule: read new findings each month, keep AI, biometric and automated-decision cases).
- Italy Garante newsletter archive: `https://www.garanteprivacy.it/archivio-newsletter` and the print view `.../docweb-display/print/<id>` (rule: read each new issue's items).
- Netherlands Institute for Human Rights rulings: `https://oordelen.mensenrechten.nl/oordeel/<year>-<n>`.
- OVIC regulatory action pages (Victoria); Hamburg authority press releases; ANPD board votes (`gov.br/anpd/.../circuitos-deliberativos-ano-<year>`); UK Parliament deposited papers; Ireland DPC news list (`?page=<n>`).
