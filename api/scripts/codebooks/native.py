"""Codebooks of the native databases: Incident Map, Algorithm Register, Law & Standards, Governance Implementation,
AI Law Provision Matrix (with threshold values) and the Bias Registry's published aggregates."""
from lib import *

N = NATIVE

def head(w, ds, slug, title, sources, extra=''):
    w(f'# {title} — codebook\n')
    w(f'**Codebook version {CODEBOOK_VERSION}** · written {GENERATED} from the code · dataset id `{slug}` · catalogue status `{ds.get("status")}`'
      f'{", listed in the public catalogue" if ds.get("public") else ", not listed in the public catalogue"}{extra}.\n')
    w(f'Machine-readable data dictionary: [`json/{slug}.json`](json/{slug}.json). Shared conventions: [COMMON.md](COMMON.md). Sources of truth: {sources}.\n')

def upkeep_table(w, tid, ds):
    tg = TARGET.get(tid)
    if not tg:
        return
    coll = tg['collector']
    cdesc = {'jobs': f'collector jobs `{", ".join(coll.get("jobTypes", []))}` of the monthly-run step `{coll.get("step")}`', 'step': f'the monthly-run step `{coll.get("step")}`',
             'admin_entry': 'entry by a person in the admin', 'derived': f'derived from `{coll.get("from")}`', 'none': 'none'}[coll['kind']]
    rows = [('Kind', tg['kind']), ('How items arrive', cdesc), ('Default frequency', tg['defaultFrequency']), ('Monthly run can be started', 'yes' if tg['run'] else 'no'),
            ('Run items wait for the owner\'s approval (`gated`)', 'yes' if tg['gated'] else 'no'), ('Grace before "stale"', f'{tg["slaDays"]} days'),
            ('Minimum precision of a verification campaign', tg['minPrecision'] if tg['minPrecision'] is not None else 'not set'),
            ('Public "Updates" label follows the schedule', 'yes' if tg['labelFollowsSchedule'] else f'no — {tg.get("labelNote")}')]
    if ds is not None:
        rows.append(('Catalogue update frequency', ds.get('update_frequency')))
    w(table([f'Target Registry (`{tid}`)', 'Value'], rows))

def licence_cit(w, ds, slug, title):
    w('## Licence\n')
    w(f'aipolicy\'s own work: **CC BY 4.0** ({CC["path"]}). Catalogue wording: "{ds.get("licence_scope")}" Third-party text keeps its own terms (COMMON.md §8).\n' if ds.get('licence_scope') else
      f'aipolicy\'s own work: **CC BY 4.0** ({CC["path"]}). Third-party text keeps its own terms (COMMON.md §8).\n')
    w('## Citation\n')
    if ds.get('citation'):
        w(f'Template: {ds["citation"]}\n\nExample: {citation_example(ds["citation"])}\n')
    else:
        w('The catalogue sets no citation template for this dataset.\n')
    w(f'Cite this codebook as: aipolicy (2026). {title} — codebook, version {CODEBOOK_VERSION}. docs/codebooks/{slug}.md.\n')

def changelog(w, tables_):
    w('## Version and changelog\n')
    w(table(['Version', 'Date', 'Change'], [(CODEBOOK_VERSION, GENERATED, 'First published codebook, written from the code as it stands on this date.')]))
    seen = []
    for t in tables_:
        for f, first in migration_files_mentioning(t):
            if f not in [x[0] for x in seen]:
                seen.append((f, first))
    w('Migrations that create or change the tables (' + ', '.join(f'`{t}`' for t in tables_) + '):\n')
    w(bullets([f'`{f}` — {first[:200]}' for f, first in sorted(seen)]))

def dbrules(w, tbl):
    cl = [(c['conname'], c['def']) for c in cons(tbl, 'c') if not c['def'].startswith('NOT NULL')]
    if cl:
        w(f'Rules enforced by the database on `{tbl}` (verbatim):\n')
        w(bullets([f'`{n}`: `{x}`' for n, x in cl]))
    tr = triggers(tbl)
    if tr:
        w(f'Triggers on `{tbl}`: ' + ', '.join(f'`{t["name"]}`' for t in tr) + '.\n')

def dict_fields(slug, tname=None):
    t = N['dicts'].get(slug) or []
    return [x for x in t if tname is None or x['name'] == tname]

def frictionless(fields_rows):
    out = []
    for r in fields_rows:
        x = {'name': r['name'], 'title': r.get('label'), 'type': r.get('type', 'string'), 'description': r.get('description')}
        if r.get('format'):
            x['format'] = r['format']
        if r.get('values'):
            x['constraints'] = {'enum': [v['code'] for v in r['values']]}
            x['x-aipolicy'] = {'values': r['values']}
        out.append(x)
    return out

# ------------------------------------------------------------------ Incident Map
def incident_map():
    I = N['incidents']; ds = DS['incident-map']; M = I['METHODOLOGY']
    L = []; w = L.append
    head(w, ds, 'incident-map', ds['name'], '`api/src/incidents/constants.ts` (vocabularies, field labels, codebook, methodology), `api/src/incidents/public-fields.ts`, migrations 035–038, 071–073, 191 (`im_cases`, `im_sources`, `im_timeline`)', ' · case id `IM-` + 6 hexadecimal characters')
    w('## 1. Purpose and scope\n')
    w(f'{M["what_it_is"]}\n')
    w('What it is not (verbatim from `METHODOLOGY.what_it_is_not`):\n')
    w(bullets(M['what_it_is_not']))
    w('Under the dividing rule this is a **database** (incidents are part of "the record of how AI is governed").\n')
    w('### Inclusion criteria (verbatim, `METHODOLOGY.inclusion`)\n')
    w(M['inclusion']['intro'] + '\n')
    w(bullets(M['inclusion']['rules']))
    w('Excluded:\n')
    w(bullets(M['inclusion']['excluded']))
    w('Wording rules:\n')
    w(bullets(M['wording']))
    w('Monthly intake keyword rule (`DEFAULT_KEYWORDS`; editable in settings): ' + ', '.join(f'"{k}"' for k in I['DEFAULT_SETTINGS']['keywords']) + '. A match only proposes a candidate.\n')
    w('## 2. Unit of observation\n')
    w(f'One case: one system, one organisation, one course of events (`im_cases`, catalogue unit `{ds.get("record_unit")}`). {M["ids"]} Each case has an ordered source list (`im_sources`; the first source is the strongest) and a dated timeline (`im_timeline`).\n')
    w('## 3. Fields\n')
    w('Public columns, in the order of the CSV/Excel export (`EXPORT_COLUMNS`). Meaning from the codebook in code (`CODEBOOK`) and the schema notes; "Required" = `REQUIRED_FIELDS` (needed before review/publication).\n')
    req = set(I['REQUIRED_FIELDS']) | {'harm_types'}
    enums = {k: v for k, v in I['PUBLIC_ENUMS'].items()}
    dict_by = {f['name']: f for f in dict_fields('incident-map')[0]['fields']} if dict_fields('incident-map') else {}
    rows = []
    for name in I['EXPORT_COLUMNS']:
        c = col('im_cases', name)
        lab = I['FIELD_LABELS'].get(name, name)
        exact = next((e[1] for e in I['CODEBOOK'] if e[0] == lab), None)
        meaning = exact or (dict_by.get(name) or {}).get('description') or ''
        cm = comment('im_cases', name)
        if cm:
            meaning = (meaning + f' (schema note: {cm})').strip()
        extra = {'status_group': 'Derived from `legal_status` (§3.2).', 'sources_count': 'Number of sources of the case.', 'first_source_url': 'Address of the first (strongest) source.',
                 'country_name': 'Country name for `country`.', 'published_at': 'When the case was published (current publication).', 'updated_at': 'Last change to what the public sees.'}.get(name)
        if extra and not meaning:
            meaning = extra
        vals = 'see §3.1' if name in enums or name == 'status_group' else ''
        rows.append((f'`{name}`', I['FIELD_LABELS'].get(name, name), sqltype(c) if c else 'computed', 'yes' if name in req else 'no', vals, meaning))
    w(table(['Column', 'Label', 'Type', 'Required', 'Values', 'Meaning (from code)'], rows))
    w('Further public fields, shown only while the publication setting `publication.incident_brief_fields_public` is on (`incidents/public-fields.ts`): `region`, `city`, `investigation_date` (date the investigation opened), `proceeding`, `subject_position_date` (date of the organisation\'s position), and the court, regulator or inquiry body (`authority_entity_id` with `authority_role` ∈ court, regulator, inquiry, ombudsman, other).\n')
    w('Internal fields (never returned by the public API): `collector_confidence` (high / medium; not defined in code, GAPS.md #12), `review_note`, `editor_notes`, `hold_reason`, `state`, `state_reason`, review and import bookkeeping columns.\n')
    w('### 3.1 Allowed values\n')
    for k, v in enums.items():
        w(f'**`{k}`**\n')
        w(table(['Code', 'Label', 'Definition'], vocab_rows(v)))
    w('### 3.2 Status groups (derived from `legal_status`)\n')
    w(table(['Group', 'Label', 'Definition', 'Legal statuses in the group'], [(f'`{g["code"]}`', g['label'], g['definition'], ', '.join(g['statuses'])) for g in I['STATUS_GROUPS']]))
    w('The organisation\'s position is required for the groups `alleged_or_pending` and `reported`; a sanction amount is listed as a sanction only outside `not_upheld` (an annulled fine is told in the outcome).\n')
    w('### 3.3 Dates\n')
    w('`date_start` (when the harm or the deployment began), `date_key` (the date of the key ruling, decision or report; places the case on the timeline), `status_as_of` (the date at which the sources establish the legal status), `investigation_date`, `subject_position_date` and timeline dates are partial dates (`YYYY`, `YYYY-MM`, `YYYY-MM-DD`); precision is the length. The basis of a date is not stored. `year` = the year of `date_key` (else `date_start`).\n')
    w('### 3.4 Sources (`im_sources`) and timeline (`im_timeline`)\n')
    w(table(['Column', 'Type', 'Meaning'], [(f'`{c["column_name"]}`', sqltype(c), comment('im_sources', c['column_name']) or '') for c in cols('im_sources')]))
    w('Source type (`im_sources.type`) values: ' + ', '.join(f'`{k}` ({v["label"]})' for k, v in I['PUBLIC_ENUMS']['source_type'].items()) + '. Official types: ' + ', '.join(f'`{x}`' for x in I['OFFICIAL_SOURCE_TYPES']) + '.\n')
    w(table(['Column', 'Type', 'Meaning'], [(f'`{c["column_name"]}`', sqltype(c), comment('im_timeline', c['column_name']) or '') for c in cols('im_timeline')]))
    w('## 4. Status vocabulary\n')
    w(table(['State', 'Label', 'Definition'], vocab_rows(I['STATES'])))
    w('Public list of changes (`change`): ' + '; '.join(f'`{k}` — {v.get("definition") or v["label"]}' for k, v in I['PUBLIC_ENUMS']['change'].items()) + '\n')
    w('## 5. Verification and approval\n')
    w(f'{M["publication"]}\n')
    w(f'Evidence grades: {M["evidence_grades"]["intro"]} {M["evidence_grades"]["note"]} (values in §3.1).\n')
    w(f'Legal statuses: {M["legal_statuses"]["intro"]} {M["legal_statuses"]["note"]}\n')
    w(f'Position of the organisation: {M["subject_position"]}\n')
    w(f'Corrections: {M["corrections"]["text"]}\n')
    w(f'Right of reply: {M["right_of_reply"]["text"]}\n')
    rm = I['DEFAULT_SETTINGS']['reviewMonths']
    w('Re-review intervals by status group (default settings, months): ' + ', '.join(f'{k} {v}' for k, v in rm.items()) + f'; possible duplicates are looked for within {I["DEFAULT_SETTINGS"]["duplicateWindowDays"]} days.\n')
    w('Verification dimensions and evidence class: COMMON.md §6.4–6.5 (the legal status, status group and evidence grade stay the case\'s own labels and are kept verbatim as `native`).\n')
    dbrules(w, 'im_cases')
    w('## 6. Update frequency and upkeep\n')
    w(f'{M["update"]["text"]} {M["update"]["ai_note"]}\n')
    upkeep_table(w, 'incident-map', ds)
    licence_cit(w, ds, 'incident-map', ds['name'])
    w(f'Note from the methodology: {M["licence_note"]}\n')
    w('## Known limitations and coverage\n')
    w(bullets(ds.get('limitations') or []))
    w(bullets([x[2:] for x in open(os.path.join(REPO, 'docs/architecture/RECORD-CONTRACT-STATUS.md')).read().splitlines() if x.startswith('- im_cases')]))
    changelog(w, ['im_cases', 'im_sources', 'im_timeline'])
    write(os.path.join(OUT, 'incident-map.md'), '\n'.join(L))
    t = dict_fields('incident-map')
    write_json('incident-map.json', {'profile': 'tabular-data-resource', 'name': 'incident-map', 'title': ds['name'], 'codebook_version': CODEBOOK_VERSION, 'generated': GENERATED, 'codebook': '../incident-map.md',
        'description': ds.get('description'), 'unit_of_observation': ds.get('record_unit'), 'id_format': 'IM- followed by 6 hexadecimal characters of a hash of the collector key (schema note; no database constraint)', 'api': '/v1/incidents', 'licenses': [dict(CC, scope=ds.get('licence_scope'))], 'citation_template': ds.get('citation'),
        'schema': {'primaryKey': 'id', 'fields': frictionless(t[0]['fields']) if t else []}, 'required': sorted(req), 'internal': I['INTERNAL_FIELDS'],
        'vocabularies': {k: vocab_json(v) for k, v in enums.items()}, 'status_groups': I['STATUS_GROUPS'], 'states': vocab_json(I['STATES']),
        'methodology': M, 'review_months': rm, 'database_rules': [{'name': c['conname'], 'check': c['def']} for c in cons('im_cases', 'c') if not c['def'].startswith('NOT NULL')]})

# ------------------------------------------------------------------ Algorithm Register
def algorithm_register():
    A = N['algorithms']; ds = DS['algorithm-register']
    L = []; w = L.append
    head(w, ds, 'algorithm-register', ds['name'], '`api/src/algorithms/constants.ts` (codes, labels, codebook), `api/src/algorithms/public-fields.ts`, `api/src/algorithms/public-coding.ts`, migrations 034, 037, 176, 180, 193, 205–209, 267 (`algo_systems`, `algo_sources`)', ' · entry id `AR-` + 10 hexadecimal characters')
    w('## 1. Purpose and scope\n')
    w(f'{ds.get("description")}\n\nCoverage, as the catalogue states it: {ds.get("coverage")}\n')
    w('Under the dividing rule this is a **database**: public-sector algorithms are part of "the record of how AI is governed".\n')
    w('### Inclusion criteria\n')
    w('The code holds no row-level inclusion test: an entry is included because a registered source lists it. What a source contributes is decided per source ("Kind of record", decided per source, never per row; `KINDS`):\n')
    w(table(['Kind (`kind`)', 'Label', 'Definition'], [(f'`{k}`', v['label'], v['definition']) for k, v in A['KINDS'].items()]))
    w('A source that is only listed, with no entry taken from it, has no kind of record. Rules (docs/ALGORITHM-REGISTER.md "Rules"): source text stays in its original language; nothing is translated or invented; empty means "not stated by the source"; a system that disappears from its source is kept and marked withdrawn with the date; the register shows what public bodies declare, not everything they use.\n')
    w(f'Description rule (verbatim, `DESCRIPTION_RULE`): {A["DESCRIPTION_RULE"]}\n')
    w('## 2. Unit of observation\n')
    w('One row is one system as described in **one source entry** (`algo_systems`). The same system listed by two sources is two rows, flagged as possibly the same system (`possible_duplicate_of`), never merged. The id is derived from the source and the entry\'s id in that source, so it stays the same from one monthly snapshot to the next.\n')
    w('## 3. Fields\n')
    w('Columns in the order of the export (`EXPORT_COLUMNS`). "Origin" is the codebook\'s own classification of each column: **source** (taken from the source), **mapped** (source wording mapped to a code), **derived** (our classification by written rule), **provenance**, **ours** (aipolicy\'s bookkeeping).\n')
    cbook = A['CODEBOOK']
    def meaning(label):
        parts = lambda s: [x.strip() for x in re.split(r'\s+/\s+|,\s+', s)]
        e = next((e for e in cbook if label in parts(e[0])), None) or next((e for e in cbook if any(label.startswith(p + ' ') or label.startswith(p + '(') for p in parts(e[0]))), None)
        return e
    enums = {'status': 'status', 'level': 'level', 'policy_area': 'policy_area', 'function': 'function', 'technology': 'technology', 'automation_level': 'automation_level',
             'public_body_type': 'public_body_type', 'developer_type': 'developer_type', 'impact_assessment': 'impact_assessment', 'personal_data': 'personal_data',
             'policy_area_basis': 'basis', 'function_basis': 'basis', 'technology_basis': 'basis', 'automation_basis': 'basis'}
    rows = []
    for name, _w in A['EXPORT_COLUMNS']:
        label = A['FIELD_LABELS'].get(name, name)
        e = meaning(label)
        cm = comment('algo_systems', name)
        m = (e[1] if e else '') + (f' (schema note: {cm})' if cm else '')
        rows.append((f'`{name}`', label, sqltype(col('algo_systems', name)) or 'computed', e[2] if e else '', 'see §3.1 `' + enums[name] + '`' if name in enums else ('see §1' if name == 'kind' else ''), m))
    w(table(['Column', 'Label', 'Type', 'Origin', 'Values', 'Meaning (from code)'], rows))
    w(f'Withheld codes (verbatim, `WITHHELD_RULE`): {A["WITHHELD_RULE"]}\n')
    w('### 3.1 Allowed values (`ENUMS`)\n')
    for k, v in A['ENUMS'].items():
        w(f'**`{k}`**: ' + '; '.join(f'`{c}` = {l}' for c, l in v.items()) + '\n')
    w('The database also accepts `extracted` and `ai_suggested` as basis values (constraint, migration 193); `ai_suggested` is reserved and not used while AI is off.\n')
    w('### 3.2 Dates\n')
    w('`start_date` (In use since) and `end_date` (Ended) are as stated by the source, as text; `start_year` is the first year found in `start_date`. `source_updated` is the source\'s own date for the entry; `retrieved_at` is when aipolicy retrieved it (UTC timestamp). `first_seen` / `last_seen` are monthly snapshot ids (e.g. `2026-11`); `withdrawn_at` is the date a monthly update no longer found the entry. Precision and basis of the source dates are not stored (record contract).\n')
    w('## 4. Status vocabulary\n')
    w('`status` (mapped from the source wording kept in `src_status`): ' + '; '.join(f'`{c}` = {l}' for c, l in A['ENUMS']['status'].items()) + '. Public listing: an entry is public unless hidden by a person (`hidden_at`, with a reason) — a withdrawn entry stays, marked withdrawn. Monthly change types: ' + '; '.join(f'`{c}` = {l}' for c, l in A['ENUMS']['change'].items()) + '.\n')
    w('## 5. Verification and approval\n')
    w('Entries are not approved one by one: the register reproduces what official sources publish, and every value shows its origin. A person can hide or unhide an entry (with a reason; logged) and confirm or correct one coded field of one entry (`algo_coding_confirmations`; basis becomes `human_confirmed` while the entry\'s content is unchanged). The source entry itself is never edited. No AI is used.\n')
    w('Verification dimensions: COMMON.md §6.4 (the per-value basis is kept as the native label).\n')
    dbrules(w, 'algo_systems')
    w('## 6. Update frequency and upkeep\n')
    w('A monthly refresh downloads each source that has an adapter again, compares by id, inserts new rows, records old and new value of every changed field, and marks rows the source no longer lists as withdrawn (kept). A source that fails, or returns fewer than half the rows held for it, keeps its rows untouched. Sources without an automatic download are carried forward as last retrieved (`refresh_mode`). Each refresh that touched a source records a snapshot (`2026-12`, `2026-12-r2`).\n')
    upkeep_table(w, 'algorithm-register', ds)
    licence_cit(w, ds, 'algorithm-register', ds['name'])
    w('## Known limitations and coverage\n')
    w(bullets(ds.get('limitations') or []))
    changelog(w, ['algo_systems', 'algo_sources'])
    write(os.path.join(OUT, 'algorithm-register.md'), '\n'.join(L))
    t = dict_fields('algorithm-register')
    write_json('algorithm-register.json', {'profile': 'tabular-data-resource', 'name': 'algorithm-register', 'title': ds['name'], 'codebook_version': CODEBOOK_VERSION, 'generated': GENERATED, 'codebook': '../algorithm-register.md',
        'description': ds.get('description'), 'unit_of_observation': ds.get('record_unit'), 'id_format': 'AR- followed by 10 hexadecimal characters of sha256(source_id, source_record_id) (schema note; no database constraint)', 'api': '/v1/algorithms', 'licenses': [dict(CC, scope=ds.get('licence_scope'))], 'citation_template': ds.get('citation'),
        'schema': {'primaryKey': 'id', 'fields': frictionless(t[0]['fields']) if t else []}, 'codebook_entries': [{'column': a, 'meaning': b, 'origin': c} for a, b, c in cbook],
        'kinds': A['KINDS'], 'vocabularies': A['ENUMS'], 'description_rule': A['DESCRIPTION_RULE'], 'withheld_rule': A['WITHHELD_RULE'], 'limitations': ds.get('limitations')})

# ------------------------------------------------------------------ Law & Standards
def law_and_standards():
    X = N['intel']; ds = DS['law-and-standards']
    L = []; w = L.append
    head(w, ds, 'law-and-standards', ds['name'], '`api/src/intel/taxonomy.ts` (kinds, subtypes, statuses, sectors, themes, grades), `api/src/intel/export-workbook.ts` (column definitions, "also the data dictionary"), `api/src/intel/public-fields.ts`, `api/src/intel/stats.ts`, `api/prompts/intel-extractor.md`, migrations 017–020, 028–029, 190, 355 (`intel_records`, `intel_institutions`, `intel_evidence`)', ' · record id: UUID, public key `public_key`')
    w('## 1. Purpose and scope\n')
    w(f'{ds.get("description")}\n\nCoverage, as the catalogue states it: {ds.get("coverage")}\n')
    w('Under the dividing rule this is the **database of record for every legal or official governance instrument** (laws, regulations, strategies, guidance, standards, export controls and chip measures, agreements, institutions). Observatories show such instruments only as views that link back here (e.g. the Geopolitics observatory\'s threshold and export-control trackers).\n')
    w('### Inclusion criteria (from code)\n')
    w(bullets([
        'A document passes a pre-filter without AI: it must contain AI terms of one of the languages in `taxonomy.ts` `LANGUAGES` (short tokens such as AI, KI, IA only as whole words).',
        'The extraction step classifies it (`api/prompts/intel-extractor.md`): `relevant` and `relevance` (0–1: "is it about AI governance?") and `ai_relation` (`ai_specific`, `ai_provisions`, `indirect`; the code does not define these three codes — GAPS.md #6).',
        'Every factual field needs a verbatim quote found in the document; values that fail the code checks are removed and listed for the reviewer (docs/INTELLIGENCE-HUB.md §5).',
        'A proposal becomes a record only when a person approves it in the verification queue (automatic publication is off; see §5).',
        'Secondary sources of grade E are used only to find developments, never to establish legal status (`GRADES.E`).',
    ]))
    w('## 2. Unit of observation\n')
    w('One **record** = one instrument, document or event of one of eight classes (`kind`), in one jurisdiction (`country`; empty = international). A separate table holds **institutions** (`intel_institutions`). Every value can carry evidence (`intel_evidence`: field, claim, verbatim quote, address, grade, quote found automatically, human verified).\n')
    w('## 3. Fields\n')
    w('Columns of the public workbook and CSV (`RECORD_COLS`; descriptions verbatim from code):\n')
    w(table(['Column', 'Meaning (verbatim)', 'Public'], [(f'`{c["key"]}`', c['desc'], 'no (internal)' if c.get('internal') else 'yes') for c in X['RECORD_COLS']]))
    w('Further record fields held in the database and served by the API (labels from `intel/public-fields.ts`):\n')
    spec = next((s for s in N['fieldSpecs'] if s['dataset'] == 'law-and-standards' and s['table'] == 'records'), None)
    shown = {c['key'] for c in X['RECORD_COLS']}
    if spec:
        rows = []
        for f in spec['fields']:
            if f['name'] in shown:
                continue
            c = col('intel_records', f['name'])
            sub = f.get('subset', {}).get('label') if f.get('subset') else ''
            rows.append((f'`{f["name"]}`', f['label'], sqltype(c) or '', (f'applies to records {sub}' if sub else '') + ((' — schema note: ' + comment('intel_records', f['name'])) if comment('intel_records', f['name']) else '')))
        w(table(['Field', 'Label', 'Type', 'Notes'], rows))
    w('Every factual field the extraction fills (status, every date, binding, institution, scope, regulated entities, obligations, transparency, human oversight, data governance, accountability, rights, penalties, risk classification, objectives, budget, speaker, positions, each yes/no flag) needs an evidence entry with a quote copied character for character from the document (`api/prompts/intel-extractor.md`); values that fail are removed. What each fact text must contain is not defined beyond its label (GAPS.md #7); when a summary counts as `analysis_origin = mixed` is not defined (GAPS.md #8). `position_type` (discussions) says whose position it is: `official_government`, `regulator`, `parliamentary`, `political` (parties, individual politicians), `stakeholder`, `media`, `academic` (same prompt). `title_machine_translated` flags an English title translated by machine.\n')
    w('The nine framework flags (`f_risk_based` … `f_sandbox`) take `yes`, `no` or `unknown`; `unknown` is the column default when nobody has assessed the flag, never a coder\'s answer.\n')
    w('Institutions (`INSTITUTION_COLS`, verbatim):\n')
    w(table(['Column', 'Meaning (verbatim)'], [(f'`{c["key"]}`', c['desc']) for c in X['INSTITUTION_COLS'] if not c.get('internal')]))
    w('### 3.1 Record classes and types (`kind`, `subtype`)\n')
    w(table(['Kind', 'Subtypes (code = label)'], [(f'`{k}`', '; '.join(f'`{c}` = {l}' for c, l in X['SUBTYPES'][k].items())) for k in X['KINDS']]))
    w('### 3.2 Status vocabularies (by kind)\n')
    w('Legal instruments (`LEGAL_STATUSES`; adoption ≠ entry into force ≠ full applicability):\n')
    w(table(['Order', 'Code', 'Label', 'Group', 'Definition'], [(v['order'], f'`{k}`', v['label'], v['group'], v['definition']) for k, v in X['LEGAL_STATUSES'].items()]))
    for name, key in [('Policy and research records', 'POLICY_STATUSES'), ('Consultations', 'CONSULTATION_STATUSES'), ('Enforcement and court records', 'CASE_STATUSES'), ('Agreements', 'AGREEMENT_STATUSES')]:
        w(f'{name}: ' + '; '.join(f'`{c}` = {l}' for c, l in X[key].items()) + '.\n')
    w('Discussion records have no status vocabulary.\n')
    w('### 3.3 Sectors, themes, institution types, evidence grades\n')
    w('Sectors: ' + '; '.join(f'`{c}` = {l}' for c, l in X['SECTORS']) + '.\n')
    w(table(['Theme', 'Label', 'Definition'], [(f'`{c}`', l, d) for c, l, d in X['THEMES']]))
    w('Institution types: ' + '; '.join(f'`{c}` = {l}' for c, l in X['INSTITUTION_TYPES'].items()) + '.\n')
    w(table(['Evidence grade', 'Label', 'Definition'], [(f'`{k}`', v['label'], v['definition']) for k, v in X['GRADES'].items()]))
    w('The grade is the authority of the best source, "not the same as factual certainty" (`gradeOf`). Extraction confidence (`confidence`: high, medium, low) is not a verification result.\n')
    w('Verification outcome (`verification_outcome`; labels from `export-workbook.ts` `OUTCOMES`): `verified_primary` = Verified against a primary official source; `verified_multiple` = Verified against several independent sources; `partially_verified` = Partially verified (some fields unresolved); `secondary_only` = Secondary sources only; `access_blocked` = Source could not be accessed; `broken_link` = Broken link; `contradicted` = Contradicted by a source; `outdated` = Outdated; `unable_to_verify` = Unable to verify; `not_applicable` = Not applicable; empty = not yet verified.\n')
    w('### 3.4 Dates\n')
    w('`announced_on`, `introduced_on`, `adopted_on`, `published_on`, `in_force_on`, `applicable_on`, `enforcement_on`, `ends_on` are partial dates "as precise as the evidence allows" (`YYYY`, `YYYY-MM`, `YYYY-MM-DD`; schema note in migration 017). Each lifecycle date is expected only for records at the stage it belongs to (completeness rule, `intel/public-fields.ts`). A date value needs a quote that states the date (extraction checks). Precision is the length; the basis is the evidence row of the field (`intel_evidence.field`), not a column.\n')
    w('## 4. Status vocabulary (workflow)\n')
    w('Record states (`intel_records.state`, constraint): `discovered` → `retrieved` → `processing` → `classified` → `awaiting_verification` → `verified` → `published`, or `rejected`, `archived`. Only `published` records that are not deleted or merged are public. `verification` = `human` or `automatic` (automatic publication is off by default).\n')
    w('## 5. Verification and approval\n')
    w('In the admin verification queue each proposal shows the source text with the quotes beside the proposed values, the reasons it needs review and the values removed. A person approves (optionally editing), approves without publishing, rejects with a reason, sends back, or links it to an existing record. New legal instruments, status changes, legal dates and anything uncertain always go to a person. Every change writes a version (`intel_record_versions`). (docs/INTELLIGENCE-HUB.md §6.)\n')
    w('The records of the November 2026 research snapshot were bulk-published and show the human-review dimension "bulk-published, not individually reviewed" until an editor reviews them against the primary source (`law_reviews`; docs/VERIFICATION-DIMENSIONS.md).\n')
    dbrules(w, 'intel_records')
    w('## 6. Update frequency and upkeep\n')
    w(f'Update policy (catalogue): {ds.get("update_policy")}\n')
    upkeep_table(w, 'law-and-standards', ds)
    lt = TARGET['law-and-standards']
    w('Law & Standards proposals are gated with the same rule as the other targets, but the target does not "fail closed" (`failClosed` = ' + str(lt.get('failClosed')).lower() + '). Reason recorded in the Target Registry: "' + (lt.get('failClosedNote') or '') + '"\n')
    licence_cit(w, ds, 'law-and-standards', ds['name'])
    w('## Known limitations and coverage\n')
    w(bullets(ds.get('limitations') or []))
    w(bullets([x[2:] for x in open(os.path.join(REPO, 'docs/architecture/RECORD-CONTRACT-STATUS.md')).read().splitlines() if x.startswith('- intel_records')]))
    changelog(w, ['intel_records', 'intel_institutions', 'intel_evidence'])
    write(os.path.join(OUT, 'law-and-standards.md'), '\n'.join(L))
    t = dict_fields('law-and-standards')
    write_json('law-and-standards.json', {'profile': 'data-package', 'name': 'law-and-standards', 'title': ds['name'], 'codebook_version': CODEBOOK_VERSION, 'generated': GENERATED, 'codebook': '../law-and-standards.md',
        'description': ds.get('description'), 'coverage': ds.get('coverage'), 'api': '/v1/intel', 'licenses': [dict(CC, scope=ds.get('licence_scope'))], 'citation_template': ds.get('citation'),
        'resources': [{'name': x['name'], 'title': x['label'], 'schema': {'fields': frictionless(x['fields'])}} for x in t],
        'vocabularies': {'kind': X['KINDS'], 'subtype': X['SUBTYPES'], 'legal_status': X['LEGAL_STATUSES'], 'policy_status': X['POLICY_STATUSES'], 'consultation_status': X['CONSULTATION_STATUSES'],
                         'case_status': X['CASE_STATUSES'], 'agreement_status': X['AGREEMENT_STATUSES'], 'sector': X['SECTORS'], 'theme': X['THEMES'], 'institution_type': X['INSTITUTION_TYPES'], 'evidence_grade': X['GRADES'],
                         'ai_relation': ['ai_specific', 'ai_provisions', 'indirect']},
        'record_columns': X['RECORD_COLS'], 'institution_columns': X['INSTITUTION_COLS'], 'indicator_rules': X['STATS_METHODOLOGY'].get('indicators'), 'limitations': ds.get('limitations')})

# ------------------------------------------------------------------ Governance Implementation
def governance():
    G = N['gov']; ds = DS['governance-implementation']
    L = []; w = L.append
    head(w, ds, 'governance-implementation', ds['name'], '`api/src/modules/datasets/governance-implementation/codebook.ts` (indicator seed, layers, value statuses), `derive.ts`, `export.ts`, `public-fields.ts`, migrations 145, 146, 257 (`gov_indicators`, `gov_observations`)')
    w('## 1. Purpose and scope\n')
    w(f'{ds.get("description")}\n\nCoverage, as the catalogue states it: {ds.get("coverage")}\n')
    w('Rules of the codebook file (verbatim code comment):\n')
    w('```text\n' + header_comment(os.path.join(REPO, 'api/src/modules/datasets/governance-implementation/codebook.ts')) + '\n```\n')
    w('Inclusion: an indicator is observed only once a researcher has approved its definition (`gov_indicators.status = approved`); no value of a draft indicator is ever public. A value is recorded only with its source and the evidence its coding rules require (constraint `gov_obs_value_with_source_and_evidence`).\n')
    w('## 2. Unit of observation\n')
    w('One **observation** = one indicator × one jurisdiction × one period (`gov_observations`; `period` is the calendar year the observation describes, `as_of` the date the status was last confirmed in a source). The **codebook** (`gov_indicators`) is the second table: one row per indicator, versioned. Never a composite score, an index or a ranking (constraint `gov_indicator_not_composite` refuses those words in an indicator\'s name or unit).\n')
    w('## 3. Fields of an observation (`gov_observations`)\n')
    rows = [(f'`{c["column_name"]}`', sqltype(c), comment('gov_observations', c['column_name']) or '') for c in cols('gov_observations')]
    w(table(['Column', 'Type', 'Schema note'], rows))
    w('Public columns of the observations download: ' + ', '.join(f'`{f["name"]}`' for t in dict_fields('governance-implementation', 'observations') for f in t['fields']) + '.\n')
    w('### 3.1 Value status (`value_status`)\n')
    w(table(['Code', 'Label', 'Definition'], vocab_rows(G['VALUE_STATUSES'])))
    w('None of the missing-data states is shown as 0 or "no". A "no" is a value like any other and needs an official source that states it.\n')
    w('### 3.2 Layers\n')
    w(table(['Code', 'Label', 'Definition'], vocab_rows(G['LAYERS'])))
    w('### 3.3 Dates\n')
    w('`period` (`YYYY`, `YYYY-MM` or `YYYY-MM-DD`; the codebook defines it as the calendar year described), `as_of` and `searched_on` (full dates `YYYY-MM-DD`), `value_date` (partial date) are text; patterns are enforced by the database (§5).\n')
    w('## 4. The indicator codebook (`gov_indicators`)\n')
    w('Each indicator has: id (`GOV-XXX-00`), dimension, layer, name, concept, operational definition, unit, value type (' + ', '.join(G['VALUE_TYPES']) + '), allowed values, source description, coding rules, evidence requirements, missing-data treatment, update frequency (' + ', '.join(G['UPDATE_FREQUENCIES']) + '), limitations, an optional derivation rule, version and status (draft, approved, withdrawn). '
      'The table below is the **seed** in `codebook.ts` (origin `seed:brief-2026-11-18`); researchers may edit any field (a change makes a new version) and the live definitions are served with the data (`/v1/governance-implementation`, codebook download). The full text of every definition is in the JSON dictionary. The live definitions may differ from the seed (GAPS.md #11).\n')
    w(table(['Id', 'Dimension', 'Layer', 'Name', 'Unit', 'Value type', 'Allowed values', 'Derivation'], [
        (i['id'], i['dimension'], i['layer'], i['name'], i['unit'], i['value_type'], ', '.join(v['code'] for v in i['allowed_values']), i.get('derivation') or '') for i in G['CODEBOOK']]))
    w('## 5. Verification and approval\n')
    w('An indicator becomes usable only when approved by a person (or by a recorded owner decision) with a methodology reference; an observation becomes public only when confirmed (`review_state = confirmed`) by a person or a recorded owner decision. A derivation (`origin = derived:<rule>`) only **proposes** a value from the platform\'s own published data; it never proposes "no" or a missing-data state, and a person confirms each proposal. '
      'The initial collection (41 indicators, 79 observations) was published on 24 Nov 2026 by the owner\'s decision after an independent source check; 53 items were held for a person.\n')
    dbrules(w, 'gov_observations')
    dbrules(w, 'gov_indicators')
    w('## 6. Update frequency and upkeep\n')
    upkeep_table(w, 'governance-implementation', ds)
    licence_cit(w, ds, 'governance-implementation', ds['name'])
    w('## Known limitations and coverage\n')
    w(bullets((ds.get('limitations') or []) + ['Each indicator states its own limitations (codebook field `limitations`).', 'The Law & Standards Database is not complete; a missing instrument leaves an observation "not collected" (seed limitations).']))
    changelog(w, ['gov_indicators', 'gov_observations'])
    write(os.path.join(OUT, 'governance-implementation.md'), '\n'.join(L))
    t = dict_fields('governance-implementation')
    write_json('governance-implementation.json', {'profile': 'data-package', 'name': 'governance-implementation', 'title': ds['name'], 'codebook_version': CODEBOOK_VERSION, 'generated': GENERATED, 'codebook': '../governance-implementation.md',
        'description': ds.get('description'), 'api': '/v1/governance-implementation', 'licenses': [dict(CC, scope=ds.get('licence_scope'))], 'citation_template': ds.get('citation'),
        'resources': [{'name': x['name'], 'title': x['label'], 'schema': {'fields': frictionless(x['fields'])}} for x in t],
        'value_statuses': vocab_json(G['VALUE_STATUSES']), 'layers': vocab_json(G['LAYERS']), 'indicator_seed': G['CODEBOOK'],
        'database_rules': [{'table': tb, 'name': c['conname'], 'check': c['def']} for tb in ('gov_observations', 'gov_indicators') for c in cons(tb, 'c') if not c['def'].startswith('NOT NULL')]})

# ------------------------------------------------------------------ AI Law Provision Matrix
def provision_matrix():
    P = N['lpm']; tg = TARGET['law-provision-matrix']
    L = []; w = L.append
    w('# AI Law Provision Matrix — codebook of the data\n')
    w(f'**Codebook version {CODEBOOK_VERSION}** (data codebook) · written {GENERATED} from the code · targets `law-provision-matrix` and `law-thresholds` (matrix kind, no separate catalogue row: the matrix attaches to Law & Standards records) · public API `/v1/law-provisions` · coding codebook **version {P["CODEBOOKS"][-1]["version"]}** (current).\n')
    w('Machine-readable: [`json/law-provision-matrix.json`](json/law-provision-matrix.json). Sources of truth: `api/src/modules/datasets/law-provisions/codebook.ts` (the coding codebook v1–v3), migrations 341, 342, 355, 359 (`lpm_laws`, `lpm_cells`, `lpm_threshold_values`), docs/LAW-PROVISION-MATRIX.md. This document summarises the coding codebook and links to it; it does not repeat the provision definitions.\n')
    w('## 1. Purpose and scope\n')
    w('Major AI laws are read clause by clause against one list of 31 questions (the coding codebook). Each answer (a **cell**) gives the value, the article, the exact words of the official text, the address and the coding date. The matrix attaches to Law & Standards records and never repeats a law record: title, status, dates and the official address are read live from Law & Standards. It is information, not legal advice; every page, API answer and CSV says so, with the coding date.\n')
    w('Scope rules of the coding codebook (verbatim, version notes): ' + P['CODEBOOKS'][-1]['notes'] + '\n')
    w('A law is coded only from its official text; if the text cannot be retrieved, the law is not coded (never from a summary).\n')
    w('## 2. Unit of observation\n')
    w('One **cell** = one law × one provision (`lpm_cells`, unique per law and provision). A **law** (`lpm_laws`) is one coded instrument, linked one-to-one to its Law & Standards record (`record_id`). A **threshold value** (`lpm_threshold_values`) is one numeric threshold of the provision `systemic_risk_threshold`; a law with several thresholds keeps them as values of its one threshold provision.\n')
    w('## 3. The coding codebook (summary; full text in `codebook.ts`)\n')
    w(table(['Version', 'Released', 'What changed'], [(c['version'], c['released_on'], c['notes']) for c in P['CODEBOOKS']]))
    w('A released codebook version is never edited: a change of meaning is a new version, and cells coded under the old one keep its number (`lpm_cells.codebook_version`). General rules added in version 3 (verbatim):\n')
    w(bullets(P['RULES_V3']))
    w('Themes: ' + '; '.join(f'`{t["key"]}` = {t["label"]}' for t in P['THEMES']) + '.\n')
    cur = P['CODEBOOKS'][-1]['provisions']
    w(table(['Provision key', 'Theme', 'Label', 'Structured values recorded', 'Not applicable only if absent'], [(f'`{p["key"]}`', p['theme'], p['label'], ', '.join(f'{s["key"]} ({s["kind"]})' for s in p.get('structured', [])), p.get('depends_on') or '') for p in cur]))
    w('### 3.1 Cell values (`value`)\n')
    w(table(['Code', 'Label', 'Definition'], [(f'`{v["key"]}`', v['label'], v['definition']) for v in P['VALUES']]))
    w('"Not found" is always a statement about the text that was read on the coding date, never about the law in practice.\n')
    w('## 4. Fields\n')
    for tbl in ('lpm_laws', 'lpm_cells', 'lpm_threshold_values'):
        w(f'**`{tbl}`**\n')
        w(table(['Column', 'Type', 'Schema note'], [(f'`{c["column_name"]}`', sqltype(c), comment(tbl, c['column_name']) or '') for c in cols(tbl)]))
    w(f'Quotations are at most {P["QUOTE_MAX"]} characters ("enough to support the cell, within the terms of the official source"); a quotation in another language than English carries a working translation (`quote_translation`).\n')
    w('Threshold units (`unit`): `training_operations`, `operations_per_second`, `business_users`, `revenue`, `other`. Threshold status (`status`): `in_force`, `applies_from`, `adopted`, `announced`, `guidance`, `revoked`, `rescinded` — each only with the words of a source that states it (`status_quote`, `status_url`). `value_log10` places every threshold on one power-of-ten scale (10^25 → 25); thresholds in different units are never compared.\n')
    w('### 4.1 Dates\n')
    w('`coded_on` (date, full) is the coding date shown on every cell. Threshold `event_date` and `effective_date` are partial dates (pattern enforced); `date_basis` is free text (record contract D2: date bases are not yet one vocabulary).\n')
    w('## 5. Status vocabulary\n')
    w('Cells: `candidate`, `published`, `rejected`, `unpublished` (a reason is required to reject or unpublish). A cell flagged `recheck` stays public, marked "under re-check", until a person confirms or corrects it. Threshold values use the same publication rule.\n')
    w('## 6. Verification and approval\n')
    w('First coding by an AI model (Claude Fable 5.2, owner\'s choice of 1 Dec 2026) in two passes (`second_pass`: agree / changed); a program checks that each quotation sits inside the article it cites; an independent run of the same model coded all cells again from the official texts. Nothing is public without an approval recorded in the database.\n')
    w(table(['Approval basis', 'Meaning'], [
        ('`person_review`', 'A person read the cell against the official text and approved it in the admin (every update and re-check after the first release).'),
        ('`first_release_ai_checked`', 'First release only: approved under the account "aipolicy first release — AI-checked" because the independent check confirmed the cell (same value, quotation passes the program check). Disputed cells stay for a person.'),
        ('`owner_decision_batch`', 'A recorded owner decision covering a batch.'),
        ('`migration_carry_over`', 'Carried over by a migration with its recorded decision (threshold values moved by migration 355).'),
    ]))
    dbrules(w, 'lpm_cells')
    dbrules(w, 'lpm_threshold_values')
    w('## 7. Update frequency and upkeep\n')
    w(table(['Target Registry', 'Value'], [('law-provision-matrix', f'step `{tg["collector"]["step"]}`, {tg["defaultFrequency"]}, gated, minimum precision {tg["minPrecision"]}'),
                                           ('law-thresholds', f'collector jobs `{", ".join(TARGET["law-thresholds"]["collector"]["jobTypes"])}`, {TARGET["law-thresholds"]["defaultFrequency"]}, gated')]))
    w(f'A change of a coded law\'s Law & Standards record flags the cells concerned for re-check automatically (triggers `lpm_record_changed`, `lpm_relationship_added`). A published cell older than {P["STALE_AFTER_DAYS"]} days is listed as "routine re-check due" (nothing changes by itself). Expected monthly load for nine laws: about 3–4 hours of a reviewer\'s time (docs/LAW-PROVISION-MATRIX.md §6).\n')
    w('## 8. Licence\n')
    w('aipolicy\'s coding (values, structured fields, notes, codebook) is CC BY 4.0. Quotations of official texts are short on purpose and stay under the terms of the official source (COMMON.md §8).\n')
    w('## 9. Known limitations and coverage\n')
    w(bullets(['Coded from the official text of each instrument only; implementing decrees, guidance and other laws of the same jurisdiction are outside the cell unless the note says otherwise.',
               'One codebook version per cell: `UNIQUE (law_id, provision_key)` blocks cells of two codebook versions from coexisting for the same law (INFRA-REVIEW D7).',
               '`lpm_cells` has no retrieval time and no text hash: a quotation cannot be re-proved word for word from the database alone (record contract rule 3, D3).']))
    w('## 10. Citation\n')
    w(f'No catalogue citation template exists for the matrix (it has no `ds_datasets` row). Cite the coding date and the codebook version with the cell. Cite this document as: aipolicy (2026). AI Law Provision Matrix — codebook of the data, version {CODEBOOK_VERSION}. docs/codebooks/law-provision-matrix.md.\n')
    changelog(w, ['lpm_laws', 'lpm_cells', 'lpm_threshold_values', 'lpm_provisions'])
    write(os.path.join(OUT, 'law-provision-matrix.md'), '\n'.join(L))
    tbl = lambda t: [{'name': c['column_name'], 'type': sqltype(c), 'description': comment(t, c['column_name'])} for c in cols(t)]
    write_json('law-provision-matrix.json', {'profile': 'data-package', 'name': 'law-provision-matrix', 'title': 'AI Law Provision Matrix', 'codebook_version': CODEBOOK_VERSION, 'generated': GENERATED, 'codebook': '../law-provision-matrix.md',
        'api': '/v1/law-provisions', 'coding_codebook': {'source': 'api/src/modules/datasets/law-provisions/codebook.ts', 'versions': [{k: c[k] for k in ('version', 'title', 'released_on', 'notes')} for c in P['CODEBOOKS']],
        'current_provisions': [{k: p.get(k) for k in ('key', 'theme', 'label', 'question', 'structured', 'depends_on')} for p in cur], 'rules_v3': P['RULES_V3'], 'themes': P['THEMES'], 'values': P['VALUES']},
        'licenses': [dict(CC, scope='aipolicy coding; quotations under the official source\'s terms')], 'quote_max': P['QUOTE_MAX'], 'stale_after_days': P['STALE_AFTER_DAYS'],
        'resources': [{'name': t, 'fields': tbl(t)} for t in ('lpm_laws', 'lpm_cells', 'lpm_threshold_values')],
        'database_rules': [{'table': t, 'name': c['conname'], 'check': c['def']} for t in ('lpm_cells', 'lpm_threshold_values', 'lpm_laws') for c in cons(t, 'c') if not c['def'].startswith('NOT NULL')]})

# ------------------------------------------------------------------ Bias Registry (published aggregates)
def bias_registry():
    ds = DS['bias-registry']; R = N['registryAggregates']
    L = []; w = L.append
    head(w, ds, 'bias-registry', ds['name'], '`api/instrument/report-instrument.json` (the report instrument), `api/docs/RESEARCH-DATA.md` (its research data dictionary, generated by `npm run codebook`), `api/src/routes/registry.ts` `aggregateFields`', ' · aggregate statistics only')
    w('## 1. Purpose and scope\n')
    w('The Bias Registry collects reports from people about unfair automated treatment. **Intake is not open**: it is built but hidden from public pages until it can operate (CLAUDE.md content rule 1; owner decision of 1 Dec 2026). This codebook documents what would be published — aggregate tables only — and points to the instrument\'s own dictionary. Individual reports are never published, under any licence.\n')
    w(f'Catalogue description (DRAFT context): {ds.get("description")}\n')
    w('## 2. Unit of observation\n')
    w('Source unit: one anonymous self-report (instrument items, codes and consents: `api/docs/RESEARCH-DATA.md`). Published unit: a **count or share of reports** by one answer, one month or one rights question. Respondents are self-selected: the data describe reported experiences, not prevalence.\n')
    w('## 3. Fields of the published aggregate tables\n')
    for name, t in R.items():
        w(f'**`{name}`** — {t["label"]}\n')
        w(table(['Field', 'Label', 'Type', 'Meaning (from code)', 'Values'], [(f'`{f["name"]}`', f['label'], f['type'] + (f' ({f["format"]})' if f.get('format') else ''), f.get('description') or '', ', '.join(f'`{v["code"]}` = {v["label"]}' for v in f.get('values') or [])) for f in t['fields']]))
    w('Cells based on fewer than the minimum number of reports (10 in the dictionary served by the API) are left empty.\n')
    w('## 4. Verification and approval\n')
    w(f'The catalogue states: "{ds.get("description")}" and "{(ds.get("limitations") or [""])[0].replace("{k}", "the minimum number of")}" The export protections of the research data (k-anonymity, month-level dates, no free text, consent scopes) are in the instrument dictionary. No figure is published while intake is closed.\n')
    w('## 5. Update frequency\n')
    upkeep_table(w, 'bias-registry', ds)
    licence_cit(w, ds, 'bias-registry', ds['name'])
    w('## Known limitations\n')
    w(bullets([x.replace('{k}', 'the minimum number of') for x in (ds.get('limitations') or [])] + ['Reports are self-selected and describe reported experiences, not prevalence; do not compute population rates (api/docs/RESEARCH-DATA.md).']))
    w('## Version and changelog\n')
    w(table(['Version', 'Date', 'Change'], [(CODEBOOK_VERSION, GENERATED, 'First published codebook of the aggregate tables.')]))
    write(os.path.join(OUT, 'bias-registry.md'), '\n'.join(L))
    write_json('bias-registry.json', {'profile': 'data-package', 'name': 'bias-registry', 'title': ds['name'], 'codebook_version': CODEBOOK_VERSION, 'generated': GENERATED, 'codebook': '../bias-registry.md',
        'intake_open': False, 'aggregate_only': True, 'instrument_dictionary': 'api/docs/RESEARCH-DATA.md', 'licenses': [dict(CC, scope=ds.get('licence_scope'))],
        'resources': [{'name': k, 'title': v['label'], 'schema': {'fields': frictionless(v['fields'])}} for k, v in R.items()]})

def run():
    incident_map(); algorithm_register(); law_and_standards(); governance(); provision_matrix(); bias_registry()
    return ['incident-map', 'algorithm-register', 'law-and-standards', 'governance-implementation', 'law-provision-matrix', 'bias-registry']

if __name__ == '__main__':
    print(run())
