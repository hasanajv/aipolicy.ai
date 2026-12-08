"""Codebooks of the six observatories' trackers (api/src/modules/observatories/trackers)."""
from lib import *

DEF_BY_DS = {d['dataset']: d for d in DEFS}
TOPIC_DATA = load('topics.json')

def resolve_codebook(cb, okey):
    if cb is None:
        return None, None
    if cb == 'topics':
        return 'topics of this observatory (taxonomy version %d)' % TOPIC_DATA['TAXONOMY_VERSION'], {t['code']: {'label': t['label'], 'definition': t['definition']} for t in TOPIC_DATA['TOPICS'].get(okey, [])}
    if isinstance(cb, list):
        d = DEF_BY_DS.get(cb[0])
        f = d and next((x for x in d['fields'] if x['name'] == cb[1]), None)
        return f'`{cb[0]}`.`{cb[1]}`', (f or {}).get('vocab')
    if isinstance(cb, dict):
        return 'own list', cb
    return str(cb), None

def tracker_json(okey, t):
    fields = []
    for f in t['fields']:
        ref, vocab = resolve_codebook(f.get('codebook'), okey)
        fields.append({'name': f['key'], 'title': f['label'], 'kind': f['kind'], 'sql': f['sql'], 'note': f.get('note'), 'codebook': ref, 'values': vocab_json(vocab) if vocab else None, 'link': f.get('link')})
    keep = ['key', 'label', 'description', 'dataset', 'table', 'view', 'scope', 'scopeText', 'database', 'title', 'date', 'dateBasis', 'columns', 'filters', 'search', 'sorts', 'defaultSort',
            'notes', 'badges', 'feed', 'compare', 'profile', 'fromView', 'evidenceSql', 'inclusion', 'upkeep', 'display']
    out = {k: t[k] for k in keep if k in t}
    out['fields'] = fields
    return out

def run():
    names = {r['id']: r for r in SCHEMA['ds']}
    written = []
    for okey, p in TRACKERS.items():
        lens_id = f'{okey}-observatory'
        ds = names.get(lens_id, {})
        tg = TARGET.get(lens_id, {})
        title = ds.get('name') or tg.get('label') or okey
        L = []
        w = L.append
        w(f'# {title} — tracker codebook\n')
        w(f'**Codebook version {CODEBOOK_VERSION}** · written {GENERATED} from the code · observatory key `{okey}` · catalogue id `{lens_id}` (status `{ds.get("status")}`, {"listed" if ds.get("public") else "not yet listed"} in the public catalogue) · stage `{p["stage"]}`.\n')
        w(f'Machine-readable: [`json/observatory-{okey}.json`](json/observatory-{okey}.json). Source of truth: `api/src/modules/observatories/trackers/` (`registry.ts`, `safety-geopolitics.ts`, `risk-socioeconomic.ts`, `types.ts`, `query.ts`). Shared conventions: [COMMON.md](COMMON.md).\n')
        w('## 1. Purpose and scope\n')
        w(f'{p["tagline"]}\n')
        w('An observatory is a monitoring service with its own sources and trackers ("what is changing, what does it mean"); it is not a database. Under the dividing rule (owner decision of 1 Dec 2026), a legal or official governance instrument lives in a database once; an observatory shows it only as a view that links back. '
          'A tracker is **defined, not programmed**: it reads one record type of the shared scaffold (or, for a database view, an SQL view), with a written scope rule, fields with codebooks, filters, sorts, charts and notes. No AI is used anywhere in a tracker; ordering is never a ranking (`trackers/types.ts`).\n')
        w(f'Datasets this observatory shows (Target Registry): ' + ', '.join(f'[`{x}`]({x}.md)' if x in DEF_BY_DS else f'`{x}`' for x in (tg.get('datasets') or [])) + '.\n')
        if p.get('planned'):
            w('Planned trackers named in the code (DRAFT): ' + '; '.join(p['planned']) + '.\n')
        w('## 2. Trackers\n')
        w(table(['Tracker', 'Reads', 'View', 'Scope (in words)'], [(f'[{t["label"]}](#tracker-{t["key"]})', f'`{t["dataset"]}` / `{t["table"]}`', t['view'], t['scopeText']) for t in p['trackers']]))
        for t in p['trackers']:
            w(f'<a id="tracker-{t["key"]}"></a>\n### Tracker: {t["label"]} (`{t["key"]}`)\n')
            w(f'{t["description"]}\n')
            unit = DS.get(t['dataset'], {}).get('record_unit')
            w(f'**Unit of observation:** one item = one record of `{t["dataset"]}`' + (f' (one {unit})' if unit else '') + f', read from `{t["table"]}`' + (' (an SQL view over the database; nothing is stored in the observatory)' if t.get('fromView') else '') + '. ' +
              (f'Field-level codebook of the underlying records: [{t["dataset"]}.md]({t["dataset"]}.md).' if t['dataset'] in DEF_BY_DS else 'The underlying records are those of the Global AI Law & Standards Database ([law-and-standards.md](law-and-standards.md)) and the AI Law Provision Matrix ([law-provision-matrix.md](law-provision-matrix.md)).') + '\n')
            if t['view'] == 'link' and t.get('database'):
                db = t['database']
                w(f'**View `link`:** the items are records of the database {db["label"]} (`{db["dataset"]}`); the observatory never lists them, it shows counts and opens {db["href"]}' + (' with the filter ' + ', '.join(f'`{k}={v}`' for k, v in db.get('params', {}).items()) if db.get('params') else '') + '.\n')
            w('**Scope rule.** ' + t['scopeText'] + (f'\n\nSQL (over `o` = `obs_records`, `t` = the item table): `{t["scope"]}`' if t.get('scope') else '') + '\n')
            if t.get('inclusion'):
                w('**Inclusion criteria (verbatim from code):**\n')
                w(bullets(t['inclusion']))
            w(f'**Item title:** `{t["title"]}` · **Item date:** `{t["date"]}`' + (f' · **date basis:** `{t["dateBasis"]}`' if t.get('dateBasis') else '') + '\n')
            w('The item date is a partial date (`YYYY`, `YYYY-MM` or `YYYY-MM-DD`); its precision is its length (COMMON.md §7).\n')
            w('**Fields** (SQL expressions are constants over `o` = `obs_records` and `t` = the item table; "codebook" names the list of allowed values):\n')
            rows = []
            vocab_sections = []
            for f in t['fields']:
                ref, vocab = resolve_codebook(f.get('codebook'), okey)
                rows.append((f'`{f["key"]}`', f['label'], f['kind'], ref or '', f.get('note') or '', f'`{f["sql"][:160]}{"…" if len(f["sql"]) > 160 else ""}`'))
                if vocab:
                    vocab_sections.append((f['key'], f['label'], vocab))
            w(table(['Key', 'Label', 'Kind', 'Codebook', 'Note shown with the value', 'Value (SQL)'], rows))
            for key, label, vocab in vocab_sections:
                w(f'Allowed values of **`{key}`** ({label}):\n')
                w(table(['Code', 'Label', 'Definition'], vocab_rows(vocab)))
            w(f'Columns shown: {", ".join("`"+c+"`" for c in t["columns"])}. Filters: {", ".join("`"+x["field"]+"` ("+x["kind"]+")" for x in t["filters"]) or "none"}. '
              f'Sorts: {"; ".join(v["label"] for v in t["sorts"].values())} (default `{t["defaultSort"]}`). Sorts are by date, name or title — never by a benchmark, a count or a score.\n')
            if t.get('notes'):
                w('**Notes shown beside the tracker:**\n')
                w(bullets(t['notes']))
            if t.get('badges'):
                w('**Badges:** ' + '; '.join(f'"{b["label"]}" when `{b["sql"]}` — {b["note"]}' for b in t['badges']) + '\n')
            if t.get('compare'):
                c = t['compare']
                w(f'**Compare:** up to {c["max"]} items side by side on {", ".join(c["fields"])}. {c["note"]}\n')
            if t.get('profile'):
                pr = t['profile']
                w(f'**Profiles:** one profile per entity (`{pr["entity"]}`), items listed as "{pr["itemsLabel"]}". {pr["note"]}\n')
            if t.get('evidenceSql'):
                w(f'**Evidence class** of a view item: `{t["evidenceSql"]}` (the Knowledge Engine rule over the scaffold does not apply to a view).\n')
            else:
                w('**Evidence class:** computed for every item by the Knowledge Engine rule (COMMON.md §6.5).\n')
            u = t.get('upkeep')
            if u:
                w('**Upkeep:**\n')
                rows = [('Path', u['path']), ('Sources', ', '.join(u.get('sources', []))), ('Expected review load', f'{u["load"]["items"]}; about {u["load"]["minutes"]} minutes a month'),
                        ('When a source breaks', u['onBreak']), ('Maintained by', u['maintainer'])]
                if u.get('pointInTime'):
                    rows.append(('Point-in-time collection', f'compiled {u["pointInTime"]["asOf"]}; stale after {u["pointInTime"]["staleAfterDays"]} days'))
                w(table(['Upkeep', 'Value'], rows))
        w('## 3. Key questions, charts and headline figures\n')
        w('Each observatory answers a few key questions with charts and figures computed by written rules — no AI, no scores, no rankings. Rules and methods are DRAFT wording.\n')
        for q in p.get('questions') or []:
            w(f'**{q["question"]}** (`{q["id"]}`)\n')
            w(f'Method: {q["method"]} Charts: {", ".join("`"+c+"`" for c in q["charts"])}' + (f'; figures: {", ".join("`"+h+"`" for h in q.get("headlines", []))}' if q.get('headlines') else '') + '.\n')
        w('### Charts\n')
        w(table(['Chart', 'Label', 'Kind', 'Tracker', 'Rule'], [(f'`{c["id"]}`', c['label'], c['kind'], c['tracker'], c['rule'] + (f' Note: {c["note"]}' if c.get('note') else '')) for c in p['charts']]))
        w('### Headline figures\n')
        w(table(['Figure', 'Label', 'Kind', 'Tracker', 'Rule (basis)'], [(f'`{h["id"]}`', h['label'], h['kind'], h['tracker'], h['basis']) for h in p['headlines']]))
        if p.get('related'):
            w('Related databases (links and counts only, never their records): ' + '; '.join(f'{r["label"]} (`{r["dataset"]}`)' for r in p['related']) + '.\n')
        w('## 4. Status, verification and approval\n')
        w('Items are records of the datasets named above; their states, checklist and approval follow those datasets\' codebooks and COMMON.md §6. The observatory publishes nothing of its own. '
          'The first release of the observatory trackers may be approved under the "aipolicy first release — AI-checked" account only for items that passed an independent AI check against the official source; every monthly update afterwards is approved by a person.\n')
        w('## 5. Update frequency\n')
        w(f'The observatory view itself has no collector (Target Registry kind `{tg.get("kind")}`, collector derived from {", ".join(tg.get("datasets") or [])}); its figures are recomputed from the published items. '
          f'Catalogue update frequency: `{ds.get("update_frequency")}`. Each tracker\'s upkeep is given above.\n')
        w('## 6. Licence\n')
        w(f'CC BY 4.0 for aipolicy\'s own work (tracker definitions, codes, counts and charts). ' + (f'Catalogue wording: "{ds.get("licence_scope")}"' if ds.get('licence_scope') else '') + ' Quoted words of developers, governments and publishers stay under their own terms (COMMON.md §8).\n')
        w('## 7. Known limitations and coverage\n')
        lims = ds.get('limitations') or []
        lims += [n for t in p['trackers'] for n in t.get('notes', []) if re.search(r'not (a|an|independently)|never|not comparable|not complete|counts? (of|are)', n, re.I)]
        w(bullets(list(dict.fromkeys(lims))) if lims else 'The code states no limitation beyond the notes above.\n')
        w('## 8. Citation\n')
        cit = ds.get('citation')
        w((f'Template: {cit}\n\nExample: {citation_example(cit)}\n' if cit else 'No citation template is set in the catalogue for this observatory.\n'))
        w(f'Cite this codebook as: AIPolicy (2026). {title} — tracker codebook, version {CODEBOOK_VERSION}. docs/codebooks/observatory-{okey}.md.\n')
        w('## 9. Version and changelog\n')
        w(table(['Version', 'Date', 'Change'], [(CODEBOOK_VERSION, GENERATED, 'First published tracker codebook, written from the tracker registry as it stands on this date.')]))
        write(os.path.join(OUT, f'observatory-{okey}.md'), '\n'.join(L))
        write_json(f'observatory-{okey}.json', {
            'name': f'observatory-{okey}', 'title': title, 'codebook_version': CODEBOOK_VERSION, 'generated': GENERATED, 'codebook': f'../observatory-{okey}.md',
            'stage': p['stage'], 'tagline': p['tagline'], 'catalogue_id': lens_id, 'datasets': tg.get('datasets'),
            'licenses': [dict(CC, scope=ds.get('licence_scope'))], 'citation_template': cit,
            'trackers': [tracker_json(okey, t) for t in p['trackers']], 'charts': p['charts'], 'headlines': p['headlines'], 'questions': p.get('questions') or [],
            'related': p.get('related') or [], 'planned': p.get('planned') or [], 'feed_kinds': p.get('feedKinds') or [],
        })
        written.append(okey)
    return written

if __name__ == '__main__':
    print(run())
