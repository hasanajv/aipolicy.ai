"""Codebooks for the 17 record datasets on the shared observatory scaffold."""
import re, os
from lib import *

DEFDIR = os.path.join(REPO, 'api', 'src', 'modules', 'datasets')
DEF_FILE = {
    'evaluations': 'evaluations', 'accountability': 'accountability', 'enforcement': 'enforcement', 'impact-assessments': 'impact-assessments',
    'standards-implementation': 'standards-implementation', 'ai-models': 'ai-models', 'research-publications': 'research-publications',
    'observatory-developments': 'observatory-developments', 'safety-commitments': 'safety-commitments', 'safety-frameworks': 'safety-frameworks',
    'strategic-measures': 'strategic-measures', 'ai-risk-register': 'ai-risk', 'ai-security-incidents': 'ai-risk', 'ai-risk-assessments': 'ai-risk',
    'socioeconomic-evidence': 'socioeconomic', 'socioeconomic-indicators': 'socioeconomic', 'public-opinion-ai': 'socioeconomic',
}
CONTRACT = open(os.path.join(REPO, 'docs', 'architecture', 'RECORD-CONTRACT-STATUS.md'), encoding='utf8').read()

GAP_NOTES = {
    ('ai-models', 'status_as_of'): 'The code does not define which status this date confirms (GAPS.md #1).',
    ('socioeconomic-evidence', 'date_key'): 'No rule sets this date for evidence records (GAPS.md #2).',
    ('research-publications', 'language'): 'Format (code or name) not defined in code (GAPS.md #3).',
    ('evaluations', 'report_language'): 'Format (code or name) not defined in code (GAPS.md #3).',
    ('impact-assessments', 'document_language'): 'Format (code or name) not defined in code (GAPS.md #3).',
    ('accountability', 'guidance_language'): 'Format (code or name) not defined in code (GAPS.md #3).',
    ('safety-commitments', 'selection_basis'): 'No schema note in its migration (GAPS.md #4).',
    ('safety-frameworks', 'selection_basis'): 'No schema note in its migration (GAPS.md #4).',
    ('strategic-measures', 'selection_basis'): 'No schema note in its migration (GAPS.md #4).',
    ('strategic-measures', 'status'): '`revoked` and `rescinded` are not distinguished by a definition (GAPS.md #5).',
}
DATASET_NOTES = {
    'strategic-measures': 'Since migration `355_governance_instruments_to_law_and_standards.sql` (the dividing rule, 1 Dec 2026), this dataset holds **public AI investments only**: the database refuses any other track (constraint trigger `ogm_investments_only`). Compute thresholds in law moved to the AI Law Provision Matrix (`lpm_threshold_values`) and export controls and chip measures to Law & Standards records (subtypes `export_control`, `chip_policy`); the moved items were archived here, never deleted (`state_reason` says where they went; copies in `ogm_measures_backup_355`, moves listed in `lsg_moves`). The definition file below still describes the three original tracks and keeps their fields and codes, which now apply only to archived items.',
    'observatory-developments': 'This dataset is the generic dated "development" of every observatory (its `observatory` field says which); despite its name it is a record type, not an observatory codebook. The observatories\' own codebooks are the `observatory-<key>.md` files.',
}

# Gaps found while writing (meaning not determinable from code). Filled by hand after review of the generated tables.
GAPS = {}   # dataset -> [(field, why)]

KIND_TYPE = {'text': ('string', None), 'longtext': ('string', None), 'enum': ('string', None), 'url': ('string', 'uri'), 'entity': ('string', None),
             'country': ('string', 'country-code'), 'countries': ('array', None), 'list': ('array', None), 'date': ('string', 'partial-date'),
             'number': ('number', None), 'currency': ('string', 'currency-code')}
KIND_WORDS = {'text': 'text', 'longtext': 'long text', 'enum': 'code (one value)', 'url': 'web address', 'entity': 'entity id', 'country': 'country code',
              'countries': 'list of country codes', 'list': 'list of text values', 'date': 'partial date', 'number': 'number', 'currency': 'currency code'}

def required_rule(def_file, field):
    src = open(def_file, encoding='utf8').read()
    m = re.search(r"\{ name: '" + re.escape(field) + r"'.*", src)
    if not m:
        return None
    line = m.group(0)
    k = line.find('required: (r) =>')
    if k < 0:
        k = line.find('required: (r)=>')
    if k < 0:
        return None
    rest = line[k + len('required: '):]
    end = len(rest)
    for stop in [', help:', ', max:', ', visibility:', ', filter:', ', public:', ', export', ', quoteLimit', ' },', ' }']:
        j = rest.find(stop)
        if 0 <= j < end:
            end = j
    return rest[:end].strip().rstrip(',')

def consts_in(rule):
    out = []
    for name in sorted(set(re.findall(r'\b([A-Z][A-Z_]{2,})\b', rule or ''))):
        v = find_vocab(name)
        if isinstance(v, list):
            out.append(f'{name} = [{", ".join(v)}]')
        elif isinstance(v, dict):
            out.append(f'{name} = codes of the vocabulary {name}: {", ".join(v.keys())}')
    return out

INITIAL = {
    'impact-assessments': (192, 81), 'enforcement': (76, 57), 'accountability': (30, 3), 'standards-implementation': (40, 1), 'evaluations': (14, 2),
}

def field_meaning(d, f, table_name):
    parts = []
    if f.get('help'):
        parts.append(f['help'])
    c = comment('obs_records' if f['table'] == 'common' else table_name, f['name'])
    if c and c.lower() not in ('optional', 'internal'):
        parts.append(f'(schema note: {c})')
    vis = f.get('visibility')
    if isinstance(vis, dict) and 'label' in vis:
        parts.append(f'Applies to records {vis["label"]}.')
    if isinstance(vis, dict) and 'with' in vis:
        parts.append(f'Shown together with `{vis["with"]}`.')
    if f.get('kind') == 'entity' and f.get('entity'):
        e = f['entity']
        parts.append(f'Link to the aipolicy entity register (role `{e["role"]}`, entity types {", ".join(e["types"])}); the name as the source gives it is in `{e["nameField"]}`.')
    if f.get('quoteLimit'):
        q = f['quoteLimit']
        parts.append(f'Quoted text: at most {q["max"]} characters when the licence of the source in `{q["source"]}` is not an open reuse licence.')
    if f.get('exportQuote'):
        parts.append(f'Exports carry at most {f["exportQuote"]} characters of it (a short quotation).')
    return ' '.join(parts)

def basis_field_for(d, fname):
    names = {f['name'] for f in d['fields']}
    tcols = {c['column_name'] for c in cols(d['recordType'])}
    cands = [f'{fname}_basis', re.sub(r'_(on|date)$', '', fname) + '_basis']
    if fname == 'announced_on':
        cands.append('announced_basis')
    for c in cands:
        if c in names or c in tcols:
            return c
    if 'date_basis' in names or 'date_basis' in tcols:
        return 'date_basis'
    return None

def constraint_lines(table):
    out = []
    for c in cons(table, 'c'):
        if c['def'].startswith('NOT NULL'):
            continue
        out.append((c['conname'], c['def']))
    return out

def contract_findings(table):
    out = []
    for line in CONTRACT.splitlines():
        if re.match(r'- ' + re.escape(table) + r'[ .:]', line) or (line.startswith('- ') and f' {table} ' in line):
            out.append(line[2:])
    return out

def trackers_for(dataset):
    res = []
    for okey, p in TRACKERS.items():
        for t in p['trackers']:
            if t['dataset'] == dataset:
                res.append((okey, p, t))
    return res

def render(d):
    ds = DS[d['dataset']]
    tg = TARGET.get(d['dataset'])
    file = os.path.join(DEFDIR, DEF_FILE[d['dataset']], 'definition.ts')
    rel = os.path.relpath(file, REPO)
    rt = d['recordType']
    name = ds['name']
    L = []
    w = L.append
    w(f'# {name} — codebook\n')
    status = 'listed in the public catalogue' if ds['public'] else 'not yet listed in the public catalogue (the owner lists it when its wording is approved)'
    w(f'**Codebook version {CODEBOOK_VERSION}** · written {GENERATED} from the code · dataset id `{d["dataset"]}` · record id `{d["prefix"]}-` followed by 8–12 hexadecimal characters · '
      f'public API `{d["apiPath"]}` · catalogue status `{ds["status"]}`, {status} · public wording of the rules: **{d["methodology"]["wording"].upper()}**.\n')
    w(f'Machine-readable data dictionary: [`json/{d["dataset"]}.json`](json/{d["dataset"]}.json). Shared conventions (record states, sources, verification, dates, licence): [COMMON.md](COMMON.md).\n')
    w('Sources of truth: `' + rel + '` (fields, vocabularies, checks), `api/src/modules/targets/registry.ts` (upkeep), the migrations listed in §12 (column types and database rules), and the catalogue row in `ds_datasets`.\n')

    # 1 purpose and scope
    w('## 1. Purpose and scope\n')
    if ds.get('description'):
        w(f'{ds["description"]}\n')
    if ds.get('coverage'):
        w(f'Coverage, as the catalogue states it: {ds["coverage"]}\n')
    arm = 'a **database** — "the record of how AI is governed"' if tg and tg['kind'] == 'database' else 'an **observatory record type** — observatories "watch AI itself and its effects"'
    w(f'Under the dividing rule (owner decision of 1 Dec 2026, `docs/architecture/DECISIONS.md`), this dataset is {arm}. '
      'Anything that is a legal or official governance instrument lives in a database, once; an observatory may show it only as a view that links back.\n')
    if d['dataset'] in DATASET_NOTES:
        w('**Note.** ' + DATASET_NOTES[d['dataset']] + '\n')
    hc = header_comment(file)
    if hc:
        w('### Rules stated in the definition file (verbatim code comment)\n')
        w('```text\n' + hc + '\n```\n')
    w('### Inclusion criteria (verbatim from code)\n')
    w('Methodology rules served with the dataset (`methodology.rules`):\n')
    w(bullets([f'`{r["id"]}` — {r["text"]}' for r in d['methodology']['rules']]))
    trk = trackers_for(d['dataset'])
    for okey, p, t in trk:
        if t.get('inclusion'):
            w(f'Inclusion criteria of the tracker **{t["label"]}** ({okey} observatory; `trackers/*.ts` `inclusion`):\n')
            w(bullets(t['inclusion']))
            w(f'Scope of that tracker, in words: {t["scopeText"]}' + (f' (SQL: `{t["scope"]}`)' if t.get('scope') else '') + '\n')
    w('Keyword rule for collected items (`keywords`; a registered source may override it in `obs_dataset_sources.keywords`): ' + ', '.join(f'"{k}"' for k in d['keywords']) + '.\n')
    w('A collected item that matches the rule becomes a **candidate** only; a person decides inclusion (see §6).\n')
    w('### Out of scope, and what the dataset does not claim\n')
    outs = [x for _, _, t in trk for x in (t.get('inclusion') or []) if re.search(r'\bNot (included|separate)|\bnot\b.*\bincluded\b|^DRAFT — Not', x)]
    outs += [x for x in (d['methodology'].get('limitations') or [])]
    w(bullets(outs) if outs else 'The code states no exclusion beyond the inclusion criteria above.\n')

    # 2 unit
    w('## 2. Unit of observation\n')
    w(f'One row = one **{ds.get("record_unit") or d["label"].lower()}** (catalogue `record_unit`), stored as one row of `obs_records` (the shared columns) joined 1:1 to one row of `{rt}` (the dataset\'s own columns) on `id`. '
      f'The id is permanent: it is derived from the record\'s origin key (`obs_records.key`) and never changes. Each record carries its own ordered list of sources and, where the dataset defines event types, dated events (§4).\n')

    # 3 fields
    w('## 3. Fields\n')
    w('"Required" means required for publication (the server checklist blocks publication while it is empty). "Conditional" rules are quoted from the code. "Public" = served by the public API and the exports; internal fields never are. '
      'The **type** is the field kind of the definition and, in brackets, the PostgreSQL column type. Enumerated fields are exported as their **label**, not their code (CSV/Excel); the API returns the code and `<field>_label`.\n')
    rows = []
    cond = []
    for f in d['fields']:
        tname = 'obs_records' if f['table'] == 'common' else rt
        c = col(tname, f['name'])
        req = f.get('required')
        if isinstance(req, str) and req.startswith('FN:'):
            rr = required_rule(file, f['name']) or req[3:]
            cond.append((f['name'], rr))
            reqs = 'conditional'
        else:
            reqs = 'yes' if req else 'no'
        pub = 'no (internal)' if f.get('public') is False else 'yes'
        typ = KIND_WORDS.get(f['kind'], f['kind']) + (f' ({sqltype(c)})' if c else '')
        if f.get('max'):
            typ += f', max {f["max"]} chars'
        vals = ''
        if f.get('vocab'):
            vals = 'see §3.1 `' + f['name'] + '`'
        refs = list_vocab_refs(d.get('checklist'))
        if f['kind'] == 'list' and f['name'] in refs:
            vals = 'codes, see §3.1 `' + f['name'] + '`'
        meaning = field_meaning(d, f, rt)
        if (d['dataset'], f['name']) in GAP_NOTES:
            meaning = (meaning + ' ' + GAP_NOTES[(d['dataset'], f['name'])]).strip()
        rows.append((f'`{f["name"]}`', f['label'], typ, reqs, pub, vals, meaning))
    w(table(['Field', 'Label', 'Type', 'Required', 'Public', 'Values', 'Meaning (from code)'], rows))
    if cond:
        w('Conditional requirements (code of the definition):\n')
        w(bullets([f'`{n}`: `{r}`' + (' — where ' + '; '.join(consts_in(r)) if consts_in(r) else '') for n, r in cond]))
    # export-only columns
    w('Columns added by every export (CSV, Excel, JSON) of the dataset (`api/src/modules/observatory/public.ts` `exportRows`): `id`, `title`, `summary`, `country`, `date` (= `date_key`, where public), '
      '`sources_count` (number of sources), `official_source_url` (the first source whose type is an official type, §4), `licence` (licence of aipolicy\'s work), `source_licence` (licence of the source content, from the source registry), '
      '`published_at` (date first published), `updated_at` (date of the last public update), `url` (record page). A column with too few filled values in published records is left out of downloads by the completeness rule (`modules/publishing/field-visibility.ts`).\n')

    # 3.1 vocabularies
    w('### 3.1 Allowed values\n')
    refs = list_vocab_refs(d.get('checklist'))
    any_v = False
    for f in d['fields']:
        if f.get('vocab'):
            any_v = True
            w(f'**`{f["name"]}`** — {f["label"]}\n')
            w(table(['Code', 'Label', 'Definition'], vocab_rows(f['vocab'])))
    for fname, ref in refs.items():
        f = next((x for x in d['fields'] if x['name'] == fname), None)
        if not f or f.get('vocab'):
            continue
        any_v = True
        if isinstance(ref, list):
            w(f'**`{fname}`** — {f["label"]}: codes {", ".join("`"+x+"`" for x in ref)} (checked by the publication checklist).\n')
        else:
            v = find_vocab(ref)
            if isinstance(v, dict):
                w(f'**`{fname}`** — {f["label"]} (list; each value is a code of `{ref}`)\n')
                w(table(['Code', 'Label', 'Definition'], vocab_rows(v)))
            elif isinstance(v, list):
                w(f'**`{fname}`** — {f["label"]} (list; each value must be one of `{ref}`): ' + ', '.join(f'`{x}`' for x in v) + '.\n')
    if not any_v:
        w('No enumerated fields.\n')

    # 3.2 dates
    w('### 3.2 Date fields: precision and basis\n')
    w('Every date field of this dataset is stored as **text** holding a partial date: `YYYY`, `YYYY-MM` or `YYYY-MM-DD` (checked as a real calendar date on save). '
      '**Precision is the length of the value** (year, month or day); there is no separate precision column. A date is entered with the precision its source gives, never completed.\n')
    drows = []
    for f in d['fields']:
        if f['kind'] != 'date':
            continue
        b = basis_field_for(d, f['name'])
        drows.append((f'`{f["name"]}`', f['label'], f.get('help') or comment(rt, f['name']) or '', f'`{b}`' if b else 'not stored'))
    w(table(['Field', 'Label', 'What the date is (from code)', 'Basis recorded in'], drows))
    nm = original_function(file, 'normalise', d['dataset'])
    if nm:
        w('How the main date `date_key` and other derived values are set (applied before every write; `normalise` in the definition):\n')
        w('```ts\n' + nm + '\n```\n')
    chk = [c for c in constraint_lines(rt) if '~' in c[1] and any(f['kind'] == 'date' and f['name'] in c[1] for f in d['fields'])]
    if chk:
        w('Date shapes enforced by the database:\n')
        w(bullets([f'`{n}`: `{x}`' for n, x in chk]))

    # 4 sources, events, links
    w('## 4. Sources, events and links of a record\n')
    w('Each record has an ordered list of sources (`obs_sources`; columns in [COMMON.md §3](COMMON.md#3-sources-of-a-record-obs_sources)). The **source type** uses this dataset\'s vocabulary:\n')
    w(table(['Code', 'Label', 'Definition'], vocab_rows(d['sourceTypes'])))
    w('Official source types (at least one source of these types is required to publish): ' + ', '.join(f'`{x}`' for x in d['officialSourceTypes']) + '.\n')
    if d.get('eventTypes'):
        w('Dated events (`obs_events`) use these event types:\n')
        w(table(['Code', 'Label', 'Definition'], vocab_rows(d['eventTypes'])))
    else:
        w('This dataset defines no event types.\n')
    w('Links to records of other datasets (`obs_links`) are proposed by a rule or a person and shown only once a person has confirmed them (COMMON.md §5).\n')

    # 5 status
    w('## 5. Status vocabulary\n')
    w('Editorial state of every record (shared; COMMON.md §2): `candidate`, `in_review`, `published`, `unpublished`, `rejected`, `archived`. Only `published` records are public.\n')
    if d.get('statusField'):
        sf = next((f for f in d['fields'] if f['name'] == d['statusField']), None)
        w(f'The dataset\'s own status field is **`{d["statusField"]}`** ({sf["label"] if sf else ""}): a change of it is listed publicly as "status changed". Its values are in §3.1.\n')

    # 6 verification
    w('## 6. Verification and approval\n')
    w('Shared rule (COMMON.md §6): nothing is public unless it was approved and published under a recorded approval basis; collectors, seed steps and AI create candidates only. '
      'The server computes a checklist before approval; **blocking** items stop publication, **warnings** do not.\n')
    w('Shared checklist items (`modules/observatory/store.ts` `checklist`): `required` (every required field filled — blocking), `source` (at least one source — blocking), '
      '`official_source` (at least one official source, §4 — blocking), `reachable` (a source known to open — warning), `summary` (15–160 words — warning), `title` (at most 140 characters — warning), '
      'plus a short-quotation check for every field with a quotation limit.\n')
    items = checklist_items(d.get('checklist'))
    if items:
        w('Checklist items of this dataset (from the definition; texts as the admin shows them, passing / failing where both exist):\n')
        w(table(['Check', 'Kind', 'Text'], [(f'`{i}`', k, ' / '.join(t for t in texts if not re.fullmatch(r'[a-z_]+', t))) for i, k, texts in items]))
    cl = constraint_lines(rt)
    if cl:
        w(f'Rules enforced by the database on `{rt}` (CHECK constraints, verbatim):\n')
        w(bullets([f'`{n}`: `{x}`' for n, x in cl]))
    tr = triggers(rt)
    if tr:
        w(f'Database triggers on `{rt}`: ' + ', '.join(f'`{t["name"]}` (`{t["fn"]}`)' for t in tr) + '.\n')
    if d['dataset'] in INITIAL:
        n, h = INITIAL[d['dataset']]
        w(f'**Initial collection.** The records of the initial collection were published on 24 Nov 2026 by the owner\'s decision "Publish the initial collections after checking" (`docs/architecture/DECISIONS.md`, 24 Nov 2026), after an independent source check of every waiting record: {n} records published, {h} held for a person. '
          'They carry the approval basis `owner_decision` and the human-review dimension "bulk-published, not individually reviewed"; they are not labelled as individually reviewed by a person. Records added by later monthly runs are approved by a person (the run is `gated`).\n')
    elif tg and tg['kind'] == 'tracker':
        w('**First release.** By the owner decision of 1 Dec 2026 ("First-release approval delegated to the lead engineer"), the first release of the observatory trackers may be approved under the dedicated account "aipolicy first release — AI-checked" (approval basis `first_release_ai_checked`), only for items that passed an independent AI check against the official source (source fetched, quotation found word for word, date and facts confirmed). Items that fail stay in review for a person. Every monthly update after the first release is approved by a person; the database refuses an AI approval for a run item, an already-published item, or after `first_release_open` is false (record contract rule 5).\n')
    w('Every published record also carries eight separate verification dimensions and a derived evidence class (COMMON.md §7). They are never combined into a score.\n')

    # 7 upkeep
    w('## 7. Update frequency and upkeep\n')
    if tg:
        coll = tg['collector']
        cdesc = {'jobs': f'collector jobs `{", ".join(coll.get("jobTypes", []))}` worked by the monthly-run step `{coll.get("step")}`',
                 'step': f'the monthly-run step `{coll.get("step")}`', 'admin_entry': 'entry by a person in the admin', 'derived': f'derived from `{coll.get("from")}`', 'none': 'none'}[coll['kind']]
        w(table(['Setting (Target Registry)', 'Value'], [
            ('Kind', tg['kind']), ('How items arrive', cdesc), ('Default frequency', tg['defaultFrequency']),
            ('Monthly run can be started (`run`)', 'yes' if tg['run'] else 'no'),
            ('Run items wait for the owner\'s approval of the run (`gated`)', 'yes' if tg['gated'] else 'no'),
            ('Stale after (frequency + grace)', f'{tg["slaDays"]} days of grace'),
            ('Minimum precision of a verification campaign', tg['minPrecision'] if tg['minPrecision'] is not None else 'not set'),
            ('First release still open (`firstReleaseOpen`, seed value)', 'yes' if tg['firstReleaseOpen'] else 'no'),
            ('Catalogue update frequency (`ds_datasets.update_frequency`)', ds.get('update_frequency')),
            ('A published record is "outdated" when its last check is older than', f'{d["staleAfterDays"]} days (`staleAfterDays`)'),
        ]))
    if ds.get('update_policy'):
        w(f'Update policy, as the catalogue states it: {ds["update_policy"]}\n')
    for okey, p, t in trk:
        u = t.get('upkeep')
        if not u:
            continue
        w(f'Upkeep of the tracker **{t["label"]}** ({okey}):\n')
        rows = [('Path', u['path']), ('Sources (registry ids)', ', '.join(u.get('sources', []))), ('Expected review load', f'{u["load"]["items"]}; about {u["load"]["minutes"]} minutes a month'),
                ('When a source breaks', u['onBreak']), ('Maintained by', u['maintainer'])]
        if u.get('pointInTime'):
            rows.append(('Point-in-time collection', f'compiled {u["pointInTime"]["asOf"]}; stale after {u["pointInTime"]["staleAfterDays"]} days'))
        w(table(['Upkeep', 'Value'], rows))

    # 8 licence
    w('## 8. Licence\n')
    w(f'aipolicy\'s own work in this dataset is licensed **{ds.get("licence_name") or "Creative Commons Attribution 4.0 International"} ({ds.get("licence") or "CC-BY-4.0"})**, {ds.get("licence_url") or CC["path"]}. '
      f'Catalogue wording: "{ds.get("licence_scope")}"\n')
    q = [f for f in d['fields'] if f.get('quoteLimit') or f.get('exportQuote')]
    w('Third-party text (quotations, source titles, abstracts, the source\'s own words) stays under its own terms and is quoted, not relicensed. Each export row states the source licence in `source_licence`.' +
      (' Fields carrying third-party quotations with a length limit: ' + ', '.join(f'`{f["name"]}`' for f in q) + '.' if q else '') + '\n')

    # 9 limitations
    w('## 9. Known limitations and coverage\n')
    lims = list(d['methodology'].get('limitations') or []) + [x for x in (ds.get('limitations') or []) if x not in (d['methodology'].get('limitations') or [])]
    w(bullets(lims) if lims else 'The code states no limitation.\n')
    cf = contract_findings(rt) + [x for x in contract_findings('obs_records') if 'date_key' in x]
    obs_pub = [line[2:] for line in CONTRACT.splitlines() if line.startswith(f'- {d["dataset"]}:')]
    if cf or obs_pub:
        w('Open findings of the record-contract report (`docs/architecture/RECORD-CONTRACT-STATUS.md`, 1 Dec 2026, warn mode):\n')
        w(bullets(cf + obs_pub))

    # 10 citation
    w('## 10. Citation\n')
    w(f'Template (`ds_datasets.citation`; `{{edition}}` is "version …, data as of …" or "data as of …", `{{accessed}}` the day of access):\n\n> {ds.get("citation")}\n')
    w(f'Example: {citation_example(ds.get("citation"))}\n')
    w(f'Cite this codebook as: aipolicy (2026). {name} — codebook, version {CODEBOOK_VERSION}. docs/codebooks/{d["dataset"]}.md.\n')

    # 11 trackers
    if trk:
        w('## 11. Trackers that read this dataset\n')
        for okey, p, t in trk:
            w(f'- **{t["label"]}** ({okey} observatory, view `{t["view"]}`) — codebook: [observatory-{okey}.md](observatory-{okey}.md#tracker-{t["key"]})\n')
        w('')

    else:
        w('## 11. Trackers that read this dataset\n')
        w('No observatory tracker reads this dataset directly.\n')

    # 12 version
    w('## 12. Version and changelog\n')
    w(table(['Version', 'Date', 'Change'], [(CODEBOOK_VERSION, GENERATED, 'First published codebook, written from the definition, the migrations and the Target Registry as they stand on this date.')]))
    w('A change of a field, a vocabulary or a rule in the code is a new codebook version (minor for additions, major for a change of meaning). Data-model history — migrations that create or change this dataset\'s tables:\n')
    mf = migration_files_mentioning(rt)
    w(bullets([f'`{f}` — {first[:220]}' for f, first in mf]))
    return '\n'.join(L), file

def to_json(d):
    ds = DS[d['dataset']]
    tg = TARGET.get(d['dataset'])
    rt = d['recordType']
    file = os.path.join(DEFDIR, DEF_FILE[d['dataset']], 'definition.ts')
    refs = list_vocab_refs(d.get('checklist'))
    fields = []
    for f in d['fields']:
        tname = 'obs_records' if f['table'] == 'common' else rt
        c = col(tname, f['name'])
        ty, fmt = KIND_TYPE.get(f['kind'], ('string', None))
        req = f.get('required')
        x = {'name': f['name'], 'title': f['label'], 'type': ty}
        if fmt:
            x['format'] = fmt
        desc = field_meaning(d, f, rt)
        x['description'] = desc or None
        cst = {}
        if req is True:
            cst['required'] = True
        if f.get('max'):
            cst['maxLength'] = f['max']
        if f.get('vocab'):
            cst['enum'] = list(f['vocab'].keys())
        if f['kind'] == 'date':
            cst['pattern'] = r'^\d{4}(-\d{2}(-\d{2})?)?$'
        if cst:
            x['constraints'] = cst
        ext = {'kind': f['kind'], 'table': tname, 'column_type': sqltype(c) or None, 'public': f.get('public') is not False,
               'required_for_publication': 'conditional' if isinstance(req, str) else bool(req)}
        if isinstance(req, str):
            ext['required_rule'] = required_rule(file, f['name']) or req[3:]
        if f.get('vocab'):
            ext['values'] = vocab_json(f['vocab'])
        if f['kind'] == 'list' and f['name'] in refs:
            r = refs[f['name']]
            v = r if isinstance(r, list) else find_vocab(r)
            ext['item_values'] = vocab_json(v) if isinstance(v, dict) else v
        if f['kind'] == 'date':
            ext['precision'] = 'derived from the length of the value: YYYY = year, YYYY-MM = month, YYYY-MM-DD = day'
            ext['basis_field'] = basis_field_for(d, f['name'])
        for k in ('filter', 'facet', 'visibility', 'entity', 'quoteLimit', 'exportQuote'):
            if f.get(k) is not None:
                ext[k] = f[k]
        x['x-aipolicy'] = ext
        fields.append(x)
    trk = trackers_for(d['dataset'])
    return {
        'profile': 'tabular-data-resource', 'name': d['dataset'], 'title': ds['name'], 'codebook_version': CODEBOOK_VERSION, 'generated': GENERATED,
        'codebook': f'../{d["dataset"]}.md', 'description': ds.get('description'), 'coverage': ds.get('coverage'),
        'catalogue_status': ds['status'], 'publicly_listed': ds['public'], 'rules_wording': d['methodology']['wording'],
        'unit_of_observation': ds.get('record_unit'), 'id_pattern': f'^{d["prefix"]}-[0-9A-F]{{8,12}}$', 'api': d['apiPath'],
        'storage': {'common_table': 'obs_records', 'own_table': rt, 'join': 'id'},
        'licenses': [dict(CC, scope=ds.get('licence_scope'))], 'citation_template': ds.get('citation'),
        'schema': {'primaryKey': 'id', 'fields': fields},
        'source_types': vocab_json(d['sourceTypes']), 'official_source_types': d['officialSourceTypes'],
        'event_types': vocab_json(d['eventTypes']) if d.get('eventTypes') else [],
        'status_field': d.get('statusField'),
        'methodology_rules': d['methodology']['rules'], 'limitations': d['methodology'].get('limitations') or [],
        'inclusion': {'keywords': d['keywords'], 'trackers': [{'observatory': o, 'tracker': t['key'], 'label': t['label'], 'scope': t['scopeText'], 'scope_sql': t.get('scope'), 'criteria': t.get('inclusion') or []} for o, _, t in trk]},
        'checklist': [{'id': i, 'kind': k, 'text': [t for t in texts if not re.fullmatch(r'[a-z_]+', t)]} for i, k, texts in checklist_items(d.get('checklist'))],
        'database_rules': [{'name': n, 'check': c} for n, c in constraint_lines(rt)],
        'derived_values_code': original_function(file, 'normalise', d['dataset']),
        'upkeep': {'target': tg and {k: tg[k] for k in ('kind', 'collector', 'run', 'gated', 'defaultFrequency', 'slaDays', 'minPrecision', 'firstReleaseOpen')},
                   'catalogue_update_frequency': ds.get('update_frequency'), 'stale_after_days': d['staleAfterDays'],
                   'trackers': [{'observatory': o, 'tracker': t['key'], **(t.get('upkeep') or {})} for o, _, t in trk]},
    }

def run():
    written = []
    for d in DEFS:
        md, _ = render(d)
        write(os.path.join(OUT, f'{d["dataset"]}.md'), md)
        write_json(f'{d["dataset"]}.json', to_json(d))
        written.append(d['dataset'])
    return written

if __name__ == '__main__':
    print(run())
