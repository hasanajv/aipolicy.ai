# Public AI Procurement Database: search rules, batch 1 (United Kingdom)

Written 7 Dec 2026, before the search was run. Every later change is listed under "Rule changes" at the end, with the reason.

## Scope

- Jurisdiction: United Kingdom.
- Portals (official, both run by the UK Government):
  - Contracts Finder, `www.contractsfinder.service.gov.uk` (search API: `POST /api/rest/2/search_notices/json`).
  - Find a Tender, `www.find-tender.service.gov.uk` (OCDS API: `GET /api/1.0/ocdsReleasePackages`).
- Period: notices published from 1 January 2024 to the search date (7 December 2026), newest first.
- Notice kind in this batch: **contract awards** (Contracts Finder notices with status "Awarded"; Find a Tender releases at stage "award", which covers contract award and contract details notices). Tender notices with no award yet are the next round.
- One record = one award notice on one portal. Where several Find a Tender notices belong to the same procurement (same `ocid`), the newest award-stage release is the record and the earlier notice numbers are listed in it.

## Step 1: keyword match (wide net)

A notice is a candidate when its **title or description** matches at least one of these terms. English only (both portals publish in English).

Matched without regard to capital letters:

1. artificial intelligence
2. machine learning
3. deep learning
4. neural network
5. large language model
6. generative (as in generative AI), GenAI, Gen AI
7. chatbot, chat bot
8. virtual assistant, virtual agent, conversational
9. natural language processing
10. computer vision
11. facial recognition, face recognition, image recognition
12. speech recognition, voice recognition, ambient voice, ambient scribe
13. automated decision, algorithmic
14. predictive analytics, predictive model
15. intelligent automation, robotic process automation
16. Copilot, ChatGPT

Matched as whole words in capitals only: AI, LLM, LLMs, NLP, RPA. (ANPR is not a search term.)

How the terms are applied:
- Contracts Finder: one API query per term (`keyword`, `statuses: ["Awarded"]`, `publishedFrom: 2024-01-01`), all pages; the results are then re-tested locally with the same list on title and description, so the API's own word matching (which also looks at other fields) cannot add a notice the list does not support.
- Find a Tender: the API has no keyword filter. Every award-stage release updated in the period is downloaded (`stages=award`, month by month, following the `links.next` cursor to the end) and tested locally with the same list on `tender.title`, `tender.description`, lot titles and descriptions, and award/contract titles and descriptions.

## Step 2: classification codes (recorded, not used to exclude)

The CPV codes of each notice are recorded as stated. Each record says whether a code falls in family 48000000 (software) or 72000000 (IT services). Codes are **not** used to drop a notice: UK buyers file AI purchases under many codes (health, research, security, business services), and the test that decides is the notice's own words (step 3). The count inside and outside the two families is given in the coverage note.

## Step 3: does it count as AI? (read by a person-equivalent reader, notice by notice)

A candidate becomes a record only when **the notice itself describes what is bought as an AI or automated-decision system**, or as a service to build, supply, host, run, test or evaluate one. The matching words are quoted in the record (`why_ai_quote`).

Included:
- an AI product, licence or subscription (including named AI assistants such as Microsoft Copilot where the notice names it as the thing bought);
- development, integration, hosting or operation of an AI or machine-learning system;
- testing, evaluation, assurance or red-teaming of AI systems;
- computing or data infrastructure that the notice says is for AI;
- research and development contracts whose stated output is an AI system, model or tool;
- a framework or dynamic market whose stated subject is AI.

Excluded (kept in the exclusion list with the reason, never deleted):
- generic IT where AI is absent or only a possible future feature;
- a product described as "smart", "intelligent", "automated" or "digital" with no AI or machine-learning words;
- AI mentioned only in passing: bidding rules about the use of AI, a buyer's general strategy, one item in a long list of unrelated services, or a broad framework where AI is one of many topics;
- training courses, conferences, strategy or policy advice, and research **about** AI where no system is built, supplied or tested;
- other meanings of the letters "AI" (for example avian influenza, artificial insemination, Adobe Illustrator, people's initials, reference codes);
- robotic process automation or automatic number plate recognition with no AI words in the notice.

Borderline cases are written as records with `held_reason: "uncertain"` and a note saying why, so the owner decides.

## Step 4: fields

All values are taken from the portal's own data for the notice, as stated. Nothing is inferred: a field with no support is "not stated". Money is recorded with the label the portal gives it (for example "awarded value", "contract value, gross") and its currency. The plain summary is ours and is marked "summary: aipolicy".

## Step 5: people

Buyer contact names and e-mail addresses are not copied. A supplier that is a named private individual (sole trader) puts the record on hold (`held_reason: "named private individual"`).

## Step 6: duplicates

The same award can appear on both portals. Records are not merged in this batch; a likely pair (same buyer, similar title, close dates) carries `possible_duplicate_of`.

## Rule changes

All made on 7 Dec 2026, during the first run.

1. **Find a Tender paging.** The API's "next page" link returned the same page again for February 2026 (it pointed to itself). From February 2026 back to January 2024 the pages were therefore read by moving the `updatedTo` time back to the oldest release of the previous page (no cursor). Both ways were run for November 2026 and gave the same 815 releases. No month ended incomplete.
2. **Speech recognition and digital dictation** (for example Dragon, BigHand) are excluded when the notice uses no AI or machine-learning words. **Ambient voice technology** bought as the subject of the contract with no AI words is kept as a record on hold ("uncertain"), because the notice itself does not call it AI.
3. **"Discovery" and readiness work** (finding use cases, maturity assessments, roadmaps) is excluded as advice: no system is built, supplied or tested. A proof of concept, pilot or prototype is included.
4. **Staff and project support** (contingent labour, project management, procurement or change support for an AI programme) is excluded. Technical development, implementation and testing services are included.
5. **AI named only as a product or company name** (for example "WeChange.AI", "Copilot+ PC" laptops, a firewall's "Precision AI" bundle) is excluded unless the notice describes the product as an AI system.
6. **Award-stage notices with no award** (award status "unsuccessful" on Find a Tender) are written as records of kind "tender closed without an award" and held for the owner.
7. **Publishing accounts.** Where Contracts Finder shows the publishing account instead of the buyer (a tendering-service company, or a person's name), the buyer is "not stated", the record is held, and a person's name is not copied.
8. **Period filter.** Contracts Finder returned three notices first published before 2024; they are in the exclusion list as "published outside the period".
9. **Notice pages.** The human-readable notice pages on both portals answered HTTP 403 from this environment; the official APIs of the same portals were used for every field. Record links point to the public notice page (the address is given in the Find a Tender data itself; for Contracts Finder it is built from the notice id) and should be confirmed by the link check.
