# Procurement database: final decisions (tie-break, 8 Dec 2026)

Owner decision 17 (`docs/prompts/OWNER-DECISIONS-2026-12-08.md`): there is no human review queue. Every held or candidate record gets a final decision from independent judges. Judges A and B each decided all 615 items in `procurement-items.jsonl`. Where they agreed (decision and fixes), that is final. Where they disagreed, or both published with different fixes, the tie-breaker re-opened the official source (TED Search API, Find a Tender OCDS, Contracts Finder, USAspending, SAM.gov, AusTender OCDS) and decided. A rejected record is unpublished with a reason. No record is deleted.

## Counts

| | Records |
|---|---|
| Items | 615 |
| **Final: publish** | **86** |
| **Final: reject (unpublished, with reason)** | **529** |
| Final by agreement of A and B | 515 (514 reject, 1 publish) |
| Final by tie-break | 100 (86 disagreements, 14 publishes with different fixes) |
| Records with names to remove | 10 (3 of them published, names withheld) |
| Rejected as duplicates (earlier notice of a procedure already recorded) | 3 by tie-break, plus those both judges rejected |

## Agreement between A and B

- Decisions: A and B agreed on **529 of 615 (86.0%)**: 514 reject, 15 publish.
- Cohen's kappa on the publish/reject decision: **0.22** (the high raw agreement is mostly shared rejects; on publishes they rarely agreed).
- Disagreements: 86. In 84, A published and B rejected; in 2, A rejected and B published. A published 99 records, B 17.
- Fixes: of the 15 agreed publishes, the two sets of fixes were identical on 1. On the other 14 they did not conflict (one judge added a note or quote the other left out); each was checked against the source and the final record carries both.
- Names to remove: A and B listed different strings on all 10 records with names (A wrote placeholders such as 'sole-trader winner name ... never copy', B wrote the names). The final `redact_names` holds every actual name either judge listed; A's placeholders are kept in `redaction_notes`.

Main source of disagreement: B read step 3 of the search rules strictly (short notices, AI lots inside larger procedures, and AI compute hardware were rejected). The written rules keep these: short US descriptions that name an AI product or service (batch 2 step 3), lots or frameworks whose stated subject is AI, and servers or clusters the notice says are for AI (batch 2 change 10). The tie-breaker followed the written rules, limited each record to its AI lot and that lot's own value, and rejected where the source did not support A.

## The 86 disagreements

### Published, as A decided (69)

Each record's reason in `procurement-final.jsonl` quotes the source. Where a record covers part of a procedure, it is limited to the AI lot and its value.

| Record | Title |
|---|---|
| PP-F3D71F54 | THIS TASK ORDER IS TO PROVIDE ARTIFICIAL INTELLIGENCE SUPPORT SERVICES… |
| PP-64EE4C9C | GENAI SUPPORT SERVICES GSA ORDER AWARD. |
| PP-52E00BEC | NOVEL BINARY ANALYSIS FOR AI-ENABLED SOFTWARE |
| PP-169D5581 | THIS REQUIREMENT PROVIDES ENTERPRISE-LEVEL SERVICES TO ACCELERATE THE … |
| PP-0E15360B | TO PURCHASE ENTERPRISE SERVERS, HYPERCONVERGED INFRASTRUCTURE, NETWORK… |
| PP-0AE8BF6B | con_25821 - Content Store |
| PP-0DF97989 | AI Pilot |
| PP-3FB2EE7D | Predictive Analytics in Homelessness |
| PP-78417E88 | HMRC Portfolio Gen AI |
| PP-8C074026 | Technical advice and support for Agentic AI development |
| PP-9689B4D8 | Contract Award Notice - DDAI/197 - Enterprise AI, Modelling and Simula… |
| PP-9FCA6227 | AI related Software Products and Services |
| PP-B39B7631 | TD2097- Transforming the Council Using AI Technology |
| PP-C4106C6F | DADI - ​​Business Case Digitisation​ |
| PP-CDF1EAB4 | Contract for the Provision of Population Health Algorithmic Digital So… |
| PP-DF204A6E | 2026-057 Copilot Agent Capability |
| PP-38A6C40C | Advanced engineering inspection, scanning and measuring equipment |
| PP-5D1DF83E | AI Technical & Data Science Support - Contract Award Notice |
| PP-909A87C3 | AI Transformation - Phase 2 |
| proc-2026-12-r2-uk-fts-0007 | National AI Registry |
| proc-2026-12-r2-uk-fts-0022 | Online Legal Research Services |
| proc-2026-12-r2-uk-fts-0050 | Engineering Framework |
| proc-2026-12-r2-uk-fts-0051 | Dun and Bradstreet Risk Reporting Tool: AI driven Finance Analytics to… |
| proc-2026-12-r2-uk-fts-0063 | AI³ Delivery Partners Project - Lot 3: AI Operations |
| PP-2924267F | Zakup sprzętu medycznego. PN-52/26/MSZ. |
| PP-4506859F | Dostawa sprzętu komputerowego dla Uniwersytetu Radomskiego im. Kazimie… |
| PP-6583F75A | postępowanie na dostawę sprzętu komputerowego, infrastruktury sprzętow… |
| PP-9FEFFFF9 | Haaga-Helia ammattikorkeakoulu - WP2 UI-UX - IT-konsultointi 2023-2028… |
| PP-A376C592 | Tekoälyn asiantuntijapalveluiden hankinta |
| PP-AB4094F5 | Microsoft Copilot and Information Protection and Governance Partner |
| PP-B2B6EC96 | RV in 5 Losen: Los 1: Externe Softwareentwicklung (Java), Los 2: Digit… |
| PP-B770C326 | Programinių įrangų licencijos (Atviras tarptautinis pirkimas) |
| PP-CFFB0AAB | ΔΙΕΘΝΗΣ ΗΛΕΚΤΡΟΝΙΚΟΣ ΔΙΑΓΩΝΙΣΜΟΣ ΑΝΟΙΚΤΗΣ ΔΙΑΔΙΚΑΣΙΑΣ ΜΕΣΩ ΕΣΗΔΗΣ ΓΙΑ … |
| proc-2026-12-r2-eu-0129 | Dostawa w ramach programu Przyspieszenie procesów transformacji cyfrow… |
| proc-2026-12-r2-eu-0190 | „Dostawa wdrożenie i konfiguracja rozwiązań wzmacniających bezpieczeńs… |
| proc-2026-12-r2-eu-0191 | Rozwój usług cyfrowych w Szpitalu Specjalistycznym w Brzozowie Podkarp… |
| proc-2026-12-r2-eu-0206 | Rozbudowa systemów informatycznych na potrzeby integracji z Platformą … |
| proc-2026-12-r2-eu-0233 | Wdrożenie e-Usług w Szpitalu Powiatowym im. Alfreda Sokołowskiego w Zł… |
| proc-2026-12-r2-eu-0234 | Wdrożenie e-usług w SP ZZOZ w Kozienicach w ramach inwestycji D1.1.2 K… |
| proc-2026-12-r2-eu-0248 | Dostawa oprogramowania i sprzętu oraz wykonanie usług na potrzeby real… |
| proc-2026-12-r2-eu-0271 | Dostawa dostawa licencji i oprogramowania informatycznego oraz świadcz… |
| proc-2026-12-r2-eu-0326 | Rozbudowa systemów informatycznych w WSS Nr 2 w J-Zdroju w ramach proj… |
| proc-2026-12-r2-eu-0096 | Dostawa, instalacja i uruchomienie oprogramowania do konturowania, roz… |
| proc-2026-12-r2-eu-0236 | Servicio de desarrollo e implantación de Plataforma de digitalización … |
| proc-2026-12-r2-eu-tn-0050 | [AI-as-OS] Artificial Intelligence as Operating System |
| proc-2026-12-r2-eu-tn-0051 | Tiedolla johtamisen ja tekoälyn palvelut |
| proc-2026-12-r2-eu-0010 | OC182 Intelligenza Artificiale Guagnino |
| proc-2026-12-r2-eu-0094 | Network inspection automation |
| proc-2026-12-r2-eu-0075 | Dodatna sukcesivna dobava računalniške opreme |
| proc-2026-12-r2-eu-0080 | Dostęp sieciowy do kolekcji czasopism ELSEVIER, bazy Full KNOVEL, plat… |
| proc-2026-12-r2-eu-0107 | Datortehnikas piegāde |
| proc-2026-12-r2-eu-0278 | Servertehnikas piegāde |
| proc-2026-12-r2-eu-0209 | Dostawa sprzętu niezbędnego do uruchomienia systemu AI w radiologii |
| proc-2026-12-r2-eu-0221 | Przedmiotem zamówienia jest dostawa i instalacja elementów infrastrukt… |
| proc-2026-12-r2-eu-0180 | Wdrożenie e-usług poprzez zakup i wdrożenie licencji zaawansowanej pla… |
| proc-2026-12-r2-eu-0197 | Infrastructură de procesare a datelor |
| proc-2026-12-r2-eu-0293 | Dostawa serwera obliczeniowego wraz z usługą instalacji, uruchomienia … |
| proc-2026-12-r2-eu-0302 | Nvidia GPU-Server |
| proc-2026-12-r2-eu-0310 | Software-Entwicklungsleistungen für die DAK-Gesundheit - Los 11 |
| proc-2026-12-r2-eu-0311 | Software-Entwicklungsleistungen für die DAK-Gesundheit - Los 7 |
| proc-2026-12-r2-eu-0315 | Software-Entwicklungsleistungen für die DAK-Gesundheit - Los 10 |
| proc-2026-12-r2-eu-0320 | Software-Entwicklungsleistungen für die DAK-Gesundheit - Los 8 |
| proc-2026-12-r2-eu-0336 | Dodávka a implementace Microsoft produktů a služeb. |
| proc-2026-12-r2-eu-0353 | Schnell und einfach von den Geodaten zur 3D-Plattform |
| proc-2026-12-r2-eu-0373 | Centrálne verejné obstarávanie IKT pre rezort zdravotníctva - DNS |
| PP-2B6EEE87 | AI Enabled Technology Transfer Tools |
| proc-2026-12-r2-au-0003 | Enterprise AI Enablement |
| proc-2026-12-r2-au-0018 | Utilising Microsoft Copilot for Cancer Australia's Digital Platforms x… |
| proc-2026-12-r2-au-0022 | AI Implementation for backend adm support |

### Published, as B decided (2)

| Record | Why |
|---|---|
| proc-2026-12-r2-eu-0007 | bus-camera system that detects traffic violations with AI software (impact assessments made because of the AI); value withheld, figures conflict |
| proc-2026-12-r2-eu-0189 | stadium entry cameras with face recognition, the stated subject; marked "no AI words" |

### Rejected (unpublished, kept) (15)

| Record | A / B | Why |
|---|---|---|
| PP-01F34B01 | publish / reject | description is only "ARTIFICIAL INTELLIGENCE", classed as management consulting |
| PP-EFD204E0 | publish / reject | description is a programme name only (MAD-AI); excluded by batch 2 step 3 |
| PP-035F20BC | publish / reject | PACS upgrade to receive AI outputs; the AI system is not bought; award value unexplained |
| PP-E08385BA | publish / reject | general analytics and forecasting platform; no AI words, no decision about people |
| PP-081D8800 | publish / reject | health-software development; AI is the supplier's development method |
| PP-46A36676 | publish / reject | earlier result notice of the AIDL2026 framework; newer notice is the record b2-eu-0032 |
| PP-8FAEA5AA | publish / reject | AI assistant is one of seven unrelated deliverables; value not attributable |
| proc-2026-12-r2-eu-0261 | publish / reject | earlier notice of the same procedure as r2-eu-0114 |
| proc-2026-12-r2-eu-0329 | publish / reject | earlier notice of the same procedure as r2-eu-0199 |
| proc-2026-12-r2-eu-0253 | publish / reject | the AI part closed without a winner; A paired the diabetology part's value with it |
| proc-2026-12-r2-eu-0100 | publish / reject | runs an AI support programme for private SMEs (like a grant programme) |
| proc-2026-12-r2-eu-0241 | publish / reject | ordinary computer configurations with an AI-capable module (batch 2 change 10) |
| proc-2026-12-r2-eu-0321 | publish / reject | AI proof-of-concept programme for private companies |
| proc-2026-12-r2-au-0014 | publish / reject | cannot tell whether an AI tool is supplied or research about such tools is paid for |
| proc-2026-12-r2-au-0027 | publish / reject | "AI Accelerator PCs": ordinary PCs with an AI label (batch 2 change 10) |

## Corrections the tie-breaker made to a judge's fixes

- proc-2026-12-r2-eu-0253: the AI part (`LOT-0003`) closed without a winner (BT-142 `clos-nw`); the 2,100,000 CZK tender is part 2 (diabetology). A's publish is reversed.
- PP-B770C326: lot 4 (ChatGPT or equivalent licences) is also AI; the tender fields give lot 3 42,000 EUR and lot 4 18,000 EUR (60,000 EUR), Masternode and UAB Softex Baltic.
- PP-CFFB0AAB: B's duplicate finding does not hold (proc-2026-12-b2-eu-0091 is another department's procedure, call 704/2026). Published for lot 2, 362,863.22 EUR.
- PP-4506859F, PP-6583F75A: value set to the AI lot's own tender value (724,743 PLN; 477,240 PLN), not the notice total.
- proc-2026-12-r2-eu-0326: the task 4 winner is confirmed as Alteris S.A. (tender 'Alteris S.A. p. nr 4', contract '78/2026 Alteris S.A. p. 4'), 325,950 PLN.
- proc-2026-12-r2-eu-0310, -0311, -0315, -0320 (DAK lots 11, 7, 10, 8): TED states a lot result value (2,000,000 EUR; 4,000,000 EUR for lot 8); A had 'not stated'.
- proc-2026-12-r2-eu-0007: no value shown, because the figures conflict (tender 425,000 EUR; notice result 42,500 EUR).
- proc-2026-12-r2-eu-0134: value kept (the only lot's winning tender, 1,769,974.92 EUR); A's 're-check' note reworded after the check.

## Rules applied

- `api/data/research-2026-12/procurement/SEARCH-RULES-batch1.md`, `SEARCH-RULES-batch2.md` (step 3 and rule changes 9-13), `SEARCH-RULES-round2.md` (additions 2 and 6).
- `docs/prompts/OWNER-DECISIONS-2026-12-08.md`: private individuals' and sole traders' names are removed and the record is judged on the rest.

## Files and next steps

- `procurement-final.jsonl`: one line per item (615), with `decision`, `state`, `basis` (agreed / tie-break), both judges' decisions, `reason`, `fixes` (each with a quote), `redact_names`, `redaction_notes`, `duplicate_of` where relevant, and the sources the tie-breaker re-opened.
- Not done here: applying the decisions to the preview DB. The preview DB was not read or written by this step.
- Follow-up for the kept record proc-2026-12-b2-eu-0032 (AIDL2026): add the lot 1, 2 and 5 awards from the earlier notice 774600-2026.
- Tender records (r2-eu-tn-0050, tn-0051) must be re-read after their deadlines.
