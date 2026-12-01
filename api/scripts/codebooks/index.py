"""README.md (index) and GAPS.md."""
from lib import *

GAPS = [
    ('ai-models', '`status_as_of` (Status as of)', 'Required for publication but has no help text, no schema note and no rule. In the other datasets "Status as of" is "the date on which a source last confirmed the …status"; AI Models has no status of that kind (its status field is `weights_access`), so what date this holds is not determinable from code.', 'api/src/modules/datasets/ai-models/definition.ts:67; migration 290'),
    ('socioeconomic-evidence', '`date_key` (Main date)', 'No help text, and `normalise` returns `{}`: no rule sets the main date of an evidence record, and no collector sets it. Which date (first public release, journal date, collection date) places a study on timelines is not stated.', 'api/src/modules/datasets/socioeconomic/definition.ts:40, :67'),
    ('research-publications, evaluations, impact-assessments, accountability', '`language`, `report_language`, `document_language`, `guidance_language`', 'Free text (max 12–20 characters) with no help text and no database constraint: the code does not say whether the value is an ISO 639-1 code, another code or a language name. (Accountability\'s `language_codes` is defined as ISO 639-1; these are not.)', 'definition.ts of each dataset; migrations 105, 120, 140, 290'),
    ('safety-commitments, safety-frameworks, strategic-measures', '`selection_basis` (internal)', 'No schema note in migrations 311, 312, 313 (the other datasets say "internal: which rule created a candidate"). Internal, never public; the meaning is assumed to be the same but the code does not say so.', 'migrations 311:43, 312:33, 313:47'),
    ('strategic-measures; Provision Matrix threshold values; Geopolitics thresholds tracker', 'status values `revoked` and `rescinded`', 'Both are offered as separate codes (labels "Revoked", "Rescinded") with no definitions; the code does not state how they differ. The tracker\'s derived `standing` treats both as "withdrawn".', 'api/src/modules/datasets/strategic-measures/definition.ts; migration 355 (`lpm_threshold_values.status`)'),
    ('law-and-standards', '`ai_relation` codes `ai_specific`, `ai_provisions`, `indirect`', 'Codes only. Neither the taxonomy, the extraction prompt nor the workbook column definition ("ai_specific / ai_provisions / indirect; empty = not established") defines them. The subtype `provision` ("AI provisions in existing legislation") suggests the meaning of `ai_provisions`, but `indirect` is undefined. The Governance indicators and the statistics depend on this field.', 'api/src/intel/taxonomy.ts; api/src/intel/process.ts:41; api/src/intel/export-workbook.ts:76; migration 017:133'),
    ('law-and-standards', 'fact text fields (`risk_classification`, `main_obligations`, `transparency`, `human_oversight`, `data_governance`, `accountability`, `rights_implications`, `penalties`, `objectives`, `responsibilities`, `main_positions`, `summary_detail`, `key_provisions`, `implications`, `scope`)', 'Labels only. The code requires each filled value to be supported by a verbatim quote (extraction prompt, rule 28) but does not define what each text must contain (e.g. whether `implications` is aipolicy\'s analysis or the document\'s own words).', 'api/src/intel/public-fields.ts; api/prompts/intel-extractor.md'),
    ('law-and-standards', '`summary` and `analysis_origin`', 'The workbook says the summary is "AI-generated unless edited (analysis_origin)"; `analysis_origin` takes `ai`, `editor`, `mixed` without definitions of when a summary counts as `mixed`.', 'api/src/intel/export-workbook.ts; migration 017'),
    ('all scaffold datasets', 'source `role` values (`official_decision`, `establishes_status`, `supporting`, `background`)', 'The CHECK constraint lists the codes; the code gives no definitions. COMMON.md §3 describes them from their names and from the checklists that use them (e.g. Enforcement `status_source`), and says so.', 'migration 066 (`obs_sources.role`)'),
    ('all scaffold datasets', '`obs_links.relation` values (`RELATES_TO`, `ADDRESSED_BY`, `INVESTIGATES`, `APPLIES`)', 'Codes without definitions in the scaffold migration; direction (which record investigates or applies which) is not stated.', 'migration 066 (`obs_links`)'),
    ('governance-implementation', 'live indicator definitions', 'The codebook here lists the seed in `codebook.ts`. Researchers may edit indicators in the database (eight wording fixes were applied on 24 Nov 2026, and the sentence "Draft definition … awaiting a researcher\'s approval" was removed), so the live definitions can differ from the seed. The live table must be exported from `gov_indicators` (or `/v1/governance-implementation` codebook download) for each release.', 'docs/architecture/DECISIONS.md, 24 Nov 2026; codebook.ts header'),
    ('incident-map', '`collector_confidence` (internal)', 'Values `high`, `medium` with no definition of what makes a collected case high or medium confidence.', 'api/src/incidents/constants.ts `CONFIDENCE`'),
]

ORDER_DB = ['incident-map', 'law-and-standards', 'law-provision-matrix', 'algorithm-register', 'enforcement', 'impact-assessments', 'evaluations', 'accountability', 'standards-implementation', 'governance-implementation', 'bias-registry']
ORDER_OBS = ['ai-models', 'research-publications', 'observatory-developments', 'safety-commitments', 'safety-frameworks', 'strategic-measures', 'ai-risk-register', 'ai-security-incidents', 'ai-risk-assessments',
             'socioeconomic-evidence', 'socioeconomic-indicators', 'public-opinion-ai']

def name_of(i):
    if i == 'law-provision-matrix':
        return 'AI Law Provision Matrix (with threshold values)'
    return DS.get(i, {}).get('name', i)

def run():
    L = []; w = L.append
    w('# Codebooks of the aipolicy databases and observatory trackers\n')
    w(f'**Release {CODEBOOK_VERSION}** · {GENERATED} · roadmap item C3 ("Codebook per database and tracker, versioned, published with each release"; docs/ROADMAP-RESEARCH-GRADE.md).\n')
    w('One codebook per database, per observatory record type and per observatory (its trackers), each with a machine-readable data dictionary in [`json/`](json/) (Frictionless-style: `schema.fields` with `name`, `title`, `type`, `format`, `constraints`, plus `x-aipolicy` for the codes, rules and provenance). '
      'Every codebook gives: purpose and scope (inclusion criteria verbatim from code), unit of observation, every field (type, allowed values with definitions, required or not, source of the value), dates with precision and basis, status vocabulary, verification and approval, update frequency and upkeep, licence, known limitations, citation, version and changelog.\n')
    w('Start with [COMMON.md](COMMON.md): record states, sources, links, the publication rule, verification dimensions, evidence classes, dates, licence and citation conventions shared by all datasets. Fields whose meaning could not be determined from the code are listed in [GAPS.md](GAPS.md).\n')
    w('**Databases vs observatories** (owner decision of 1 Dec 2026): databases are the record of how AI is governed (laws and provisions, regulators, enforcement, incidents, public-sector algorithms, remedies, impact assessments, evaluations and audits, standards); observatories watch AI itself and its effects. A legal or official governance instrument lives in a database, once; an observatory may show it only as a view that links back.\n')
    w('## Databases\n')
    w(table(['Codebook', 'Dataset id', 'Unit', 'Data dictionary'], [(f'[{name_of(i)}]({i}.md)', f'`{i}`', DS.get(i, {}).get('record_unit') or ('cell' if i == 'law-provision-matrix' else ''), f'[json/{i}.json](json/{i}.json)') for i in ORDER_DB]))
    w('## Observatory record types (the items the trackers read)\n')
    w(table(['Codebook', 'Dataset id', 'Unit', 'Data dictionary'], [(f'[{name_of(i)}]({i}.md)', f'`{i}`', DS.get(i, {}).get('record_unit') or '', f'[json/{i}.json](json/{i}.json)') for i in ORDER_OBS]))
    w('## Observatories and their trackers\n')
    rows = []
    for okey, p in TRACKERS.items():
        nm = DS.get(f'{okey}-observatory', {}).get('name', okey)
        rows.append((f'[{nm}](observatory-{okey}.md)', ', '.join(t['label'] for t in p['trackers']), f'[json/observatory-{okey}.json](json/observatory-{okey}.json)'))
    w(table(['Codebook', 'Trackers', 'Data dictionary'], rows))
    w('Not covered: AI Policy News and aipolicy Monthly (publications, not datasets); the AI Procurement & Vendor Database (retired, removed from the public platform).\n')
    w('## How these codebooks are made and versioned\n')
    w(bullets([
        '**From the code, not the prose.** Fields, labels, vocabularies, required rules, checklists and derived values are read from the dataset definitions (`api/src/modules/datasets/*/definition.ts`, `api/src/incidents/constants.ts`, `api/src/algorithms/constants.ts`, `api/src/intel/taxonomy.ts`, `api/src/modules/datasets/*/codebook.ts`); column types and database rules from the migrations applied to an empty database; upkeep from the Target Registry; inclusion criteria and tracker definitions from `api/src/modules/observatories/trackers/`. Catalogue texts (description, coverage, limitations, licence scope, citation) are the `ds_datasets` rows the migrations write.',
        '**Wording status.** Text marked "DRAFT" in the code is quoted as DRAFT: it awaits the owner\'s approval and may change.',
        '**Versioning.** The release number applies to the whole set. A change of a field, a vocabulary or a rule in the code is a new codebook version: patch for wording, minor for additions, major for a change of meaning. Each codebook\'s changelog lists its versions and the migrations that shaped its tables. The AI Law Provision Matrix keeps its own coding-codebook versions (v1–v3) in addition.',
        '**Machine-readable dictionary served by the API.** Listed datasets also serve `<api>/dictionary.json` (`api/src/routes/dictionary.ts`), hashed as `dictionary_version`; the JSON files here add the rules, vocabularies and provenance that the served dictionary does not carry.',
        '**Licence of these codebooks:** CC BY 4.0 (aipolicy\'s own work). Quotations of third-party sources inside them keep their own terms.',
    ]))
    w('## Changelog\n')
    w(table(['Release', 'Date', 'Change'], [(CODEBOOK_VERSION, GENERATED, f'First release: {len(ORDER_DB)} database codebooks (incl. the Provision Matrix and the Bias Registry aggregates), {len(ORDER_OBS)} observatory record types, {len(TRACKERS)} observatories with {sum(len(p["trackers"]) for p in TRACKERS.values())} trackers, COMMON.md and GAPS.md; {len([f for f in os.listdir(OUTJ) if f.endswith(".json")])} JSON data dictionaries.')]))
    write(os.path.join(OUT, 'README.md'), '\n'.join(L))

    G = []; g = G.append
    g('# Gaps: fields whose meaning the code does not determine\n')
    g(f'Release {CODEBOOK_VERSION} · {GENERATED}. Written while making the codebooks from the code. Each item is a field (or a code list) whose meaning, format or rule could **not** be determined from the code, the migrations or the catalogue rows. Nothing here was guessed into a codebook: where a codebook mentions one of these fields it says that the code does not define it, or describes only what the code does show. Closing a gap means a definition in the code (help text, vocabulary definition or schema note) and a new codebook version.\n')
    g(table(['#', 'Dataset', 'Field or values', 'What is missing', 'Where in the code'], [(i + 1, a, b, c, d) for i, (a, b, c, d) in enumerate(GAPS)]))
    g('## Structural gaps that affect every codebook (from the record-contract report, 1 Dec 2026)\n')
    g(bullets([
        '**Date precision is not stored.** No dataset has a `*_precision` column; precision is the length of the partial date text (record-contract rule 2, warn mode; docs/architecture/RECORD-CONTRACT-STATUS.md).',
        '**Date basis is stored inconsistently.** A few fields have a basis column (an enum in some tables, free text in others); most dates have none, and `obs_records.date_key` never does. The vocabulary `aip_date_basis` exists (migration 362) but no column uses it yet (INFRA-REVIEW D2).',
        '**Quotes cannot be re-proved from the database alone.** `obs_sources` and `lpm_cells` have no retrieval time and no hash of the document text (INFRA-REVIEW D3; record-contract rule 3).',
        '**Verification verdicts of the AI first-release checks** are kept in JSON files and `jsonb` blobs, not as rows (INFRA-REVIEW D4); a codebook can state the rule but not link each record to its verdict.',
    ]))
    write(os.path.join(OUT, 'GAPS.md'), '\n'.join(G))

if __name__ == '__main__':
    run()
