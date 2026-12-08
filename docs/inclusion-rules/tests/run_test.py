#!/usr/bin/env python3
"""Re-decide items with the written inclusion rules only, in two independent passes.

Usage: run_test.py <dataset> [--models sonnet,opus]
Reads ../COMMON.md and ../<dataset>.md (the "Boundary cases" section is removed, so the passes never see the worked
answers), and tests/<dataset>-evidence.jsonl (record + neutral facts from the shared fetch log, no judge decisions).
Each pass is a separate `claude -p` call with no tools. Writes tests/<dataset>-results.json.
"""
import json, os, re, subprocess, sys
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
ds = sys.argv[1]
models = (sys.argv[sys.argv.index('--models') + 1] if '--models' in sys.argv else 'sonnet,opus').split(',')
common = open(os.path.join(ROOT, 'COMMON.md')).read()
rules = open(os.path.join(ROOT, ds + '.md')).read()
def strip(t):  # drop worked examples taken from the disagreements, and the shared-part history table
    t = t + '\n## END\n'
    for h in ('Boundary cases', 'Disagreements of 8 Dec 2026', 'Test of these rules'):
        t = re.sub(r'\n## ' + h + r'.*?(?=\n## )', '\n', t, flags=re.S)
    t = t.replace('\n## END\n', '')
    t = re.sub(r'\nWhy these rules exist:.*?(?=\n## )', '\n', t, flags=re.S)
    return t
common, rules = strip(common), strip(rules)
items = [json.loads(l) for l in open(os.path.join(HERE, ds + '-evidence.jsonl')) if l.strip()]
PROMPT = """You are an independent judge for a research database. Decide each item below using ONLY the written rules given.
Apply the tests in the order given and stop at the first one that ends the decision. The facts given for each item come
from the shared fetch log; treat them as true and complete (a source not listed as opened was not opened by anyone).

=== SHARED RULES ===
{common}

=== DATASET RULES ===
{rules}

=== ITEMS ===
{items}

Answer with one JSON object per line and nothing else, one line per item, in this form:
{{"id": "<id>", "decision": "publish" | "reject", "reason_code": "<code or empty>", "stopped_at": "<test id>", "why": "<one sentence>"}}
"""
out = {'dataset': ds, 'models': models, 'passes': {}}
for m in models:
    p = PROMPT.format(common=common, rules=rules, items='\n'.join(json.dumps({k: v for k, v in i.items() if k not in ('reference', 'set')}, ensure_ascii=False) for i in items))
    r = subprocess.run(['claude', '-p', '--model', m, '--tools', ''], input=p, capture_output=True, text=True,
                       timeout=1500, cwd='/tmp')
    dec = {}
    for line in r.stdout.splitlines():
        line = line.strip().strip('`')
        if line.startswith('{'):
            try:
                d = json.loads(line); dec[d['id']] = d
            except Exception:
                pass
    out['passes'][m] = dec
a, b = (out['passes'][m] for m in models[:2])
ids = [i['id'] for i in items]
agree = [k for k in ids if k in a and k in b and a[k]['decision'] == b[k]['decision']]
out['n'] = len(ids); out['agree'] = len(agree)
out['missing'] = [k for k in ids if k not in a or k not in b]
ref = {i['id']: i.get('reference') for i in items}
out['match_reference'] = {m: sum(1 for k in ids if ref.get(k) and k in out['passes'][m] and out['passes'][m][k]['decision'] == ref[k]) for m in models}
out['with_reference'] = sum(1 for k in ids if ref.get(k))
out['agree_by_set'] = {s: [sum(1 for i in items if i.get('set') == s), sum(1 for i in items if i.get('set') == s and i['id'] in agree)] for s in {i.get('set') for i in items}}
out['disagree'] = [{'id': k, **{m: out['passes'][m].get(k, {}).get('decision') for m in models}} for k in ids if k not in agree]
json.dump(out, open(os.path.join(HERE, ds + '-results.json'), 'w'), indent=1, ensure_ascii=False)
print(json.dumps({k: out[k] for k in ('dataset', 'n', 'agree', 'agree_by_set', 'missing', 'match_reference', 'with_reference', 'disagree')}, ensure_ascii=False))
