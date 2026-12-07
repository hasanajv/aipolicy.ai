# Public AI Procurement Database: search rules, batch 2 (European Union and United States federal)

Written 7 Dec 2026, before the search was run. Only reachability tests were made first (one test query per portal, to see that the official interfaces answer). Every later change is listed under "Rule changes" at the end, with the reason. These rules follow the batch 1 rules (`SEARCH-RULES-batch1.md`) wherever the portals allow, so the three jurisdictions can be compared.

## Scope

- **EU:** Tenders Electronic Daily (TED), `ted.europa.eu`, run by the Publications Office of the EU. Interface: the official TED Search API, `POST https://api.ted.europa.eu/v3/notices/search` (no key needed). TED carries notices from EU bodies, the 27 member states and EEA countries; the buyer's country is recorded as stated in the notice.
- **US federal, awards:** USAspending, `api.usaspending.gov`, run by the US Treasury (`POST /api/v2/search/spending_by_award/`, then `GET /api/v2/awards/<id>/` per award).
- **US federal, notices:** SAM.gov Contract Opportunities, `sam.gov`, run by the General Services Administration. The keyed public interface (`api.sam.gov`) needs an API key that this project does not hold, so the search interface that the public SAM.gov website itself calls is used (`GET https://sam.gov/api/prod/sgs/v1/search/?index=opp`), which is open without a login. If that stops answering, the host is logged in `BLOCKED.md` and SAM.gov is left for the next round.
- **Period:** published or awarded from 1 January 2024 to the search date (7 December 2026).
- **Order (newest first), one block finished before the next starts:** (1) 7 September to 7 December 2026; (2) 1 January to 6 September 2026; (3) 2025; (4) 2024. The coverage note says how far back each source is complete.
- **Notice kind in this batch: contract awards**, as in batch 1.
  - TED: result notices (`notice-type` in `can-standard`, `can-social`, `can-desg`, `can-tran`; form type "result").
  - USAspending: contracts and orders (award type codes A, B, C, D) that are **new awards** in the block (`date_type: new_awards_only`). Indefinite-delivery vehicles (IDV) are searched the same way as a second pass if time allows. Grants, loans and other assistance are out of scope (they are not purchases).
  - SAM.gov: notices of type "Award Notice" (`notice_type=a`). Solicitations and sources-sought notices are the next round.
- One record = one award notice (TED, SAM.gov) or one award (USAspending, identified by its award ID / PIID and awarding agency). Modifications to an award are not separate records.

## Step 1: keyword match (wide net)

A notice is a candidate when its **title or description** matches at least one term. Matching ignores capital letters unless stated.

### 1a. English terms (all three portals; also matched in non-English TED notices, because these words are used unchanged in many languages)

artificial intelligence; machine learning; deep learning; neural network; large language model; generative AI, generative artificial intelligence, GenAI, Gen AI; chatbot, chat bot; natural language processing; computer vision; facial recognition, face recognition; automated decision; predictive analytics; ChatGPT; Copilot.

Whole words in capitals only: AI, LLM, LLMs, NLP. On USAspending, where all descriptions are in capitals, "AI" is matched as a whole word and also in the forms "AI/ML", "AI-", "A.I."; on that portal the term must be in the award description (not only in the recipient's name).

Batch 1 terms **not** used as search terms here, because across 24 languages and US contract shorthand they return mostly non-AI notices: virtual assistant, virtual agent, conversational, image recognition, speech/voice recognition, ambient voice, algorithmic, predictive model, intelligent automation, robotic process automation, RPA. A notice found by another term that also contains these is still read under step 3.

### 1b. TED: "artificial intelligence" and "machine learning" in the notice languages

Full phrases, with the common inflected forms listed, because the TED search does not reduce words to a stem:

- Bulgarian: изкуствен интелект, изкуствения интелект; машинно обучение
- Croatian: umjetna inteligencija, umjetne inteligencije, umjetnu inteligenciju; strojno učenje
- Czech: umělá inteligence, umělé inteligence, umělou inteligenci; strojové učení
- Danish: kunstig intelligens; maskinlæring
- Dutch: kunstmatige intelligentie, artificiële intelligentie
- Estonian: tehisintellekt, tehisintellekti, tehisaru; masinõpe
- Finnish: tekoäly, tekoälyn, tekoälyä; koneoppiminen
- French: intelligence artificielle; apprentissage automatique
- German: künstliche Intelligenz, künstlicher Intelligenz, künstlichen Intelligenz; maschinelles Lernen, maschinellen Lernens; whole word in capitals: KI
- Greek: τεχνητή νοημοσύνη, τεχνητής νοημοσύνης; μηχανική μάθηση
- Hungarian: mesterséges intelligencia; gépi tanulás
- Irish: intleacht shaorga
- Italian: intelligenza artificiale; apprendimento automatico
- Latvian: mākslīgais intelekts, mākslīgā intelekta
- Lithuanian: dirbtinis intelektas, dirbtinio intelekto
- Maltese: intelliġenza artifiċjali
- Norwegian: kunstig intelligens; maskinlæring
- Polish: sztuczna inteligencja, sztucznej inteligencji, sztuczną inteligencję; uczenie maszynowe, uczenia maszynowego
- Portuguese: inteligência artificial; aprendizagem automática
- Romanian: inteligență artificială, inteligenței artificiale, inteligenta artificiala
- Slovak: umelá inteligencia, umelej inteligencie, umelú inteligenciu; strojové učenie
- Slovenian: umetna inteligenca, umetne inteligence, umetno inteligenco; strojno učenje
- Spanish: inteligencia artificial; aprendizaje automático
- Swedish: artificiell intelligens; maskininlärning
- French, Spanish, Italian, Portuguese, Romanian notices: whole word in capitals "IA", **in the title only**.

### How the terms are applied

- **TED:** one expert query per block, restricted to result notices and to the block's publication dates, with the terms applied to the notice title, the procedure description and the lot titles and descriptions (search fields `notice-title`, `description-proc`, `title-lot`, `description-lot`; if a field name is refused by the API, the full-text field `FT` is used and the local re-test below decides). All pages are read. Every returned notice is then re-tested locally with the same list on title and descriptions, so the API's own word matching cannot add a notice the list does not support.
- **USAspending:** one query per term per block (`keywords: [term]`, award types A–D, new awards only), all pages; results re-tested locally on the award's **Description** field. The API requires keywords of at least three characters, so "AI" cannot be sent as a query on its own: it is matched locally inside the results of the two-word queries "AI/ML", "AI software", "AI platform", "AI model", "AI tool", "AI system", "AI services", "AI-enabled", "AI-powered", "AI solution", "AI license", "AI pilot", "generative AI".
- **SAM.gov:** one query per English term (quoted phrase), `notice_type=a`, sorted newest first, all pages within the block; re-tested locally on title and description.

## Step 2: classification codes (recorded, not used to exclude)

- TED: CPV codes as stated; each record says whether a code is in family 48000000 (software) or 72000000 (IT services).
- US: NAICS and Product/Service Code (PSC) as stated; each record says whether the NAICS is in 5112/5132 (software publishers), 5182 (hosting and data processing) or 5415 (computer systems design), or the PSC starts with "DA"–"DK" or "7A"–"7K" (IT and telecom).
- Codes are not used to drop a notice (same reason as batch 1). Counts inside and outside the families are in the coverage note.

## Step 3: does it count as AI? (every candidate is read)

Same test as batch 1: a candidate becomes a record only when **the notice itself describes what is bought as an AI or automated-decision system**, or as a service to build, supply, host, run, test or evaluate one. The matching words are quoted (`why_ai_quote`), in the original language.

Included and excluded categories are those of batch 1, including its rule changes 2 to 5 (dictation without AI words out; discovery/readiness advice out; staff and project support out; AI only in a product or company name out). In addition:

- Other meanings of the letters, by language: "KI" (for example Kirchen, kontrast-agent codes), "IA" (insémination artificielle, impact assessment, Iowa), "AI" (US: "A/I" abbreviations, Appreciative Inquiry, Adobe Illustrator, "AI" as aircraft or all-inclusive codes, avian influenza, artificial insemination), "NLP" (neuro-linguistic programming), "LLM" (law degree).
- Research grants are out of scope; research and development **contracts** whose stated output is an AI system, model or tool are in.
- Medical devices and laboratory equipment where AI is one listed feature of the device are borderline: record with `held_reason: "uncertain"` when the AI function is the stated purpose of the purchase, otherwise exclude as "AI only in passing".
- Very short US award descriptions (for example "AI SOFTWARE LICENSES") are kept when the words name an AI product or service as the thing bought; a description that only carries a programme office name containing "AI" (for example an office or a project code) is excluded or, if unclear, held as "uncertain".

Borderline cases are records with `held_reason: "uncertain"` and a note saying why.

## Step 4: fields

All values come from the portal's own data for the notice, as stated; nothing is inferred; a field with no support is "not stated". Money carries the portal's own label and currency (TED: the notice's result value / tender value; USAspending: "Award Amount" = total obligated so far, and the base-and-all-options value where given). The plain summary is ours and marked "summary: aipolicy".

**Language (TED):** quotes stay in the notice's language. Each non-English record carries `translation` with an English version of the title and of the AI quote, marked "translation: aipolicy". A translation is never shown as the source's words.

## Step 5: people

Contact names, e-mail addresses and phone numbers are not copied. A supplier that is a named private individual puts the record on hold (`held_reason: "named private individual"`); the name is not copied into the record, only the portal's notice ID. On TED, a winner whose organisation name looks like a person's name (no company form, two or three name words) is treated the same way.

## Step 6: duplicates and links to the register

- A US award can appear both as a SAM.gov award notice and on USAspending. They are not merged; a likely pair (same contract number) carries `possible_duplicate_of`.
- TED notices from the United Kingdom do not exist for this period (the UK left TED in 2021), so no overlap with batch 1 is expected.
- `register_link`: not checked in this batch unless the notice itself names a system that is in the Global Algorithm Register. A missing match is never a finding; no "bought but not registered" lead is claimed without the owner's review.

## Sources and terms of reuse (as stated by the portals)

- TED: reuse of TED data is allowed under the Publications Office's reuse notice (Commission Decision 2011/833/EU; CC BY 4.0 for the EU's own content), with the source acknowledged.
- USAspending and SAM.gov: US Government works, public domain in the United States (17 U.S.C. 105); the portals' own terms are recorded per record as read on the day.

## Rule changes

All made on 7 Dec 2026, during the first run.

1. **How far this batch got (newest first).** Step 1 (keyword match) was run for the whole period, 1 Jan 2024 to 7 Dec 2026, on all three portals. Step 3 (reading every candidate) was finished for: TED, 7 Sep to 7 Dec 2026 (block 1); USAspending and SAM.gov, 1 Jan to 7 Dec 2026 (blocks 1 and 2). Candidates of the older blocks are kept, unread, in `batch-2-candidates-unread.jsonl` for the next round. Nothing was dropped.
2. **TED search fields and paging.** The API accepted the fields `notice-title`, `title-proc`, `description-proc`, `title-lot`, `description-lot`; `title-proc` was added to the query. One query per term for the whole period, 200 notices per page (the API limits page size times number of fields to 10,000).
3. **TED: two-letter and loose terms.** The TED search ignores two-letter words, so "AI", "KI" and "IA" cannot be searched there. They are no longer search terms on TED; "AI" and "KI" are only recorded when another listed term matched. The terms "LLM", "LLMs", "NLP", "GenAI" and the Estonian "masinõpe" are matched loosely by the API (tens of thousands of unrelated notices; two of them hit the API's 15,000-result ceiling), so on TED they are also only recorded when another listed term matched. A TED notice that says only "KI", "IA", "AI" or "LLM", with no full phrase from the list, is therefore not found. This is the main known gap for TED, especially for German ("KI") and French or Spanish ("IA") notices.
4. **TED: the terms "GenAI", "Gen AI", "generative AI"** stay search terms only in their full forms ("generative AI", "generative artificial intelligence").
5. **USAspending: start date decides the block.** "New awards only" filters on the award's start; a few awards signed in 2025 with a start in 2026 are therefore in the 2026 block. The API's keyword search also looks at recipient names and other fields; only awards whose **description** matches the list locally were kept as candidates (1,239 of 11,298 returned for 2024 to 2026). The query "NLP" alone returned 9,783 awards, almost all unrelated; the local test decides.
6. **USAspending: indefinite-delivery vehicles (IDV)** were not searched in this batch (next round).
7. **SAM.gov interface.** `api.sam.gov` answered without data because no API key is held (not a block). The search that the public SAM.gov website itself uses was used, with `qMode=EXACT` (exact phrase) and `notice_type=a`; results were cut to notices posted from 1 Jan 2024 and re-tested locally on the title and the full description (fetched per notice from `sam.gov/api/prod/opps/v2/opportunities/<id>`).
8. **SAM.gov: spare-part names ending in ",AI".** 758 Defense Logistics Agency award notices have item names such as "PLATE,STRUCTURAL,AI" and no AI words in the description. They are excluded as another meaning of the letters, by rule, for the whole period (listed in the exclusion file).
9. **Medical devices (TED).** Applied as written: where a lot or the title names an AI module or an AI-based device as the thing bought, the record is held ("uncertain"); where AI is one feature in a long equipment specification, the notice is excluded. One exception is kept as a normal record: software whose stated purpose is AI analysis of medical images (for example auto-contouring software, an AI solution for pathology), because the notice describes the AI system itself as the subject.
10. **Computing hardware.** Servers, GPU clusters and networks are records when the notice says they are for AI or machine learning (as in batch 1: "computing or data infrastructure that the notice says is for AI"). Ordinary PCs or notebooks "with AI capabilities" and "Copilot+" devices are held or excluded.
11. **Microsoft Copilot.** A record when Copilot licences are the thing bought or a named lot or delivery; excluded when Copilot is one line in a general Microsoft licence renewal.
12. **Tenders closed without an award (TED).** A result notice whose only selection status is "no winner" (`clos-nw`), or whose title says the procedure was terminated, is a record of kind "tender closed without an award" and is held.
13. **Sole traders (TED).** Four notices name a winner that is a person trading under their own name. The records are held ("named private individual") and the name is replaced by a placeholder.
14. **Translations.** Each non-English TED record carries an English version of the AI quote only (which is the title when the term is in the title), marked "translation: aipolicy". The title is otherwise left in the notice language.
15. **Terms of reuse.** The portals' terms pages were not re-read on the retrieval day; each record says so in `licence_or_terms`. This replaces the sentence above that terms are "recorded per record as read on the day".
16. **Researcher's reading.** Candidates were read as a title plus the passage around the matched words (about 250 characters), not the full notice or its attached documents. Where that was not enough to decide, the record is held.
