"""COMMON.md: conventions shared by every codebook (scaffold columns, states, sources, verification, dates, licence)."""
from lib import *

OVR = {('obs_records', 'year'): 'The year of `date_key` (first four digits), set on every write (`observatory/store.ts`).',
       ('obs_records', 'dataset'): 'The dataset id (`ds_datasets.id`).', ('obs_records', 'title'): 'Title; never empty.', ('obs_records', 'summary'): 'Summary in aipolicy\'s own words.',
       ('obs_records', 'state'): 'Editorial state (§2).', ('obs_records', 'pub_state'): 'Publication state, generated from `state` (§2).',
       ('obs_records', 'approval_basis'): 'Basis of the approval (§6.1).', ('obs_records', 'approval_decision'): 'Reference of the owner decision or migration, where the basis requires one.',
       ('obs_records', 'run_id'): 'The monthly run that created the row (§6.3).', ('obs_records', 'collector_job_id'): 'The queue job that created the row (§6.3).'}
def coltable(tbl, skip=()):
    rows = []
    for c in cols(tbl):
        if c['column_name'] in skip:
            continue
        rows.append((f'`{c["column_name"]}`', sqltype(c), 'no' if c['is_nullable'] == 'YES' else 'yes', comment(tbl, c['column_name']) or OVR.get((tbl, c['column_name']), '')))
    return table(['Column', 'Type', 'Not null', 'Meaning (schema note in the migration, where the code gives one)'], rows)

def run():
    L = []
    w = L.append
    w('# Common conventions of the aipolicy codebooks\n')
    w(f'**Codebook version {CODEBOOK_VERSION}** · written {GENERATED} from the code. Every dataset codebook in this folder refers here for what all datasets share. '
      'Plain language first; the exact code, column or constraint is named so that every statement can be checked.\n')
    w('## 1. How to read a codebook\n')
    w(bullets([
        '**Source of truth.** Each codebook is written from the code that defines the dataset (field definitions, vocabularies, checklists), the database migrations (column types and constraints) and the Target Registry (`api/src/modules/targets/registry.ts`, upkeep). Prose documents were used only for context; where they disagree with the code, the code is followed.',
        '**Field types.** text · long text · code (one value from a closed list) · list (several values) · partial date · number · currency code (ISO 4217, three capital letters) · country code (ISO 3166-1 alpha-2, or `EU` / `INT`) · web address · entity id (a link to aipolicy\'s entity register).',
        '**Codes and labels.** Every enumerated value has a stable **code** and a plain-English **label**; labels may be reworded, codes are not reused for another meaning. The API returns codes (and `<field>_label`); CSV and Excel exports of the scaffold datasets show labels.',
        '**"As stated".** A field whose label says "as stated", "as published" or "the source\'s words" holds the source\'s own words or figure, never aipolicy\'s estimate, conversion or summary.',
        '**Required** means required before a record can be published (the server checklist blocks publication). Fields are often empty in candidates.',
        '**Public** fields are served by the public API and downloads; internal fields (reviewer notes, selection basis, needs-a-person) never are. A public column that is too sparse in published records is left out of downloads by the completeness rule (`api/src/modules/publishing/field-visibility.ts`).',
        '**DRAFT wording.** Methodology text marked "DRAFT" awaits the owner\'s approval (CLAUDE.md content rules). The codebook quotes it as it stands in the code.',
    ]))
    w('## 2. Record states (`obs_records.state`)\n')
    w('The 17 record datasets on the shared observatory scaffold (migration `066_observatory_scaffold.sql`) share one editorial state and one publication state. The native databases (Incident Map, Algorithm Register, Law & Standards, Governance Implementation, Provision Matrix) have their own state vocabularies, given in their codebooks.\n')
    w(table(['State (`state`)', 'Publication state (`pub_state`, generated)', 'Meaning'], [
        ('`candidate`', 'draft', 'Created by a collector, a seed step or a person; not yet submitted for review. Not public.'),
        ('`in_review`', 'in_review', 'Submitted; waiting for a person to check it against its sources. Not public.'),
        ('`published`', 'published', 'Approved and published under a recorded approval basis (§6). Public.'),
        ('`unpublished`', 'unpublished', 'Was public and was taken off; the reason is kept in `state_reason` (internal). Not public.'),
        ('`rejected`', 'archived', 'Checked and not accepted; reason in `state_reason`. Not public.'),
        ('`archived`', 'archived', 'Kept but out of use, e.g. items moved to another database by the dividing rule (migration 355); `state_reason` says where. Never deleted.'),
    ]))
    w('The state definitions above are read from the CHECK constraint, the generated column `pub_state` and the schema notes of migration 066; the database refuses any other state.\n')
    w('### Shared columns of every scaffold record (`obs_records`)\n')
    w(coltable('obs_records'))
    w('Public: `id`, `title`, `summary`, `country`, `other_countries`, `jurisdiction`, `date_key` (as `date`) where a dataset lists them as fields, plus publication dates. All provenance, approval and note columns are internal.\n')
    w('## 3. Sources of a record (`obs_sources`)\n')
    w('Every record has an ordered list of sources (at most 100). The first is the strongest; a source that "establishes the status" is the one the record\'s status rests on.\n')
    w(coltable('obs_sources'))
    w(table(['Role (`role`)', 'Meaning'], [
        ('`official_decision`', 'The official decision, judgment or document the record is about.'),
        ('`establishes_status`', 'The source that establishes the record\'s current status (several dataset checklists require one).'),
        ('`supporting`', 'Supports facts of the record (default).'),
        ('`background`', 'Context only; supports no specific fact.'),
    ]))
    w('The role meanings are read from the role names and the checklists that use them (e.g. Enforcement `status_source`); the code gives no longer definition (GAPS.md #9). Source types are per dataset (each codebook §4). '
      'Quotations (`quote`) are exact and in the original language; `supports` is aipolicy\'s own short description of what the source supports.\n')
    w('## 4. Dated events (`obs_events`)\n')
    w(coltable('obs_events'))
    w('Event types are per dataset (each codebook §4); a dataset without event types has no events.\n')
    w('## 5. Links to other datasets (`obs_links`)\n')
    w(coltable('obs_links'))
    w('A link is only shown publicly once `state = confirmed`. `basis`: `shared_source_document` (both records cite the same stored document), `seed_origin` (the record was seeded from the target), `person` (entered by a person). '
      '`relation`: `RELATES_TO`, `ADDRESSED_BY`, `INVESTIGATES`, `APPLIES` (codes without definitions in the code, GAPS.md #10). Records of two datasets are never merged.\n')
    w('## 6. Verification and approval\n')
    w('### 6.1 The publication rule\n')
    w('Nothing is public unless it was approved and published under a recorded approval basis. Collectors, seed steps and AI run without a staff account and can only create candidates. The database enforces this (`obs_records`, constraint `obs_published_by_a_person`, verbatim):\n')
    pc = next((c['def'] for c in cons('obs_records') if c['conname'] == 'obs_published_by_a_person'), '')
    w('```sql\n' + pc + '\n```\n')
    w(table(['Approval basis (`approval_basis`)', 'Meaning (migrations 257 and 359)'], [
        ('`person`', 'A person reviewed and approved the record; the staff accounts of the approver and the publisher are stored. (Same meaning as `person_review` in the Provision Matrix tables.)'),
        ('`owner_decision`', 'Published by a recorded owner decision covering a batch (the reference is in `approval_decision`), e.g. the initial collections of 24 Nov 2026 after an independent source check. Shown as "bulk-published, not individually reviewed". (= `owner_decision_batch`.)'),
        ('`first_release_ai_checked`', 'First release only: approved under the account "aipolicy first release — AI-checked" because an independent AI check confirmed the item against its official source (source fetched, quotation found word for word, date and facts confirmed); `approval_ref` names the verdicts. Allowed only for an item never published before, with no monthly-run stamp, while the target\'s first release is open. That account can approve nothing else and cannot sign in.'),
        ('`migration_carry_over`', 'Carried over by a migration from an earlier store with its recorded decision (e.g. items moved by the dividing rule).'),
    ]))
    w('### 6.2 The server checklist\n')
    w('Before approval the server computes a checklist (`api/src/modules/observatory/store.ts`): every required field filled (blocking); at least one source (blocking); at least one source of an official type (blocking); a source known to open (warning); summary of 15–160 words (warning); title of at most 140 characters (warning); short quotations within the source licence (blocking). '
      'Each dataset adds its own items (codebook §6). The checklist as it stood at approval is stored with the record (`approval_checklist`).\n')
    w('### 6.3 Monthly updates and the owner\'s gate\n')
    w('Every collected row carries the monthly run (`run_id`) and the queue job (`collector_job_id`) that created it (migration 358; never changed afterwards). For a **gated** target (each codebook §7), a row of a run cannot be published until the owner has approved that target for that run, or approved the item. '
      'A collector row without a run is refused once the target\'s first release is closed. After the first release, every monthly update is approved by a person in the admin; no automatic approval.\n')
    w('### 6.4 Verification dimensions (`ev_verification`, migration 048)\n')
    w('Every published record carries eight separate answers, each derived by a fixed rule from what the dataset records; the rule is stored with the value (`basis`) and the dataset\'s own label is kept (`native`). They are **never combined into one score**. When no rule gives a value, the value is `not_recorded`, never a guess. `method` is `program`, `ai_assisted` or `human`.\n')
    vdef = next((c['d'] for c in KE['vd'] if 'claim_support' in c['d'] and 'value' in c['d'] and 'tier1' in c['d']), '')
    dims = {
        'source_accessibility': ('Source accessibility', 'Could the platform reach the record\'s sources?', 'retrieved, blocked, broken, error, not_attempted, not_collected_paid'),
        'source_authority': ('Source authority', 'How authoritative is the best source?', 'tier1_official_primary, tier2_igo, tier3_reputable_secondary, tier4_other'),
        'retrieval': ('Retrieval', 'Was a source retrieved and its text read?', 'retrieved_and_read, retrieved_not_readable, retrieved_not_assessed, not_retrieved'),
        'claim_support': ('Claim-to-source support', 'Does the source support what the record says?', 'supported, partly_supported, not_stated, contradicted, not_assessed'),
        'completeness': ('Completeness', 'Are the required fields filled?', 'complete, missing_required, missing_optional'),
        'classification_confidence': ('Classification confidence', 'How was the record classified?', 'stated_by_source, extracted, keyword_rule, ai_suggested, human_confirmed, not_coded'),
        'human_review': ('Human review', 'Did a person review this record individually?', 'individually_reviewed, bulk_published_no_individual_review, not_reviewed, rejected'),
        'current_status': ('Current-status verification', 'When was the current status last confirmed?', 'possibly_outdated, superseded, not_confirmed, not_checked, confirmed_current_at:<date>, stated_as_of:<date>'),
    }
    w(table(['Dimension (code)', 'Question', 'Allowed values (database constraint)'], [(f'{v[0]} (`{k}`)', v[1], v[2] + ', not_recorded') for k, v in dims.items()]))
    w('Questions as worded in `docs/VERIFICATION-DIMENSIONS.md`; values verbatim from the CHECK constraint on `ev_verification`. The per-dataset rules that derive each value are in `api/src/modules/evidence/verification.ts`.\n')
    w('### 6.5 Evidence class (Knowledge Engine, migration 286)\n')
    w('Every record gets one evidence class, derived by one rule (`aip_ke_evidence_class`, mirrored in `api/src/modules/knowledge/records.ts` `evidenceClassOf`) from its verification dimensions; the first matching rule wins. A record no rule can classify is "not classified", never guessed. No AI is used. The class labels are DRAFT wording.\n')
    w(table(['Order', 'Code', 'Label', 'Definition', 'Rule'], [(k['position'], f'`{k["code"]}`', k['label'], k['definition'], k['rule']) for k in KE['ke']]))
    w('Note: the table order (`position`) is the display order. The order in which the rules are tried, per `docs/KNOWLEDGE-ENGINE.md` §2, is: unverified submission, verified, AI-generated interpretation, research finding, official not independently verified, secondary reporting.\n')
    w('## 7. Dates\n')
    w(bullets([
        '**Partial dates.** Dates of the facts a record describes are stored as text `YYYY`, `YYYY-MM` or `YYYY-MM-DD` (pattern `^\\d{4}(-\\d{2}(-\\d{2})?)?$`, checked as a real calendar date on save). A date is entered with the precision its source gives and is never completed (a year is not turned into 1 January).',
        '**Precision** is the length of the value: 4 characters = year, 7 = month, 10 = day. No dataset stores a separate precision column yet (record-contract rule 2, warn mode).',
        '**Basis** (where the date comes from) is stored only where a dataset has a basis field (for example `aim_models.announced_basis`: announcement or repository created; `osf_frameworks.date_basis`). Elsewhere the basis is the field\'s definition (e.g. "the date of the developer\'s first public announcement") and is not stored per value. The platform-wide basis vocabulary `aip_date_basis` (migration 362) — `stated_in_document`, `official_announcement`, `publication_metadata`, `page_modified`, `repository_created`, `file_name`, `registry_entry`, `person_entered` — exists but is not yet used by the existing columns.',
        '**Main date** (`date_key`) places a record on timelines and lists. Each dataset sets it by a written rule from its own date fields (codebook §3.2, `normalise`).',
        '**Status as of** is the date on which a source last confirmed the record\'s status, not the day aipolicy checked the record.',
        '**System timestamps** (`created_at`, `published_at`, `updated_at`, `last_checked_at`) are full timestamps in UTC; exports give `published_at` and `updated_at` as dates.',
    ]))
    w('## 8. Licence\n')
    w(bullets([
        'aipolicy\'s own work — summaries, classifications, codes, structure and codebooks — is licensed **CC BY 4.0** (Creative Commons Attribution 4.0 International, https://creativecommons.org/licenses/by/4.0/; owner decision of 18 Nov 2026). Reuse with credit to aipolicy. Each export row carries `licence` (aipolicy\'s work) and `source_licence` (the content of its sources).',
        'Third-party text — official documents, quotations, titles, abstracts, the source\'s own words — keeps its own terms. It is quoted, not relicensed.',
        'Short quotations at entry (`api/src/modules/observatory/licence.ts`): a field marked with a quotation limit may hold more than a short quotation only when the source registry records an **open reuse licence** for its source. The rule is narrow: no-derivatives, non-commercial, share-alike, "all rights reserved", ODbL or an unknown licence count as restricted; public domain / CC0 and attribution-only open licences (CC BY, Open Government Licence, EU reuse decision 2011/833, Licence Ouverte/Etalab, ODC-BY) count as open.',
        'Exports may cut such a field to a short quotation (marked "…") and always give its source address beside it.',
    ]))
    w('## 9. Citation\n')
    w('Each dataset has a citation template in the catalogue (`ds_datasets.citation`), filled live by `api/src/modules/publishing/datasets.ts` `citationFor`: `{year}` and `{date}` from the date of the data, `{edition}` = "version <v>, data as of <date>" (or only "data as of <date>"), `{accessed}` = the day of access. The template of each dataset is in its codebook §10.\n')
    w('## 10. Version and changelog\n')
    w(table(['Version', 'Date', 'Change'], [(CODEBOOK_VERSION, GENERATED, 'First published version of the common conventions.')]))
    write(os.path.join(OUT, 'COMMON.md'), '\n'.join(L))

if __name__ == '__main__':
    run()
