"""Shared loading and Markdown helpers for the codebook generator (scratchpad tool, not part of the repo)."""
import json, os, re
from migs import parse as parse_migrations

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = '/home/user/aipolicy.ai/design_handoff_aipolicy_site'
OUT = os.path.join(REPO, 'docs', 'codebooks')
OUTJ = os.path.join(OUT, 'json')
MIG = os.path.join(REPO, 'api', 'migrations')
CODEBOOK_VERSION = '1.0.0'
GENERATED = '2026-12-01'
CC = {'name': 'CC-BY-4.0', 'title': 'Creative Commons Attribution 4.0 International', 'path': 'https://creativecommons.org/licenses/by/4.0/'}

def load(name):
    return json.load(open(os.path.join(HERE, name), encoding='utf8'))

DEFS = load('defs.json')
TRACKERS = load('trackers.json')
TARGETS = load('targets.json')
SCHEMA = load('schema.json')
SCHEMA2 = load('schema2.json')
NATIVE = load('native.json')
KE = load('ke.json')
VOCABS = load('vocabs.json')
COMMENTS, _HIST = parse_migrations()
DS = {d['id']: d for d in SCHEMA['ds']}
TARGET = {t['id']: t for t in TARGETS}

def cols(table):
    return [c for c in SCHEMA['cols'] if c['table_name'] == table]

def col(table, name):
    return next((c for c in SCHEMA['cols'] if c['table_name'] == table and c['column_name'] == name), None)

def sqltype(c):
    if not c:
        return ''
    t = c['data_type']
    if t == 'ARRAY':
        return c['udt_name'].lstrip('_') + '[]'
    if t == 'timestamp with time zone':
        return 'timestamptz'
    return t

def cons(table, kind='c'):
    return [c for c in SCHEMA['cons'] if c['table_name'] == table and (kind is None or c['contype'] == kind)]

def triggers(table):
    return [t for t in SCHEMA2['trig'] if t['t'] == table]

def comment(table, column):
    c = COMMENTS.get((table, column))
    return c[0] if c else None

_MIGTEXT = {}
def migration_files_mentioning(table):
    """Migration files whose text names the table (word boundary), with their first comment line."""
    out = []
    for f in sorted(os.listdir(MIG)):
        if not f.endswith('.sql'):
            continue
        if f not in _MIGTEXT:
            _MIGTEXT[f] = open(os.path.join(MIG, f), encoding='utf8').read()
        txt = _MIGTEXT[f]
        if re.search(r'\b' + re.escape(table) + r'\b', txt):
            first = ''
            for line in txt.splitlines():
                if line.startswith('--') and line.strip('- '):
                    first = line.lstrip('- ').strip()
                    break
            out.append((f, first))
    return out

def esc(s):
    if s is None:
        return ''
    s = str(s).replace('|', '\\|').replace('\n', ' ')
    return s

def table(head, rows):
    out = ['| ' + ' | '.join(head) + ' |', '|' + '---|' * len(head)]
    for r in rows:
        out.append('| ' + ' | '.join(esc(x) for x in r) + ' |')
    return '\n'.join(out) + '\n'

def bullets(items):
    return '\n'.join(f'- {x}' for x in items) + '\n' if items else ''

def vocab_rows(v):
    rows = []
    for code, e in v.items():
        if isinstance(e, str):
            rows.append((f'`{code}`', e, ''))
        else:
            rows.append((f'`{code}`', e.get('label', ''), e.get('definition', '') or ''))
    return rows

def vocab_json(v):
    out = []
    for code, e in v.items():
        if isinstance(e, str):
            out.append({'code': code, 'label': e, 'definition': None})
        else:
            out.append({'code': code, 'label': e.get('label'), 'definition': e.get('definition')})
    return out

def citation_example(template, version=None, data_as_of='2026-12-01', accessed='2026-12-01'):
    if not template:
        return None
    edition = ', '.join(x for x in [f'version {version}' if version else None, f'data as of {data_as_of}' if data_as_of else None] if x)
    return template.replace('{version}', version or '').replace('{edition}', edition).replace('{year}', data_as_of[:4]).replace('{date}', data_as_of).replace('{accessed}', accessed)

def write(path, text):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'w', encoding='utf8') as f:
        f.write(text.rstrip() + '\n')

def write_json(name, obj):
    os.makedirs(OUTJ, exist_ok=True)
    with open(os.path.join(OUTJ, name), 'w', encoding='utf8') as f:
        json.dump(obj, f, indent=2, ensure_ascii=False)
        f.write('\n')

# ------------------------------------------------------------------ minified-function readers
STR = r'"(?:[^"\\]|\\.)*"|\'(?:[^\'\\]|\\.)*\'|`(?:[^`\\]|\\.)*`'
def _unq(s):
    s = s[1:-1]
    s = re.sub(r'\$\{[^}]*\}', '…', s)
    return s.replace('\\"', '"').replace("\\'", "'").replace('\\u2019', '’')

def checklist_items(fn):
    """[(id, kind, texts)] from a (minified) checklist function: kind blocking | warning | note."""
    if not fn or not isinstance(fn, str):
        return []
    src = fn[3:] if fn.startswith('FN:') else fn
    out = []
    for m in re.finditer(r'\bid:\s*("[^"]+"|\'[^\']+\')', src):
        start = m.end()
        nxt = re.search(r'\bid:\s*["\']', src[start:])
        seg = src[start: start + (nxt.start() if nxt else len(src))]
        kind = 'blocking' if re.search(r'blocking:\s*(true|!0)', seg) else 'warning' if re.search(r'warn:\s*(true|!0)', seg) else 'note'
        t = re.search(r'\btext:(.*?)(?:,hint:|,\s*hint:|\}\s*[,\]\)]|$)', seg, re.S)
        texts = [_unq(x) for x in re.findall(STR, t.group(1))] if t else []
        texts = [x for x in texts if len(x) > 3]
        out.append((_unq(m.group(1)), kind, texts))
    return out

LIST_VOCAB_OVERRIDE = {'risks_covered': 'RISK_CODES', 'risks_defined': 'RISK_CODES', 'topics': 'TOPICS'}
def list_vocab_refs(fn):
    """field -> vocabulary constant name, from checklist code like (r.f??[]).every(x=>x in CONST) or CONST.includes(x)."""
    if not fn or not isinstance(fn, str):
        return {}
    out = {k: v for k, v in LIST_VOCAB_OVERRIDE.items() if re.search(r'\br\.' + k + r'\b', fn) or k == 'topics'}
    for m in re.finditer(r'r\.(\w+)\s*\?\?\s*\[\]\)\.every\(\(?(\w+)(?::\s*string)?\)?\s*=>\s*(?:\2\s+in\s+(\w+)|(\w+)\.includes\(\2\)|\[([^\]]+)\]\.includes\(\2\))', fn):
        f = m.group(1)
        if m.group(3):
            out[f] = m.group(3)
        elif m.group(4):
            out[f] = m.group(4)
        elif m.group(5):
            out[f] = [x.strip().strip('"\'') for x in m.group(5).split(',')]
    return out

TOPICS = load('topics.json')
def find_vocab(name):
    if name == 'RISK_CODES':
        name = 'RISK_REGISTER_CATEGORIES'
    if name == 'TOPICS':
        return {t['code']: {'label': f"{t['label']} ({o})", 'definition': t['definition']} for o, ts in TOPICS['TOPICS'].items() for t in ts}
    for mod, d in VOCABS.items():
        if name in d:
            return d[name]
    return None

def original_function(def_file, name, dataset=None):
    """The original TypeScript of a named function (function name( … ) { … }) or of a `name:` property line after `dataset: '<id>'`."""
    src = open(def_file, encoding='utf8').read()
    m = re.search(r'\nfunction ' + name + r'\(', src)
    if m:
        i = src.index('{', src.index(')', m.end()) )
        depth = 0
        for j in range(i, len(src)):
            if src[j] == '{':
                depth += 1
            elif src[j] == '}':
                depth -= 1
                if depth == 0:
                    return src[m.start() + 1: j + 1]
    if dataset:
        k = src.find(f"dataset: '{dataset}'")
        if k >= 0:
            m2 = re.search(r'\n\s*' + name + r':\s*(.+)', src[k:])
            if m2:
                return name + ': ' + m2.group(1).rstrip(',')
    return None

def header_comment(def_file):
    lines = []
    for line in open(def_file, encoding='utf8'):
        if line.startswith('import'):
            break
        if line.startswith('//'):
            lines.append(line[2:].rstrip())
    return '\n'.join(lines).strip()
