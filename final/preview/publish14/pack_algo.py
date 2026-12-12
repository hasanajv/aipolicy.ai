# Adds the algorithm-register record chunks (data/algo-d-*.json) to the packs pack.py made, so the preview stays under the
# file limit (8 Dec 2026). Run after pack.py. Usage: python3 pack_algo.py <bundle dir>
import json, os, glob, sys
B = sys.argv[1]; files = sorted(glob.glob(B + '/data/algo-d-*'))
if not files: print(B, 'no algo-d chunks'); sys.exit(0)
man = json.load(open(B + '/data/packs.json')); n = len(set(man.values()))
while os.path.exists(f'{B}/data/pack-{n}.json'): n += 1
LIMIT = 12_000_000; cur = {}; size = 0; made = 0
def flush():
    global cur, size, n, made
    name = 'pack-%d.json' % n; json.dump(cur, open(f'{B}/data/{name}', 'w'), separators=(',', ':'))
    for k in cur: man[k] = name
    n += 1; made += 1; cur = {}; size = 0
for f in files:
    rel = os.path.relpath(f, B); t = open(f, encoding='utf-8').read()
    if cur and size + len(t) > LIMIT: flush()
    cur[rel] = t; size += len(t)
flush(); json.dump(man, open(B + '/data/packs.json', 'w'), separators=(',', ':'))
js = open(B + '/preview-api.js', encoding='utf-8').read(); old = "algo-meta-)/.test(u)"
assert js.count(old) == 1, 'pack regex not found once'
open(B + '/preview-api.js', 'w', encoding='utf-8').write(js.replace(old, "algo-meta-|algo-d-)/.test(u)"))
for f in files: os.remove(f)
print(B, 'packed', len(files), 'algo-d chunks into', made, 'packs;', sum(len(fs) for _, _, fs in os.walk(B)), 'files now')
