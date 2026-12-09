# Public AI Procurement Database (database 10, group "The systems")

> **Removed on 8 Dec 2026 (owner decision 15).** The Public AI Procurement Database (977 notices from 5 source domains; the bar needs 10) stayed below the publication bar of decision 14 after the deep research (`api/data/research-2026-12/adjudication/section-bar-final.txt`) and was removed permanently from the website, the app, the film and the public API (`/v1/...` answers 410 Gone). Its records are kept in the internal database, unpublished with the reason "section removed (owner decision 15)" (`api/scripts/section-removal-2026-12-08.mts`); nothing was deleted. Old addresses forward (`docs/REDIRECTS-2026-12.md`). It comes back only when it meets the bar, as a new release with a Changelog entry. The text below describes the removed feature and is kept for the record.

> **9 Dec 2026:** the go-live switch (`public-procurement:live`, §8) was removed, so the database cannot be listed again automatically. The admin workspace (review, leads, search rules, coverage) and the importer stay, not public.

Monday prompt of 7 Dec 2026, Phase 2 C. Built on the shared observatory scaffold, the same way as the Enforcement tracker
(`docs/ENFORCEMENT.md`) and Where to turn (`docs/WHERE-TO-TURN.md`).

**Name (approved):** Public AI Procurement Database
**Description (approved):** *What governments buy: public contracts and tenders for AI systems, linked to the official notice.*

Not the old database. The AI Procurement & Vendor Database (dataset `procurement`, table `pr_procurements`) was removed for
good on 25 Nov 2026 (migrations 256, 273) and stays retired: `/v1/procurement/*` answers 404 and `site/src/pages/procurement`
does not exist (tested in `api/test/datasets.test.ts`). The new database has its own id `public-procurement`, its own table
`ppr_contracts`, public ids `PP-…` and its own pages `/public-procurement/`.

## 1. One record = one contract award or tender

One record is **one contract award or one tender, as one official notice states it**. Tables: `obs_records` (state,
publication, provenance) + `ppr_contracts` (the notice's own fields), migration `api/migrations/379_public_procurement.sql`
(reversible: `api/migrations/down/379_public_procurement.down.sql`). Where the same award appears on two portals, the records
are not merged automatically; a likely pair carries `possible_duplicate_of` (internal) for the owner.

## 2. Fields (snake_case keys of the research file and of `ppr_contracts`)

Every field is as the notice states it; a field the notice does not address reads **"not stated"** (rule 7). Each field's
supporting quote is a claim (`ev_claims`, `claim:<field>`), from the research file's `quotes.<field>`.

| Prompt item | Key(s) | Notes |
|---|---|---|
| buyer: public body | `buyer_name` (nested: `buyer.name`) | as the notice names it |
| buyer: country | `country` (common) | ISO 3166-1 alpha-2; `EU` for an EU institution |
| buyer: level | `buyer_level` (`supranational`, `national`, `regional`, `local`, `other`) + `buyer_level_stated` | coded by a fixed word rule from the notice's own words; unknown stays empty |
| supplier(s) | `suppliers[]` | none for an open tender |
| purpose, quoted | `purpose_quote` (nested: `purpose.quote`) | required for publication |
| plain summary, marked as ours | `purpose_summary` | shown with "summary: aipolicy" |
| money: value and currency as stated | `value_amount`, `value_currency` (ISO 4217), `value_label` | never converted, never added up |
| process | `procedure_type`, `notice_date`, `award_date`, `contract_start`, `contract_end`, `contract_period` | dates `YYYY-MM-DD`; the period in words when it is not two dates |
| kind of notice | `notice_kind` (`award`, `tender`) | |
| portal | `portal` (`ted`, `sam_gov`, `usaspending`, `contracts_finder`, `find_a_tender`, `other_official`) | |
| official notice id and link | `notice_id`, `notice_url`, `related_notice_ids[]` | required for publication |
| classification codes as stated | `classification_codes[]` → `cpv_families[]` | `cpv_families` set by rule: `48000000` (software), `72000000` (IT services) |
| why it counts as AI | `why_ai_quote` (the notice's words), `matched_terms[]` (the rule terms that matched) | required for publication |
| search rules used | `search_rules_version` (e.g. `UK-1`), `search_jurisdiction` (`EU`, `US`, `UK`) | |
| link to the Register | `register_entry_id` (`AR-…`, foreign key to `algo_systems`) | public only when set; also an `obs_links` row (`algo_systems`, `RELATES_TO`) |
| date retrieved | `date_retrieved` | |
| checks | `sources[] { url, title, retrieved, quote }`, `quotes { field: quote }`, `check { status, notes }` | |

Internal only (never public): `register_status` (`linked`, `not_found`, `not_checked`), `register_note`,
`possible_duplicate_of`, `check_status`, `check_notes`, `held_reason`, `research_notes`, `research_id`.

## 3. Search rules (written before the search; repeatable)

The rules are versioned per jurisdiction in `ppr_search_rules` (`UK-1`, `EU-1`, `US-1`, written 7 Dec 2026; `UK-2` 7 Dec, `EU-2` 8 Dec) and published
word for word on the method page (`site/src/content/public-procurement.json` → `methodology.searchRules`). The UK batch's
own working copy is `api/data/research-2026-12/procurement/SEARCH-RULES-batch1.md` (identical in substance to UK-1).

**Common to every jurisdiction**
- Period: notices published from 1 January 2024 to the day of the search (2024–2026). Notice kinds: contract awards and tenders.
- A notice is a **candidate** when its title or description matches a keyword of its language list (below). It becomes a
  **record** only when the notice itself describes what is bought as an AI or automated-decision system, or as a service to
  build, supply, host, run, test or evaluate one (the matching words go into `why_ai_quote`).
- **Excluded** (kept in the run's exclusion list with the reason, never deleted): generic IT where AI is absent or only a
  possible future feature; products called smart, intelligent, automated or digital without AI words; AI mentioned only in
  passing (bidding rules, strategy, one item of many); training, conferences, policy advice and research about AI where no
  system is built, supplied or tested; other meanings of the letters AI (avian influenza, artificial insemination, Adobe
  Illustrator, initials, codes); robotic process automation or number-plate recognition with no AI words.
- Borderline notices are written with `held_reason: "uncertain"` and held for the owner.
- Buyer contact names and e-mails are never copied. A supplier who is a named private individual (sole trader) puts the
  record on hold.
- Classification codes are always recorded as stated, with whether they fall in CPV 48000000 (software) or 72000000 (IT
  services).

**UK-1 (Contracts Finder, Find a Tender).** English terms, any capitals: artificial intelligence; machine learning; deep
learning; neural network; large language model; generative (AI), GenAI, Gen AI; chatbot, chat bot; virtual assistant,
virtual agent, conversational; natural language processing; computer vision; facial recognition, face recognition, image
recognition; speech recognition, voice recognition, ambient voice, ambient scribe; automated decision, algorithmic;
predictive analytics, predictive model; intelligent automation, robotic process automation; Copilot, ChatGPT. Whole word,
capitals only: AI, LLM, LLMs, NLP, RPA. Codes are recorded, not used to exclude. Contracts Finder: one search per term, all
pages, re-tested locally on title and description. Find a Tender: every award-stage (then tender-stage) release of the
period downloaded month by month and tested locally.

**EU-1 (TED).** The UK-1 English list, plus per notice language (long terms match whatever the codes):
German, French, Spanish, Italian, Dutch, Polish, Portuguese, Swedish, Danish, Finnish, Czech, Slovak, Slovenian, Croatian,
Hungarian, Romanian, Bulgarian, Greek, Lithuanian, Latvian, Estonian — each with its words for artificial intelligence,
machine learning, neural network, language model, chatbot and automated decision (the exact lists are in
`methodology.searchRules[EU-1].terms`). Short forms (AI, KI, IA, SI, UI, MI, DI, TI, ΤΝ, ИИ) count only as whole words in
capitals **and only together with a CPV code in 48000000 or 72000000** — the CPV-plus-keyword rule of the prompt. Irish and
Maltese notices are searched with the English list. A translated quote is marked "translation: aipolicy". **EU-2** (8 Dec 2026) replaces EU-1 before any EU search: the same words, checked for translation, plus the inflected, plural and spelling forms notices use (`methodology.searchRules[EU-2].terms`).

**US-1 (SAM.gov, USAspending).** The UK-1 English list. US notices use PSC and NAICS codes, not CPV: recorded as stated, never
used to exclude. SAM.gov: one search per term, all pages, re-tested locally. USAspending: one award search per term on the
award description, all pages. The same award on both portals is one record with both links.

**Rule-change log.** A change is a new version (`UK-2` …) with `replaces` and a required `change_reason` (database check;
`POST /admin/api/public-procurement/rules`); a version is never edited. Each change is also added to
`methodology.rulesChanges` (date, version, reason) on the method page and to the table below.

| Date | Version | Replaces | Reason |
|---|---|---|---|
| 2026-12-07 | UK-1, EU-1, US-1 | — | first versions, written before the first search |
| 2026-12-07 | UK-2 | UK-1 | nine clarifications written during the first UK search, before any record was published (`SEARCH-RULES-batch1.md` "Rule changes"): dictation, discovery work, staff support and AI only in a name excluded; ambient voice without AI words, awards with no award and publishing accounts held; notices before 2024 excluded; Find a Tender paging by time window |
| 2026-12-08 | EU-2 | EU-1 | translation check of the non-English lists before the first EU search (P2.C.6): every translation correct; inflected, plural and spelling forms that notices use added (e.g. Polish "sztucznej inteligencji", Czech "umělé inteligence", Greek "τεχνητής νοημοσύνης", Romanian with cedilla and without diacritics); no search had been run under EU-1 |

## 4. Rules enforced by the database

- `ppr_contract_complete` (trigger): a published record names its buyer, the official notice (id and link), the purpose in
  the notice's words and the words that make it count as AI. Generic IT cannot be published.
- `ppr_owner_decision_needs_passed_check` (trigger): under decision P a record is published only when the independent check
  passed.
- `ppr_search_rules`: `replaces` requires `change_reason`. `ppr_search_coverage`: one row per run (jurisdiction, portal,
  notice kind, period, rules version, day searched, complete or not, counts).
- Records are never deleted: a rejected record is unpublished with its reason and keeps its versions.

## 5. Importer (built, not run in Phase 2)

`npm run public-procurement:import -- [file.jsonl …] [--dry-run]` (`api/src/jobs/public-procurement-import.ts`). Reads
`api/data/research-2026-12/procurement/*.jsonl` (not `*-check.jsonl`): snake_case fields as §2 (nested forms `buyer`,
`purpose`, `money`, `process`, `identification` are read too) plus `quotes`, `sources`, `check`. Gate from `batch-N-check.md`
/ `.json`, per-record verdicts from `batch-N-check.jsonl`, search runs from `batch-N-coverage.json`. Published under
decision P only when the check passed, the gate passed, no `held_reason`, no private individual, and the blocking checklist
items are closed; otherwise held (`pub_holds`). A `register_entry_id` that is not in the Register is not linked (noted).
The research file's own shape is read as well: `jurisdiction` and `buyer.country` written out ("United Kingdom" → GB / UK),
`record_kind` ("contract award", "tender closed without an award" → tender), `money.awarded_value` or `money.values[]` (several
values are never added up: amount empty, label lists them), `process.contract_period { start, end }`,
`identification { url, classification_codes { scheme, codes[] }, why_ai_quote, matched_terms, earlier_notices_same_procurement }`,
`summary_aipolicy`, `register_link` (words of the Register search: "none found" → lead `not_found`; an `AR-…` id → linked),
`buyer.level` with `level_basis` (our classification: kept in the research notes, never as the notice's words).
Dry mapping of `batch-1.jsonl` on 7 Dec 2026 (no database, nothing imported): 458 of 458 lines map (455 awards, 3 tenders);
109 carry `held_reason` (held); 457 are Register "not found" leads (admin only); no check results or gate file yet, so an
import today would hold every record. Idempotent (`research:public-procurement:<id>`). A dated snapshot follows a run that published something. Load the first
batch at the start of Phase 3 (after Phase 4 item 5).

## 6. Public API (read-only, published records only)

The scaffold's routes at `/v1/public-procurement`: `/records`, `/records/:id`, `/stats`, `/meta`, `/methodology`,
downloads. Internal fields (§2) are never served. Not listed (`/v1/datasets`, dictionary: `UNLISTED_BY_DESIGN`) and its
snapshots answer 404 until the go-live threshold.

## 7. Admin

- Databases › The systems › **Public AI Procurement Database** (workspace: Overview, Approvals, Records, Sources…).
- `#/public-procurement`: **Review queue** (sorted by risk: high = held, check not passed, possible duplicate; medium = a field
  without its quote, no value stated, Register not checked; Accept / Fix / Reject, Approve / Decline, Excel), **Leads (admin
  only)** — "bought but not registered" (`GET /leads`; never public, never a finding; link a Register entry with
  `POST /records/:id/register`), **Search rules** (the versions), **Coverage and go-live** (runs recorded; what the threshold
  still needs). Rights: `observatories:edit` to decide.
- Demo mode: three sample contracts marked "(sample)" (`admin/src/demo-public-procurement.js`).

## 8. Go-live (feature switch off until then)

Threshold: **one jurisdiction complete for 2024–2026, with checked records and its search rules published**
(`api/src/jobs/public-procurement-live.ts`):
1. complete: a run recorded as complete for every portal of the jurisdiction (EU: TED; US: SAM.gov and USAspending; UK:
   Contracts Finder and Find a Tender) and both notice kinds, under one rules version, from 1 Jan 2024 to the day searched;
2. checked: at least one published record and no record of that jurisdiction without a check result;
3. published rules: that version is on the method page (`methodology.searchRules`).

`npm run public-procurement:live [-- --dry-run]` sets `ds_datasets.public` and writes
`site/src/content/public-procurement-live.json`; the site feature `publicProcurement` (`onWhenData`) switches on by itself.
Rebuild website and app, and tell the owner.

## 9. Public pages (hidden until go-live)

`/public-procurement/`, `/public-procurement/record/?id=PP-…`, `/public-procurement/methodology/` (with the search rules,
`#rules`); wording in `site/src/content/public-procurement.json`. Third database of "The systems" on the Databases page and
the Hub entrance, hidden while the feature is off. The Register link goes to `/intelligence-hub/algorithm-register/system/?id=AR-…`.

## 10. Rollback

Run `api/migrations/down/379_public_procurement.down.sql`: drops the trigger, unpublishes published records, retires the
dataset (every public record answers 404). Tables and rows stay.
